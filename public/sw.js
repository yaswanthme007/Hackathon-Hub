// Notifications only. Pages are never cached, so dates on screen are never stale.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* still show something: browsers require it */ }
  e.waitUntil(self.registration.showNotification(d.title || 'HackathonHub', {
    body: d.body || 'Open the app to see what changed.', tag: d.tag, icon: '/icon-192.png', badge: '/badge-96.png', data: { url: d.url || '/today' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/today', self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const tab = open.find((c) => new URL(c.url).origin === url.origin);
    if (!tab) return self.clients.openWindow(url.href);
    await tab.focus();
    return tab.navigate(url.href).catch(() => self.clients.openWindow(url.href));
  })());
});
