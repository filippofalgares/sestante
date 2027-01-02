// Prima del primo disegno, così l'aspetto chiaro non parte con un lampo nero.
if (/^#mini\//.test(location.hash)) document.documentElement.classList.add('mini');
try { if (JSON.parse(localStorage.getItem('sestante.v1')).theme === 'chiaro') document.documentElement.dataset.theme = 'chiaro'; } catch {}
// Chrome, Edge e Samsung Internet propongono l'installazione una volta sola, a volte prima che l'app sia pronta: la si tiene da parte per i pulsanti "Installa".
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.installEvent = e; dispatchEvent(new Event('installabile')); });
// I testi tradotti si chiedono subito, insieme al resto: aspettando i18n.js arriverebbero per ultimi. La lingua si sceglie come in store.js.
try {
  const l = (JSON.parse(localStorage.getItem('sestante.v1')) || {}).lang || (/^it\b/i.test(navigator.language || '') ? 'it' : 'en');
  if (/^(en|es|fr)$/.test(l)) { window.testi = {}; for (const n of ['it', l]) window.testi[n] = fetch(`js/lang/${n}.json`).then(r => r.ok ? r.json() : null).catch(() => null); }
} catch {}
