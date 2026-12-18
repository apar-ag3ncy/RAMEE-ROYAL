import assert from 'node:assert/strict'
import { webkit } from 'playwright'

const browser = await webkit.launch({ executablePath: process.env.WEBKIT })
const url = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/'
const button = (root, name) => root.getByRole('button', { name, exact: true })

async function check(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    timezoneId: 'Asia/Kolkata',
  })
  const errors = []
  const images = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/looks/') || path.startsWith('/itinerary/')) images.push(path)
  })
  const sheet = page.getByRole('dialog', { name: 'Wedding itinerary' })
  const looks = page.getByRole('dialog', { name: 'Outfit ideas' })
  const thumbs = looks.locator('.look-thumb')
  const selected = looks.locator('.look-thumb[aria-pressed="true"] img')
  const lead = looks.locator('.look-photo img')
  const note = looks.locator('.look-note')
  const offset = () => sheet.locator('.sheet-content').evaluate((el) => el.scrollTop)

  async function checkSuggestion(title, photo) {
    const trigger = button(sheet, 'Event details for ' + title)
    await trigger.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const before = await offset()
    await trigger.tap()
    const details = page.getByRole('dialog', { name: title, exact: true })
    await button(details, 'What to wear').tap()
    await looks.waitFor()
    assert.equal(await selected.getAttribute('src'), '/looks/' + photo + '.webp')
    await page.keyboard.press('Escape')
    await looks.waitFor({ state: 'hidden' })
    await button(details, 'Close').tap()
    await details.waitFor({ state: 'hidden' })
    assert.ok(Math.abs((await offset()) - before) <= 1, 'Lost itinerary position at ' + title)
  }

  async function jump(name) {
    await button(sheet, name).tap()
    const first = sheet.getByRole('region', { name, exact: true }).locator('.event').first()
    // The first row must be reachable after the jump, even under sticky controls.
    await page.waitForFunction(
      (row) => {
        const rect = row.getBoundingClientRect()
        return row.contains(
          document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2),
        )
      },
      await first.elementHandle(),
    )
    await sheet.getByRole('button', { name, exact: true, pressed: true }).waitFor()
  }

  try {
    await page.clock.setFixedTime(new Date('2027-02-15T03:00:00Z'))
    await page.goto(new URL('#map', url).href)
    await page.locator('.model.loaded').waitFor()
    assert.deepEqual(images, [], 'Opening the map should not fetch outfit or meal photos')
    await page.goto(new URL('#events', url).href)
    await sheet.locator('.event').first().waitFor()
    await sheet.getByRole('button', { name: '15 February', pressed: true }).waitFor()
    assert.equal(await sheet.locator('header img').count(), 0)
    await button(sheet, 'Outfit ideas').tap()
    await note.waitFor()
    assert.equal(await thumbs.count(), 5)
    assert.equal(await selected.count(), 1)
    await thumbs.locator('img').evaluateAll((photos) => Promise.all(photos.map((p) => p.decode())))
    assert.equal(await thumbs.locator('img').count(), 5)
    await lead.evaluate((image) => image.decode())
    const portrait = await lead.boundingBox()
    assert.ok(portrait.width > width / 2 && portrait.height >= 240, 'Full-size look visible')
    for (const thumb of await thumbs.all()) {
      const box = await thumb.boundingBox()
      assert.ok(box.width >= 44 && box.height >= 44, 'Each look has a reachable touch target')
    }
    await page.screenshot({
      path: '/private/tmp/mj-outfits-' + width + '.png',
      animations: 'disabled',
    })
    const first = await selected.getAttribute('src')
    assert.equal(first, '/looks/haldi.webp')
    assert.equal(await lead.getAttribute('src'), first)
    const text = await note.innerText()
    assert.ok(text.trim())
    await button(looks, 'Next outfit').tap()
    assert.notEqual(await selected.getAttribute('src'), first)
    assert.equal(await lead.getAttribute('src'), await selected.getAttribute('src'))
    assert.notEqual(await note.innerText(), text)
    await page.keyboard.press('ArrowRight')
    assert.equal(await lead.getAttribute('src'), '/looks/wedding.webp')
    await thumbs.filter({ has: page.locator('img[src="' + first + '"]') }).tap()
    assert.equal(await selected.getAttribute('src'), first)
    assert.equal(await lead.getAttribute('src'), first)
    await button(looks, 'Back to itinerary').tap()
    await looks.waitFor({ state: 'hidden' })
    await checkSuggestion('Fiesta de Haldi', 'haldi')
    await checkSuggestion('Aina-e-Ishq', 'sangeet')
    await jump('16 February')
    await jump('17 February')
    await button(sheet, 'Meals').tap()
    await checkSuggestion('Mexican Lunch', 'haldi')
    assert.deepEqual(errors, [])
    console.log(width + 'px outfit photos, selection, return position and date jumps OK')
  } finally {
    await page.close()
  }
}

try {
  await check(320, 568)
  await check(390, 844)
} finally {
  await browser.close()
}
