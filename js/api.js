// Fonti dati. Finnhub: azioni USA, notizie, fondamentali. Twelve Data: storico azioni e cambi.
// Binance: crypto. Frankfurter: cambi di riferimento BCE.
import { S, save, isX, isStock, isFx, cleanId } from './store.js';

export const bus = new EventTarget();
const emit = (t, detail) => bus.dispatchEvent(new CustomEvent(t, { detail }));
export class ApiError extends Error { constructor(kind, msg) { super(msg); this.kind = kind; } }

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url) {
  let r;
  try { r = await fetch(url, { signal: AbortSignal.timeout(15000) }); }
  catch { throw new ApiError('rete', 'Fonte non raggiungibile. Controlla la connessione.'); }
  const body = await r.json().catch(() => null);
  if (r.status === 401) throw new ApiError('chiave', 'Chiave API non valida.');
  if (r.status === 403) throw new ApiError('piano', 'Dato non incluso nel piano gratuito della fonte.');
  if (r.status === 429) throw new ApiError('limite', 'Limite di richieste raggiunto. Riprovo tra poco.');
  if (!r.ok || body == null) throw new ApiError('fonte', `La fonte ha risposto con un errore (${r.status}).`);
  return body;
}

// Coda con priorità e finestra mobile: resta sotto il limite al minuto della fonte.
// `bg` è la quota lasciata al lavoro di sfondo (priorità 4 in su): il resto è riservato a ciò che l'utente apre.
function limiter(perMin, gap, bg = perMin, times = []) {
  const q = []; let busy = false, pausedTo = 0;
  async function run() {
    if (busy) return; busy = true;
    while (q.length) {
      const now = Date.now();
      while (times.length && now - times[0] > 60500) times.shift();
      const wait = Math.max(pausedTo - now, times.length >= perMin ? 60500 - (now - times[0]) : 0);
      if (wait > 0) { await sleep(Math.min(wait, 500)); continue; }
      q.sort((a, b) => a.pr - b.pr || a.n - b.n);
      if (q[0].skip?.()) { q.shift().ok(null); continue; }
      if (q[0].pr >= 4 && times.length >= bg) { await sleep(150); continue; }
      const j = q.shift(); times.push(Date.now());
      j.fn().then(j.ok, e => { if (e.kind === 'limite') pausedTo = Date.now() + 15000; j.no(e); });
      await sleep(gap);
    }
    busy = false;
  }
  let n = 0;
  const add = (fn, pr = 5, skip, key) => new Promise((ok, no) => { q.push({ fn, pr, ok, no, skip, key, n: n++ }); run(); });
  // Se una richiesta in coda diventa urgente, passa avanti.
  add.bump = (key, pr) => { const j = q.find(j => j.key === key); if (j && j.pr > pr) j.pr = pr; };
  add.times = times;
  add.eta = () => { const now = Date.now(); return q.length ? Math.ceil(Math.max(pausedTo - now, times.length >= perMin ? 60500 - (now - times[0]) : 0, 0) / 1000) : 0; };
  return add;
}
const fhQ = limiter(55, 45, 42), tdQ = limiter(8, 120, 8, (S.td.times || []).filter(t => Date.now() - t < 60500)), bnQ = limiter(300, 20);

const cache = new Map();
function cached(key, ttl, fn) {
  const c = cache.get(key);
  if (c && Date.now() - c.t < ttl) return c.p;
  const p = fn(); cache.set(key, { t: Date.now(), p });
  p.catch(() => { if (cache.get(key)?.p === p) cache.delete(key); });
  return p;
}
export const clearCache = () => cache.clear();

