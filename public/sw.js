// Service worker Twozap : affiche les notifications reçues et ouvre la bonne page au toucher.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corps: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titre || 'Twozap', {
    body: d.corps || '',
    icon: '/icones/icone-192.png',
    badge: '/icones/badge-96.png',
    tag: d.id || undefined,
    data: { lien: d.lien || '/' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const lien = (e.notification.data && e.notification.data.lien) || '/';
  e.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const f of fenetres) {
      if ('focus' in f) { await f.focus(); if ('navigate' in f) return f.navigate(lien); return; }
    }
    return self.clients.openWindow(lien);
  })());
});
