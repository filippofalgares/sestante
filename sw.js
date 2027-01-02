// I file dell'app si leggono dalla copia sul dispositivo: l'apertura non aspetta la rete.
// Una versione nuova si scarica in disparte e si attiva da sola appena è completa: l'app la mostra alla riapertura o con "Aggiorna".
// Le risposte delle fonti dati non passano mai da qui.
const V = 'sestante-45';
const FILES = ['./', 'index.html', 'scrivania.html', 'style.css', 'manifest.webmanifest', 'vendor/lightweight-charts.js', 'vendor/geo.js', 'vendor/mondo-110.json', 'vendor/mondo-50.json', 'vendor/aeroporti.txt', 'fonts/plex-400.woff2', 'fonts/plex-600.woff2', 'icons/180.png', 'icons/192.png', 'icons/512.png', 'icons/qr.svg', 'icons/s-mercati.png', 'icons/s-portafoglio.png', 'icons/s-dashboard.png', 'icons/s-notizie.png', ...['figure', 'tecnica', 'mercato', 'mie', 'tema', 'prima', 'main', 'views', 'charts', 'api', 'store', 'calc', 'globe', 'globe-worker', 'globe-gl', 'dash', 'pro', 'aiuto', 'scuola', 'pac', 'rischio', 'pesi', 'conti', 'analisi', 'diario', 'segnali', 'installa', 'i18n', 'profilo', 'sync', 'desktop', 'widget', 'disegno', 'raccolta', 'scriptable', 'scrivania'].map(f => `js/${f}.js`), ...['it', 'en', 'es', 'fr'].map(f => `js/lang/${f}.json`)];
// `?v=` evita di mescolare file di versioni diverse rimasti nelle cache intermedie.
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all(FILES.map(async f => {
  const r = await fetch(`${f}?v=${V}`, { cache: 'reload' }); if (!r.ok) throw Error(f + ' ' + r.status);
  // Senza `no-cache` Safari può riusare dalla memoria un file della versione precedente e mescolarlo con i nuovi.
  await c.put(f, new Response(await r.blob(), { headers: { 'content-type': r.headers.get('content-type') || 'text/plain', 'cache-control': 'no-cache' } }));
}))).then(() => self.skipWaiting())));
self.addEventListener('message', e => { if (e.data === 'aggiorna') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
let store;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // L'indirizzo esatto si trova subito, senza scorrere tutta la copia.
  e.respondWith((store ??= caches.open(V)).then(c => c.match(u.origin + u.pathname)).catch(() => { store = null; }).then(r => r || fetch(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c[0] ? c[0].focus() : self.clients.openWindow('./'))); });