const M = 6e4, H = 36e5;
export function fh(path, params = {}, { ttl = 0, pr = 3, skip } = {}) {
  if (!S.keys.fh) return Promise.reject(new ApiError('manca-fh', 'Serve la chiave gratuita Finnhub.'));
  const qs = new URLSearchParams(params);
  const go = () => fhQ(() => getJson(`https://finnhub.io/api/v1/${path}?${qs}&token=${encodeURIComponent(S.keys.fh)}`), pr, skip, path + qs);
  if (!ttl) return go();
  fhQ.bump(path + qs, pr);
  return cached('fh' + path + qs, ttl, go);
}
const utcDay = () => new Date().toISOString().slice(0, 10);
export const tdUsed = () => S.td.day === utcDay() ? S.td.n : 0;
// Secondi di attesa per il limite gratuito al minuto dello storico.
export const tdEta = () => tdQ.eta();
const tdWant = new Map();
function td(params, ttl, alive = () => true) {
  if (!S.keys.td) return Promise.reject(new ApiError('manca-td', 'Serve la chiave gratuita Twelve Data per lo storico.'));
  const qs = new URLSearchParams(params);
  // Una richiesta in coda parte solo se qualcuno la sta ancora aspettando.
  const key = '' + qs, w = tdWant.get(key) || []; w.push(alive); tdWant.set(key, w.slice(-8));
  return cached('td' + qs, ttl, () => tdQ(async () => {
    S.td = { day: utcDay(), n: tdUsed() + 1, times: tdQ.times.slice(-8) }; save();
    const b = await getJson(`https://api.twelvedata.com/time_series?${qs}&apikey=${encodeURIComponent(S.keys.td)}`);
    if (b.status === 'error') {
      const k = { 401: 'chiave', 403: 'piano', 429: 'limite' }[b.code] || 'fonte';
      throw new ApiError(k, { chiave: 'Chiave Twelve Data non valida.', piano: 'Storico non incluso nel piano gratuito.', limite: 'Limite Twelve Data raggiunto (8 al minuto, 800 al giorno).', fonte: 'Storico non disponibile per questo simbolo.' }[k]);
    }
    return b;
  }, 5, () => !tdWant.get(key).some(f => f())).then(b => { if (!b) throw new ApiError('annullato', 'Richiesta annullata.'); return b; }));
}
export const bn = (path, params, ttl = 0) => {
  const u = `https://data-api.binance.vision/api/v3/${path}?${new URLSearchParams(params)}`;
  return ttl ? cached(u, ttl, () => bnQ(() => getJson(u))) : bnQ(() => getJson(u));
};
export const ecb = (from, base, symbols) =>
  cached('ecb' + from + base + symbols, 30 * M, () => getJson(`https://api.frankfurter.dev/v1/${from}..?base=${base}${symbols ? '&symbols=' + symbols : ''}`));

export const api = {
  news: (cat, pr) => fh('news', { category: cat }, { ttl: 45e3, pr }),
  companyNews: (s, from, to, pr) => fh('company-news', { symbol: s, from, to }, { ttl: 2 * M, pr }),
  profile: s => fh('stock/profile2', { symbol: s }, { ttl: 24 * H, pr: 2 }),
  metric: (s, pr = 3) => fh('stock/metric', { symbol: s, metric: 'all' }, { ttl: 12 * H, pr }),
  recs: s => fh('stock/recommendation', { symbol: s }, { ttl: 12 * H }),
  earnings: s => fh('stock/earnings', { symbol: s }, { ttl: 12 * H }),
  peers: s => fh('stock/peers', { symbol: s }, { ttl: 24 * H }),
  insider: s => fh('stock/insider-transactions', { symbol: s }, { ttl: 6 * H }),
  filings: s => fh('stock/filings', { symbol: s }, { ttl: 6 * H }),
  statements: (s, freq) => fh('stock/financials-reported', { symbol: s, freq }, { ttl: 24 * H }),
  search: q => fh('search', { q }, { ttl: H, pr: 0 }),
  status: () => fh('stock/market-status', { exchange: 'US' }, { ttl: M, pr: 1 }),
  calEarnings: (from, to) => fh('calendar/earnings', { from, to }, { ttl: 30 * M, pr: 1 }),
  calIpo: (from, to) => fh('calendar/ipo', { from, to }, { ttl: 6 * H, pr: 1 }),
  cryptoAll: () => bn('ticker/24hr', { type: 'MINI' }, 30e3),
};

