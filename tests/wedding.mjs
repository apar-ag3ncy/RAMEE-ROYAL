import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { webkit } from 'playwright'

const { events } = JSON.parse(
  readFileSync(new URL('../public/events.json', import.meta.url), 'utf8'),
)
const browser = await webkit.launch({ executablePath: process.env.WEBKIT })
const url = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/'
const button = (root, name) => root.getByRole('button', { name, exact: true })

async function check(width, height) {
  const mobile = width < 620
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    timezoneId: 'Asia/Kolkata',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const press = (locator) => (mobile ? locator.tap() : locator.click())
  const nav = page.locator('.wedding-dock')
  const sheet = page.getByRole('dialog', { name: 'Wedding itinerary' })
  const action = (name) => press(button(sheet, name).first())
  const rows = sheet.locator('article.event')
  const row = (title) => rows.filter({ has: button(page, 'Event details for ' + title) })
  const openDetails = async (title) => {
    const entry = row(title)
    await entry.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    // Press the illustration or the time row of a text-only entry.
    await press(entry.locator('.event-body'))
    const dialog = page.getByRole('dialog', { name: title, exact: true })
    await dialog.getByRole('heading', { name: title, exact: true }).waitFor()
    return dialog
  }
  const closeDetails = async (dialog) => {
    await press(button(dialog, 'Close'))
    await dialog.waitFor({ state: 'hidden' })
  }
  const settle = () =>
    page.evaluate(async () => {
      await document.fonts.ready
      await Promise.allSettled(
        document
          .getAnimations()
          .filter(
            (a) =>
              a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime),
          )
          .map((a) => a.finished),
      )
    })
  const capture = async (name) => {
    await settle()
    await page.screenshot({ path: '/private/tmp/mj-' + name + '-' + width + '.png' })
  }
  const show = async (title, name) => {
    const entry = row(title)
    await entry.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await capture(name)
    const rect = await entry.boundingBox()
    assert.ok(rect.y >= 0 && rect.y + rect.height <= height + 1, title + ' should be in view')
  }
  const verifyList = async (first, count) => {
    await row(first).waitFor()
    await settle()
    assert.equal(await rows.count(), count)
    assert.equal(
      await sheet.locator('.event-number, .event-caption, .cover-portrait, .issue-month').count(),
      0,
    )
    assert.doesNotMatch(await sheet.innerText(), /sample schedule|14(?:th)?\s*Feb/i)
    if (count > 1) {
      const kind = count === 12 ? 'event' : 'meal'
      assert.equal(await rows.locator('img').count(), kind === 'event' ? 8 : 0)
      assert.equal(await rows.locator('.event-invite').count(), kind === 'event' ? 7 : 0)
      const names = events
        .filter((item) => item.kind === kind)
        .map((item) => 'Event details for ' + item.title)
      assert.deepEqual(
        await rows
          .getByRole('button', { name: /^Event details for / })
          .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label'))),
        names,
        'Each card should announce its full itinerary title',
      )
      const perDay = count === 12 ? [4, 7, 1] : [2, 3, 1]
      for (const [index, total] of perDay.entries()) {
        const day = sheet.getByRole('region', { name: 15 + index + ' February', exact: true })
        assert.equal(await day.locator('article.event').count(), total)
      }
    }
    const overflow = await sheet.evaluate((dialog) => {
      const bounds = dialog.getBoundingClientRect()
      const issues = []
      if (bounds.left < -1 || bounds.right > innerWidth + 1) issues.push('dialog position')
      for (const el of [dialog, ...dialog.querySelectorAll('*')]) {
        if (!el.clientWidth) continue
        const scroller = /auto|scroll/.test(getComputedStyle(el).overflowY)
        if (
          (el === dialog || scroller || el.matches('article.event')) &&
          el.scrollWidth > el.clientWidth + 1
        )
          issues.push(el.className + ' ' + el.scrollWidth + ' > ' + el.clientWidth)
      }
      return issues
    })
    assert.deepEqual(overflow, [], first + ' overflow at ' + width + 'px')
    const layout = await rows.evaluateAll((items) => {
      const issues = []
      const contains = (outer, inner) =>
        inner.left >= outer.left - 1 &&
        inner.right <= outer.right + 1 &&
        inner.top >= outer.top - 1 &&
        inner.bottom <= outer.bottom + 1
      for (const item of items) {
        const cover = item.querySelector('.event-body')
        const card = cover.getBoundingClientRect()
        const title = item.querySelector('h3 .event-more .event-word')
        const time = item.querySelector('.event-time')
        if (item.hasAttribute('data-compact')) {
          if (item.querySelector('img') || title) issues.push(item.dataset.event + ' should be text-only')
          if (!time.textContent.trim() || !item.querySelector('.event-info strong').textContent.trim())
            issues.push(item.dataset.event + ' missing time or title')
          continue
        }
        const photo = item.querySelector('img.event-cover').getBoundingClientRect()
        const issue = (problem) => issues.push(title.textContent + ' — ' + problem)
        if (!parseFloat(getComputedStyle(cover).borderRadius)) issue('expected a rounded cover')
        if (card.width < item.getBoundingClientRect().width - 3 || !contains(photo, card))
          issue('photo does not fill card')
        if (!/^\S+$/.test(title.textContent.trim())) issue('expected a single cover word')
        const text = document.createRange()
        text.selectNodeContents(title)
        const word = text.getBoundingClientRect()
        if (text.getClientRects().length !== 1) issue('word wrapped')
        if (word.left < card.left - 1 || word.right > card.right + 1) issue('word clipped sideways')
        // The lower edge of the photo deliberately crops the oversized text.
        if (!word.width || word.bottom < card.bottom - 1 || word.top >= card.bottom)
          issue('word should meet the lower edge')
        const badge = time.getBoundingClientRect()
        if (
          !contains(card, badge) ||
          !badge.width ||
          !badge.height ||
          time.scrollWidth > time.clientWidth + 1
        )
          issue('time clipped')
        if (badge.bottom > word.top + 1) issue('time overlaps word')
        if (
          badge.left - card.left >= card.right - badge.right ||
          badge.top - card.top >= card.bottom - badge.bottom
        )
          issue('time not at top left')
      }
      return issues
    })
    assert.deepEqual(layout, [], first + ' photo layout at ' + width + 'px')
  }
  try {
    await page.clock.setFixedTime(new Date('2027-02-15T03:00:00Z'))
    await page.goto(new URL('#map', url).href)
    await page.locator('.model.loaded').waitFor()
    assert.doesNotMatch(await page.locator('main').innerText(), /Mahima\s*&\s*Jay/i)
    const top = await page.locator('main').evaluate((app) => {
      const { x, y, width } = app.getBoundingClientRect()
      return document.elementFromPoint(x + width / 2, y + 5)?.closest('.terrain') != null
    })
    assert.ok(top, 'The top edge should accept map gestures')
    const buttons = await nav.locator('button').evaluateAll((items) =>
      items.map((item, index) => {
        const { x, y, width, height } = item.getBoundingClientRect()
        const icon = item.querySelector('svg').getBoundingClientRect()
        const first = items[0].getBoundingClientRect()
        return (
          Math.abs(icon.x + icon.width / 2 - x - width / 2) < 1 &&
          Math.abs(x - first.x - first.width * index) < 1 &&
          Math.abs(y - first.y) < 1 &&
          item.scrollWidth <= item.clientWidth + 1 &&
          width >= 44 &&
          height >= 44 &&
          item.contains(document.elementFromPoint(x + width / 2, y + height / 2))
        )
      }),
    )
    assert.deepEqual(
      buttons,
      [true, true, true, true, true],
      'All five tabs should be distinct reachable targets',
    )
    await capture('map')
    await press(button(nav, 'Events'))
    await verifyList('Fiesta de Haldi', 12)
    const haldi = row('Fiesta de Haldi')
    await haldi.locator('img.event-cover[src]').evaluate((img) => img.decode())
    assert.equal(
      await row('Bas Ab So Jao').locator('.event-cover[src]').count(),
      0,
      'Do not load the last invitation before the first scroll',
    )
    await capture('events')
    assert.equal(await haldi.locator('.event-word').innerText(), 'HALDI')
    const cover = await haldi.locator('.event-cover').getAttribute('src')
    const details = await openDetails('Fiesta de Haldi')
    await details.getByText('Hola! Haldi Mexicana').waitFor()
    await details.getByRole('heading', { name: 'Mexican Lunch' }).waitFor()
    assert.equal(await details.locator('.sheet-cover').getAttribute('src'), cover)
    for (const action of ['What to wear', 'Remind me', 'Calendar']) {
      const height = await button(details, action).evaluate((el) => el.offsetHeight)
      assert.ok(height >= 44, action + ' needs a touch target of at least 44px')
    }
    await press(button(details, 'What to wear'))
    const looks = page.getByRole('dialog', { name: 'Outfit ideas' })
    await looks.getByRole('button', { name: 'Enlarge Fiesta de Haldi' }).waitFor()
    await press(button(looks, 'Back to itinerary'))
    await looks.waitFor({ state: 'hidden' })
    await closeDetails(details)
    if (width === 360) {
      // WebKit locator.tap() can scroll the sticky date bar's parent before
      // pointerdown. Tap the visible control where the guest sees it.
      const tapDate = async (name) => {
        const rect = await button(sheet, name).boundingBox()
        await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2)
      }
      // Record the full jump. A final-state check misses the old flicker through the 16th.
      const dates = sheet.locator('.dates')
      await dates.evaluate((el) => {
        const seen = []
        const observer = new MutationObserver(() => {
          const date = el.querySelector('[aria-pressed="true"]')?.getAttribute('aria-label')
          if (date && date !== seen.at(-1)) seen.push(date)
          el.dataset.observed = seen.join(',')
        })
        observer.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] })
      })
      await tapDate('17 February')
      const scroll = sheet.locator('.sheet-content')
      await page.waitForFunction(
        (el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1,
        await scroll.elementHandle(),
      )
      assert.equal(await dates.getAttribute('data-observed'), '17 February')
      assert.ok(Math.abs((await dates.boundingBox()).y - (await scroll.boundingBox()).y) < 1)
      await tapDate('15 February')
      await page.waitForFunction((el) => el.scrollTop < 1, await scroll.elementHandle())
      assert.equal(await dates.getAttribute('data-observed'), '17 February,15 February')
    }
    assert.match(await haldi.innerText(), /10:30\s*AM\s*onwards/i)
    // Guests should still be able to tell the two Baraats apart at a glance.
    assert.match(await row('Mahima Ki Baraat').innerText(), /Mahima[\s\S]*9:00\s*AM\s*onwards/i)
    assert.match(await row('Jay Ki Baraat').innerText(), /Jay[\s\S]*2:30\s*PM\s*onwards/i)
    await openDetails('Fiesta de Haldi')
    const [calendar] = await Promise.all([
      page.waitForEvent('download'),
      press(button(details, 'Calendar')),
    ])
    assert.equal(calendar.suggestedFilename(), 'haldi.ics')

    await press(button(details, 'Remind me'))
    await button(details, 'Reminder on').waitFor()
    await closeDetails(details)
    await action('My reminders')
    await verifyList('Fiesta de Haldi', 1)
    await action('My reminders')
    await row('Checkout & Departures').waitFor()
    await openDetails('Fiesta de Haldi')
    await press(button(details, 'Reminder on'))
    await press(button(details, 'Santorini Gardens'))
    await page.locator('.detail h2').filter({ hasText: 'Santorini Garden' }).waitFor()
    await capture('place')
    const detail = await page.locator('.detail').boundingBox()
    assert.ok(detail.y + detail.height < (await nav.boundingBox()).y, 'Venue clears the tabs')
    assert.equal(await nav.locator('[aria-current="page"]').textContent(), 'Explore')
    await press(button(page, 'Close place'))
    await verifyList('Fiesta de Haldi', 12)
    const mahima = await openDetails('Mahima Ki Baraat')
    await button(mahima, 'Remind me').waitFor()
    await button(mahima, 'Calendar').waitFor()
    await closeDetails(mahima)
    await show('Jay Ki Baraat', 'events-16')
    const jay = await openDetails('Jay Ki Baraat')
    await button(jay, 'Remind me').waitFor()
    await button(jay, 'Calendar').waitFor()
    await closeDetails(jay)
    const gettingReady = await openDetails('Leisure & Getting Ready')
    assert.equal(await gettingReady.locator('img').count(), 0)
    await closeDetails(gettingReady)
    await show('Checkout & Departures', 'events-17')
    const checkoutCover = row('Checkout & Departures').locator('.event-cover[src]')
    await checkoutCover.evaluate((img) => img.decode())
    assert.equal(await checkoutCover.getAttribute('src'), '/itinerary/checkout.webp')
    const checkout = await openDetails('Checkout & Departures')
    assert.equal(await checkout.locator('.sheet-cover').getAttribute('src'), '/itinerary/checkout.webp')
    await closeDetails(checkout)

    await action('Meals')
    await verifyList('Mexican Lunch', 6)
    await capture('meals')
    await show('Lunch', 'meals-16')
    const lunch = await openDetails('Lunch')
    assert.equal(await lunch.locator('.sheet-cover').count(), 0)
    assert.equal(await button(lunch, 'Remind me').count(), 0)
    assert.equal(await button(lunch, 'Calendar').count(), 0)
    assert.match(await lunch.innerText(), /grand ballroom[\s\S]*banquet[\s\S]*to be confirmed/i)
    await closeDetails(lunch)
    await show('Farewell Breakfast', 'meals-17')
    await action('Close')
    await sheet.waitFor({ state: 'hidden' })
    await press(button(nav, 'Events'))
    await action('Meals')
    await verifyList('Mexican Lunch', 6)
    await action('Events')
    await verifyList('Fiesta de Haldi', 12)
    await action('Close')
    await sheet.waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [])
    console.log(width + 'px wedding schedule, venue, reminders and layout OK')
  } finally {
    await page.close()
  }
}

try {
  for (const [width, height] of [
    [320, 568],
    [360, 682],
    [390, 844],
    [430, 932],
    [1366, 850],
  ]) {
    await check(width, height)
  }
} finally {
  await browser.close()
}
