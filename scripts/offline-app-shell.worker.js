function startOfflineAppShell(scope, version, manifest) {
  const prefix = 'rhythm-offline-app-shell-';
  const cacheName = prefix + version;
  const origin = scope.location.origin;
  const entry = origin + '/';
  const documentUrl = origin + '/index.html';
  const assets = new Set(manifest.map(([path]) => origin + path));
  assets.delete(documentUrl);

  scope.addEventListener('install', event => {
    event.waitUntil((async () => {
      // Verify all published bytes before writing anything. An auth redirect,
      // login page or mixed deployment must fail installation.
      const responses = await Promise.all(manifest.map(async ([path, expectedDigest]) => {
        const url = origin + path;
        const response = await fetch(url, {credentials: 'omit', redirect: 'error', cache: 'no-store'});
        if (response.status !== 200) throw new Error(`Offline app shell: ${path} returned ${response.status}`);
        const bytes = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
        const actualDigest = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
        if (actualDigest !== expectedDigest) throw new Error(`Offline app shell: unexpected bytes for ${path}`);
        return [url, response];
      }));
      const cache = await caches.open(cacheName);
      for (const [url, response] of responses) await cache.put(url, response);
    })());
  });

  // Let the previous build keep serving its open tabs until they close.
  scope.addEventListener('activate', event => {
    event.waitUntil((async () => {
      const names = await caches.keys();
      await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)));
      await scope.clients.claim();
    })());
  });

  scope.addEventListener('fetch', event => {
    const {request} = event;
    if (request.method !== 'GET' || request.headers.has('Authorization') || request.headers.has('Range')) return;
    if (request.mode === 'navigate' && request.url === entry) {
      event.respondWith(fetch(request).catch(async () =>
        (await caches.match(documentUrl, {cacheName})) ?? Response.error()
      ));
    } else if ((request.destination === 'script' || request.destination === 'style') && assets.has(request.url)) {
      event.respondWith((async () =>
        (await caches.match(request.url, {cacheName})) ?? fetch(request)
      )());
    }
  });
}
