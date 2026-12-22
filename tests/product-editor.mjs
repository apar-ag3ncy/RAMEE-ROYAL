// Exercise the admin and guest views against a disposable localhost database.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webkit, chromium } from 'playwright'
import { preview } from 'vite'

const dir = mkdtempSync(join(tmpdir(), 'mj-catalog-'))
process.env.ROOM_SERVICE_TEST_DB = join(dir, 'products.db')
const site = await preview({ preview: { host: '127.0.0.1', port: 4573 }, logLevel: 'error' })
const base = site.resolvedUrls.local[0]

async function check(engine, width) {
  const browser = await engine.launch({ executablePath: process.env[engine.name().toUpperCase()] })
  try {
    const options = { isMobile: true, hasTouch: true, viewport: { width, height: 760 } }
    const admin = await browser.newPage(options)
    const guest = await browser.newPage(options)
    admin.setDefaultTimeout(10000)
    guest.setDefaultTimeout(10000)
    const errors = []
    for (const page of [admin, guest]) page.on('pageerror', (e) => errors.push(e.message))
    const button = (name) => admin.getByRole('button', { name, exact: true })
    const tap = (name) => button(name).tap()
    const field = (name) => admin.getByLabel(name, { exact: true })
    const fit = async (label) => {
      assert.equal(await admin.locator('.desk-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true, label)
      if (process.env.SHOTS)
        await admin.screenshot({ path: join(process.env.SHOTS, label + '-' + width + '.png') })
    }
    const upload = async (path) => {
      await field('Product photo').setInputFiles(path)
      await admin.locator('.desk-photo-tools img[src^="data:image/jpeg"]').evaluate((img) => img.decode())
    }
    const submit = async (name) => {
      const done = admin.waitForResponse((r) =>
        r.url().includes('/api/service') && r.request().method() === 'POST',
      )
      await tap(name)
      const response = await done
      assert.equal(response.status(), 200, name)
      return (await response.json()).products
    }
    await admin.goto(base + '#admin')
    await field('Room number or access code').fill('ROYAL-MART')
    await submit('Sign in')
    await tap('Products')
    await button('Add product').waitFor()
    await fit('products')
    await tap('Add product')
    const name = 'Iced Latte ' + width
    const next = name + ' Special'
    await field('Product name').fill(name)
    await field('Category').selectOption('Drinks')
    await field('Description').fill('One glass')
    await field('Product photo').setInputFiles({
      name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('Invalid'),
    })
    await admin.locator('.desk-photo-tools [role=alert]').waitFor()
    await upload('public/service/shop/coffee.webp')
    const created = (await submit('Save product')).find((p) => p.name === name)
    assert.ok(created?.photo.startsWith('upload-'))
    const verifyGuest = async (title, id) => {
      if (guest.url() === 'about:blank') await guest.goto(base + '#mart')
      else await guest.reload()
      const image = guest.getByRole('button', { name: 'View ' + title, exact: true }).locator('img')
      await image.scrollIntoViewIfNeeded()
      await image.evaluate((el) => el.decode())
      assert.equal(await image.getAttribute('src'), '/api/service?photo=' + id)
    }
    await verifyGuest(name, created.photo)
    await tap('Edit ' + name)
    await field('Product name').fill(next)
    await field('Category').selectOption('Food')
    await upload('public/service/shop/tacos.webp')
    await fit('editor')
    const changed = (await submit('Save product')).find((p) => p.id === created.id)
    assert.equal(changed.name, next)
    assert.notEqual(changed.photo, created.photo)
    assert.equal(changed.category, 'Food')
    await verifyGuest(next, changed.photo)
    await tap('Edit ' + next)
    await tap('Remove photo')
    const cleared = (await submit('Save product')).find((p) => p.id === created.id)
    assert.equal(cleared.photo, 'none')
    await tap('Edit ' + next)
    await tap('Delete product')
    await admin.getByRole('dialog', { name: 'Delete ' + next + '?' }).waitFor()
    await fit('confirm')
    await tap('Keep product')
    await tap('Delete product')
    const final = await submit('Confirm delete')
    assert.ok(!final.some((p) => p.id === created.id))
    await guest.reload()
    await guest.locator('.rs-item').first().waitFor()
    assert.equal(await guest.getByText(next, { exact: true }).count(), 0)
    assert.deepEqual(errors, [])
    console.log(engine.name(), width, 'product editor and guest photo checks passed')
  } finally {
    await browser.close()
  }
}
try {
  await check(webkit, 320)
  await check(chromium, 390)
} finally {
  await site.close()
  rmSync(dir, { recursive: true, force: true })
}
