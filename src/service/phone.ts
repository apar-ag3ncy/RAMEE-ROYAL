// Scrub a setup link immediately. Preserve only the pending invitation for
// a short time in this tab so a reload before sign-in doesn't lose it.
const key = 'royal.pendingStaffSetup'
const lifetime = 10 * 60 * 1000
const valid = /^\d{13}\.[\w-]{22}\.[\w-]{43}$/
let pending: { token: string; until: number } | undefined

export function clearStaffSetup() {
  pending = undefined
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Storage may be unavailable in an embedded browser.
  }
}

export function captureStaffLink() {
  if (location.hash === '#admin') return
  clearStaffSetup()
  if (!location.hash.startsWith('#admin/')) return
  const value = location.hash.slice('#admin/'.length)
  history.replaceState(history.state, '', location.pathname + location.search + '#admin')
  if (!valid.test(value)) return
  pending = { token: value, until: Date.now() + lifetime }
  try {
    sessionStorage.setItem(key, JSON.stringify(pending))
  } catch {
    // The in-memory copy still works until the page reloads.
  }
}

export function staffSetup() {
  if (location.hash !== '#admin') return
  if (!pending) {
    try {
      pending = JSON.parse(sessionStorage.getItem(key) || 'null')
    } catch {
      clearStaffSetup()
    }
  }
  if (!pending) return
  if (valid.test(pending.token) && pending.until > Date.now()) return pending.token
  clearStaffSetup()
}
