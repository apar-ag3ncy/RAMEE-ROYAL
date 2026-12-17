// Run after npm run build. Vite serves the production assets alongside the
// loopback handler, using an isolated, disposable SQLite file per test run.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { preview } from 'vite'
import { chromium, webkit } from 'playwright'

const dir = mkdtempSync(join(tmpdir(), 'rr-orders-'))
process.env.ROOM_SERVICE_TEST_DB = join(dir, 'test.db')
const server = await preview({ preview: { host: '127.0.0.1', port: 4491 }, logLevel: 'error' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
const safari = await webkit.launch({ executablePath: process.env.WEBKIT })
const errors = []
const shot = async (page, name) => {
  if (process.env.SHOTS)
    await page.screenshot({ path: join(process.env.SHOTS, name + '.png'), animations: 'disabled' })
}
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' })
const tap = (page, name) => button(page, name).tap()
const field = (page, name) => page.getByLabel(name, { exact: true })
const visible = (page, text) => page.getByText(text, { exact: true }).first().waitFor()
const refresh = async (page) => {
  const done = page.waitForResponse(
    (r) => r.request().method() === 'GET' && r.url().endsWith('/api/service'),
  )
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  return (await done).status()
}
async function screen(engine, width, height, hash = '#service') {
  const page = await engine.newPage({
    viewport: { width, height },
    timezoneId: 'Asia/Kolkata',
    isMobile: true,
    hasTouch: true,
  })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(base + hash)
  return page
}
async function fits(page) {
  const overflow = await page
    .locator(
      '.rs,.rs-scroll,.rs-login,.rs-shop,.rs-head,.rs-checkout,.rs-tabs,.rs-quantity,.desk-scroll,.desk-tabs',
    )
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => n.scrollWidth > n.clientWidth + 1)
        .map((n) => [n.className, n.scrollWidth, n.clientWidth]),
    )
  assert.deepEqual(overflow, [])
}
async function login(page, code) {
  await field(page, 'Access code').fill(code)
  await tap(page, 'Sign in')
}
async function addOne(page, name) {
  await tap(page, 'Add ' + name)
  await tap(page, /View cart/)
}
async function confirmRoom(page) {
  await tap(page, /Select Address/)
  assert.equal(await page.getByLabel('Deliver to').inputValue(), 'room')
  await tap(page, 'Confirm address')
}
async function freeScreen(page) {
  assert.doesNotMatch(await page.locator('.rs-shop').innerText(), /₹\s*[1-9]/)
  await fits(page)
}
async function placeFreeOrder(page) {
  await freeScreen(page)
  const reply = page.waitForResponse(
    (r) =>
      r.request().method() === 'POST' &&
      r.url().endsWith('/api/service') &&
      r.request().postDataJSON().action === 'order',
  )
  await tap(page, /Place order/)
  const response = await reply
  assert.equal(response.status(), 200)
  const payload = response.request().postDataJSON()
  const result = await response.json()
  const order = result.orders.find((o) => o.id === result.orderId)
  assert.ok(order)
  assert.equal(order.total, 0)
  assert.ok(result.products.every((p) => p.price === 0))
  assert.ok(payload.items.every((item) => item.price === 0))
  assert.deepEqual(order.items, payload.items)
  assert.equal(order.scheduledFor, payload.scheduledFor)
  assert.equal(order.priority, !!payload.priority)
  await visible(page, 'Placed')
  return order
}

