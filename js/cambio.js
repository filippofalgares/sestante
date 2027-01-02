// Quanto sono costate le posizioni nella valuta dei totali: il costo usa il cambio BCE del giorno di acquisto, il valore quello di oggi.
// Una posizione può avere `b`: [[data, importo pagato]], uno per acquisto. Data vuota = non la sappiamo: per quella parte vale il cambio di oggi e l'app lo dice.
import { S, ccyOf, label, ymd } from './store.js';
import { ecb, OLD } from './api.js';
import { loadFx } from './views.js';

const D = 864e5, eur = (o, c) => c === 'EUR' ? 1 : o[c];
// Cambio dell'ultimo giorno pubblicato fino alla data: nei festivi vale quello di prima.
const finder = H => (id, d) => { const c = ccyOf(id); if (c === S.ccy) return 1; let a = 0, b = H.length - 1; while (a < b) { const m = (a + b + 1) >> 1; H[m][0] <= d ? a = m : b = m - 1; } return eur(H[a][1], S.ccy) / eur(H[a][1], c); };
// Cambio verso la valuta dei totali nel giorno dell'operazione; senza storico vale quello di oggi.
export async function rates(ops) {
  const C = [...new Set([...ops.map(o => ccyOf(o.id)), S.ccy])].filter(c => c !== 'EUR'); if (!ops.some(o => ccyOf(o.id) !== S.ccy)) return { f: () => 1, ok: true };
  const first = ops.reduce((a, o) => o.d < a ? o.d : a, ymd(new Date())), x = new Date(Date.parse(first) - 10 * D).toISOString().slice(0, 10), from = x < '1999-01-04' ? '1999-01-04' : x;
  try { const H = Object.entries((await ecb(from, 'EUR', C.sort().join(','), OLD)).rates).sort((a, b) => a[0] < b[0] ? -1 : 1); if (H.length) return { ok: true, f: finder(H) }; } catch {}
  const fx = await loadFx(OLD).catch(() => null); return { ok: false, f: id => { const c = ccyOf(id); return c === S.ccy ? 1 : fx ? fx.now[S.ccy] / fx.now[c] : NaN; } };
}

export const dataOk = d => /^\d{4}-\d\d-\d\d$/.test(d) && d >= '1999-01-04' && d <= ymd(new Date()) && !isNaN(Date.parse(d));
// Chi registra gli acquisti nel diario non deve riscrivere le date: si prendono da lì, se le quantità coincidono.
function dalDiario(p, ops) {
  if (S.positions.filter(x => x.id === p.id).length !== 1) return null; let q = 0, L = [];
  for (const [o] of ops.filter(o => o.id === p.id).map((o, i) => [o, i]).sort((a, b) => a[0].d < b[0].d ? -1 : a[0].d > b[0].d ? 1 : (a[0].s ? 1 : 0) - (b[0].s ? 1 : 0) || a[1] - b[1])) {
    if (!o.s) { q += o.qty; L.push([o.o ? '' : o.d, o.qty * o.price + (o.fee || 0)]); } else { const r = Math.max(0, 1 - o.qty / q); q *= r; L = r > 1e-9 ? L.map(([d, v]) => [d, v * r]) : []; }
  }
  return L.length && Math.abs(q - p.qty) < 1e-6 * p.qty ? L : null;
}
// Gli acquisti di una posizione, con importi la cui somma è il costo di adesso (le vendite lo riducono in proporzione).
export function lotti(p, ops = S.ops || []) {
  const tot = p.cost * p.qty, L = p.b?.length ? p.b : dalDiario(p, ops) || [['', 1]], s = L.reduce((a, x) => a + x[1], 0), M = new Map();
  for (const [d, v] of L) M.set(d, (M.get(d) || 0) + (s > 0 ? v / s : 1 / L.length) * tot); return [...M];
}
export const manca = p => ccyOf(p.id) !== S.ccy && lotti(p).some(x => !x[0]);

// Storico dei cambi che serve a un gruppo di posizioni. `hist`: cambi già in mano, [[secondi, { USD: … }]].
let memo = null, sig = '';
export async function cambi(L = S.positions, hist) {
  if (hist) return { ok: true, f: finder(hist.map(([t, o]) => [new Date(t * 1000).toISOString().slice(0, 10), o])) };
  const ops = L.flatMap(p => lotti(p).filter(x => x[0]).map(([d]) => ({ id: p.id, d }))), k = JSON.stringify([S.ccy, ymd(new Date()), ops.map(o => [o.id, o.d])]);
  if (!memo || k !== sig) { sig = k; memo = rates(ops); } const r = await memo; if (!r.ok && k === sig) memo = null; return r;
}
// Costo nella valuta dei totali. `now(valuta)`: cambio di oggi. `ok` è falso se l'effetto del cambio non è (tutto) compreso.
export function costo(p, F, now) {
  const c = ccyOf(p.id); if (c === S.ccy) return { c: p.cost * p.qty, ok: true }; if (!F) return { c: NaN, ok: true }; let tot = 0, ok = true;
  for (const [d, v] of lotti(p)) { const r = d && F.ok ? F.f(p.id, d) : NaN; if (r > 0) tot += v * r; else { tot += v * now(c); ok = false; } } return { c: tot, ok };
}
// Frase da mostrare quando l'effetto del cambio non è compreso; vuota se lo è.
export function avviso(L, F) {
  const M = [...new Set(L.filter(manca).map(p => label(p.id).replace('/USDT', '')))];
  return M.length > 4 ? `Effetto del cambio non incluso per ${M.length} titoli: manca la data di acquisto.` : M.length ? `Effetto del cambio non incluso per ${M.join(', ')}: manca la data di acquisto.` : F && !F.ok ? 'Storico dei cambi non disponibile: effetto del cambio non incluso.' : '';
}
