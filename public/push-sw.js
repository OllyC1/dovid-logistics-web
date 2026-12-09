/* Dovid Logistics staff Web Push service worker. */
self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {}; }
  const title = typeof payload.title === "string" ? payload.title : "Dovid Logistics update";
  const body = typeof payload.body === "string" ? payload.body : "Open your workspace for the latest delivery update.";
  const url = typeof payload.url === "string" && (payload.url.startsWith("/rider") || payload.url.startsWith("/admin") || payload.url === "/staff/notifications")
    ? payload.url
    : "/staff/notifications";
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/brand/dovid-app-icon-512.png",
    badge: "/brand/dovid-app-icon-512.png",
    tag: typeof payload.tag === "string" ? payload.tag : "dovid-staff-update",
    renotify: true,
    data: { url },
    actions: [{ action: "view", title: "View delivery" }]
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = event.notification.data && typeof event.notification.data.url === "string"
    ? event.notification.data.url
    : "/staff/notifications";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clients => {
    for (const client of clients) {
      if (new URL(client.url).origin === self.location.origin) {
        client.navigate(url);
        return client.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});

