// I file dell'app si leggono dalla copia sul dispositivo: l'apertura non aspetta la rete.
// Una versione nuova si scarica in disparte e parte all'apertura successiva, o subito se l'utente tocca "Aggiorna".
// Le risposte delle fonti dati non passano mai da qui.
const V = 'sestante-16';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'vendor/lightweight-charts.js', 'vendor/geo.js', 'vendor/mondo-110.json', 'vendor/mondo-50.json', 'vendor/aeroporti.txt', 'fonts/plex-400.woff2', 'fonts/plex-600.woff2', 'icons/180.png', 'icons/192.png', ...['main', 'views', 'charts', 'api', 'store', 'calc', 'globe', 'globe-worker', 'dash', 'pro', 'aiuto', 'scuola', 'pac'].map(f => `js/${f}.js`)];
// `?v=` evita di mescolare file di versioni diverse rimasti nelle cache intermedie.
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all(FILES.map(async f => {
  const r = await fetch(`${f}?v=${V}`, { cache: 'reload' }); if (!r.ok) throw Error(f + ' ' + r.status);
  // Senza `no-cache` Safari può riusare dalla memoria un file della versione precedente e mescolarlo con i nuovi.
  await c.put(f, new Response(await r.blob(), { headers: { 'content-type': r.headers.get('content-type') || 'text/plain', 'cache-control': 'no-cache' } }));
}))).then(vecchia).then(v => { if (v) return self.skipWaiting(); })));
// Fino alla 14 la versione nuova poteva restare in attesa a lungo: da quelle si passa subito, e l'app è nuova alla riapertura.
const vecchia = () => caches.keys().then(k => k.some(x => /^sestante-\d+$/.test(x) && +x.slice(9) < 15));
self.addEventListener('message', e => { if (e.data === 'aggiorna') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c[0] ? c[0].focus() : self.clients.openWindow('./'))); });
