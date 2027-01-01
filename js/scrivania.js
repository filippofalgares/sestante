// Gira dentro Übersicht, sulla scrivania del Mac. Sopra queste righe l'app incolla disegno.js e raccolta.js; DATI e LATO arrivano dal file scaricato.
const D = buono(DATI), CASSA = 'blackglass.dati', recenti = new Map();
const memoria = { leggi: () => localStorage.getItem(CASSA), scrivi: t => localStorage.setItem(CASSA, t) };
// Widget diversi chiedono spesso gli stessi prezzi: nello stesso giro si legge una volta sola.
const json = url => { const v = recenti.get(url); if (v) return v; const p = fetch(url).then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }); recenti.set(url, p); return p; };
function posto(w) {
  const box = document.getElementById('blackglass'); if (!box) return null; let cv = box.querySelector(`canvas[data-n="${CSS.escape(w.n)}"]`); if (cv) return cv;
  // Colonne dall'alto in basso, finché c'è spazio sullo schermo.
  if (!box.childElementCount) box.style.cssText = `display:flex;gap:16px;align-items:flex-start;flex-direction:${LATO === 'right' ? 'row-reverse' : 'row'}`;
  const [W, H] = TAGLIE[w.s] || TAGLIE.m; let c = box.lastElementChild; if (!c || +c.dataset.h + H > innerHeight - 32) { c = document.createElement('div'); c.dataset.h = 0; c.style.cssText = `display:flex;flex-direction:column;gap:16px;align-items:${LATO === 'right' ? 'flex-end' : 'flex-start'}`; box.append(c); }
  c.dataset.h = +c.dataset.h + H + 16; cv = document.createElement('canvas'); cv.dataset.n = w.n; cv.style.cssText = `display:block;width:${W}px;height:${H}px;border-radius:22px;box-shadow:0 6px 24px rgba(0,0,0,.28)`; c.append(cv); return cv;
}
function dipingi(w, r) {
  const cv = posto(w); if (!cv) return; const tg = TAGLIE[w.s] ? w.s : 'm', [W, H] = TAGLIE[tg], z = Math.max(2, devicePixelRatio || 1), g = cv.getContext('2d'), c = tema(D.th);
  cv.width = W * z; cv.height = H * z; g.setTransform(z, 0, 0, z, 0, 0); g.fillStyle = c.bg; g.fillRect(0, 0, W, H);
  disegna(pennello(g), tg, modello(w, D, r.Q, r.H, r.fx), c, r.t ? formati(D.loc).ora(r.t) : '');
}
let occupato = false;
async function giro() {
  if (occupato || !D) return; occupato = true; recenti.clear(); const conto = { n: 0 };
  try { for (const w of D.w) dipingi(w, await raccogli(D, w, json, memoria, conto)); } catch (e) { console.error(e); } occupato = false;
}
clearInterval(window.blackglassGiro); // il file è stato sostituito: via il giro di prima
const vecchio = document.getElementById('blackglass'); if (vecchio) vecchio.textContent = '';
window.blackglassGiro = setInterval(giro, MIN); giro();
