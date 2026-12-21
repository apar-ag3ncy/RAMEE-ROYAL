// Run after npm run build. Keep subscriptions and simulated pushes on localhost.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, devices } from 'playwright'
import { preview } from 'vite'
import { generateVAPIDKeys } from 'web-push'

const folder = mkdtempSync(join(tmpdir(), 'mj-alerts-'))
process.env.ROOM_SERVICE_TEST_DB = join(folder, 'alerts.db')
const server = await preview({ preview: { host: '127.0.0.1', port: 4479 }, logLevel: 'error' })
const context = await chromium.launchPersistentContext(join(folder, 'browser'), {
  executablePath: process.env.CHROMIUM,
  ...devices['Pixel 7'],
  viewport: { width: 320, height: 568 },
})
try {
  await context.grantPermissions(['notifications', 'geolocation'], { origin: server.resolvedUrls.local[0] })
  const page = context.pages()[0] ?? await context.newPage()
  page.setDefaultTimeout(10000)
  const writes = []
  context.on('request', (request) => {
    if (request.method() === 'POST') writes.push(request.url())
  })
  // First-visit notification before login. Use the real notification tray,
  // then close this tab so its pending room sign-in stays isolated.
  const first = await context.newPage()
  first.setDefaultTimeout(10000)
  await first.goto(server.resolvedUrls.local[0])
  assert.equal(await first.title(), 'MaJaNiLife')
  assert.equal(await first.locator('meta[name=apple-mobile-web-app-title]').getAttribute('content'), 'MaJaNiLife')
  assert.equal(await first.locator('link[rel=apple-touch-icon]').getAttribute('href'), '/icon-180.png')
  const manifest = await first.evaluate(async () => (await fetch('/manifest.webmanifest')).json())
  assert.deepEqual([manifest.name, manifest.short_name], ['MaJaNiLife', 'MaJaNiLife'])
  await first.getByRole('checkbox', { name: 'Location' }).uncheck()
  await first.getByRole('button', { name: 'Allow notifications' }).tap()
  await first.getByLabel('Room number or access code').waitFor()
  await first.waitForFunction(async () =>
    (await (await navigator.serviceWorker.ready).getNotifications()).length > 0)
  const worker = context.serviceWorkers()[0]
  const notices = () => worker.evaluate(async () =>
    (await self.registration.getNotifications()).map((item) => [item.tag, item.silent, item.renotify]))
  assert.deepEqual(await notices(), [['mj-sound-check', false, true]])
  await worker.evaluate(async () => {
    for (const check of await self.registration.getNotifications()) check.close()
  })
  await first.reload()
  await first.getByLabel('Room number or access code').waitFor()
  assert.deepEqual(await notices(), [], 'Reload must not send another sound check')
  assert.equal(writes.length, 0, 'The first alert stays private on the device')
  await first.close()
  // Stand in for the remote push provider. Use the real guest API, worker
  // and browser notification service.
  await page.addInitScript((keys) => {
    Object.defineProperty(navigator, 'platform', { value: 'Linux armv8l' })
    window.soundChecks = 0
    const show = ServiceWorkerRegistration.prototype.showNotification
    ServiceWorkerRegistration.prototype.showNotification = async function (title, options) {
      await show.call(this, title, options)
      window.soundChecks++
    }
    PushManager.prototype.getSubscription = async () => null
    PushManager.prototype.subscribe = async () => ({
      endpoint: 'https://fcm.googleapis.com/fcm/send/test',
      toJSON() { return { endpoint: this.endpoint, keys } },
      unsubscribe: async () => true,
    })
  }, { p256dh: generateVAPIDKeys().publicKey, auth: randomBytes(16).toString('base64url') })
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(server.resolvedUrls.local[0] + '#stay')
  await page.getByLabel('Room number or access code').fill('204')
  await button('Sign in').tap()
  await button('Wedding alerts').tap()
  await page.locator('dialog .message p').filter({ hasNotText: 'Checking' }).waitFor()
  assert.match(await page.locator('dialog .message p').innerText(), /Get announcements/)
  await button('Turn on notifications').tap()
  await button('Test sound').waitFor()
  await page.getByText(/Test sent to this phone only/).waitFor()
  assert.equal(await page.evaluate(() => window.soundChecks), 1)
  assert.deepEqual(await notices(), [['mj-sound-check', false, true]])
  const count = writes.length
  for (let n = 0; n < 2; n++) {
    await button('Test sound').tap()
    await page.getByText(/Test sent to this phone only/).waitFor()
    assert.equal(await page.evaluate(() => window.soundChecks), n + 2)
    assert.deepEqual(await notices(), [['mj-sound-check', false, true]])
  }
  assert.equal(writes.length, count, 'Immediate sound checks never post to the server')
  assert.equal(await page.locator('dialog').evaluate((el) => el.scrollWidth > el.clientWidth), false)
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'mj-alert-check.png') })
  // Intercept the delayed request instead of sending a real push.
  const queued = []
  await page.route('**/api/push', async (route) => {
    queued.push(route.request().postDataJSON())
    await route.fulfill({ json: { scheduledFor: Date.now() + 15000 } })
  })
  await button('Test in 15s').tap()
  await page.getByText(/Close MaJaNiLife now/).waitFor()
  assert.deepEqual(queued, [{ action: 'testSound', endpoint: 'https://fcm.googleapis.com/fcm/send/test' }])
  assert.equal(await button('Scheduled').isDisabled(), true)
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'mj-private-queued.png') })
  await page.close()

  // Both send modes arrive in the worker with a distinct announcement ID.
  const result = await worker.evaluate(async () => {
    // Some browsers report silent=false even when the app omitted the setting.
    const requested = []
    const show = self.registration.showNotification.bind(self.registration)
    self.registration.showNotification = (title, options) => {
      requested.push([title, options.body, options.silent, options.renotify, options.icon, options.tag])
      return show(title, options)
    }
    for (const id of ['now', 'scheduled', 'private']) {
      const payload = id === 'private'
        ? { id, soundCheck: true, title: 'Sound check', body: 'This test alert is just for this device.' }
        : { id, title: 'MJ WEDDING', body: id === 'now' ? 'BHAGO\nHALDI' : 'BHAGO HALDI' }
      const event = new PushEvent('push', { data: JSON.stringify(payload) })
      let done
      event.waitUntil = (work) => { done = work }
      self.dispatchEvent(event)
      await done
    }
    const announcements = (await self.registration.getNotifications())
      .filter((item) => item.data?.updates)
      .map((item) => [item.tag, item.silent, item.renotify]).sort()
    return { requested, announcements }
  })
  assert.deepEqual(result.requested, [
    ['MJ WEDDING', 'BHAGO HALDI', false, false, '/icon-192.png', 'announcement-now'],
    ['MJ WEDDING', 'BHAGO HALDI', false, false, '/icon-192.png', 'announcement-scheduled'],
    ['Sound check', 'This test alert is just for this device.', false, true, '/icon-192.png', 'mj-sound-check'],
  ])
  assert.deepEqual(result.announcements, [
    ['announcement-now', false, false],
    ['announcement-scheduled', false, false],
  ])
  console.log('Device-only sound checks and closed-page notifications passed in Chromium.')
} finally {
  await context.close()
  await server.close()
  rmSync(folder, { recursive: true, force: true })
}
