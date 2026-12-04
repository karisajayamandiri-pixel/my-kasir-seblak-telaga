// Minimal Network-Only Service Worker for PWA installability (PWABuilder compliant).
// NEVER caches transactions, orders, Firebase requests, or application data.

const OFFLINE_HTML = `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#EA580B" />
  <title>Tidak Ada Koneksi - My Kasir Telaga Warna</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #FFF7ED;
      color: #1e293b;
    }
    .card {
      max-width: 420px;
      width: 100%;
      background: #ffffff;
      border: 1px solid #fed7aa;
      border-radius: 20px;
      padding: 28px 24px;
      text-align: center;
      box-shadow: 0 12px 30px rgba(234, 88, 11, 0.1);
    }
    .badge {
      width: 56px;
      height: 56px;
      margin: 0 auto 16px;
      border-radius: 16px;
      background: #ffedd5;
      color: #EA580B;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 26px;
      font-weight: 800;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 18px;
      font-weight: 800;
      color: #0f172a;
    }
    p {
      margin: 0 0 20px;
      font-size: 14px;
      line-height: 1.55;
      color: #475569;
    }
    button {
      width: 100%;
      padding: 12px 16px;
      border: 0;
      border-radius: 12px;
      background: #EA580B;
      color: #ffffff;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    button:hover {
      background: #c2410c;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">!</div>
    <h1>Koneksi Internet Terputus</h1>
    <p>Tidak ada koneksi, hubungkan ke internet untuk memantau penjualan</p>
    <button type="button" onclick="window.location.reload()">Muat Ulang Halaman</button>
  </div>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => Promise.all(cacheNames.map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET requests or external Firebase/API traffic
  if (request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(request.url);
  if (
    requestUrl.origin !== self.location.origin ||
    requestUrl.pathname.startsWith('/@') ||
    requestUrl.pathname.startsWith('/__')
  ) {
    return;
  }

  // Network-Only for navigation requests; show clear Indonesian message if offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 503,
            statusText: 'Service Unavailable',
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          })
      )
    );
    return;
  }

  // Network-Only pass-through for same-origin assets (no Cache Storage usage)
  event.respondWith(fetch(request));
});
