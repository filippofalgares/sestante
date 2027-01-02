// Fonti dati. Finnhub: azioni USA, notizie, fondamentali. Twelve Data: storico azioni e cambi.
// Binance: crypto. Frankfurter: cambi di riferimento BCE.
import { S, MINI, save, isX, isStock, isFx, cleanId, dead } from './store.js';
import * as D0 from './demo.js';
import { demo, inDemo } from './demo.js';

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
// `bg` è la quota lasciata al lavoro di sfondo (priorità 5 in su), `fg` quella dei prezzi a schermo (priorità 4): il resto è riservato a ciò che l'utente apre.
// `perSec` limita solo le raffiche: sotto quella soglia le richieste partono insieme.
function limiter(perMin, perSec, bg = perMin, times = [], fg = bg) {
  const q = []; let busy = false, pausedTo = 0, wake;
  // Dorme fino al momento giusto; una richiesta nuova o diventata urgente la sveglia prima.
  const nap = ms => new Promise(r => { wake = r; setTimeout(r, Math.min(ms, 5000)); });
  async function run() {
    if (busy) return; busy = true; await sleep(0); // il tempo di mettere in ordine le richieste nate insieme
    while (q.length) {
      const now = Date.now();
      while (times.length && now - times[0] > 60500) times.shift();
      const wait = Math.max(pausedTo - now, times.length >= perMin ? 60500 - (now - times[0]) : 0);
      if (wait > 0) { await nap(wait); continue; }
      q.sort((a, b) => a.pr - b.pr || a.n - b.n);
      if (q[0].skip?.()) { q.shift().ok(null); continue; }
      const pr = q[0].pr, cap = pr > 4 ? bg : fg; if (pr >= 4 && times.length >= cap) { await nap(60501 - (now - times[times.length - cap])); continue; }
      const top = pr >= 4 ? Math.ceil(perSec * (pr > 4 ? .6 : .8)) : perSec, burst = 1000 - (now - (times[times.length - top] ?? 0)); if (burst > 0) { await nap(burst); continue; }
      const j = q.shift(); times.push(now);
      j.fn().then(j.ok, e => { if (e.kind === 'limite') pausedTo = Date.now() + 15000; j.no(e); });
    }
    busy = false;
  }
  let n = 0;
  const add = (fn, pr = 5, skip, key) => new Promise((ok, no) => { q.push({ fn, pr, ok, no, skip, key, n: n++ }); wake?.(); run(); });
  // Se una richiesta in coda diventa urgente, passa avanti.
  add.bump = (key, pr) => { const j = q.find(j => j.key === key); if (j && j.pr > pr) { j.pr = pr; wake?.(); } };
  add.idle = () => !q.length;
  add.times = times;
  add.eta = () => { const now = Date.now(); return q.length ? Math.ceil(Math.max(pausedTo - now, times.length >= perMin ? 60500 - (now - times[0]) : 0, 0) / 1000) : 0; };
  return add;
}
const recent = a => (Array.isArray(a) ? a : []).filter(t => t <= Date.now() && Date.now() - t < 60500);
let fhPast; try { fhPast = JSON.parse(localStorage.getItem('sestante.fhq')); } catch {}
const fhQ = limiter(55, 25, 42, recent(fhPast), 50), tdQ = limiter(8, 8, 8, recent(S.td.times)), bnQ = limiter(300, 40);
// Richieste di sfondo ancora disponibili in questo minuto.
export const spare = () => 42 - recent(fhQ.times).length;

