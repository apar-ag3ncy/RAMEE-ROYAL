// Run after npm run build. Both browser contexts use a disposable local database.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from 'vite'
import { chromium, webkit } from 'playwright'
import { fillLogin } from './guest-login.mjs'

const dir = mkdtempSync(join(tmpdir(), 'rr-signup-'))
process.env.ROOM_SERVICE_TEST_DB = join(dir, 'test.db')
const server = await preview({ preview: { host: '127.0.0.1', port: 4463 }, logLevel: 'error' })
const url = server.resolvedUrls.local[0]
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' })
const shot = (page, name) => process.env.SHOTS &&
  page.screenshot({ path: join(process.env.SHOTS, name + '.png'), animations: 'disabled' })
const errors = []
try {
  for (const [engine, executablePath, width] of [[webkit, process.env.WEBKIT, 320], [chromium, process.env.CHROMIUM, 390]]) {
    const browser = await engine.launch({ executablePath })
    try {
      const mobile = '9000000' + width
      const password = 'purple garden fountain 8'
      const phone = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width, height: width === 320 ? 568 : 844 } })
      const staff = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
      for (const page of [phone, staff]) {
        page.on('pageerror', e => errors.push(e.message))
        page.setDefaultTimeout(10000)
      }
      await phone.goto(url + '#home')
      await button(phone, 'Sign in').tap()
      await phone.getByLabel('Mobile number').fill('0' + mobile)
      await button(phone, 'First time here? Sign up').tap()
      await phone.getByLabel('Full name').fill('Test ' + width)
      assert.equal(await phone.getByLabel('Mobile number').inputValue(), '0' + mobile)
      await phone.getByLabel('Password', { exact: true }).fill(password)
      await shot(phone, 'signup-' + width)
      await button(phone, 'Sign up').tap()
      const pending = phone.locator('.rs-pending strong')
      const ref = await pending.innerText()
      assert.match(ref, /^[A-F0-9]{8}$/)
      await phone.reload()
      assert.equal(await pending.innerText(), ref)
      await shot(phone, 'pending-' + width)
      await staff.goto(url + '#admin')
      await fillLogin(staff, 'ROYAL-HOSPITALITY')
      await button(staff, 'Sign in').tap()
      await button(staff, /^Guests/).tap()
      const request = staff.locator('.desk-signup').filter({ hasText: ref })
      await request.getByLabel('Room or suite').fill('205')
      assert.ok(await button(request, 'Approve sign-up').isDisabled())
      await request.getByRole('checkbox').check()
      await shot(staff, 'signup-desk')
      await button(request, 'Approve sign-up').tap()
      await request.waitFor({ state: 'detached' })
      const room = phone.locator('.stay-room').filter({ hasText: 'Room 205' })
      if (await pending.isVisible()) await button(phone, 'Check status').tap()
      await room.waitFor()
      await button(phone, 'Sign out').tap()
      await fillLogin(phone, { mobile, password })
      await button(phone, 'Sign in').tap()
      await room.waitFor()
      await phone.reload()
      await room.waitFor()
      console.log(engine.name(), 'signup, reference, approval, room, sign-out and return passed')
    } finally {
      await browser.close()
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await server.close()
  rmSync(dir, { recursive: true, force: true })
}