// ---- Quotazioni ----
export const quotes = new Map();
try { for (const [k, v] of JSON.parse(localStorage.getItem('sestante.quotes')) || []) quotes.set(k, { ...v, stale: true }); } catch {}
export function persistQuotes() { try { localStorage.setItem('sestante.quotes', JSON.stringify([...quotes].slice(-150))); } catch {} }

function setQuote(id, patch) {
  const old = quotes.get(id), q = { ...old, ...patch, stale: false };
  q.dir = old?.p && q.p !== old.p ? Math.sign(q.p - old.p) : 0;
  q.chg = q.p - q.pc; q.pct = q.pc ? q.chg / q.pc * 100 : null;
  quotes.set(id, q); emit('quote', id);
}
export const failed = new Map();
const pending = new Map(); // titolo -> priorità della richiesta in coda
let wanted = new Set();
async function snapStock(id, pr) {
  if (pending.has(id) && !(pr < 4 && pending.get(id) >= 4)) return;
  pending.set(id, pr);
  try {
    // Se nel frattempo la schermata è cambiata, la richiesta non parte.
    const r = await fh('quote', { symbol: id }, { pr, skip: () => !wanted.has(id) || pending.get(id) !== pr });
    if (!r) return;
    if (!r.c && !r.pc) { failed.set(id, 'n.d.'); return emit('quote', id); }
    failed.delete(id);
    const t = (r.t || 0) * 1000, old = quotes.get(id);
    // Uno scambio arrivato dal flusso può essere più recente della fotografia.
    const p = old && !old.stale && old.t > t && old.live ? old.p : r.c;
    setQuote(id, { p, pc: r.pc, o: r.o, h: r.h, l: r.l, t: Math.max(t, p === r.c ? 0 : old.t), at: Date.now() });
  } catch (e) { emit('source', { src: 'fh', err: e }); } finally { if (pending.get(id) === pr) pending.delete(id); }
}
const fromTicker = r => setQuote('X:' + r.symbol, { p: +r.lastPrice, pc: +r.openPrice, o: +r.openPrice, h: +r.highPrice, l: +r.lowPrice, v: +r.quoteVolume, t: r.closeTime, at: Date.now() });
async function snapCrypto(ids) {
  if (!ids.length) return;
  try { (await bn('ticker/24hr', { symbols: JSON.stringify(ids.map(i => i.slice(2))), type: 'MINI' })).forEach(fromTicker); }
  catch (e) {
    if (e.kind === 'rete') return emit('source', { src: 'bn', err: e });
    // Un simbolo sconosciuto fa fallire il gruppo: li chiedo uno a uno.
    if (ids.length > 1) for (const i of ids) await snapCrypto([i]);
    else { failed.set(ids[0], 'n.d.'); emit('quote', ids[0]); }
  }
}
export const waiting = id => !quotes.get(id) && !failed.has(id) && (isX(id) || (isStock(id) && !!S.keys.fh));
export function refreshQuotes(ids, maxAge = 0, pr = 4) {
  const old = ids.filter(id => { const q = quotes.get(id); return !q || q.stale || Date.now() - (q.at || 0) >= maxAge; });
  snapCrypto(old.filter(isX));
  if (S.keys.fh) old.filter(isStock).forEach(id => snapStock(id, pr));
}