// ---- Memoria delle risposte ----
// In memoria e sul dispositivo (IndexedDB). Un dato scaduto si può mostrare subito mentre arriva quello nuovo.
const db = (() => {
  let con;
  const open = () => con ??= new Promise((ok, no) => {
    const r = indexedDB.open('sestante', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('v'); r.result.createObjectStore('t'); };
    r.onsuccess = () => { r.result.onclose = r.result.onversionchange = () => { con = null; }; ok(r.result); }; r.onerror = () => no(r.error);
  });
  // Se il deposito non risponde o è pieno si va avanti senza: è solo una scorciatoia.
  const tx = async (mode, fn) => { try { const t = (await open()).transaction(['v', 't'], mode); return await new Promise((ok, no) => { const r = fn(t.objectStore('v'), t.objectStore('t')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); } catch { con = null; } };
  // Letture e scritture nate insieme viaggiano insieme: una schermata con quaranta titoli fa un solo giro.
  let asks = null, puts = new Map(), due = 0;
  const pull = async () => { const L = asks; asks = null; const end = () => L.forEach(x => x[1]()), t = setTimeout(end, 400); await tx('readonly', v => { L.forEach(([id, ok]) => { v.get(id).onsuccess = e => ok(e.target.result); }); }); clearTimeout(t); end(); };
  const push = () => { clearTimeout(due); due = 0; if (!puts.size) return; const L = puts; puts = new Map(); return tx('readwrite', (v, t) => { L.forEach((e, id) => { v.put(e, id); t.put(e.t, id); }); }); };
  addEventListener('pagehide', push); document.addEventListener('visibilitychange', () => { if (document.hidden) push(); });
  return {
    get: id => puts.has(id) ? Promise.resolve(puts.get(id)) : new Promise(ok => { if (!asks) { asks = []; queueMicrotask(pull); } asks.push([id, ok]); }),
    put: (id, e) => { puts.set(id, e); due ||= setTimeout(push, 250); },
    clear: () => { puts.clear(); return tx('readwrite', (v, t) => { v.clear(); t.clear(); }); },
    // Tiene al massimo 400 risposte e nessuna più vecchia di due settimane.
    async prune() {
      const ks = await tx('readonly', (v, t) => t.getAllKeys()), ts = await tx('readonly', (v, t) => t.getAll()); if (!ks || ks.length !== ts?.length) return;
      const del = ks.map((k, i) => [k, ts[i]]).sort((a, b) => b[1] - a[1]).filter(([, t], i) => i >= 400 || Date.now() - t > 12096e5);
      if (del.length) await tx('readwrite', (v, t) => { del.forEach(([k]) => { v.delete(k); t.delete(k); }); });
    },
  };
})();
setTimeout(db.prune, 15000);

// A borsa chiusa prezzi e storico non cambiano: ciò che è stato letto dopo la chiusura vale fino alla riapertura.
// Ore in tempo universale, larghe quanto basta per l'ora legale e quella solare di New York.
const HR = 36e5, DAY = 864e5;
function shut(t, from, to) {
  const now = Date.now(); if (!t || t > now || now - t > 4 * DAY) return false;
  for (let d = Math.floor(t / DAY) - 1; d * DAY <= now; d++) { const w = (d + 4) % 7; if (w > 0 && w < 6 && t < d * DAY + to * HR && now > d * DAY + from * HR) return false; }
  return true;
}
// I cambi si fermano dal venerdì sera alla domenica sera.
const weekend = t => { const f = DAY + 22.25 * HR, k = Math.floor((t - f) / (7 * DAY)); return t <= Date.now() && Date.now() < f + k * 7 * DAY + 46.5 * HR; };
const still = id => isFx(id) ? weekend : t => shut(t, 13.3, 22.5);
// Le quotazioni contano anche gli scambi prima e dopo l'orario. Per prudenza si ricontrollano comunque dopo sei ore.
const calm = (id, q) => isStock(id) && q.at > Date.now() - 6 * HR && shut(q.at, 8, 25);

const mem = new Map(), watchers = new Set();
// Esegue fn e dice quali dati scaduti ha usato, con la promessa di quelli nuovi.
export async function watch(fn) { const old = []; watchers.add(old); try { return { out: await fn(), old }; } finally { watchers.delete(old); } }
// `still` dice se un dato scaduto è comunque ancora quello giusto.
// `id` identifica il contenuto anche quando cambiano le date nella richiesta; `old` è l'età massima mostrabile durante l'aggiornamento.
async function read(key, ttl, fn, { id = key, old = 0, disk = false, join, still } = {}) {
  let e = mem.get(id);
  if (!e) {
    const d = disk ? await db.get(id) : null; e = mem.get(id);
    if (!e) { if (mem.size > 400) for (const [k, x] of mem) { if (!x.p) mem.delete(k); if (mem.size <= 300) break; } mem.set(id, e = d && d.t <= Date.now() ? { ...d } : {}); }
  }
  const age = Date.now() - e.t, has = 'v' in e;
  if (has && e.k === key && (age < ttl || still?.(e.t))) return { v: e.v, t: e.t };
  if (e.p && e.pk === key) join?.();
  else {
    const p = fn().then(v => { if (e.p === p) { e.k = key; e.t = Date.now(); e.v = v; if (disk) db.put(id, { k: key, t: e.t, v }); } return v; }).finally(() => { if (e.p === p) e.p = null; });
    p.catch(() => {}); e.p = p; e.pk = key;
  }
  const p = e.p;
  if (has && age < old) { watchers.forEach(w => w.push({ p, t: e.t })); return { v: e.v, t: e.t, fresh: p }; }
  return { v: await p, t: Date.now() };
}
export const clearCache = () => { mem.clear(); db.clear(); };

const M = 6e4, H = 36e5, D = 864e5;
// Per i grafici: fin dove si può mostrare quello vecchio mentre arriva il nuovo (copre un fine settimana lungo).
export const OLD = 4 * D;
export function fh(path, params = {}, { ttl = 0, pr = 3, skip, id, old, disk = true, pick, onFresh } = {}) {
  if (demo()) return D0.answer(path, params).catch(() => null).then(r => { if (!r) throw new ApiError('manca-fh', !params.symbol || inDemo(params.symbol) ? 'Serve la chiave gratuita Finnhub.' : 'Questo titolo non è tra i dati di esempio. Serve la chiave gratuita Finnhub.'); return pick ? pick(r) : r; });
  if (!S.keys.fh) return Promise.reject(new ApiError('manca-fh', 'Serve la chiave gratuita Finnhub.'));
  const qs = new URLSearchParams(params);
  const go = () => fhQ(() => getJson(`https://finnhub.io/api/v1/${path}?${qs}&token=${encodeURIComponent(S.keys.fh)}`), pr, skip, path + qs);
  if (!ttl) return go();
  const join = () => fhQ.bump(path + qs, pr); join();
  return read('fh' + path + qs, ttl, pick ? () => go().then(pick) : go, { id: id && 'fh' + id, old, disk, join }).then(r => { if (onFresh) r.fresh?.then(onFresh, () => {}); return r.v; });
}
const utcDay = () => new Date().toISOString().slice(0, 10);
export const tdUsed = () => S.td.day === utcDay() ? S.td.n : 0;
// Secondi di attesa per il limite gratuito al minuto dello storico.
export const tdEta = () => tdQ.eta();
const tdWant = new Map();
function td(params, ttl, alive = () => true, opt) {
  if (!S.keys.td) return Promise.reject(new ApiError('manca-td', 'Serve la chiave gratuita Twelve Data per lo storico.'));
  const qs = new URLSearchParams(params);
  // Una richiesta in coda parte solo se qualcuno la sta ancora aspettando.
  const key = '' + qs, w = tdWant.get(key) || []; w.push(alive); tdWant.set(key, w.slice(-8));
  return read('td' + qs, ttl, () => tdQ(async () => {
    S.td = { day: utcDay(), n: tdUsed() + 1, times: tdQ.times.slice(-8) }; save();
    const b = await getJson(`https://api.twelvedata.com/time_series?${qs}&apikey=${encodeURIComponent(S.keys.td)}`);
    if (b.status === 'error') {
      const k = { 401: 'chiave', 403: 'piano', 429: 'limite' }[b.code] || 'fonte';
      throw new ApiError(k, { chiave: 'Chiave Twelve Data non valida.', piano: 'Storico non incluso nel piano gratuito.', limite: 'Limite Twelve Data raggiunto (8 al minuto, 800 al giorno).', fonte: 'Storico non disponibile per questo simbolo.' }[k]);
    }
    return b;
  }, 5, () => !tdWant.get(key).some(f => f())).then(b => { if (!b) throw new ApiError('annullato', 'Richiesta annullata.'); return b; }), opt);
}
// Le date nella richiesta cambiano ogni giorno: conta l'ampiezza del periodo.
const span = (from, to = Date.now()) => Math.round((new Date(to) - new Date(from)) / D);
export const bn = (path, params, ttl = 0, opt = {}) => {
  const u = `https://data-api.binance.vision/api/v3/${path}?${new URLSearchParams(params)}`;
  return ttl ? read(u, ttl, () => bnQ(() => getJson(u)), opt).then(r => opt.info ? r : r.v) : bnQ(() => getJson(u));
};
// Opzioni su crypto, senza chiave. Poche richieste insieme e, se la fonte rifiuta per un attimo, si riprova.
const drQ = limiter(120, 5);
export const dr = (path, params, ttl, opt) => { const u = `https://www.deribit.com/api/v2/public/${path}?${new URLSearchParams(params)}`; const go = (n = 0) => drQ(() => getJson(u)).then(r => r.result, async e => { if (n > 1 || !/fonte|limite/.test(e.kind)) throw e; await sleep(1200 * (n + 1)); return go(n + 1); });
  return read(u, ttl, () => go(), opt); };
// Tassi ufficiali: Fed (via DBnomics e Fed di New York) e BCE. Si tengono solo gli ultimi cinque anni.
const slowJson = async (u, ok = r => r.json()) => { let r; try { r = await fetch(u, { signal: AbortSignal.timeout(40000) }); } catch { throw new ApiError('rete', 'Fonte non raggiungibile. Controlla la connessione.'); } if (!r.ok) throw new ApiError('fonte', `La fonte ha risposto con un errore (${r.status}).`); return ok(r); };
const TCM = { M1: 1 / 12, M3: .25, M6: .5, Y1: 1, Y2: 2, Y3: 3, Y5: 5, Y7: 7, Y10: 10, Y20: 20, Y30: 30 };
// In CSV pesa 210 kB invece di 990. Lì uno zero risulta mancante: qui va bene, negli ultimi cinque anni non ce ne sono.
const TCQ = 'https://api.db.nomics.world/v22/series/FED/H15?limit=60&observations=1&metadata=false&format=csv&dimensions=' + encodeURIComponent('{"FREQ":["21"],"INSTRUMENT":["TCMNOM"]}');
export const treasury = (old = 0, ttl = 12 * H) => read('tcm', ttl, () => slowJson(TCQ, r => r.text()).then(t => {
  const L = t.trim().split(/\r?\n/), M = [...L[0].matchAll(/RIFLGFC([MY])(\d\d)_N\.WF/g)].map(m => TCM[m[1] + +m[2]]), P = M.map(() => []);
  for (const l of L.slice(-300)) { const c = l.split(','); for (let i = 0; i < M.length; i++) { const v = parseFloat(c[i + 1]); if (/^\d{4}-/.test(c[0]) && isFinite(v)) P[i].push([c[0], v]); } }
  const v = M.map((y, i) => ({ y, p: P[i].slice(-260) })).filter(s => s.y && s.p.length).sort((a, b) => a.y - b.y); if (v.length < 5) throw new ApiError('fonte', 'I rendimenti dei Treasury non sono disponibili in questo momento.'); return v;
}), { old, disk: true });
export const nyfed = () => read('nyfed', H, () => slowJson('https://markets.newyorkfed.org/api/rates/all/latest.json'), { old: 4 * 24 * H, disk: true }).then(r => r.v);
const ECB = { KEY: ['FM/D.U2.EUR.4F.KR.DFR+MRR_FR+MLFR.LEV', 6, 2], EST: ['EST/B.EU000A2X2A25.WT', 2, 5], EUB: ['FM/M.U2.EUR.RT.MM.EURIBOR3MD_+EURIBOR6MD_+EURIBOR1YD_.HSTA', 6, 13], GOV: ['IRS/M.IT+DE+FR+ES+PT+GR.L.L40.CI.0000.EUR.N.Z', 2, 61], BR: ['YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_3M+SR_6M+SR_9M+SR_1Y', 7, 5], YC: ['YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_3M+SR_1Y+SR_2Y+SR_3Y+SR_5Y+SR_7Y+SR_10Y+SR_15Y+SR_20Y+SR_30Y', 7, 262] };
export const ecbData = (k, old = 0, ttl = (k === 'GOV' || k === 'EUB' ? 12 : 3) * H) => read('ecb-' + k, ttl, () => slowJson(`https://data-api.ecb.europa.eu/service/data/${ECB[k][0]}?lastNObservations=${ECB[k][2]}&format=csvdata&detail=dataonly`, r => r.text()).then(t => {
  const m = new Map(), L = t.trim().split(/\r?\n/).slice(1).map(l => l.split(',')); for (const c of L) { const n = c[0].split('.')[ECB[k][1]], v = parseFloat(c.at(-1)); if (n && isFinite(v)) (m.get(n) || m.set(n, []).get(n)).push([c.at(-2), v]); }
  const v = [...m].map(([n, p]) => { const y = n.match(/^SR_(\d+)([MY])$/); return { n, ...(y ? { y: y[2] === 'M' ? y[1] / 12 : +y[1] } : {}), p: p.sort((a, b) => a[0] < b[0] ? -1 : 1) }; }); if (!v.length) throw new ApiError('fonte', 'La BCE non ha restituito dati.'); return k === 'YC' ? v.sort((a, b) => a.y - b.y) : v;
}), { old, disk: true });
// Rendimenti giornalieri dei Treasury fino a un anno e Fed funds con l'intervallo deciso: servono a stimare le prossime mosse.
const FDQ = 'https://api.db.nomics.world/v22/series?observations=1&metadata=false&format=csv&series_ids=' + encodeURIComponent(['M01', 'M03', 'M06', 'Y01'].map(m => `FED/H15/RIFLGFC${m}_N.B`).join(',')), ymdAgo = n => new Date(Date.now() - n * D).toISOString().slice(0, 10);
export const fedCurve = (old = 0) => read('fedc', 6 * H, async () => {
  const [t, e] = await Promise.all([slowJson(FDQ, r => r.text()), slowJson(`https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=${ymdAgo(270)}&endDate=${ymdAgo(0)}`)]), L = t.trim().split(/\r?\n/), M = [...L[0].matchAll(/RIFLGFC([MY])(\d\d)_N\.B/g)].map(m => TCM[m[1] + +m[2]]);
  const R = (e.refRates || []).filter(r => r.type === 'EFFR' && isFinite(r.percentRate) && isFinite(r.targetRateTo)).map(r => [r.effectiveDate, r.percentRate, r.targetRateFrom, r.targetRateTo]).sort((a, b) => a[0] < b[0] ? -1 : 1);
  const P = L.slice(1).slice(-190).map(l => l.split(',')).map(c => [c[0], M.map((y, i) => [y, parseFloat(c[i + 1])]).filter(p => isFinite(p[1])).sort((a, b) => a[0] - b[0])]).filter(x => x[1].length === 4 && R[0]?.[0] <= x[0]);
  if (P.length < 20) throw new ApiError('fonte', 'I rendimenti dei Treasury non sono disponibili in questo momento.'); return { P, R };
}, { old, disk: true });
// Posizioni sui futures americani: fotografia settimanale della CFTC. `l`, `s`: fondi al rialzo e al ribasso; `c…`: aziende del settore; `n…`: piccoli operatori.
const COTC = { d: 'report_date_as_yyyy_mm_dd', c: 'cftc_contract_market_code', o: 'open_interest_all', l: 'noncomm_positions_long_all', s: 'noncomm_positions_short_all', cl: 'comm_positions_long_all', cs: 'comm_positions_short_all', nl: 'nonrept_positions_long_all', ns: 'nonrept_positions_short_all' };
const cotQ = q => slowJson('https://publicreporting.cftc.gov/resource/6dca-aqww.json?' + new URLSearchParams(Object.entries(q).map(([k, v]) => ['$' + k, v]))), cotR = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === 'd' ? v.slice(0, 10) : k === 'c' ? v : +v])), COTS = k => k.map(x => `${COTC[x]} as ${x}`).join(',');
export const cot = (codes, old = 0) => read('cot', 6 * H, async () => {
  const IN = `${COTC.c} in(${codes.map(c => `'${c}'`).join(',')})`, [A, B] = await Promise.all([cotQ({ select: `${COTC.c} as c,max(${COTC.l}-${COTC.s}) as hi,min(${COTC.l}-${COTC.s}) as lo`, where: `${COTC.d}>'${ymdAgo(1096)}' and ${IN}`, group: 'c' }), cotQ({ select: COTS(['d', 'c', 'l', 's']), where: `${COTC.d}>'${ymdAgo(45)}' and ${IN}`, order: 'd DESC', limit: 400 })]), out = {};
  for (const r of B.map(cotR)) { const o = out[r.c] ??= {}; if (!o.now) o.now = r; else o.was ??= r; } for (const a of A) if (out[a.c]) Object.assign(out[a.c], { hi: +a.hi, lo: +a.lo });
  if (!Object.keys(out).length) throw new ApiError('fonte', 'Le posizioni sui futures non sono disponibili in questo momento.'); return out;
}, { old, disk: true });
export const cotOne = (code, old = 0) => read('cot-' + code, 6 * H, async () => {
  const L = (await cotQ({ select: COTS(['d', 'o', 'l', 's', 'cl', 'cs', 'nl', 'ns']), where: `${COTC.d}>'${ymdAgo(1096)}' and ${COTC.c}='${code}'`, order: 'd', limit: 200 })).map(cotR); if (L.length < 2) throw new ApiError('fonte', 'Le posizioni sui futures non sono disponibili in questo momento.'); return L;
}, { old, disk: true });
// Inflazione, crescita, lavoro e debito dei Paesi. `e`: BCE, con la posizione del Paese nel codice. `d`: istituti nazionali e OCSE, via DBnomics.
const OC = (s, L) => Object.fromEntries(L.map(([k, c]) => [k, s.replace('*', c)])), MACRO = {
  inflazione: { e: ['HICP/M.IT+DE+FR+ES+U2.N.000000.4D0.ANR', 2], d: { US: 'BEA/NIPA-T20804/DPCERG-M', GB: 'ONS/MM23/D7G7.M', JP: 'STATJP/CPIm/001', ...OC('OECD/DSD_PRICES@DF_PRICES_ALL/*.M.N.CPI.PA._T.N.GY', [['CN', 'CHN'], ['CA', 'CAN'], ['CH', 'CHE']]) }, yoy: ['US', 'JP'] },
  pil: { e: ['MNA/Q.Y.IT+DE+FR+ES+I10.W2.S1.S1.B.B1GQ._Z._Z._Z.XDC+EUR.LR.GY', 3], d: { US: 'BEA/NIPA-T10111/A191RO-Q', GB: 'ONS/PN2/IHYR.Q', ...OC('OECD/DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD/Q.Y.*.S1.S1.B1GQ._Z._Z._Z.PC.L.GY.T0102', [['JP', 'JPN'], ['CN', 'CHN'], ['CA', 'CAN'], ['CH', 'CHE']]) } },
  lavoro: { e: ['LFSI/M.IT+DE+FR+ES+U2+US+JP.S.UNEHRT.TOTAL0.15_74.T', 2], d: { GB: 'ONS/LMS/MGSX.M', CA: 'OECD/DSD_LFS@DF_IALFS_UNE_M/CAN.UNE_LF_M.PT_LF_SUB._Z.Y._T.Y_GE15._Z.M' } },
  dieci: { e: ['IRS/M.IT+DE+FR+ES.L.L40.CI.0000.EUR.N.Z', 2], d: OC('OECD/DSD_STES@DF_FINMARK/*.M.IRLT.PA._Z._Z._Z._Z.N', [['US', 'USA'], ['GB', 'GBR'], ['JP', 'JPN'], ['CN', 'CHN'], ['CA', 'CAN'], ['CH', 'CHE'], ['U2', 'EA20']]) },
  tre: { e: ['FM/M.U2.EUR.RT.MM.EURIBOR3MD_.HSTA', 2], d: OC('OECD/DSD_STES@DF_FINMARK/*.M.IR3TIB.PA._Z._Z._Z._Z.N', [['US', 'USA'], ['GB', 'GBR'], ['JP', 'JPN'], ['CN', 'CHN'], ['CA', 'CAN'], ['CH', 'CHE']]) },
  debito: { e: ['GFS/Q.N.IT+DE+FR+ES+I10.W0.S13.S1.C.L.LE.GD.T._Z.XDC_R_B1GQ_CY._T.F.V.N._T', 3], d: OC('IMF/WEO:2025-04/*.GGXWDG_NGDP.pcent_gdp', [['US', 'USA'], ['GB', 'GBR'], ['JP', 'JPN'], ['CN', 'CHN'], ['CA', 'CAN'], ['CH', 'CHE']]), to: '2024' },
};
// Torna { Paese: [[periodo, valore], …] }. Gli indici dei prezzi diventano variazione rispetto a un anno prima.
export const macro = (k, src, old = 0, ttl = 12 * H) => read(`macro-${k}-${src}`, ttl, async () => {
  const M = MACRO[k], out = {};
  if (src === 'e') { const t = await slowJson(`https://data-api.ecb.europa.eu/service/data/${M.e[0]}?startPeriod=1999-01&format=csvdata&detail=dataonly`, r => r.text()); for (const l of t.trim().split(/\r?\n/).slice(1)) { const c = l.split(','), n = c[0].split('.')[M.e[1]], v = parseFloat(c.at(-1)); if (n && isFinite(v)) (out[n === 'I10' ? 'U2' : n] ??= []).push([c.at(-2), v]); } Object.values(out).forEach(p => p.sort((a, b) => a[0] < b[0] ? -1 : 1)); }
  else { const r = await slowJson(`https://api.db.nomics.world/v22/series?observations=1&metadata=false&series_ids=${encodeURIComponent(Object.values(M.d).join(','))}`), by = new Map((r.series?.docs || []).map(s => [`${s.provider_code}/${s.dataset_code}/${s.series_code}`, s]));
    for (const [n, id] of Object.entries(M.d)) { const s = by.get(id); if (!s) continue; let p = s.period.map((d, i) => [d, s.value[i]]).filter(x => typeof x[1] === 'number' && (!M.to || x[0] <= M.to)); if (M.yoy?.includes(n)) { const m = new Map(p); p = p.map(([d, v]) => [d, (v / m.get(`${d.slice(0, 4) - 1}${d.slice(4)}`) - 1) * 100]).filter(x => isFinite(x[1])); } p = p.filter(x => x[0] >= '1999'); if (p.length) out[n] = p; } }
  if (!Object.keys(out).length) throw new ApiError('fonte', 'I dati economici non sono disponibili in questo momento.'); return out;
}, { old, disk: true });
// La BCE risponde in 3-9 secondi: a schermo fermo si preparano in disparte i dati ufficiali, quattro alla volta, al massimo ogni tre giorni.
// Così tassi, economia e schede dei Paesi si aprono subito. Non si fa con il risparmio dati attivo o una rete lenta.
export async function ready() {
  const c = navigator.connection; if (c?.saveData || /2g|3g/.test(c?.effectiveType || '')) return; const K = Object.keys(MACRO), T = 3 * D;
  const jobs = [...['KEY', 'GOV', 'YC', 'EUB', 'EST', 'BR'].map(k => () => ecbData(k, 0, T)), ...K.map(k => () => macro(k, 'e', 0, T)), ...K.map(k => () => macro(k, 'd', 0, T)), () => treasury(0, T)]; let bad = 0;
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length && bad < 3) { while (document.hidden || !navigator.onLine) await sleep(5000); await jobs.shift()().catch(() => { bad++; }); } }));
}
// Un anno di storico dei titoli dell'utente, uno ogni 20 secondi e solo se la quota gratuita è libera: grafici, rischio e confronti non aspettano più.
export async function warm(ids) {
  if (!S.keys.td) return; for (const id of ids) {
    while (document.hidden || !navigator.onLine || !tdQ.idle() || recent(tdQ.times).length > 3) await sleep(5000); if (tdUsed() > 250) return;
    const n = tdUsed(); await candles(id, '1A', undefined, 0, 20 * H).catch(() => {}); if (tdUsed() !== n) await sleep(20000);
  }
}
export const ecbInfo = (from, base, symbols, old = 0) =>
  read('ecb' + from + base + symbols, 30 * M, () => getJson(`https://api.frankfurter.dev/v1/${from}..?base=${base}${symbols ? '&symbols=' + symbols : ''}`), { id: 'ecb' + span(from) + base + symbols, old, disk: true });
