/* Baena Barber — service worker para los avisos de citas en el celular del administrador */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let datos = {};
  try {
    datos = event.data ? event.data.json() : {};
  } catch {
    datos = { title: "Baena Barber", body: event.data ? event.data.text() : "" };
  }
  const titulo = datos.title || "💈 Baena Barber";
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: datos.body || "Tienes una cita próxima.",
      icon: "/logo-baena-barber.png",
      badge: "/logo-baena-barber.png",
      tag: datos.tag || "cita",
      renotify: true,
      requireInteraction: true,
      vibrate: [300, 120, 300, 120, 500],
      data: { url: datos.url || "/admin" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/admin";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) {
        if (v.url.includes("/admin") && "focus" in v) return v.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
