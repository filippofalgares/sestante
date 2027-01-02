// Stato salvato sul dispositivo + piccoli aiuti di formattazione.
const KEY = 'sestante.v1';
const defaults = {
  keys: { fh: '', td: '', fa: '', ai: '' },
  lists: [
    { name: 'Principali', ids: ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'X:BTCUSDT', 'X:ETHUSDT'] },
    { name: 'Italia (USA)', ids: ['RACE', 'STLA', 'E', 'STM', 'EWI'] },
  ],
  list: 0, positions: [], alerts: [], signals: [], ops: [], ccy: 'EUR',
  chart: { type: 'candele', tf: '1G', ind: ['vol', 'sma20'] },
  compare: ['X:BTCUSDT', 'X:ETHUSDT'], recent: [], td: { day: '', n: 0 },
};
// Finestrella di un widget: legge i dati dell'app aperta a fianco e non li riscrive mai.
export const MINI = /^#mini\//.test(location.hash);
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
// Versione in uso: va cambiata insieme a `V` in sw.js.
export const VER = 51;
export const S = { ...structuredClone(defaults), ...saved };
// Due soli aspetti, scuro e chiaro. `look` serve alla versione 21, che senza ripartirebbe dal suo aspetto iniziale.
S.theme = S.theme === 'chiaro' ? 'chiaro' : 'scuro'; S.look = 21;
// Lingua dell'app e formato di numeri e date. Chi non l'ha mai scelta parte in italiano se il browser è in italiano, altrimenti in inglese.
// Chi usava già l'app con le sue chiavi, le sue posizioni o il suo profilo la ritrova in italiano, come prima.
export const LANGS = { it: 'Italiano', en: 'English', es: 'Español', fr: 'Français' };
if (!Object.hasOwn(LANGS, S.lang)) { const mio = Object.values(S.keys).some(Boolean) || S.positions.length || S.ops.length || S.me; S.lang = mio || /^it\b/i.test(navigator.language || '') ? 'it' : 'en'; if (S.lang === 'en') { [S.pac, S.pacp, S.lab].forEach(o => o && flip(o)); if (!saved.lists) S.lists.forEach((l, i) => { l.name = ['Main', 'Italy (USA)'][i]; }); } }
export const LANG = S.lang, LOC = { it: 'it-IT', en: 'en-GB', es: 'es-ES', fr: 'fr-FR' }[LANG];
export let dead = false; // dopo "Elimina tutti i dati" non si salva più nulla
export const hooks = { save: null, desk: null }; // sync.js e desktop.js si fanno avvisare quando qualcosa cambia
export const save = () => { if (dead || MINI) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} hooks.save?.(); hooks.desk?.(); };

export function exportData() {
  const { keys, td, me, backup, sy, ...rest } = S;
  return JSON.stringify(rest, null, 1);
}
export function importData(text) {
  const d = JSON.parse(text), okId = i => cleanId(i) === i && i, K = k => /^[a-z0-9]{1,12}$/.test(k) ? k : uid();
  if (!d || !Array.isArray(d.lists) || !d.lists.length) throw Error('formato non riconosciuto');
  S.lists = d.lists.map(l => ({ name: String(l.name).slice(0, 30), ids: (l.ids || []).filter(okId) }));
  S.list = 0;
  S.positions = (d.positions || []).filter(p => okId(p.id) && +p.qty > 0 && +p.cost >= 0).map(p => ({ k: K(p.k), id: p.id, qty: +p.qty, cost: +p.cost, ...(Array.isArray(p.b) && { b: p.b.filter(x => Array.isArray(x) && (x[0] === '' || /^\d{4}-\d\d-\d\d$/.test(x[0])) && +x[1] >= 0).slice(0, 600).map(x => [x[0], +x[1]]) }) }));
  S.alerts = (d.alerts || []).filter(a => okId(a.id) && +a.price > 0).map(a => ({ k: K(a.k), id: a.id, op: a.op === '<' ? '<' : '>', price: +a.price, hit: +a.hit || 0 }));
  // Avvisi più ricchi e diario: nelle copie vecchie non ci sono e restano quelli già presenti.
  if (Array.isArray(d.signals)) S.signals = d.signals.filter(a => a && okId(a.id) && ['var', 'news', 'utili', 'rsi', 'media'].includes(a.t)).map(a => ({ k: K(a.k), id: a.id, t: a.t, hit: +a.hit || 0, ...(a.op && { op: a.op === '<' ? '<' : '>' }), ...(+a.v > 0 && { v: +a.v }), ...(isFinite(a.n) && a.n !== null && { n: +a.n }), ...(a.w && { w: String(a.w).slice(0, 40) }), ...(a.day && { day: String(a.day).slice(0, 10) }), ...(a.done && { done: String(a.done).slice(0, 10) }) })).filter(a => a.t === 'news' || a.t === 'utili' ? a.t === 'news' || a.n >= 0 : a.op && (a.t === 'media' ? a.n > 0 : a.v > 0));
  if (Array.isArray(d.ops)) S.ops = d.ops.filter(o => o && okId(o.id) && /^\d{4}-\d\d-\d\d$/.test(o.d) && +o.qty > 0 && +o.price >= 0).map(o => ({ k: K(o.k), id: o.id, ...(o.s && { s: 1 }), ...(o.o && { o: 1 }), d: o.d, qty: +o.qty, price: +o.price, fee: Math.max(0, +o.fee || 0), ...(o.n && { n: String(o.n).slice(0, 120) }) }));
  save();
}

