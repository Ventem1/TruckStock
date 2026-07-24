// Compatibility recovery for browsers controlled by the retired truckstock-v1 service worker.
;(async () => {
  if ('serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations()
    await Promise.all(registrations.map(registration => registration.unregister()))
  }
  if ('caches' in window) {
    const keys = await caches.keys()
    await Promise.all(keys.map(key => caches.delete(key)))
  }
  window.location.replace(`/?cache-recovered=${Date.now()}`)
})()
