// The private fragment is never part of a request URL. Remove it from
// browser history and hold it in memory only while signing in.
let invitation: string | undefined

export function captureStaffLink() {
  if (!location.hash.startsWith('#admin/')) return
  const value = location.hash.slice('#admin/'.length)
  invitation = /^\d{13}\.[\w-]{22}\.[\w-]{43}$/.test(value) ? value : undefined
  history.replaceState(history.state, '', location.pathname + location.search + '#admin')
}

export const staffSetup = () => (location.hash === '#admin' ? invitation : undefined)
export function clearStaffSetup() {
  invitation = undefined
}
