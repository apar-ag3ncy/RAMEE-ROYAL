import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
const engine = process.env.RENDERER === 'webgl' ? chromium : webkit
const browser = await engine.launch(
  engine === webkit
    ? { executablePath: process.env.WEBKIT }
    : { executablePath: process.env.CHROMIUM, args: ['--enable-unsafe-swiftshader'] },
)
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  })
  const tap = (name) => p.getByRole('button', { name, exact: true }).first().tap()
  const shot = (name) =>
    p.screenshot({ path: '/private/tmp/royal-' + engine.name() + '-' + name + '.png' })
  await p.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4173')
  await p.locator('.model.loaded').waitFor()
  await tap('Infinity Pool')
  await tap('View route')
  await p.locator('select').selectOption('gate')
  await p.waitForTimeout(1350)
  await shot('route')
  await p.waitForFunction(
    () => Number(document.querySelector('.path circle').getAttribute('cy')) >= 83,
    {},
    { timeout: 4500 },
  )
  await shot('fit')
  console.log('fitted', await p.locator('.path circle').first().getAttribute('cy'))
  await tap('End route')
  await tap('Close place')
  await tap('Map layers')
  await tap('Satellite')
  await tap('Close')
  await p.locator('.sat.loaded').waitFor()
  await p.waitForTimeout(1500)
  for (const width of [320, 390]) {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 })
    await p.waitForTimeout(350)
    const credit = await p.locator('.attribution').boundingBox()
    const gps = await p.getByRole('button', { name: 'Locate me' }).boundingBox()
    assert.ok(credit.x + credit.width <= gps.x)
    await shot('sat' + width)
  }
  console.log('satellite credit and location controls clear')
} finally {
  await browser.close()
}
