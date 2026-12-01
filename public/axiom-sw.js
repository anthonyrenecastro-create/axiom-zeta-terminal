/* No offline trading cache: financial and account responses must remain fresh. */
self.addEventListener('push', event => {
  let message = {}
  try { message = event.data ? event.data.json() : {} } catch {}
  event.waitUntil(self.registration.showNotification(
    typeof message.title === 'string' ? message.title.slice(0,120) : 'Axiom Zeta alert',
    { body: typeof message.body === 'string' ? message.body.slice(0,300) : 'Open the app to inspect the evidence.', tag: typeof message.tag === 'string' ? message.tag : undefined, icon: '/axiom-icon.svg', data: { path: '/alerts' } },
  ))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        await client.navigate('/alerts')
        return client.focus()
      }
    }
    return self.clients.openWindow('/alerts')
  })())
})
