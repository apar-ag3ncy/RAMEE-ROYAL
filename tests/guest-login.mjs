// Only for the disposable localhost test database. Keys identify fixtures, never credentials.
const accounts = {
  204: ['+919000000204', 'blue lake garden 7'],
  307: ['+919000000307', 'white hills sunset 9'],
  509: ['+919000000509', 'open yellow door 5'],
  shared: ['+919000003307', 'separate guest password 3'],
}

export function loginData(key) {
  if (typeof key === 'object') return { action: 'login', ...key }
  if (!Object.hasOwn(accounts, key)) return { action: 'login', unified: true, code: key }
  const [mobile, password] = accounts[key]
  return { action: 'login', mobile, password }
}

export async function fillLogin(page, key) {
  const { code, mobile, password } = loginData(key)
  const form = page.locator('.rs-login')
  await form.waitFor()
  const staff = form.getByLabel('Staff code', { exact: true })
  if (code) {
    if (!(await staff.count())) await form.getByText('Use staff code').click()
    await staff.fill(code)
  } else {
    if (await staff.count()) await form.getByText('Use mobile number').click()
    await form.getByLabel('Mobile number', { exact: true }).fill(mobile.replace(/^\+91/, ''))
    await form.getByLabel('Password', { exact: true }).fill(password)
  }
}
