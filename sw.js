// ホーム画面に追加したとき用。いつも新しいファイルを先に使い、つながらないときだけ前のファイルを使う。AIへの通信には手を出さない。
const CACHE = 'gohan';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
    .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })
    .catch(() => caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(r => r || Response.error())));
});
