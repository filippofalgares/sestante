// Pagina orologio.html: portafoglio e titoli sull'Apple Watch, aperta da un comando rapido. I dati arrivano dal link, dopo il #, e non vanno a nessun sito.
// L'orologio non installa app web: niente service worker e, a volte, nemmeno memoria. Scritte vere e un grafico leggero, così si legge e si scorre bene.
import { formati, modello, punti, servono } from './disegno.js';
import { buono, leggi, raccogli } from './raccolta.js';
const D = buono(leggi(() => atob(location.hash.slice(1).replace(/-/g, '+').replace(/_/g, '/')))), CASSA = 'blackglass.orologio', recenti = new Map(), ultimi = new Map();
let tenuti = ''; const memoria = { leggi: () => { try { return localStorage.getItem(CASSA) || tenuti; } catch { return tenuti; } }, scrivi: t => { tenuti = t; try { localStorage.setItem(CASSA, t); } catch {} } };
const json = url => { const v = recenti.get(url); if (v) return v; const p = fetch(url).then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }); recenti.set(url, p); return p; };

const largo = () => document.documentElement.clientWidth || innerWidth, el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = t; return e; }, segno = v => v > 0 ? 'up' : v < 0 ? 'down' : 'dim';
// Le cifre lunghe si rimpiccioliscono quanto basta per stare su una riga.
const grande = (s, max) => { const e = el('div', 'g', s); e.style.fontSize = Math.max(14, Math.min(max, (largo() - 18) / (s.length * .58))) + 'px'; return e; };
function linea(L, h, sp) {
  const W = Math.max(60, largo() - 16), ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), P = punti(L, 0, 0, W, h, sp).map(p => p.map(v => v.toFixed(1)).join(' ')).join(' L'), via = (d, a) => { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); for (const k in a) p.setAttribute(k, a[k]); s.append(p); };
  s.setAttribute('viewBox', `0 0 ${W} ${h}`); s.setAttribute('height', h); s.setAttribute('aria-hidden', 'true'); via(`M${P} L${W} ${h} L0 ${h}Z`, { fill: '#3987e5', 'fill-opacity': .2 }); via('M' + P, { fill: 'none', stroke: '#3987e5', 'stroke-width': sp, 'stroke-linejoin': 'round' }); return s;
}
function dipingi() {
  const su = scrollY, B = document.createDocumentFragment();
  for (const w of D.w) {
    const r = ultimi.get(w); if (!r) continue; const M = modello(w, D, r.Q, r.H, r.fx), s = el('section'), h = el('h1'); h.append(el('span', '', M.titolo), el('small', '', r.t ? formati(D.loc).ora(r.t) : '')); s.append(h);
    if (M.vuoto) s.append(el('p', '', M.vuoto));
    else {
      if (M.grande) { s.append(grande(M.grande, 30)); const c = el('div', 'c ' + segno(M.segno), M.cambio); c.style.fontSize = Math.max(11, Math.min(15, (largo() - 18) / (M.cambio.length * .54))) + 'px'; s.append(c); }
      if (M.linea) s.append(linea(M.linea, Math.round(Math.min(64, innerHeight * .28)), 2));
      if (M.lato) { const p = el('div', 's', M.lato[0] + ' '); p.append(el('b', segno(M.lato[3]), `${M.lato[1].replace(/ /g, '\u00a0')} (${M.lato[2]})`)); s.append(p); }
      if (M.sotto?.length) s.append(el('div', 's', M.sotto.map(x => x.join(' ')).join('  ')));
      for (const x of (M.righe || []).slice(0, M.grande ? 6 : 12)) { const d = el('div', 'r'), a = el('div'), b = el('div'); a.append(el('b', '', x.n)); if (x.nome !== x.n) { const i = el('i', '', x.nome); i.style.cssText = 'display:block;overflow:hidden;text-overflow:ellipsis'; a.append(i); } const v = el('b', '', x.p); if (x.p.length > 12) v.style.fontSize = Math.max(11, Math.min(15, largo() * .6 / (x.p.length * .58))) + 'px'; b.append(v, el('i', segno(x.pct), x.pt)); d.append(a, b); s.append(d); }
    }
    B.append(s);
  }
  if (B.childNodes.length) { document.body.replaceChildren(B); scrollTo(0, su); }
}
// Prima i prezzi, poi i grafici. Gli storici delle azioni hanno un limite al minuto: il resto arriva al minuto dopo.
let occupato = false, conto = { n: 0 }, minuto = 0;
async function giro() {
  if (occupato || document.hidden) return; occupato = true; recenti.clear(); if (Date.now() - minuto > 6e4) { minuto = Date.now(); conto = { n: 0 }; }
  try {
    await Promise.all(D.w.map(async w => { const r = await raccogli(D, w, json, memoria, { soloPrezzi: true }), v = ultimi.get(w); ultimi.set(w, { ...r, H: { ...v?.H, ...r.H } }); dipingi(); }));
    for (const w of D.w) { ultimi.set(w, await raccogli(D, w, json, memoria, conto)); dipingi(); }
  } catch (e) { console.error(e); } occupato = false;
}
if (D) {
  document.documentElement.lang = D.loc.slice(0, 2); const azioni = new Set(D.w.flatMap(w => servono(w, D)).filter(i => !i.includes(':'))).size;
  giro(); setInterval(giro, azioni > 12 ? 6e4 : 3e4); document.addEventListener('visibilitychange', giro); addEventListener('online', giro); addEventListener('resize', dipingi);
} else document.body.replaceChildren(el('p', '', 'Il link non è completo. Copialo di nuovo da Blackglass, pagina Apple Watch.'));
