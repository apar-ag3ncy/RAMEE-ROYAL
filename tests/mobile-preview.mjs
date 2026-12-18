import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chrome' }),
  timeout: 24000,
  args: ['--enable-unsafe-swiftshader'],
})
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  timezoneId: 'Asia/Kolkata',
})
const page = await context.newPage()
try {
  if (process.env.ICONS)
    for (const s of [192, 512]) {
      await page.setViewportSize({ width: s, height: s })
      await page.setContent(
        '<meta name="viewport" content="width=device-width"><body style="margin:0;display:grid;place-items:center;background:#153258;"><div style="width:100%">' +
          readFileSync('public/navigation.svg', 'utf-8') +
          '</div>',
      )
      await page.screenshot({ path: 'public/icon-' + s + '.png' })
    }
  if (process.env.ICONS !== 'only') {
    page.setDefaultTimeout(26000)
    page.on('pageerror', console.error)
    for (const [theme, w, h] of [
      ['Night', 390, 844],
      ['Day', 375, 667],
      ['Night', 320, 568],
      ['Day', 430, 932],
      ['Night', 1366, 850],
      ['Night', 360, 740],
    ]) {
      await page.setViewportSize({ width: w, height: h })
      await page.clock.setFixedTime(
        new Date(theme === 'Day' ? '2026-12-16T06:45:00Z' : '2026-12-16T16:45:00Z'),
      )
      await page.goto(new URL('#map', process.env.PREVIEW_URL || 'http://127.0.0.1:5173').href, {
        waitUntil: 'networkidle',
      })
      await page.locator('.' + theme.toLowerCase() + ' .model.loaded').waitFor()
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: '/private/tmp/royal-' + theme + w + '.png' })
    }
  }
} finally {
  await browser.close()
}
