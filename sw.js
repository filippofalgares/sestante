// I file dell'app si leggono dalla copia sul dispositivo: l'apertura non aspetta la rete.
// Una versione nuova si scarica in disparte e si attiva da sola appena è completa: l'app la mostra alla riapertura o con "Aggiorna".
// Le risposte delle fonti dati non passano mai da qui.
const V = 'sestante-51';
// File grandi che non cambiano quasi mai, con l'impronta del contenuto: se la versione precedente ha già quella giusta si copiano da lì.
// Dopo averne cambiato uno va aggiornata la sua impronta (le prime 10 cifre di sha256).
const FIX = { 'vendor/lightweight-charts.js': 'bcdca2a528', 'vendor/geo.js': '0c07085eb2', 'vendor/mondo-110.json': '2516c91586', 'vendor/mondo-50.json': '04342cdc1e', 'vendor/aeroporti.txt': 'fe26ab9f49', 'fonts/plex-400.woff2': '01ea99ae98', 'fonts/plex-600.woff2': '4cee48b9fb', 'icons/180.png': '375b0c6558', 'icons/192.png': 'e332d90ab0', 'icons/512.png': '3624bc5e44', 'icons/qr.svg': 'de0795f5ce', 'icons/s-mercati.png': '7d39bf37a7', 'icons/s-portafoglio.png': '204adc6aea', 'icons/s-dashboard.png': '6e22f4b2fd', 'icons/s-notizie.png': '09c386db78' };
const FILES = ['./', 'index.html', 'scrivania.html', 'orologio.html', 'demo.json', 'style.css', 'manifest.webmanifest', ...Object.keys(FIX), ...['demo', 'cambio', 'chiavi', 'orologio', 'futuri', 'figure', 'tecnica', 'mercato', 'mie', 'tema', 'prima', 'main', 'views', 'charts', 'api', 'store', 'calc', 'globe', 'globe-worker', 'globe-gl', 'dash', 'pro', 'aiuto', 'scuola', 'pac', 'rischio', 'pesi', 'conti', 'analisi', 'diario', 'segnali', 'installa', 'i18n', 'profilo', 'sync', 'desktop', 'widget', 'disegno', 'raccolta', 'scriptable', 'scrivania'].map(f => `js/${f}.js`), ...['it', 'en', 'es', 'fr'].map(f => `js/lang/${f}.json`)];
// `?v=` evita di mescolare file di versioni diverse rimasti nelle cache intermedie.
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all(FILES.map(async f => {
  if (FIX[f]) { const o = await caches.match(new URL(f, location).href, { ignoreVary: true }); if (o?.headers.get('x-f') === FIX[f]) try { return await c.put(f, o); } catch {} }
  const r = await fetch(`${f}?v=${V}`, { cache: 'reload' }); if (!r.ok) throw Error(f + ' ' + r.status);
  // Senza `no-cache` Safari può riusare dalla memoria un file della versione precedente e mescolarlo con i nuovi.
  await c.put(f, new Response(await r.blob(), { headers: { 'content-type': r.headers.get('content-type') || 'text/plain', 'cache-control': 'no-cache', ...(FIX[f] && { 'x-f': FIX[f] }) } }));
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