export const ecb = (...a) => ecbInfo(...a).then(r => r.v);

export const api = {
  news: (cat, pr) => fh('news', { category: cat }, { ttl: 45e3, pr, old: 3 * D }),
  companyNews: (s, from, to, pr) => fh('company-news', { symbol: s, from, to }, { ttl: 2 * M, pr, old: 3 * D, id: `cn${s} ${span(from, to)}` }),
  profile: s => fh('stock/profile2', { symbol: s }, { ttl: 24 * H, pr: 2, old: 14 * D }),
  metric: (s, pr = 3, onFresh) => fh('stock/metric', { symbol: s, metric: 'all' }, { ttl: 12 * H, pr, old: 7 * D, onFresh, pick: r => ({ metric: r.metric || {} }) }),
  // Multipli di fine trimestre, dal più vecchio; se mancano si usano quelli annuali.
  multiples: s => fh('stock/metric', { symbol: s, metric: 'all' }, { ttl: 24 * H, pr: 1, old: 14 * D, id: 'mul' + s, pick: r => {
    const q = r.series?.quarterly || {}, a = r.series?.annual || {}, m = r.metric || {}, f = L => (Array.isArray(L) ? L : []).filter(x => x?.period && Number.isFinite(x.v)).map(x => [x.period, +x.v.toFixed(2)]).sort((x, y) => x[0] < y[0] ? -1 : 1).slice(-120), two = (x, y) => { const p = f(x); return p.length >= 4 ? p : f(y); };
    return { s: { pe: two(q.peTTM, a.pe), ps: two(q.psTTM, a.ps), pb: two(q.pb, a.pb), pc: two(q.pfcfTTM, a.pfcf) }, m: { pe: m.peTTM ?? m.peBasicExclExtraTTM, ps: m.psTTM, pb: m.pb ?? m.pbQuarterly, pc: m.pfcfShareTTM } };
  } }),
  recs: s => fh('stock/recommendation', { symbol: s }, { ttl: 12 * H, old: 7 * D }),
  earnings: s => fh('stock/earnings', { symbol: s }, { ttl: 12 * H, old: 7 * D }),
  peers: s => fh('stock/peers', { symbol: s }, { ttl: 24 * H, old: 14 * D }),
  insider: s => fh('stock/insider-transactions', { symbol: s }, { ttl: 6 * H, old: 7 * D }),
  filings: s => fh('stock/filings', { symbol: s }, { ttl: 6 * H, old: 7 * D }),
  statements: (s, freq) => fh('stock/financials-reported', { symbol: s, freq }, { ttl: 24 * H, old: 14 * D, pick: r => ({ data: (r.data || []).slice(0, 4) }) }),
  search: q => fh('search', { q }, { ttl: H, pr: 0, disk: false }),
  status: () => fh('stock/market-status', { exchange: 'US' }, { ttl: M, pr: 1, disk: false }),
  calEarnings: (from, to) => fh('calendar/earnings', { from, to }, { ttl: 30 * M, pr: 1, old: 3 * D, id: 'ce' + span(from, to) }),
  yearEarnings: (symbol, from, to) => fh('calendar/earnings', { from, to, symbol }, { ttl: 6 * H, pr: 2, old: 3 * D, id: 'ye' + symbol }),
  nextEarnings: (symbol, from, to) => fh('calendar/earnings', { from, to, symbol }, { ttl: 6 * H, pr: 2, old: 3 * D, id: 'ne' + symbol }),
  calIpo: (from, to) => fh('calendar/ipo', { from, to }, { ttl: 6 * H, pr: 1, old: 3 * D, id: 'ci' + span(from, to) }),
  cryptoAll: () => bn('ticker/24hr', { type: 'MINI' }, 30e3, { old: 5 * M }),
};