// Numeri già scritti nei calcolatori: in inglese la virgola separa le migliaia, nelle altre lingue i decimali.
function flip(o) { for (const k in o) if (typeof o[k] === 'string' && /^-?\d[\d.,]*$/.test(o[k])) o[k] = o[k].replace(/[.,]/g, c => c === '.' ? ',' : '.'); }
export function setLang(l) { if (!Object.hasOwn(LANGS, l)) return; if ((l === 'en') !== (LANG === 'en')) [S.pac, S.pacp, S.lab, S.me && { get rate() { return S.me.rate; }, set rate(v) { S.me.rate = v; } }].forEach(o => o && flip(o)); S.lang = l; save(); }

// Copia completa, chiavi comprese: esce dall'app solo cifrata (vedi profilo.js).
export function exportAll() { const { td, sy, ...rest } = S; return JSON.stringify({ v: VER, at: Date.now(), dati: rest, nomi: JSON.parse(localStorage.getItem('sestante.names') || '{}') }); }
export function importAll(text) {
  const { dati: d, nomi } = JSON.parse(text), plain = v => v && typeof v === 'object' && !Array.isArray(v), next = {}; if (!plain(d) || !plain(d.keys)) throw Error('formato non riconosciuto');
  const { keys, lists, positions, alerts, signals = [], ops = [], me, td, sy, ...rest } = d; importData(JSON.stringify({ lists, positions, alerts, signals, ops }));
  for (const [k, v] of Object.entries(rest)) if (!(k in defaults) || (typeof v === typeof defaults[k] && Array.isArray(v) === Array.isArray(defaults[k]))) next[k] = v;
  for (const k of Object.keys(S)) if (!['keys', 'lists', 'list', 'positions', 'alerts', 'signals', 'ops', 'td', 'sy'].includes(k)) delete S[k];
  Object.assign(S, structuredClone(defaults), { lists: S.lists, positions: S.positions, alerts: S.alerts, signals: S.signals, ops: S.ops, td: S.td }, next, { list: 0, keys: Object.fromEntries(Object.keys(defaults.keys).map(k => [k, typeof keys[k] === 'string' ? keys[k].trim() : ''])) });
  if (plain(me)) S.me = Object.fromEntries(Object.entries(me).map(([k, v]) => [k, k === 'at' ? +v || Date.now() : String(v ?? '').slice(0, 2000)])); save();
  if (plain(nomi)) localStorage.setItem('sestante.names', JSON.stringify(Object.fromEntries(Object.entries(nomi).filter(([k, v]) => cleanId(k) === k && typeof v === 'string'))));
}
export function wipe() { dead = true; Object.keys(localStorage).filter(k => k.startsWith('sestante.')).forEach(k => localStorage.removeItem(k)); try { indexedDB.deleteDatabase('sestante'); } catch {} }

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
  nf[k] ??= new Intl.NumberFormat(LOC, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always', signDisplay: sign ? 'exceptZero' : 'auto' });
  return nf[k].format(v);
};
export const dec = p => { p = Math.abs(p); return p >= 1 || !p ? 2 : p >= .01 ? 4 : 8; };
export const price = (v, id = '') => num(v, isFx(id) ? (Math.abs(v) >= 20 ? 2 : 4) : dec(v));
export const pct = v => v == null || !isFinite(v) ? '–' : num(v, 2, true) + '%';
const UNITS = { it: [' bln', ' mld', ' mln', ' mila'], en: ['T', 'B', 'M', 'K'], es: [' bill.', ' mil M', ' M', ' mil'], fr: [' Bn', ' Md', ' M', ' k'] }[LANG].map((s, i) => [10 ** (12 - 3 * i), s]);
export const big = v => {
  if (v == null || !isFinite(v)) return '–';
  const a = Math.abs(v);
  for (const [n, s] of UNITS) if (a >= n) return num(v / n, 2) + s;
  return num(v, a < 10 && a % 1 ? 2 : 0);
};
const df = o => { const f = new Intl.DateTimeFormat(LOC, o); return t => f.format(t); };
// Come `df`, ma accetta anche date scritte come testo.
export const dateFmt = o => { const f = new Intl.DateTimeFormat(LOC, o); return t => { const d = new Date(t); return isNaN(d) ? '–' : f.format(d); }; };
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
