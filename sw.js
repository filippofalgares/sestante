// I file dell'app si leggono dalla copia sul dispositivo: l'apertura non aspetta la rete.
// Una versione nuova si scarica in disparte e si attiva da sola appena è completa: l'app la mostra alla riapertura o con "Aggiorna".
// Le risposte delle fonti dati non passano mai da qui.
const V = 'sestante-52';
// Tutti i file dell'app con l'impronta del contenuto (le prime 10 cifre di sha256): un aggiornamento scarica solo quelli cambiati, gli altri li copia dalla versione precedente.
// La riga la scrive `node strumenti/versione.mjs`, da usare prima di ogni pubblicazione: con un'impronta vecchia resterebbe in uso il file vecchio.
const F = { 'index.html': '04e8cda4d8', 'scrivania.html': '736575c40e', 'orologio.html': '015071f0ac', 'demo.json': '2ff3469a3f', 'style.css': '0216edcf54', 'manifest.webmanifest': 'b3735f1349', 'vendor/lightweight-charts.js': 'bcdca2a528', 'vendor/geo.js': '0c07085eb2', 'vendor/mondo-110.json': '2516c91586', 'vendor/mondo-50.json': '04342cdc1e', 'vendor/aeroporti.txt': 'fe26ab9f49', 'fonts/plex-400.woff2': '01ea99ae98', 'fonts/plex-600.woff2': '4cee48b9fb', 'icons/180.png': '375b0c6558', 'icons/192.png': 'e332d90ab0', 'icons/512.png': '3624bc5e44', 'icons/qr.svg': 'de0795f5ce', 'icons/s-mercati.png': '7d39bf37a7', 'icons/s-portafoglio.png': '204adc6aea', 'icons/s-dashboard.png': '6e22f4b2fd', 'icons/s-notizie.png': '09c386db78', 'js/demo.js': 'a6dfd18682', 'js/cambio.js': '81f6f702f4', 'js/chiavi.js': '0fd7957a70', 'js/orologio.js': '5c5f92978d', 'js/futuri.js': '41861379d3', 'js/figure.js': '4bf0ee9761', 'js/tecnica.js': '7e54a8e1c9', 'js/mercato.js': '9e727dcd77', 'js/mie.js': '882e916db1', 'js/tema.js': 'ebf56a62c3', 'js/prima.js': '8868061b79', 'js/main.js': '31bc0a9c2e', 'js/views.js': '44cbe6a9e5', 'js/charts.js': '745c25a0ef', 'js/api.js': '89dfe995f4', 'js/store.js': '19b417bf1e', 'js/calc.js': '73c91dc1bc', 'js/globe.js': 'be3dfffd22', 'js/globe-worker.js': '099a556dac', 'js/globe-gl.js': 'db36d3e929', 'js/dash.js': '7c7e2f639f', 'js/pro.js': '5c6152dc94', 'js/aiuto.js': 'e0d06e2e62', 'js/scuola.js': '92f322a307', 'js/pac.js': '61afbe9684', 'js/rischio.js': 'a2ece51d63', 'js/pesi.js': 'dd7876ebf3', 'js/conti.js': 'c2542d1293', 'js/analisi.js': '4a51818dc1', 'js/diario.js': 'df3b9e2515', 'js/segnali.js': '01f3cc42c7', 'js/installa.js': 'bb2f6e0703', 'js/i18n.js': 'af440be62e', 'js/profilo.js': 'c864a5400a', 'js/sync.js': '88a7499d5d', 'js/desktop.js': '3f5f608e61', 'js/widget.js': '3ae9286221', 'js/disegno.js': '459bf965d2', 'js/raccolta.js': '4748001065', 'js/scriptable.js': '42f32b14cf', 'js/scrivania.js': '91ec09afc3', 'js/lang/it.json': 'd3049d503b', 'js/lang/en.json': '51ce46535d', 'js/lang/es.json': '753ae7d6dc', 'js/lang/fr.json': '03aa181a74' };
const mark = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 5).map(x => x.toString(16).padStart(2, '0')).join('');
// Senza `no-cache` Safari può riusare dalla memoria un file della versione precedente e mescolarlo con i nuovi.
const pack = (b, r, x) => new Response(b, { headers: { 'content-type': r.headers.get('content-type') || 'text/plain', 'cache-control': 'no-cache', ...(x && { 'x-f': x }) } });
async function take(c, f, x) {
  const o = await caches.match(new URL(f, location).href, { ignoreVary: true }).catch(() => null);
  if (o) try { if (o.headers.get('x-f') === x) return await c.put(f, o); const b = await o.arrayBuffer(); if (await mark(b) === x) return await c.put(f, pack(b, o, x)); } catch {}
  // Alla prima visita molti file sono appena stati letti dalla pagina: se sono quelli giusti non si riscaricano.
  if (!self.registration.active) try { const r = await fetch(f), b = await r.arrayBuffer(); if (r.ok && await mark(b) === x) return await c.put(f, pack(b, r, x)); } catch {}
  // `?v=` evita di mescolare file di versioni diverse rimasti nelle cache intermedie.
  const r = await fetch(`${f}?v=${V}`, { cache: 'reload' }); if (!r.ok) throw Error(f + ' ' + r.status); const b = await r.arrayBuffer(); await c.put(f, pack(b, r, await mark(b)));
}
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(async c => { await Promise.all(Object.entries(F).map(([f, x]) => take(c, f, x))); await c.put('./', await c.match('index.html')); }).then(() => self.skipWaiting())));
self.addEventListener('message', e => { if (e.data === 'aggiorna') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
let store;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // L'indirizzo esatto si trova subito, senza scorrere tutta la copia.
  e.respondWith((store ??= caches.open(V)).then(c => c.match(u.origin + u.pathname)).catch(() => { store = null; }).then(r => r || fetch(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c[0] ? c[0].focus() : self.clients.openWindow('./'))); });
