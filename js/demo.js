// Dati di esempio: si usano solo quando mancano sia la chiave Finnhub sia quella Twelve Data, e spariscono appena se ne inserisce una.
// Prezzi e bilanci in demo.json sono veri ma fermi al giorno `DAY`: la barra in alto lo dice sempre. Non si salvano mai nei dati della persona.
import { S, isStock } from './store.js';

export const DAY = '2026-12-31', DEMO = ['AAPL', 'MSFT', 'SPY', 'TLT', 'GLD'];
export const demo = () => !S.keys.fh && !S.keys.td;
export const inDemo = id => demo() && DEMO.includes(id);
// Titoli con un prezzo da mostrare: senza chiavi, tra le azioni solo quelli salvati.
export const conDati = id => !demo() || !isStock(id) || DEMO.includes(id);
// Azienda da cui partire: l'ultima vista, oppure Apple se non c'è o se non è tra i dati di esempio.
export const azienda = fondi => { const i = S.recent.find(i => isStock(i) && !fondi.includes(i)); return i && conDati(i) ? i : 'AAPL'; };
// Portafoglio di esempio: il prezzo pagato è la chiusura del 2 gennaio 2026, primo giorno dello storico salvato.
export const ESEMPIO = [['AAPL', 12, 271.01], ['MSFT', 8, 472.94], ['SPY', 10, 683.17], ['TLT', 30, 87.03], ['GLD', 8, 398.28], ['X:BTCUSDT', .04, 89945]].map(([id, qty, cost]) => ({ k: 'es' + id, id, qty, cost, b: [['2026-01-02', 1]] }));

let J = null;
export const data = () => J ??= fetch('demo.json').then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).catch(e => { J = null; throw e; });
const T0 = d => d * 86400, day = id => data().then(j => { const [O, H, L, C, V] = j.B[id]; return j.T.map((d, i) => ({ time: T0(d), open: O[i] / 100, high: H[i] / 100, low: L[i] / 100, close: C[i] / 100, volume: V[i] * 1000 })); });
// Settimane e mesi si ricavano dai giorni.
const join = (B, key, at) => { const out = []; let k; for (const b of B) { const n = key(b.time); if (n !== k) { k = n; out.push({ ...b, time: at(b.time) }); } else { const o = out.at(-1); o.high = Math.max(o.high, b.high); o.low = Math.min(o.low, b.low); o.close = b.close; o.volume += b.volume; } } return out; };
const mon = t => t - (new Date(t * 1000).getUTCDay() + 6) % 7 * 86400, month = t => Date.parse(new Date(t * 1000).toISOString().slice(0, 7) + '-01') / 1000;
// null quando i dati salvati non bastano: per i periodi dentro la giornata servono quelli veri.
export async function bars(id, tf) {
  const B = await day(id); if (tf === '5A') return join(B, mon, mon); if (tf === 'Max') return join(B, month, month);
  const n = { '1S': 6, '1M': 23, '6M': 126 + 60, '1A': B.length, '4A': B.length }[tf]; return n ? B.slice(-n) : null;
}
export async function quote(id) {
  const B = await day(id), b = B.at(-1), pc = B.at(-2).close;
  return { p: b.close, pc, o: b.open, h: b.high, l: b.low, chg: b.close - pc, pct: (b.close / pc - 1) * 100, t: Date.parse(DAY + 'T21:00Z'), at: Date.parse(DAY + 'T21:00Z'), dir: 0, stale: false, demo: true };
}
// Stessa forma delle risposte di Finnhub; null se il dato non è tra quelli salvati.
export async function answer(path, { symbol: s, freq }) {
  const f = (await data()).F[s]; if (!DEMO.includes(s)) return null;
  if (path === 'stock/profile2') return f ? f.p : {};
  if (path === 'stock/metric') return f ? { metric: f.m, series: { quarterly: Object.fromEntries(Object.entries(f.s).map(([k, L]) => [k, L.map(([period, v]) => ({ period, v }))])) } } : { metric: {} };
  if (path !== 'stock/financials-reported') return null;
  return { data: (f?.[freq === 'quarterly' ? 'q' : 'a'] || []).map(r => ({ year: r.year, quarter: r.quarter, report: Object.fromEntries(['ic', 'bs', 'cf'].map(k => [k, r[k].map(([concept, label, value]) => ({ concept, label, value }))])) })) };
}
// Un anno di prezzi e cambi per il portafoglio di esempio, tutti alla stessa data: funziona anche senza rete.
export async function portfolio() {
  const j = await data(), B = Object.fromEntries(await Promise.all(DEMO.map(async i => [i, await day(i)]))); B['X:BTCUSDT'] = j.T.map((d, i) => ({ time: T0(d), close: j.btc[i] }));
  return { bars: B, hist: j.T.map((d, i) => [T0(d), { USD: j.eur[i] }]), fx: { date: DAY, now: { EUR: 1, USD: j.eur.at(-1) }, prev: { EUR: 1, USD: j.eur.at(-2) } }, prof: { AAPL: j.F.AAPL.p, MSFT: j.F.MSFT.p } };
}
