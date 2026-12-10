// Lembretes do Plano do dia (9h e 15h, fila do Carlos, combinadas que voltam). Só mostra o aviso e abre a página ao tocar.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { corpo: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Plano do dia', {
    body: d.corpo || 'Veja o que falta de hoje.', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || 'kf-lembrete', renotify: true, data: { url: d.url || './' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if (c.url.startsWith(self.registration.scope)) { c.focus(); return; }
    return self.clients.openWindow(url);
  }));
});
