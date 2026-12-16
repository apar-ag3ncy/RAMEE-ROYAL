import { webkit } from 'playwright'
import { execFileSync } from 'node:child_process'
const browser = await webkit.launch({ executablePath: process.env.WEBKIT })
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1.5,
    reducedMotion: 'reduce',
    isMobile: true,
    hasTouch: true,
  })
  await page.clock.setFixedTime(new Date('2026-12-16T06:45:00Z'))
  await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4173/')
  for (const theme of ['day', 'night']) {
    if (theme === 'night') {
      for (const name of ['Map layers', 'Night', 'Close'])
        await page.getByRole('button', { name, exact: true }).tap()
    }
    await page.locator('.model.loaded .world[data-renderer]').waitFor()
    await page.waitForTimeout(400)
    // Record the real opening frame for slower phones while shaders compile.
    const style = await page.addStyleTag({
      content: '.app>*:not(.model),.model>*:not(canvas){display:none!important}',
    })
    const path = '/private/tmp/royal-model-' + theme + '.png'
    await page.screenshot({ path })
    execFileSync('cwebp', [
      '-quiet',
      '-q',
      '81',
      path,
      '-o',
      'public/flight/first-' + theme + '.webp',
    ])
    await style.evaluate((el) => el.remove())
  }
} finally {
  await browser.close()
}
