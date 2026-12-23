// Run after npm run build. Both browser contexts use a disposable local database.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from 'vite'
import { chromium, webkit } from 'playwright'
import { fillLogin } from './guest-login.mjs'
import { guestWorkbook } from '../src/service/guestWorkbook.ts'
import { unzipSync, strFromU8 } from 'fflate'
import { readFileSync } from 'node:fs'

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
      const guests = Array.from({ length: 300 }, (_, index) => ({
        name: 'Guest ' + width + ' ' + index,
        mobile: '9' + width + String(index).padStart(6, '0'),
        room: index === 0 ? '' : String(201 + (index % 10)),
      }))
      const phone = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width, height: width === 320 ? 568 : 844 } })
      const staff = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
      for (const page of [phone, staff]) {
        page.on('pageerror', e => errors.push(e.message))
        page.setDefaultTimeout(10000)
      }
      await staff.goto(url + '#admin')
      await fillLogin(staff, 'ROYAL-HOSPITALITY')
      await button(staff, 'Sign in').tap()
      await button(staff, /^Guests/).tap()
      const panel = staff.locator('.guest-excel')
      await panel.locator('summary').tap()
      const file = panel.locator('input[type=file]')
      async function sheet(entries) {
        const blob = guestWorkbook(entries)
        await file.setInputFiles({ name: 'guests.xlsx', mimeType: blob.type, buffer: Buffer.from(await blob.arrayBuffer()) })
      }
      const submit = button(panel, 'Confirm import')
      const download = async label => {
        const [result] = await Promise.all([staff.waitForEvent('download'), button(panel, label).tap()])
        return strFromU8(unzipSync(readFileSync(await result.path()))['xl/worksheets/sheet1.xml'])
      }
      const template = await download('Download template')
      assert.match(template, /Phone Number/)
      assert.match(template, /Room Number/)
      assert.doesNotMatch(template, /Guest 3/)
      await sheet([guests[0], guests[0]])
      await panel.getByRole('alert').waitFor()
      assert.ok(await submit.isDisabled())
      await sheet(guests)
      await panel.getByText(/300 new/).waitFor()
      assert.equal(await panel.locator('li').count(), 300)
      await shot(staff, 'excel-' + width)
      assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
      await submit.tap()
      await panel.getByText(/Guest list saved/).waitFor({ timeout: 25000 })
      const exported = await download('Export guest list')
      assert.ok(exported.includes(guests[299].name) && exported.includes('+91' + guests[299].mobile))
      await sheet(guests)
      await panel.getByText(/All guests already match/).waitFor()
      assert.ok(await submit.isDisabled())
      await button(panel, 'Cancel').tap()
      await panel.locator('summary').tap()
      await staff.getByLabel('Find a guest or room').fill(guests[299].mobile)
      const record = staff.locator('.desk-guest').filter({ hasText: guests[299].name })
      await record.waitFor()
      assert.match(await record.innerText(), /Room 210/)
      await phone.goto(url + '#stay')
      await button(phone, 'Sign in').waitFor()
      await shot(phone, 'login-' + width)
      await fillLogin(phone, { room: '209', mobile: guests[299].mobile })
      await button(phone, 'Sign in').tap()
      await phone.getByText(/Check your room number/).waitFor()
      await fillLogin(phone, guests[299])
      await button(phone, 'Sign in').tap()
      const room = phone.locator('.stay-room').filter({ hasText: 'Room 210' })
      await room.waitFor()
      await phone.reload()
      await room.waitFor()
      const state = await (await phone.request.get(url + 'api/service')).json()
      assert.equal(state.roomOnly, true)
      assert.equal(state.guest.room, '210')
      assert.deepEqual(state.directory, [])
      assert.ok(!JSON.stringify(state).includes(guests[299].mobile))
      console.log(engine.name(), '300 guests, preview, validation, export, search and sign-in passed')
    } finally {
      await browser.close()
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await server.close()
  rmSync(dir, { recursive: true, force: true })
}