// ---- Quotazioni ----
export const quotes = new Map();
try { for (const [k, v] of JSON.parse(localStorage.getItem('sestante.quotes')) || []) if (!v.demo && !(demo() && isStock(k))) quotes.set(k, { ...v, stale: !(Date.now() - v.at < 45e3 || calm(k, v)) }); } catch {}
export function persistQuotes() { if (dead || MINI) return; try { localStorage.setItem('sestante.quotes', JSON.stringify([...quotes].filter(x => !x[1].demo).slice(-150))); localStorage.setItem('sestante.fhq', JSON.stringify(recent(fhQ.times))); } catch {} }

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
const fromTicker = r => { failed.delete('X:' + r.symbol); setQuote('X:' + r.symbol, { p: +r.lastPrice, pc: +r.openPrice, o: +r.openPrice, h: +r.highPrice, l: +r.lowPrice, v: +r.quoteVolume, t: r.closeTime, at: Date.now() }); };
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
// Le crypto chieste nello stesso momento partono in una richiesta sola. Quelle sconosciute restano a parte, così non fanno fallire le altre.
let batch = null;
function snapX(ids) { if (!ids.length) return; if (!batch) { batch = new Set(); queueMicrotask(() => { const L = [...batch]; batch = null; snapCrypto(L.filter(i => !failed.has(i))); L.filter(i => failed.has(i)).forEach(i => snapCrypto([i])); }); } ids.forEach(i => batch.add(i)); }
export const waiting = id => !quotes.get(id) && !failed.has(id) && (isX(id) || (isStock(id) && (!!S.keys.fh || inDemo(id))));
// Un titolo che riceve scambi dal flusso ha già il prezzo giusto: la fotografia serve solo ogni cinque minuti, per apertura, massimo e minimo.
const flowing = (id, q) => isStock(id) && q.live && conn.fh === 'attivo' && Date.now() - (q.got || 0) < 6e4 && Date.now() - (q.at || 0) < 5 * M;
export function refreshQuotes(ids, maxAge = 0, pr = 4) {
  // Binance rifiuta tutta la richiesta se un simbolo compare due volte.
  const old = [...new Set(ids)].filter(id => { const q = quotes.get(id); return !q || !calm(id, q) && !(maxAge && flowing(id, q)) && (q.stale || Date.now() - (q.at || 0) >= maxAge); });
  snapX(old.filter(isX));
  if (S.keys.fh) old.filter(isStock).forEach(id => snapStock(id, pr));
  if (demo()) loadDemo();
}
// Prezzi di esempio: si leggono una volta sola. Con una chiave spariscono e lasciano il posto a quelli veri.
let put0 = null;
export const loadDemo = () => put0 ??= Promise.all(D0.DEMO.map(async id => { const q = await D0.quote(id); if (!demo()) return; quotes.set(id, q); emit('quote', id); })).catch(() => { put0 = null; });
export function dropDemo() { put0 = null; for (const [k, q] of quotes) if (q.demo) quotes.delete(k); }

