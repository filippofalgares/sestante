// Stato salvato sul dispositivo + piccoli aiuti di formattazione.
const KEY = 'sestante.v1';
const defaults = {
  keys: { fh: '', td: '', fa: '', ai: '' },
  lists: [
    { name: 'Principali', ids: ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'X:BTCUSDT', 'X:ETHUSDT'] },
    { name: 'Italia (USA)', ids: ['RACE', 'STLA', 'E', 'STM', 'EWI'] },
  ],
  list: 0, positions: [], alerts: [], ccy: 'EUR',
  chart: { type: 'candele', tf: '1G', ind: ['vol', 'sma20'] },
  compare: ['X:BTCUSDT', 'X:ETHUSDT'], recent: [], td: { day: '', n: 0 },
};
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
// Versione in uso: va cambiata insieme a `V` in sw.js.
export const VER = 17;
export const S = { ...structuredClone(defaults), ...saved };
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

export function exportData() {
  const { keys, td, ...rest } = S;
  return JSON.stringify(rest, null, 1);
}
export function importData(text) {
  const d = JSON.parse(text), okId = i => cleanId(i) === i && i;
  if (!d || !Array.isArray(d.lists) || !d.lists.length) throw Error('formato non riconosciuto');
  S.lists = d.lists.map(l => ({ name: String(l.name).slice(0, 30), ids: (l.ids || []).filter(okId) }));
  S.list = 0;
  S.positions = (d.positions || []).filter(p => okId(p.id) && +p.qty > 0 && +p.cost >= 0).map(p => ({ k: uid(), id: p.id, qty: +p.qty, cost: +p.cost }));
  S.alerts = (d.alerts || []).filter(a => okId(a.id) && +a.price > 0).map(a => ({ k: uid(), id: a.id, op: a.op === '<' ? '<' : '>', price: +a.price, hit: +a.hit || 0 }));
  save();
}

export const uid = () => Math.random().toString(36).slice(2, 10);
export const cleanId = s => String(s ?? '').trim().toUpperCase().replace(/[^A-Z0-9.:\-]/g, '').slice(0, 24);
export const isX = id => id.startsWith('X:');
export const isFx = id => id.startsWith('FX:');
export const isStock = id => !isX(id) && !isFx(id);
const QUOTES = ['USDT', 'USDC', 'EUR', 'BTC'];
export const cryptoParts = id => {
  const s = id.slice(2), q = QUOTES.find(q => s.endsWith(q) && s.length > q.length) || '';
  return [q ? s.slice(0, -q.length) : s, q];
};
export const label = id => isX(id) ? cryptoParts(id).filter(Boolean).join('/') : isFx(id) ? id.slice(3, 6) + '/' + id.slice(6) : id;
export const ccyOf = id => isX(id) ? (cryptoParts(id)[1] === 'EUR' ? 'EUR' : 'USD') : isFx(id) ? id.slice(6) : 'USD';

// Modello HTML con escape automatico: ogni valore è testo, salvo raw().
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const put = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join('') : v === false || v == null ? '' : esc(v);
export const h = (t, ...v) => new Raw(t.reduce((a, s, i) => a + put(v[i - 1]) + s));
export const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';

const nf = {};
export const num = (v, d = 2, sign = false) => {
  if (v == null || !isFinite(v)) return '–';
  const k = d + '' + sign;
  nf[k] ??= new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always', signDisplay: sign ? 'exceptZero' : 'auto' });
  return nf[k].format(v);
};
export const dec = p => { p = Math.abs(p); return p >= 1 || !p ? 2 : p >= .01 ? 4 : 8; };
export const price = (v, id = '') => num(v, isFx(id) ? (Math.abs(v) >= 20 ? 2 : 4) : dec(v));
export const pct = v => v == null || !isFinite(v) ? '–' : num(v, 2, true) + '%';
export const big = v => {
  if (v == null || !isFinite(v)) return '–';
  const a = Math.abs(v);
  for (const [n, s] of [[1e12, ' bln'], [1e9, ' mld'], [1e6, ' mln'], [1e3, ' mila']]) if (a >= n) return num(v / n, 2) + s;
  return num(v, a < 10 && a % 1 ? 2 : 0);
};
const df = o => { const f = new Intl.DateTimeFormat('it-IT', o); return t => f.format(t); };
export const hm = df({ hour: '2-digit', minute: '2-digit' });
export const hms = df({ hour: 'numeric', minute: 'numeric', second: 'numeric' });
const dLong = df({ day: 'numeric', month: 'short', year: 'numeric' }), dShort = df({ day: 'numeric', month: 'short' });
// Ora di un dato: solo l'ora se è di oggi, altrimenti anche il giorno.
export const when = t => (new Date(t).toDateString() === new Date().toDateString() ? 'delle ' : `del ${dShort(t)}, `) + hm(t);
export const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
export const day = s => { if (!s) return '–'; const d = new Date(String(s).slice(0, 10) + 'T12:00'); return isNaN(d) ? '–' : dLong(d); };
export const ago = ts => {
  const m = Math.max(0, (Date.now() - ts) / 6e4);
  return m < 1 ? 'adesso' : m < 60 ? `${m | 0} min fa` : m < 1440 ? `${m / 60 | 0} h fa` : dShort(ts);
};