async function weddingShop(page) {
  const captions = {
    Kurkure: 'For your midnight cravings.',
    'Dairy Milk': 'Kuch meetha ho jaaye!',
    Bhujia: 'A little taste of Rajasthan.',
    'Aam Panna': 'Sip, sip, baraat!',
    'Good Day': 'Good day, better wedding.',
    Coffee: 'Because the baraat is at 9 AM!',
    'Tic Tac': 'For those close-up conversations.',
    'Wet Wipes': 'Haldi happens.',
    'Lip Balm': 'Udaipur winters are no joke.',
    'Band-Aid': 'For when your juttis betray you.',
    ORS: 'Thank us later.',
  }
  for (const [name, caption] of Object.entries(captions)) {
    const card = page.locator('.rs-item').filter({ has: button(page, 'View ' + name) })
    assert.equal(await card.locator('.shop-sticker').innerText(), caption)
    assert.equal(await card.locator('.shop-free').innerText(), 'FREE')
    assert.ok(await card.locator('img').evaluate((img) => img.complete && img.naturalWidth > 0))
    assert.ok(await button(card, 'Add ' + name).isEnabled())
  }
  await tap(page, 'View Kurkure')
  const detail = page.getByRole('dialog', { name: 'Kurkure', exact: true })
  await visible(detail, captions.Kurkure)
  await shot(page, 'item')
  await tap(detail, 'Add to cart')
  await tap(page, 'Add Dairy Milk')
  await tap(page, 'Add Bhujia')
  await tap(page, /View cart/)
  await visible(page, '3 items')
  await freeScreen(page)
  await shot(page, 'snack-cart')
  await tap(page, /Yay!/)
  await visible(page, 'Total · ₹0')
  for (const item of ['Kurkure', 'Dairy Milk', 'Bhujia']) await tap(page, 'Decrease ' + item)
  await visible(page, 'Your cart is empty')
  await tap(page, 'Add More Items')
  await tap(page, 'Essentials')
  const crocin = page.locator('.rs-item').filter({ has: button(page, 'View Crocin') })
  const caption = 'Takes care of them all, paracetamol.'
  await visible(crocin, caption)
  assert.equal(await button(page, 'Add Crocin').count(), 0)
  await tap(crocin, 'View Crocin')
  const medicine = page.getByRole('dialog', { name: 'Crocin', exact: true })
  await visible(medicine, caption)
  await medicine.getByRole('link', { name: 'Call hospitality' }).waitFor()
  assert.equal(await button(medicine, 'Add to cart').count(), 0)
  await shot(page, 'crocin')
  await tap(medicine, 'Close')
  await button(page, 'Add ORS').scrollIntoViewIfNeeded()
  await shot(page, 'essentials')
  await tap(page, 'Search')
  await field(page, 'Search food, drinks and essentials').fill('paracetamol')
  await visible(page, 'Crocin')
  assert.equal(await page.locator('.rs-add').count(), 0)
  const help = page.getByRole('link', { name: 'Call hospitality' })
  assert.match(await help.getAttribute('href'), /^tel:\+91\d+/)
  await shot(page, 'hospitality')
  await tap(page, 'Close search')
  await tap(page, 'Pharmacy')
  const desk = page.getByRole('dialog', { name: 'Hospitality desk', exact: true })
  await visible(desk, caption)
  await desk.getByRole('link', { name: 'Call hospitality' }).waitFor()
  assert.equal(await desk.locator('.rs-add').count(), 0)
  await tap(desk, 'Close')
  await tap(page, 'All Items')
  console.log(
    'All twelve stickers, product details, free three-item cart and desk-only Crocin contact passed.',
  )
}

async function favourites(page) {
  await tap(page, 'Save Garden tacos')
  await button(page, 'Unsave Garden tacos').waitFor()
  await page.reload()
  await tap(page, 'Favourites')
  await button(page, 'Unsave Garden tacos').waitFor()
  assert.equal(await button(page, 'Add Masala chai').count(), 0)
  await freeScreen(page)
  await shot(page, 'favourites')
  await tap(page, 'Unsave Garden tacos')
  await button(page, 'Add Garden tacos').waitFor({ state: 'hidden' })
  await tap(page, 'Back to menu')
  await page.reload()
  await button(page, 'Save Garden tacos').waitFor()
}

async function staffLinks() {
  const page = await screen(browser, 390, 844)
  const go = (hash) =>
    page.evaluate((next) => {
      location.hash = next
    }, hash)
  await tap(page, 'Try as guest')
  await visible(page, 'Room 204')
  await go('#admin')
  await visible(page, 'Staff sign in')
  assert.equal(await page.locator('.rs-shop').count(), 0)
  for (const code of ['incorrect', 'ROYAL-204']) {
    const reply = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/api/service'),
    )
    await login(page, code)
    assert.equal((await reply).status(), 401)
    await page.locator('.rs-alert').waitFor()
    await tap(page, 'Dismiss message')
  }
  await go('#service')
  await visible(page, 'Room 204')
  await go('#admin')
  await visible(page, 'Staff sign in')

  // This synthetic fragment is deliberately unsigned. Test capture in an already
  // open sheet and the tab's recovery window without a real invitation.
  const now = Date.now()
  await page.clock.setFixedTime(now)
  const hint = page.locator('.rs-login').getByText(/90 days/)
  await go(`#admin/${now + 86400000}.${'a'.repeat(22)}.${'b'.repeat(43)}`)
  await hint.waitFor()
  assert.equal(new URL(page.url()).hash, '#admin')
  await page.clock.setFixedTime(now + 9 * 60000)
  await page.reload()
  await hint.waitFor()
  await page.clock.setFixedTime(now + 11 * 60000)
  await page.reload()
  await visible(page, 'Staff sign in')
  assert.equal(await hint.count(), 0)
  await login(page, 'ROYAL-DESK')
  await button(page, 'Guests').waitFor()
  await page.context().close()
  console.log('Same-tab staff sign-in, guest session recovery and private link expiry passed.')
}

