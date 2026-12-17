import assert from 'node:assert/strict'
import { webkit } from 'playwright'
const browser = await webkit.launch({ executablePath: process.env.WEBKIT })
const url = new URL('#map', process.env.PREVIEW_URL || 'http://127.0.0.1:4173/').href
const options = {
  viewport: { width: 393, height: 852 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'no-preference',
  deviceScaleFactor: 3,
  permissions: ['geolocation'],
  geolocation: { latitude: 24.4941136, longitude: 73.654232, accuracy: 6 },
}
try {
  const c = await browser.newContext(options)
  const p = await c.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.clock.setFixedTime(new Date('2026-12-16T16:45:00Z'))
  await p.addInitScript(() => {
    localStorage.setItem('royal.theme', 'Day')
    localStorage.setItem('guide.motion', 'off')
  })
  await p.goto(url)
  const tap = (name) => p.getByRole('button', { name, exact: true }).first().tap()
  const camera = (theme) => p.locator('.' + theme + ' .model.loaded').waitFor()
  await camera('night')
  assert.equal(await p.locator('html').getAttribute('data-opening'), 'night')
  console.log(await p.locator('canvas.world').getAttribute('data-renderer'))
  await tap('Locate me')
  await tap('Use my location')
  const dot = p.getByRole('button', { name: 'Your live location' })
  await dot.waitFor()
  const atCentre = async () => {
    const { x, width } = await dot.boundingBox()
    return Math.abs(x + width / 2 - 196.5) < 5
  }
  await p.waitForTimeout(1100)
  assert.ok(await atCentre())
  await p.mouse.move(82, 345)
  await p.mouse.down()
  await p.mouse.move(143, 345, { steps: 9 })
  await p.waitForTimeout(140)
  await p.mouse.up()
  await p.waitForTimeout(400)
  assert.ok(!(await atCentre()), 'dragging should allow free-pan')
  await c.setGeolocation({ latitude: 24.494121, longitude: 73.654245, accuracy: 9 })
  await p.getByText('GPS ±9 m').waitFor()
  await p.waitForTimeout(700)
  assert.ok(!(await atCentre()), 'after pan, GPS moves without pulling the camera')
  await tap('Recenter on my location')
  await p.waitForTimeout(1000)
  assert.ok(await atCentre())
  const compass = p.getByRole('button', { name: 'Reset map, north up' })
  const initialHeading = await compass.getAttribute('style')
  // A saved motion-off preference must not turn a smooth rotation into one jump.
  await compass.evaluate((el) => {
    const angles = new Set()
    const observer = new MutationObserver(() => {
      angles.add(el.style.transform)
      if (angles.size > 1) observer.disconnect()
    })
    observer.observe(el, { attributeFilter: ['style'] })
    window.turnAngles = angles
  })
  await p.keyboard.press('ArrowRight')
  await p.waitForFunction(() => window.turnAngles.size > 1, null, { timeout: 4000 })
  await p.waitForTimeout(700)
  await p.keyboard.press('=')
  await p.waitForTimeout(600)
  assert.ok(await atCentre())
  const heading = await compass.getAttribute('style')
  assert.notEqual(heading, initialHeading)
  await p.clock.setFixedTime(new Date('2026-12-16T06:45:00Z'))
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await camera('day')
  await dot.waitFor()
  await p.waitForTimeout(500)
  assert.ok(await atCentre())
  assert.equal(await compass.getAttribute('style'), heading)
  await tap('Your live location')
  await tap('Stop location')
  assert.equal(await dot.count(), 0)
  await p.reload()
  await camera('day')
  assert.equal(await p.locator('.scene.still').count(), 0)
  assert.equal(await dot.count(), 0)
  assert.deepEqual(errors, [])
  console.log('DPR 3, free pan, follow, lighting, stop and reload OK')
  await c.close()
  const q = await browser.newPage({ ...options, deviceScaleFactor: 1 })
  await q.addInitScript(() => {
    // Block the offscreen route too. WorkerNavigator has a separate GPU.
    HTMLCanvasElement.prototype.transferControlToOffscreen = undefined
    Object.defineProperty(navigator, 'gpu', { value: undefined })
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type.startsWith('webgl')) return null
      return get.call(this, type, ...args)
    }
  })
  await q.goto(url)
  await q.locator('.map-art').waitFor()
  const press = (name) => q.getByRole('button', { name, exact: true }).tap()
  await press('Search the resort')
  await q.getByRole('textbox').fill('Infinity Pool')
  await q.locator('.result .item').first().tap()
  await press('View route')
  await q.locator('.detail select').selectOption('gate')
  await q.waitForFunction(() => {
    const card = document.querySelector('.detail').getBoundingClientRect()
    const tabs = document.querySelector('.wedding-dock').getBoundingClientRect()
    const ends = Array.from(document.querySelectorAll('.path circle'))
    return (
      card.bottom < tabs.top &&
      ends.length === 2 &&
      ends.every((el) => {
        const rect = el.getBoundingClientRect()
        return rect.top > 0 && rect.bottom < card.top
      })
    )
  })
  await q.locator('.wedding-dock').getByRole('button', { name: 'Explore' }).tap()
  await q.locator('.detail').waitFor({ state: 'hidden' })
  await q.getByRole('button', { name: 'Resort tour' }).tap()
  await q.getByRole('button', { name: 'Retry 3D map' }).waitFor()
  console.log('2D fallback on devices without GPU support OK')
} finally {
  await browser.close()
}