// ---- Flussi WebSocket ----
export const conn = { fh: 'spento', bn: 'spento' };
function socket(name, url, { onOpen, onMsg, idle }) {
  let ws, tries = 0, timer, last = 0, on = false;
  const set = s => { if (conn[name] !== s) { conn[name] = s; emit('conn', name); } };
  function open() {
    clearTimeout(timer);
    if (!on || (ws && ws.readyState < 2)) return;
    set('collego'); last = Date.now();
    const me = ws = new WebSocket(url());
    me.onopen = () => { if (me !== ws) return; tries = 0; set('attivo'); onOpen(); };
    me.onmessage = e => { if (me !== ws) return; last = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
    me.onclose = () => {
      if (me !== ws) return;
      ws = null; if (!on) return set('spento');
      set('riprovo'); timer = setTimeout(open, Math.min(60000, 1500 * 2 ** tries++) + Math.random() * 500);
    };
  }
  function drop() { const o = ws; ws = null; if (o) { o.onclose = null; o.close(); } }
  setInterval(() => { if (on && idle && conn[name] === 'attivo' && Date.now() - last > idle) { drop(); open(); } }, 10000);
  return {
    start() { on = true; open(); }, stop() { on = false; clearTimeout(timer); drop(); set('spento'); },
    restart() { if (on) { tries = 0; drop(); open(); } },
    send(o) { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); }, get ready() { return ws?.readyState === 1; },
  };
}
const diff = (have, want, add, del) => {
  const d = [...have].filter(x => !want.has(x)), a = [...want].filter(x => !have.has(x));
  if (d.length) del(d); if (a.length) add(a);
};
let fhWant = new Set(), fhHave = new Set(), bnWant = new Set(), bnHave = new Set(), msgId = 1;
const syncFh = () => { if (!fhS.ready) return; diff(fhHave, fhWant, a => a.forEach(symbol => fhS.send({ type: 'subscribe', symbol })), d => d.forEach(symbol => fhS.send({ type: 'unsubscribe', symbol }))); fhHave = new Set(fhWant); };
const syncBn = () => { if (!bnS.ready) return; diff(bnHave, bnWant, a => bnS.send({ method: 'SUBSCRIBE', params: a, id: msgId++ }), d => bnS.send({ method: 'UNSUBSCRIBE', params: d, id: msgId++ })); bnHave = new Set(bnWant); };

const fhS = socket('fh', () => `wss://ws.finnhub.io?token=${encodeURIComponent(S.keys.fh)}`, {
  onOpen() { fhHave = new Set(); syncFh(); },
  onMsg(m) {
    if (m.type === 'error') return emit('source', { src: 'fh', err: new ApiError('fonte', 'Flusso Finnhub: ' + m.msg) });
    if (m.type !== 'trade') return;
    const last = {};
    for (const t of m.data) { if (!last[t.s] || t.t >= last[t.s].t) last[t.s] = t; emit('trade', { id: t.s, p: t.p, q: t.v, t: t.t }); }
    for (const s in last) {
      const q = quotes.get(s), t = last[s]; if (!q?.pc || t.t < (q.t || 0)) continue;
      setQuote(s, { p: t.p, t: t.t, live: true, h: Math.max(q.h || t.p, t.p), l: Math.min(q.l || t.p, t.p) });
    }
  },
});
const bnS = socket('bn', () => 'wss://data-stream.binance.vision/stream', {
  idle: 40000,
  onOpen() { bnHave = new Set(); syncBn(); },
  onMsg({ stream, data: d }) {
    if (!stream) return;
    if (stream.endsWith('@miniTicker')) setQuote('X:' + d.s, { p: +d.c, pc: +d.o, o: +d.o, h: +d.h, l: +d.l, v: +d.q, t: d.E, at: Date.now(), live: true });
    else if (stream.endsWith('@trade')) emit('trade', { id: 'X:' + d.s, p: +d.p, q: +d.q, t: d.T, sell: d.m });
    else if (stream.includes('@depth')) emit('depth', { id: 'X:' + stream.split('@')[0].toUpperCase(), bids: d.bids, asks: d.asks });
  },
});
export const MAX_STREAM = 50;
export function stream(ids, deep) {
  ids = [...new Set(ids)]; wanted = new Set(ids);
  fhWant = new Set(ids.filter(isStock).slice(0, MAX_STREAM));
  bnWant = new Set(ids.filter(isX).map(i => i.slice(2).toLowerCase() + '@miniTicker'));
  if (deep && isX(deep)) { const s = deep.slice(2).toLowerCase(); bnWant.add(s + '@depth20').add(s + '@trade'); }
  if (S.keys.fh && fhWant.size) fhS.start(); else fhS.stop();
  if (bnWant.size) bnS.start(); else bnS.stop();
  syncFh(); syncBn();
}
export function reconnect() { fhS.restart(); bnS.restart(); }

