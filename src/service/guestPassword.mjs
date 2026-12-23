// Shared by the sign-in form, the hospitality desk and the server.
export function guestMobile(value) {
  if (typeof value !== 'string' || value.length > 32) return ''
  const digits = value.trim().replace(/[ ()-]/g, '')
  const phone = /^\d{10}$/.test(digits)
    ? '+91' + digits
    : /^91\d{10}$/.test(digits)
      ? '+' + digits
      : digits
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : ''
}

export function validGuestPassword(value) {
  if (typeof value !== 'string' || value.length > 128 || /[\p{Cc}]/u.test(value)) return false
  const words = value.split(/[^\p{L}\p{M}\p{N}]+/u).filter((part) => /\p{L}/u.test(part))
  return /\d/.test(value) && words.length >= 3
}