// ---- Flussi WebSocket ----
export const conn = { fh: 'spento', bn: 'spento' };
function socket(name, url, { onOpen, onMsg, idle }) {
  let ws, tries = 0, timer, last = 0, on = false, born = 0;
  const set = s => { if (conn[name] !== s) { conn[name] = s; emit('conn', name); } };
  function open() {
    clearTimeout(timer);
    if (!on || (ws && ws.readyState < 2)) return;
    set('collego'); last = Date.now();
    const me = ws = new WebSocket(url());
    me.onopen = () => { if (me !== ws) return; born = Date.now(); set('attivo'); onOpen(); };
    me.onmessage = e => { if (me !== ws) return; last = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
    me.onclose = () => {
      if (me !== ws) return;
      ws = null; if (!on) return set('spento');
      // Una chiave gratuita regge un collegamento per volta: se un altro dispositivo lo prende, si riprova sempre più di rado.
      if (born && Date.now() - born > 30000) tries = 0; born = 0;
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
    for (const t of m.data) { if (!last[t.s] || t.t >= last[t.s].t) last[t.s] = t; if (t.s === near) emit('trade', { id: t.s, p: t.p, q: t.v, t: t.t }); }
    for (const s in last) {
      const q = quotes.get(s), t = last[s]; if (!q?.pc || t.t < (q.t || 0)) continue;
      setQuote(s, { p: t.p, t: t.t, live: true, got: Date.now(), h: Math.max(q.h || t.p, t.p), l: Math.min(q.l || t.p, t.p) });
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
// `near`: il titolo aperto, l'unico di cui serve ogni singolo scambio.
let near = null;
export function stream(ids, deep) {
  near = deep; ids = [...new Set(ids)]; wanted = new Set(ids);
  fhWant = new Set(ids.filter(isStock).slice(0, MAX_STREAM));
  bnWant = new Set(ids.filter(isX).map(i => i.slice(2).toLowerCase() + '@miniTicker'));
  if (deep && isX(deep)) { const s = deep.slice(2).toLowerCase(); bnWant.add(s + '@depth20').add(s + '@trade'); }
  if (S.keys.fh && fhWant.size && !MINI) fhS.start(); else fhS.stop();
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
// Usata da laboratorio ed esportazione, non compare tra i pulsanti dei grafici.
Object.defineProperty(TF, '4A', { value: { td: '1day', bn: '1d', n: [940, 940], step: 86400, ttl: 6 * H } });
const WARM = 60; // barre in più, così le medie partono già calcolate
// Con `old` può tornare prima lo storico già visto (stale) e poi, in `fresh`, avvisare che c'è quello nuovo.
// Sei mesi sono la coda dell'anno: una sola richiesta serve entrambi.
export async function candles(id, tf, alive, old = 0, ttl) {
  const c = TF[tf], x = isX(id) ? 1 : 0, show = c.n[x], step = Array.isArray(c.step) ? c.step[x] : c.step, size = TF[tf === '6M' ? '1A' : tf].n[x] + WARM, cut = L => L.length > show + WARM ? L.slice(-show - WARM) : L;
  if (x) {
    const i = await bn('klines', { symbol: id.slice(2), interval: c.bn, limit: size }, ttl ?? Math.min(c.ttl, 5 * M), { old, disk: true, info: true }), r = i.v;
    return { at: i.t, fresh: i.fresh, step, show, src: 'Binance', bars: cut(r).map(k => ({ time: k[0] / 1000, open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] })) };
  }
  if (isFx(id) && !S.keys.td) {
    const days = { '2H': 14, 'Max': 5500, '1G': 14, '1S': 14, '1M': 31, '6M': 183, '1A': 366, '5A': 1830 }[tf], d = new Date(Date.now() - days * 864e5);
    const base = id.slice(3, 6), to = id.slice(6), i = await ecbInfo(d.toISOString().slice(0, 10), base, to, old), r = i.v;
    const bars = Object.entries(r.rates).map(([k, v]) => ({ time: Date.parse(k) / 1000, open: v[to], high: v[to], low: v[to], close: v[to], volume: 0 }));
    return { at: i.t, fresh: i.fresh, step: 86400, show: bars.length, src: 'BCE, un valore al giorno', bars, daily: true };
  }
  if (inDemo(id)) {
    const bars = await D0.bars(id, tf).catch(() => { throw new ApiError('rete', 'I dati di esempio non si sono caricati. Controlla la connessione.'); });
    if (!bars) throw new ApiError('manca-td', 'I dati di esempio hanno un prezzo al giorno: scegli un periodo più lungo. Per quelli brevi serve la chiave gratuita Twelve Data.');
    return { at: Date.now(), step, show: Math.min(show, bars.length), src: 'Dati di esempio', bars, demo: true };
  }
  if (demo() && isStock(id)) throw new ApiError('manca-td', 'Questo titolo non è tra i dati di esempio. Serve la chiave gratuita Twelve Data.');
  const i = await td({ symbol: isFx(id) ? id.slice(3, 6) + '/' + id.slice(6) : id, interval: c.td, outputsize: size, timezone: 'UTC' }, ttl ?? c.ttl, alive, { old, disk: true, still: still(id) }), r = i.v;
  const bars = (r.values || []).slice(0, show + WARM).map(v => ({ time: Date.parse(v.datetime.length > 10 ? v.datetime.replace(' ', 'T') + 'Z' : v.datetime) / 1000, open: +v.open, high: +v.high, low: +v.low, close: +v.close, volume: +v.volume || 0 })).reverse();
  return { at: i.t, fresh: i.fresh, step, show, src: 'Twelve Data', bars };
}
export async function testKeys() {
  const out = {};
  if (S.keys.fh) out.fh = await fh('quote', { symbol: 'AAPL' }, { pr: 0 }).then(r => r.c ? 'Funziona' : 'Risposta vuota', e => e.message);
  if (S.keys.td) { out.td = await td({ symbol: 'AAPL', interval: '1day', outputsize: 1 }, 0).then(() => 'Funziona', e => e.message); }
  if (S.keys.fa) out.fa = await fetch('https://api.flyitalyadsb.com/v2/lat/45.46/lon/9.19/dist/30?fields=hex', { headers: { 'X-Api-Key': S.keys.fa }, signal: AbortSignal.timeout(15000) }).then(r => r.ok ? 'Funziona' : r.status === 401 ? 'Chiave non valida' : r.status === 429 ? 'Limite raggiunto, riprova tra un minuto' : 'La fonte non risponde', () => 'La fonte non risponde');
  if (S.keys.ai) out.ai = await import('./aiuto.js').then(m => m.client(S.keys.ai)).then(c => c.models.list({ limit: 1 })).then(() => 'Funziona', e => e.status === 401 ? 'Chiave non valida' : e.status ? `Errore ${e.status}` : 'Non raggiungibile');
  return out;
}
export { cleanId };