// ---- Storico ----
export const TF = {
  '2H': { td: '1min', bn: '1m', n: [120, 120], step: 60, ttl: 30e3 },
  '1G': { td: '5min', bn: '5m', n: [78, 288], step: 300, ttl: 55e3 },
  '1S': { td: '30min', bn: '1h', n: [65, 168], step: [1800, 3600], ttl: 5 * M },
  '1M': { td: '2h', bn: '4h', n: [88, 180], step: [7200, 14400], ttl: 15 * M },
  '6M': { td: '1day', bn: '1d', n: [126, 182], step: 86400, ttl: 30 * M },
  '1A': { td: '1day', bn: '1d', n: [252, 365], step: 86400, ttl: 30 * M },
  '5A': { td: '1week', bn: '1w', n: [260, 260], step: 604800, ttl: 6 * H },
  'Max': { td: '1month', bn: '1M', n: [240, 240], step: 2592000, ttl: 12 * H },
};
const WARM = 60; // barre in più, così le medie partono già calcolate
export async function candles(id, tf, alive) {
  const c = TF[tf], x = isX(id) ? 1 : 0, show = c.n[x], step = Array.isArray(c.step) ? c.step[x] : c.step;
  if (x) {
    const r = await bn('klines', { symbol: id.slice(2), interval: c.bn, limit: show + WARM }, Math.min(c.ttl, 5 * M));
    return { step, show, src: 'Binance', bars: r.map(k => ({ time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] })) };
  }
  if (isFx(id) && !S.keys.td) {
    const days = { '2H': 14, 'Max': 5500, '1G': 14, '1S': 14, '1M': 31, '6M': 183, '1A': 366, '5A': 1830 }[tf], d = new Date(Date.now() - days * 864e5);
    const base = id.slice(3, 6), to = id.slice(6), r = await ecb(d.toISOString().slice(0, 10), base, to);
    const bars = Object.entries(r.rates).map(([k, v]) => ({ time: Date.parse(k) / 1000, open: v[to], high: v[to], low: v[to], close: v[to], volume: 0 }));
    return { step: 86400, show: bars.length, src: 'BCE, un valore al giorno', bars, daily: true };
  }
  const r = await td({ symbol: isFx(id) ? id.slice(3, 6) + '/' + id.slice(6) : id, interval: c.td, outputsize: show + WARM, timezone: 'UTC' }, c.ttl, alive);
  const bars = (r.values || []).map(v => ({ time: Date.parse(v.datetime.length > 10 ? v.datetime.replace(' ', 'T') + 'Z' : v.datetime) / 1000, open: +v.open, high: +v.high, low: +v.low, close: +v.close, volume: +v.volume || 0 })).reverse();
  return { step, show, src: 'Twelve Data', bars };
}
export async function testKeys() {
  const out = {};
  if (S.keys.fh) out.fh = await fh('quote', { symbol: 'AAPL' }, { pr: 0 }).then(r => r.c ? 'Funziona' : 'Risposta vuota', e => e.message);
  if (S.keys.td) { cache.clear(); out.td = await td({ symbol: 'AAPL', interval: '1day', outputsize: 1 }, 1).then(() => 'Funziona', e => e.message); }
  return out;
}
export { cleanId };
