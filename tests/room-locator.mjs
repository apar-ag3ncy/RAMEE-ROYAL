import { fillLogin } from './guest-login.mjs'
// Run against a production build. Only the disposable local desk creates guests.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'

const folder = mkdtempSync(join(tmpdir(), 'mj-locator-'))
process.env.ROOM_SERVICE_TEST_DB = join(folder, 'test.db')
const server = await preview({ preview: { host: '127.0.0.1', port: 4477 }, logLevel: 'error' })
const url = server.resolvedUrls.local[0]

async function check(engine, width, height, number, title, area) {
  const browser = await engine.launch({
    executablePath: process.env[engine.name().toUpperCase()],
    args: engine === chromium ? ['--enable-unsafe-swiftshader'] : [],
  })
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width, height },
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(15000)
  const tap = (name) => page.getByRole('button', { name, exact: true }).tap()
  const shot = async (name) => {
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
    if (!['login', 'venues', 'anonymous', 'failed'].includes(name)) {
      // Wait for the worker to present the new camera pose and reproject the pin.
      await page.locator('.room-pin').waitFor()
      await page.locator('.room-pin').evaluate(
        (pin) =>
          new Promise((done) => {
            let value = pin.style.transform
            let since = performance.now()
            const check = () => {
              if (pin.style.transform !== value) {
                value = pin.style.transform
                since = performance.now()
              }
              if (performance.now() - since > 240) done()
              else requestAnimationFrame(check)
            }
            requestAnimationFrame(check)
          }),
      )
    }
    if (process.env.SHOTS)
      await page.screenshot({ path: join(process.env.SHOTS, name + '-' + width + '.png') })
  }
  const staff = await browser.newContext()
  const desk = async (data) => {
    const response = await staff.request.post(url + 'api/service', {
      headers: {
        Origin: url.slice(0, -1),
        'X-Service-Actor': data.action === 'login' ? '' : 'admin',
      },
      data,
    })
    const result = await response.json()
    assert.ok(response.ok(), result.error)
    return result
  }
  const account = (offset = 0) => ({
    mobile: '+91900000' + (1000 + width + offset),
    password: 'little garden path ' + offset,
  })
  const addGuest = (name, room, offset = 0) => {
    const { mobile, password } = account(offset)
    return desk({ action: 'saveGuest', name, room, stay: { mobile }, password })
  }
  const login = async (offset = 0) => {
    await tap('Sign in')
    await fillLogin(page, account(offset))
    await shot('login')
    await tap('Sign in')
  }
  try {
    await desk({ action: 'login', unified: true, code: 'ROYAL-DESK' })
    const { guests } = await addGuest('Locator ' + width, number)
    const guest = guests.find((g) => g.room === number)
    await page.goto(url + '#map')
    const canvas = await page.locator('.model.loaded .world').elementHandle()
    await shot('venues')
    await tap('Room Number')
    await page.locator('.room-prompt').waitFor()
    assert.equal(await page.locator('.room-pin').count(), 0)
    await shot('anonymous')
    await login()
    await page.locator('.room-pin').waitFor()
    assert.equal(await page.locator('.room-detail h2').textContent(), title)
    assert.match(await page.locator('.room-detail').innerText(), area)
    await page.locator('#ground-route[d^="M"]').waitFor({ state: 'attached' })
    assert.equal(await page.locator('.room-detail .from select').inputValue(), 'gate')
    assert.equal(await page.locator('.room-detail a[href^="tel:"]').count(), 0)
    assert.equal(await page.locator('.room-drop path').getAttribute('fill'), '#df243b')
    await shot('gate-route')
    const from = page.locator('.room-detail .from select')
    const options = await from.locator('option').allTextContents()
    for (const area of [
      'Parking 1',
      'Parking 2',
      'Parking 3',
      'Gate car parking',
      'Bus parking',
      'Golf cart parking',
    ])
      assert.ok(options.includes(area), area)
    const gate = await page.locator('#ground-route').getAttribute('d')
    await from.selectOption('busParking')
    await page.waitForFunction(
      (previous) => document.querySelector('#ground-route').getAttribute('d') !== previous,
      gate,
    )
    assert.equal(await from.inputValue(), 'busParking')
    await shot('bus-route')
    assert.deepEqual(await page.locator('.pin:visible').allTextContents(), [title])
    const bounds = async () => {
      const [tabs, label, card] = await Promise.all(
        ['.explore-tabs', '.room-pin .pin-label', '.detail'].map((s) =>
          page.locator(s).boundingBox(),
        ),
      )
      const clear = label.y + label.height <= card.y || label.x + label.width <= card.x
      assert.ok(label.y >= tabs.y + tabs.height && clear, JSON.stringify({ tabs, label, card }))
      assert.ok(label.x >= 0 && label.x + label.width <= page.viewportSize().width)
    }
    await bounds()
    await tap('Show room')
    await shot('room')
    await bounds()
    await tap('View route')
    await page.locator('#ground-route[d^="M"]').waitFor({ state: 'attached' })
    await shot('route')
    await bounds()
    if (engine === chromium) {
      await page.context().grantPermissions(['geolocation'])
      await page
        .context()
        .setGeolocation({ latitude: 24.4941136, longitude: 73.654232, accuracy: 5 })
      const origin = page.locator('.room-detail .from select')
      await origin.selectOption('live')
      await tap('Use my location')
      await page.getByLabel('Your live location').waitFor()
      assert.equal(await origin.inputValue(), 'live')
      await tap('Venues')
      await tap('Room Number')
      await page.locator('.room-drop').waitFor()
      assert.equal(await origin.inputValue(), 'live')
      await shot('live')
      await bounds()
      await origin.selectOption('gate')
      assert.equal(await origin.inputValue(), 'gate')
    }
    await tap('End route')
    await tap('Venues')
    assert.equal(page.url(), url + '#map')
    assert.ok(await canvas.evaluate((el) => el === document.querySelector('.world')))
    assert.equal(await page.locator('.room-pin,.room-detail').count(), 0)
    await tap('Search the resort')
    await page.getByLabel('Search places').fill('307')
    await page.getByText('No matching places').waitFor()
    await tap('Close')
    await tap('My Stay')
    await page.locator('.stay-room .room-link').tap()
    await page.locator('.room-pin').waitFor()
    await page.setViewportSize({ width: 667, height: 375 })
    await shot('landscape')
    await bounds()
    await tap('Show room')
    await shot('landscape-room')
    await bounds()
    await tap('View route')
    await page.locator('#ground-route[d^="M"]').waitFor({ state: 'attached' })
    await shot('landscape-route')
    await bounds()
    await page.setViewportSize({ width, height })
    await desk({ action: 'saveGuest', id: guest.id, name: guest.name, room: '9' + width })
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await page.locator('.room-prompt').waitFor()
    assert.equal(await page.locator('.room-pin,.room-detail').count(), 0)
    assert.ok(!(await page.locator('.map-layer').innerText()).includes(number))
    await page.locator('.room-prompt').getByRole('button', { name: 'Sign in' }).waitFor()
    await tap('Home')
    await tap('Find my room')
    await login()
    await page.getByText(/isn’t on the resort plan/).waitFor()
    assert.equal(await page.locator('.room-prompt a[href^="tel:"]').count(), 0)
    assert.equal(await page.locator('.room-pin').count(), 0)
    await tap('My Stay')
    await tap('Sign out')
    const suite = width === 320 ? '2222' : '3333'
    await addGuest('First Guest', suite, 1)
    await addGuest('Second Guest', suite, 2)
    await tap('Explore')
    await tap('Room Number')
    await login(2)
    assert.equal(await page.getByLabel('Guest name', { exact: true }).count(), 0)
    await page.locator('.room-pin').waitFor()
    assert.deepEqual(await page.locator('.pin:visible').allTextContents(), ['Suite ' + suite])
    await shot('suite')
    await bounds()
    await tap('My Stay')
    await tap('Sign out')
    await tap('Explore')
    await tap('Room Number')
    await page.locator('.room-prompt').waitFor()
    assert.equal(await page.locator('.room-pin,.room-detail').count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      engine.name(),
      width,
      title,
      'same map, route, directory isolation and room reassignment passed',
    )
  } catch (error) {
    await shot('failed')
    console.log(errors)
    throw error
  } finally {
    await browser.close()
  }
}
try {
  await check(webkit, 320, 568, '1125', 'Cottage 1125', /Upper row/)
  await check(chromium, 390, 844, '331', 'Room 331', /Room Block B · Third floor/)
} finally {
  await server.close()
  rmSync(folder, { recursive: true, force: true })
}
