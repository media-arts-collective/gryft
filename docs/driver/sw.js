/* Shows an alert when a request comes in, also with the phone locked. The alert itself carries
   nothing about the rider. Pressing it opens the driver page. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => e.waitUntil(self.registration.showNotification('Ride', { icon: 'icon-192.png', tag: 'ride', renotify: true, vibrate: [200, 100, 200] })));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(all => all.length ? all[0].focus() : self.clients.openWindow('./')));
});
