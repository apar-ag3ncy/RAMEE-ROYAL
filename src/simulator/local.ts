export function isLocalWalk() {
  return (
    import.meta.env.DEV &&
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
    new URLSearchParams(location.search).get('walk') === 'udaipur'
  )
}
