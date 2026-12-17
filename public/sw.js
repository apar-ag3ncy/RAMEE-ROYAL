// The offline map is explicitly saved in src/offline.ts. No runtime requests,
// guest details, API results or credentials are written by this worker.
const mapCache = 'mj-property-map-v1'
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.search) return
  const page =
    request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')
  if (
    !page &&
    !/^\/(?:assets\/|flight\/|guide\/|wedding\/mj\.svg$|icon-\d+\.png$|navigation\.svg$|manifest\.webmanifest$)/.test(
      url.pathname,
    )
  )
    return
  event.respondWith(
    (async () => {
      // Hashed chunks are immutable. Online navigations and unversioned
      // artwork should still refresh when the team publishes a new build.
      const match = () => caches.match(page ? '/' : url.pathname, { cacheName: mapCache })
      if (!self.navigator.onLine || url.pathname.startsWith('/assets/')) {
        const stored = await match().catch(() => undefined)
        if (stored) return stored
      }
      try {
        return await fetch(request)
      } catch (error) {
        // Match the anonymous download key. A module fetch may have a
        // different Origin header from a same-site download of that module.
        const stored = await match()
        if (stored) return stored
        throw error
      }
    })(),
  )
})

// The open guide schedules alerts.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const guide = windows.find((client) => new URL(client.url).pathname === '/')
      if (guide) {
        guide.postMessage({ type: 'open-events' })
        await guide.focus()
      } else {
        await self.clients.openWindow('/#events')
      }
    })(),
  )
})