async function run() {
  await staffLinks()
  const guest = await screen(browser, 390, 844)
  const staff = await screen(browser, 390, 844, '#admin')
  const suite = await screen(safari, 320, 640)
  await button(guest, 'Try as guest').waitFor()
  await guest.evaluate(() => document.fonts.ready)
  await shot(guest, 'login')
  await login(guest, '204')
  await guest.locator('.rs-alert').waitFor()
  await tap(guest, 'Try as guest')
  await tap(staff, 'Try as staff')
  await visible(guest, 'Room 204')
  await guest
    .locator('.rs-shop img')
    .evaluateAll((nodes) => Promise.all(nodes.map((n) => n.decode())))
  await freeScreen(guest)
  await shot(guest, 'menu')
  await weddingShop(guest)
  await favourites(guest)
  await tap(staff, 'Guests')
  await button(staff, /Anaya Mehta/).waitFor()
  await shot(staff, 'assignments')
  await tap(staff, 'Add guest')
  await field(staff, 'Guest name').fill('Test Guest')
  await field(staff, 'Room or suite').fill('Suite 509')
  await tap(staff, 'Save guest')
  const code = await staff.locator('.desk-issued code').textContent()
  await tap(staff, 'Done')
  await login(suite, code)
  await visible(suite, 'Suite 509')
  await fits(suite)
  await tap(suite, 'Directory')
  await visible(suite, 'Kabir Rao')
  assert.equal(await suite.getByText('Anaya Mehta').count(), 0)
  await tap(guest, 'Directory')
  await guest.getByRole('switch').tap()
  await guest.locator('[role=switch]:checked').waitFor()
  await refresh(suite)
  await field(suite, 'Search by name or room').fill('204')
  await visible(suite, 'Anaya Mehta')
  await fits(suite)
  await shot(guest, 'directory')
  await tap(guest, 'Back to menu')
  await tap(suite, 'Back to menu')
  await refresh(guest)
  assert.equal(await refresh(guest), 304)
  console.log(
    'Login by issued code, private room assignments, opt-in, search and conditional refresh passed.',
  )
  await tap(staff, 'Products')
  await tap(staff, 'Add product')
  await field(staff, 'Product name').fill('Fresh lime soda')
  await field(staff, 'Category').selectOption('Drinks')
  assert.equal(await staff.locator('input[name=price]').count(), 0)
  await staff.locator('textarea[name=description]').fill('Sweet or salted')
  await tap(staff, 'Save product')
  const toggle = staff.getByRole('switch', { name: 'Available · Fresh lime soda' })
  await toggle.waitFor()
  await shot(staff, 'products')
  await refresh(guest)
  await tap(guest, 'Drinks')
  await tap(guest, 'Search')
  await field(guest, 'Search food, drinks and essentials').fill('lime')
  assert.equal(await button(guest, 'Add Masala chai').count(), 0)
  await addOne(guest, 'Fresh lime soda')
  await confirmRoom(guest)
  await toggle.tap()
  await staff.locator('[aria-label="Available · Fresh lime soda"][aria-checked=false]').waitFor()
  await tap(guest, /Place order/)
  await guest.locator('.rs-alert').waitFor()
  await tap(guest, 'Unavailable · Remove')
  await tap(guest, 'Dismiss message')
  await toggle.tap()
  await staff.locator('[aria-label="Available · Fresh lime soda"][aria-checked=true]').waitFor()
  await guest.reload()
  await tap(guest, 'Search')
  await field(guest, 'Search food, drinks and essentials').fill('lime')
  await tap(guest, 'Close search')
  await button(guest, 'Add Masala chai').waitFor()
  await tap(guest, 'Add Fresh lime soda')
  await tap(guest, /View cart/)
  await tap(guest, 'Add More Items')
  await tap(guest, 'Food')
  await tap(guest, 'Add Garden tacos')
  await tap(guest, 'Increase Garden tacos')
  await tap(guest, /View cart/)
  await tap(guest, 'Decrease Garden tacos')
  await visible(guest, '2 items')
  await tap(guest, 'Increase Garden tacos')
  await visible(guest, '3 items')
  await freeScreen(guest)
  await shot(guest, 'cart')
  await tap(guest, 'Schedule')
  assert.ok(await guest.getByRole('radio', { name: 'As soon as possible' }).isChecked())
  await guest.getByRole('radio').nth(2).check()
  await shot(guest, 'schedule')
  await tap(guest, 'Confirm time')
  await tap(guest, 'Add priority')
  await tap(guest, /Select Address/)
  await guest.getByLabel('Deliver to').selectOption('Infinity Pool')
  assert.ok(await button(guest, 'Confirm address').isDisabled())
  await field(guest, 'Meeting point').fill('Lounger 4')
  await shot(guest, 'address')
  await tap(guest, 'Confirm address')
  await guest.locator('textarea').fill('No ice please')
  await fits(guest)
  await shot(guest, 'checkout')
  await tap(staff, 'Orders')
  const order = await placeFreeOrder(guest)
  assert.equal(order.priority, true)
  assert.ok(
    order.scheduledFor > order.createdAt && order.scheduledFor <= order.createdAt + 86_400_000,
  )
  assert.equal(order.destination, 'Infinity Pool · Lounger 4')
  assert.deepEqual(Object.fromEntries(order.items.map((item) => [item.name, item.quantity])), {
    'Fresh lime soda': 1,
    'Garden tacos': 2,
  })
  await shot(guest, 'orders')
  await visible(staff, 'Infinity Pool · Lounger 4')
  await visible(staff, 'No ice please')
  await visible(staff, 'Priority requested')
  const ticket = staff.getByRole('article', {
    name: 'Order #' + order.id.slice(0, 6).toUpperCase(),
  })
  assert.equal(
    await ticket.locator('time').getAttribute('datetime'),
    new Date(order.scheduledFor).toISOString(),
  )
  await visible(ticket, 'Complimentary')
  assert.doesNotMatch(await ticket.innerText(), /₹\s*[1-9]/)
  await fits(staff)
  await shot(staff, 'queue')
  await tap(staff, 'Start preparing')
  await tap(staff, 'Send for delivery')
  await visible(staff, 'On the way')
  await refresh(guest)
  await visible(guest, 'On the way')
  await tap(staff, 'Mark delivered')
  await button(staff, 'Mark delivered').waitFor({ state: 'hidden' })
  await refresh(guest)
  await visible(guest, 'Delivered')
  console.log(
    'Favourites, search, availability, free cart, priority, scheduling, resort delivery and staff queue passed.',
  )
  await tap(suite, /^Orders/)
  await suite.getByText(/You haven’t ordered yet/).waitFor()
  assert.equal(await suite.locator('.rs-order').count(), 0)
  await tap(suite, 'Back to menu')
  await tap(suite, 'Essentials')
  await addOne(suite, 'Fresh towels')
  await fits(suite)
  await confirmRoom(suite)
  const towels = await placeFreeOrder(suite)
  assert.equal(towels.destination, 'Suite 509')
  await visible(suite, 'Suite 509')
  await refresh(staff)
  await visible(staff, 'Suite 509')
  await tap(suite, 'Cancel order')
  await tap(suite, 'Confirm cancellation')
  await visible(suite, 'Cancelled')
  await tap(guest, 'Back to menu')
  await tap(guest, 'Buy Again')
  await button(guest, 'Add Garden tacos').waitFor()
  assert.equal(await button(guest, 'Add Fresh towels').count(), 0)
  await shot(guest, 'buy-again')
  await tap(guest, 'Food')
  assert.equal(await button(guest, 'Add Dosa breakfast').count(), 0)
  assert.equal(await button(guest, 'Add Fresh lime soda').count(), 0)
  await button(guest, 'Add Garden tacos').waitFor()
  await addOne(guest, 'Garden tacos')
  await confirmRoom(guest)
  const repeat = await placeFreeOrder(guest)
  assert.equal(repeat.scheduledFor, undefined)
  assert.equal(repeat.priority, false)
  assert.equal(repeat.destination, 'Room 204')
  assert.equal(repeat.note, '')
  await visible(guest, 'Room 204')
  await refresh(staff)
  await visible(staff, 'Room 204')
  await tap(staff, 'Guests')
  await tap(staff, /Test Guest/)
  await tap(staff, 'Revoke access')
  await tap(staff, 'Yes, revoke')
  await visible(staff, 'Revoked')
  await refresh(suite)
  await field(suite, 'Access code').waitFor()
  await tap(staff, 'Sign out')
  await field(staff, 'Access code').waitFor()
  await guest.reload()
  await visible(guest, 'Room 204')
  const resources = await guest.evaluate(() =>
    performance.getEntriesByType('resource').map((e) => e.name),
  )
  assert.ok(
    !resources.some((u) => /Admin-.*js|world\.worker|webgpu-|webgl-/.test(u)),
    'Room service should not load staff code or the renderer',
  )
  await tap(guest, 'Sign out')
  await field(guest, 'Access code').waitFor()
  await tap(guest, 'Close room service')
  await guest.locator('.model.loaded').waitFor({ timeout: 45000 })
  await shot(guest, 'map')
  await tap(guest, 'Room service')
  await field(guest, 'Access code').waitFor()
  await tap(guest, 'Close room service')
  await tap(guest, 'Meals')
  await tap(guest, 'Order room service')
  await field(guest, 'Access code').waitFor()
  await tap(guest, 'Close room service')
  await visible(guest, 'Mexican Lunch')
  await tap(guest, /Santorini Gardens/)
  await button(guest, 'Order here').waitFor()
  await shot(guest, 'venue')
  await tap(guest, 'Order here')
  await tap(guest, 'Try as guest')
  await addOne(guest, 'Masala chai')
  await tap(guest, /Select Address/)
  assert.equal(await guest.getByLabel('Deliver to').inputValue(), 'Santorini Garden')
  assert.ok(await button(guest, 'Confirm address').isDisabled())
  await guest.keyboard.press('Escape')
  await tap(guest, 'Back to menu')
  await tap(guest, 'Close room service')
  await tap(guest, 'Close place')
  await visible(guest, 'Mexican Lunch')
  // Check an entire wedding order from a new guest session on narrow WebKit.
  const phone = await screen(safari, 320, 640)
  await login(phone, 'ROYAL-307')
  const names = [
    'Kurkure',
    'Dairy Milk',
    'Bhujia',
    'Aam Panna',
    'Good Day',
    'Coffee',
    'Tic Tac',
    'Wet Wipes',
    'Lip Balm',
    'Band-Aid',
    'ORS',
  ]
  for (const name of names) await tap(phone, 'Add ' + name)
  await tap(phone, /View cart/)
  await visible(phone, '11 items')
  await confirmRoom(phone)
  const full = await placeFreeOrder(phone)
  assert.deepEqual(
    full.items.map((i) => i.name),
    names,
  )
  assert.equal(full.destination, 'Suite 307')
  await tap(staff, 'Try as staff')
  const receipt = staff.getByRole('article', {
    name: 'Order #' + full.id.slice(0, 6).toUpperCase(),
  })
  await visible(receipt, 'Suite 307')
  assert.deepEqual(
    await receipt.locator('li span:first-child').allTextContents(),
    names.map((n) => '1 × ' + n),
  )
  await visible(receipt, 'Complimentary')
  await shot(staff, 'wedding-queue')
  await tap(phone, 'Back to menu')
  await tap(phone, 'Buy Again')
  await tap(phone, 'Drinks')
  await button(phone, 'Add Coffee').waitFor()
  assert.equal(await phone.locator('.rs-item').count(), 2)
  await shot(phone, 'buy-again-drinks')
  console.log(
    'All eleven orderable products reached the staff queue together for ₹0 from 320px WebKit.',
  )
  assert.deepEqual(errors, [])
  console.log(
    'Isolated guest history, room and suite delivery, cancellation, revocation, logout, map and meal shortcuts passed.',
  )
}

try {
  await run()
} catch (error) {
  for (const [i, ctx] of [...browser.contexts(), ...safari.contexts()].entries()) {
    const page = ctx.pages()[0]
    if (page) await shot(page, 'failure-' + i)
  }
  console.error(errors)
  throw error
} finally {
  await Promise.all([browser.close(), safari.close()])
  await server.close()
  rmSync(dir, { recursive: true, force: true })
}
