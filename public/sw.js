// The open guide schedules alerts. Only notification display and taps run here.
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
