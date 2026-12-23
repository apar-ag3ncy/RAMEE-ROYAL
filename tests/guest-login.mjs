// Only for the disposable localhost test database. Keys identify fixtures, never credentials.
const accounts = {
  204: ['204', '+919000000204'],
  307: ['307', '+919000000307'],
  509: ['509', '+919000000509'],
  shared: ['307', '+919000003307'],
}

export function loginData(key) {
  if (typeof key === 'object') return { action: 'login', ...key }
  if (!Object.hasOwn(accounts, key)) return { action: 'login', unified: true, code: key }
  const [room, mobile] = accounts[key]
  return { action: 'login', room, mobile }
}

export async function fillLogin(page, key) {
  const { code, room, mobile } = loginData(key)
  const form = page.locator('.rs-login')
  await form.waitFor()
  const staff = form.getByLabel('Staff code', { exact: true })
  if (code) {
    if (!(await staff.count())) await form.getByText('Use staff code').click()
    await staff.fill(code)
  } else {
    if (await staff.count()) await form.getByRole('button', { name: 'Guest sign-in', exact: true }).click()
    await form.getByLabel('Room number', { exact: true }).fill(room)
    await form.getByLabel('Mobile number', { exact: true }).fill(mobile.replace(/^\+91/, ''))
  }
}
