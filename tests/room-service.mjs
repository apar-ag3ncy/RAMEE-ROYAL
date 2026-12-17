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
  await tap(page, /View basket/)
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
    .locator('.rs-photo img')
    .evaluateAll((nodes) => Promise.all(nodes.map((n) => n.decode())))
  await fits(guest)
  await shot(guest, 'menu')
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
  await tap(guest, 'Menu')
  await tap(suite, 'Menu')
  await refresh(guest)
  assert.equal(await refresh(guest), 304)
  console.log(
    'Login by issued code, private room assignments, opt-in, search and conditional refresh passed.',
  )
  await tap(staff, 'Products')
  await tap(staff, 'Add product')
  await field(staff, 'Product name').fill('Fresh lime soda')
  await field(staff, 'Category').selectOption('Drinks')
  await staff.locator('input[name=price]').fill('110')
  await staff.locator('textarea[name=description]').fill('Sweet or salted')
  await tap(staff, 'Save product')
  const toggle = staff.getByRole('switch', { name: 'Available · Fresh lime soda' })
  await toggle.waitFor()
  await shot(staff, 'products')
  await refresh(guest)
  await tap(guest, 'Drinks')
  await field(guest, 'Search food, drinks and essentials').fill('lime')
  await addOne(guest, 'Fresh lime soda')
  await toggle.tap()
  await staff.locator('[aria-label="Available · Fresh lime soda"][aria-checked=false]').waitFor()
  await tap(guest, /Place order/)
  await guest.locator('.rs-alert').waitFor()
  await tap(guest, 'Unavailable · Remove')
  await tap(guest, 'Dismiss message')
  await tap(guest, 'Back to menu')
  await toggle.tap()
  await staff.locator('[aria-label="Available · Fresh lime soda"][aria-checked=true]').waitFor()
  await refresh(guest)
  await tap(guest, 'Add Fresh lime soda')
  await field(guest, 'Search food, drinks and essentials').fill('')
  await tap(guest, 'Food')
  await tap(guest, 'Add Garden tacos')
  await tap(guest, 'Increase Garden tacos')
  await tap(guest, /View basket/)
  await visible(guest, '3 items · ₹670')
  await guest.getByLabel('Deliver to').selectOption('Infinity Pool')
  assert.ok(await button(guest, /Place order/).isDisabled())
  await field(guest, 'Meeting point').fill('Lounger 4')
  await guest.locator('textarea').fill('No ice please')
  await fits(guest)
  await shot(guest, 'checkout')
  await tap(staff, 'Orders')
  await tap(guest, /Place order/)
  await visible(guest, 'Placed')
  await shot(guest, 'orders')
  await visible(staff, 'Infinity Pool · Lounger 4')
  await visible(staff, 'No ice please')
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
    'Product creation, availability changes at checkout, pricing, resort delivery and staff queue passed.',
  )
  await tap(suite, /^Orders/)
  await suite.getByText(/You haven’t ordered yet/).waitFor()
  assert.equal(await suite.locator('.rs-order').count(), 0)
  await tap(suite, 'Menu')
  await tap(suite, 'Essentials')
  await addOne(suite, 'Fresh towels')
  await fits(suite)
  await tap(suite, /Place order/)
  await visible(suite, 'Placed')
  await visible(suite, 'Suite 509')
  await refresh(staff)
  await visible(staff, 'Suite 509')
  await tap(suite, 'Cancel order')
  await tap(suite, 'Confirm cancellation')
  await visible(suite, 'Cancelled')
  await tap(guest, 'Menu')
  await addOne(guest, 'Garden tacos')
  await tap(guest, /Place order/)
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
  assert.equal(await guest.getByLabel('Deliver to').inputValue(), 'Santorini Garden')
  assert.equal(await button(guest, /Place order/).isEnabled(), false)
  await tap(guest, 'Close room service')
  await tap(guest, 'Close place')
  await visible(guest, 'Mexican Lunch')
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
