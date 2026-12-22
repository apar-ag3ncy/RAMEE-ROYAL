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
  const login = async (code) => {
    await tap('Sign in')
    await page.getByLabel('Room number or access code', { exact: true }).fill(code)
    await shot('login')
    await tap('Sign in')
  }
  try {
    await desk({ action: 'login', unified: true, code: 'ROYAL-DESK' })
    const { guests } = await desk({ action: 'saveGuest', name: 'Locator ' + width, room: number })
    const guest = guests.find((g) => g.room === number)
    await page.goto(url + '#map')
    const canvas = await page.locator('.model.loaded .world').elementHandle()
    await shot('venues')
    await tap('Room Number')
    await page.locator('.room-prompt').waitFor()
    assert.equal(await page.locator('.room-pin').count(), 0)
    await shot('anonymous')
    await login(number)
    await page.locator('.room-pin').waitFor()
    assert.equal(await page.locator('.room-detail h2').textContent(), title)
    assert.match(await page.locator('.room-detail').innerText(), area)
    await shot('room')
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
    await tap('View route')
    await page.locator('#ground-route[d^="M"]').waitFor({ state: 'attached' })
    await shot('route')
    await bounds()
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
    await login('9' + width)
    await page.getByText('Please confirm your room location with reception.').waitFor()
    assert.equal(await page.locator('.room-pin').count(), 0)
    await tap('My Stay')
    await tap('Sign out')
    const suite = width === 320 ? '2222' : '3333'
    await desk({ action: 'saveGuest', name: 'First Guest', room: suite })
    await desk({ action: 'saveGuest', name: 'Second Guest', room: suite })
    await tap('Explore')
    await tap('Room Number')
    await login(suite)
    await page.getByLabel('Guest name', { exact: true }).waitFor()
    assert.equal(await page.locator('.room-pin').count(), 0)
    await page.getByLabel('Guest name', { exact: true }).fill('Second Guest')
    await tap('Sign in')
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
