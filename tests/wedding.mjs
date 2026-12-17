import assert from 'node:assert/strict'
import { webkit } from 'playwright'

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
  const row = (hasText) => rows.filter({ hasText })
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
    assert.doesNotMatch(await sheet.innerText(), /sample schedule|14(?:th)?\s*Feb/i)
    if (count > 1) {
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
    const misaligned = await rows.evaluateAll((items) =>
      items
        .filter((item) => {
          const card = item.querySelector('.event-body').getBoundingClientRect()
          const time = item.querySelector('.event-time').getBoundingClientRect()
          const row = item.getBoundingClientRect()
          return (
            card.width < row.width - 3 ||
            time.top < card.top ||
            time.bottom > card.bottom ||
            Math.abs(time.left + time.right - card.left - card.right) > 2
          )
        })
        .map((item) => item.querySelector('h3').textContent),
    )
    assert.deepEqual(misaligned, [], 'Time should be centered in each full-width card')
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
    await capture('events')
    if (width === 360) {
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
      await action('17 February')
      const scroll = sheet.locator('.sheet-content')
      await page.waitForFunction(
        (el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1,
        await scroll.elementHandle(),
      )
      assert.equal(await dates.getAttribute('data-observed'), '17 February')
      assert.ok(Math.abs((await dates.boundingBox()).y - (await scroll.boundingBox()).y) < 1)
      await action('15 February')
      await page.waitForFunction((el) => el.scrollTop < 1, await scroll.elementHandle())
      assert.equal(await dates.getAttribute('data-observed'), '17 February,15 February')
    }
    assert.match(await row('Fiesta de Haldi').innerText(), /11:00\s*AM\s*onwards/i)
    assert.match(await row('Mahima’s Baraat').innerText(), /9:00\s*AM\s*sharp/i)
    assert.match(await row('Jay’s Baraat').innerText(), /to be confirmed/i)
    assert.equal(await button(sheet, 'Remind me').count(), 2)

    await action('Remind me')
    await action('My reminders')
    await verifyList('Fiesta de Haldi', 1)
    await action('My reminders')
    await row('Checkout & Departures').waitFor()
    await action('Reminder on')
    await press(row('Fiesta de Haldi').getByRole('button', { name: /Santorini Gardens/i }))
    await page.locator('.detail h2').filter({ hasText: 'Santorini Garden' }).waitFor()
    await capture('place')
    const detail = await page.locator('.detail').boundingBox()
    assert.ok(detail.y + detail.height < (await nav.boundingBox()).y, 'Venue clears the tabs')
    assert.equal(await nav.locator('[aria-current="page"]').textContent(), 'Explore')
    await press(button(page, 'Close place'))
    await verifyList('Fiesta de Haldi', 12)
    await show('Jay’s Baraat', 'events-16')
    await show('Checkout & Departures', 'events-17')

    await action('Meals')
    await verifyList('Mexican Lunch', 6)
    await capture('meals')
    assert.equal(await button(sheet, 'Remind me').count(), 0)
    const lunch = row('Imperial Hall')
    assert.match(await lunch.innerText(), /grand ballroom[\s\S]*banquet[\s\S]*to be confirmed/i)
    await show('Imperial Hall', 'meals-16')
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
