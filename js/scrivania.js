// Pagina scrivania.html: i widget sulla scrivania del Mac, mostrati da Plash. I dati arrivano dal link, dopo il #, e non escono dal computer.
import { TAGLIE, tema, formati, modello, disegna, pennello } from './disegno.js';
import { MIN, buono, leggi, raccogli } from './raccolta.js';
const [dove, dati = ''] = location.hash.slice(1).split('.'), [V, O, Z] = dove.split('-'), ZOOM = Math.min(2, Math.max(.5, Z / 100 || 1)), box = document.getElementById('blackglass'), SOTTO = 96; // in basso si lascia posto al Dock
const D = buono(leggi(() => atob(dati.replace(/-/g, '+').replace(/_/g, '/')))), CASSA = 'blackglass.scrivania', recenti = new Map();
const memoria = { leggi: () => localStorage.getItem(CASSA), scrivi: t => localStorage.setItem(CASSA, t) };
// Widget diversi chiedono spesso gli stessi prezzi: nello stesso giro si legge una volta sola.
const json = url => { const v = recenti.get(url); if (v) return v; const p = fetch(url).then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }); recenti.set(url, p); return p; };
function posto(w) {
  let cv = box.querySelector(`canvas[data-n="${CSS.escape(w.n)}"]`); if (cv) return cv;
  // Colonne dall'alto in basso, finché c'è spazio sullo schermo.
  const [W, H] = (TAGLIE[w.s] || TAGLIE.m).map(x => x * ZOOM); let c = box.lastElementChild; if (!c || +c.dataset.h + H > innerHeight - 16 - SOTTO) { c = document.createElement('div'); c.dataset.h = 0; box.append(c); }
  c.dataset.h = +c.dataset.h + H + 16; cv = document.createElement('canvas'); cv.dataset.n = w.n; cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.style.borderRadius = 22 * ZOOM + 'px'; c.append(cv); return cv;
}
function dipingi(w, r) {
  const cv = posto(w), tg = TAGLIE[w.s] ? w.s : 'm', [W, H] = TAGLIE[tg], z = Math.max(2, devicePixelRatio || 1) * ZOOM, g = cv.getContext('2d'), c = tema(D.th);
  cv.width = Math.round(W * z); cv.height = Math.round(H * z); g.setTransform(z, 0, 0, z, 0, 0); g.fillStyle = c.bg; g.fillRect(0, 0, W, H);
  disegna(pennello(g), tg, modello(w, D, r.Q, r.H, r.fx), c, r.t ? formati(D.loc).ora(r.t) : '');
}
let occupato = false, ancora = false;
async function giro() {
  if (occupato) return void (ancora = true); occupato = true; recenti.clear(); const conto = { n: 0 };
  try { for (const w of D.w) dipingi(w, await raccogli(D, w, json, memoria, conto)); } catch (e) { console.error(e); } occupato = false; if (ancora) { ancora = false; giro(); }
}
if (D) {
  box.className = `${V === 'bottom' ? 'giu' : ''} ${O === 'right' ? 'destra' : ''}`; giro(); setInterval(giro, MIN);
  // Plash può dare la misura dello schermo dopo il caricamento: si rifanno le colonne.
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { box.textContent = ''; giro(); }, 300); });
  addEventListener('online', giro);
} else box.innerHTML = '<p>Il link non è completo. Copialo di nuovo da Blackglass, pagina Widget.</p>';
