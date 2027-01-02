import { VER, S, save, uid, cleanId, isX, isFx, isStock, label, ccyOf, cryptoParts, h, raw, safeUrl, num, price, pct, big, hm, hms, day, when, daysAgo, ymd, ago, exportData, importData, LOC, LANG, LANGS, setLang } from './store.js';
import { api, candles, ecb, watch, spare, OLD, quotes, failed, bus, waiting, tdUsed, tdEta, testKeys, clearCache } from './api.js';
import { demo, inDemo, conDati, DAY, DEMO, ESEMPIO, portfolio as sample } from './demo.js';
import { cambi, costo, lotti, manca, avviso, dataOk } from './cambio.js';
import { newTheme, frame, priceChart, compareChart, ratioChart, correlation, miniChart, IND, TF, TYPES, SCALES, SHAPES } from './charts.js';
import { option, impliedVol, bond, bondYield } from './calc.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const sgn = v => v > 0 ? 'up' : v < 0 ? 'down' : 'dim';
export const href = (id, tab) => '#titolo/' + encodeURIComponent(id) + (tab ? '/' + tab : '');

// ---- Celle vive: si aggiornano da sole a ogni prezzo ----
const FIELD = {
  p: (q, id) => price(q.p, id), pct: q => pct(q.pct), chg: (q, id) => num(q.chg, isFx(id) ? 4 : Math.max(2, Math.min(4, q.p < 1 ? 4 : 2)), true),
  o: (q, id) => price(q.o, id), h: (q, id) => price(q.h, id), l: (q, id) => price(q.l, id), pc: (q, id) => price(q.pc, id), v: q => big(q.v), t: q => q.demo ? day(DAY) : q.t ? hms(q.t) : '–',
};
export const cell = (id, f, cls = '') => {
  const q = quotes.get(id), ok = q?.p != null, tone = f === 'pct' || f === 'chg';
  return h`<span data-q="${id}" data-f="${f}" data-c="${cls}" class="${cls} ${ok && tone ? sgn(q.chg) : ''} ${q?.stale ? 'stale' : ''}">${ok ? FIELD[f](q, id) : failed.get(id) || (waiting(id) ? '…' : '–')}</span>`;
};
const range = id => h`<span class="rng" data-q="${id}" data-f="rng" role="img" aria-label="Posizione tra minimo e massimo"><i style="${quotes.get(id)?.h ? '' : 'display:none;'}left:${rngPos(quotes.get(id))}%"></i></span>`;
const rngPos = q => q && q.h > q.l ? Math.max(0, Math.min(100, (q.p - q.l) / (q.h - q.l) * 100)) : 50;
// Lampeggio di un prezzo che cambia: acceso e spento, non sfumato. Una sfumatura costringe a ridisegnare 60 volte al secondo.
// Si spegne insieme ai prezzi successivi, nello stesso fotogramma; da solo soltanto se non ne arrivano.
const lit = new Map(); let dark = 0;
function unlit() {
  clearTimeout(dark); dark = 0; const now = Date.now(); lit.forEach((t, e) => { if (now - t >= 190) { e.classList.remove('f1', 'f2'); lit.delete(e); } });
  if (lit.size) dark = setTimeout(unlit, 450);
}
// `ids` è un titolo o un insieme di titoli: una sola passata sulla pagina per tutti.
export function paint(ids, root = document) {
  const one = typeof ids === 'string'; if (!one && lit.size) unlit();
  for (const e of $$(one ? `[data-q="${ids}"]` : '[data-q]', root)) {
    const id = e.dataset.q; if (!one && !ids.has(id)) continue;
    const q = quotes.get(id), f = e.dataset.f;
    if (f === 'rng') { e.firstChild.style.display = q?.h ? '' : 'none'; e.firstChild.style.left = rngPos(q) + '%'; continue; }
    if (q?.p == null) { e.textContent = failed.get(id) || '–'; continue; }
    const t = FIELD[f](q, id), old = e.textContent; if (t === old && !e.classList.contains('stale')) continue;
    if (e.firstChild?.nodeType === 3) e.firstChild.data = t; else e.textContent = t;
    e.className = `${e.dataset.c || ''} ${f === 'pct' || f === 'chg' ? sgn(q.chg) : ''}`;
    if (f === 'p' && q.dir && old !== '–') { e.classList.add(q.dir > 0 ? 'f1' : 'f2'); lit.set(e, Date.now()); }
  }
  if (lit.size && !dark) dark = setTimeout(unlit, 450);
}

// Il portafoglio di esempio, tutto alla stessa data, Bitcoin compreso.
export const loadSample = async () => { const x = await sample(); return { ...x, q(id) { const b = x.bars[id], p = b.at(-1).close, pc = b.at(-2).close; return { p, pc, chg: p - pc, pct: (p / pc - 1) * 100 }; } }; };
const panel = (title, body, note = '', cls = '') => h`<section class="${cls}"><h2>${title}<small>${note}</small></h2>${body}</section>`;
const wait = raw('<p class="note">Carico…</p>');
const errBox = e => h`<p class="err">${e.message || 'Errore imprevisto.'} ${/^manca|chiave/.test(e.kind || '') ? raw('<a class="btn" style="margin-top:8px" href="#chiavi">Inserisci le chiavi</a>') : ''}</p>`;
// Riscrive un riquadro solo se il contenuto è cambiato.
const put = (el, out) => { const s = String(out); if (el._h !== s) { el.innerHTML = s; el._h = s; } };
// Riempie un riquadro: subito con gli ultimi dati visti, se ci sono, poi con quelli nuovi.
// `state` riceve 'vecchio', 'ok' o 'errore' con l'ora dei dati mostrati.
const fill = async (ctx, sel, fn, state) => {
  const at = () => ctx.alive() && $(sel, ctx.el), show = out => { const el = at(); if (el && out) put(el, out); };
  try {
    const { out, old } = await watch(fn); show(out);
    if (!old.length) return state?.('ok');
    const t = Math.min(...old.map(x => x.t)); state?.('vecchio', t);
    const r = await Promise.allSettled(old.map(x => x.p)), bad = r.find(x => x.status === 'rejected'); if (!at()) return;
    if (r.some(x => x.status === 'fulfilled')) show(await fn());
    if (!bad) return state?.('ok');
    if (state) return state('errore', t);
    const el = at(); if (el) { el.insertAdjacentHTML('beforeend', h`<p class="note">Dati ${when(t)}, non aggiornati. ${bad.reason?.message || ''}</p>`); el._h = null; }
  } catch (e) {
    if (!e.kind) console.error(e);
    // Un aggiornamento fallito non cancella le notizie già a schermo.
    if (ctx.alive() && $(sel + ' [data-news]', ctx.el)) return state?.('errore');
    show(errBox(e)); state?.('errore');
  }
};
// Lavora su più elementi insieme, pochi per volta, e si ferma se si cambia schermata.
const pool = (ids, alive, fn, n = 6) => { const q = [...ids]; return Promise.all(Array.from({ length: n }, async () => { while (q.length && alive()) if (await fn(q.shift()) === false) q.length = 0; })); };
const keyBanner = () => S.keys.fh && S.keys.td ? '' : h`<section class="banner wide"><h2>${demo() ? 'Stai vedendo dati di esempio' : 'Manca una chiave'}<small>${demo() ? day(DAY) : '1 su 2'}</small></h2><div class="pad">${demo() ? h`<p>Azioni e fondi qui sotto hanno prezzi veri, ma fermi a quel giorno. Crypto e cambi sono già aggiornati. Per attivare tutta l'app servono due chiavi gratuite:</p>` : h`<p>Per attivare tutta l'app manca ancora questo passo:</p>`}
  <ol class="steps">${S.keys.fh ? '' : h`<li><b>Finnhub</b> <span>per prezzi dal vivo, notizie e bilanci</span></li>`}${S.keys.td ? '' : h`<li><b>Twelve Data</b> <span>per grafici e Risk management</span></li>`}</ol><a class="btn main" href="#chiavi">Inserisci le chiavi</a></div></section>`;

const NAMES = { SPY: 'S&P 500', QQQ: 'Nasdaq 100', DIA: 'Dow Jones', IWM: 'Russell 2000', EWI: 'Italia', EWG: 'Germania', EWQ: 'Francia', EWU: 'Regno Unito', FEZ: 'Euro Stoxx 50', EWJ: 'Giappone', MCHI: 'Cina', INDA: 'India', EEM: 'Emergenti',
  GLD: 'Oro', SLV: 'Argento', USO: 'Petrolio WTI', BNO: 'Petrolio Brent', UNG: 'Gas naturale', CPER: 'Rame', TLT: 'Treasury 20+ anni', IEF: 'Treasury 7-10 anni', SHY: 'Treasury 1-3 anni', HYG: 'High yield USA', LQD: 'Corporate IG USA',
  XLK: 'Tecnologia', XLF: 'Finanza', XLV: 'Salute', XLY: 'Beni voluttuari', XLP: 'Beni di base', XLE: 'Energia', XLI: 'Industria', XLB: 'Materiali', XLU: 'Utility', XLRE: 'Immobiliare', XLC: 'Comunicazioni',
  RACE: 'Ferrari', STLA: 'Stellantis', E: 'Eni', STM: 'STMicroelectronics', AAPL: 'Apple', MSFT: 'Microsoft', NVDA: 'Nvidia', AMZN: 'Amazon', GOOGL: 'Alphabet', META: 'Meta Platforms', TSLA: 'Tesla', AVGO: 'Broadcom', 'BRK.B': 'Berkshire Hathaway', JPM: 'JPMorgan Chase', LLY: 'Eli Lilly', V: 'Visa', UNH: 'UnitedHealth', XOM: 'Exxon Mobil', MA: 'Mastercard', COST: 'Costco', HD: 'Home Depot', PG: 'Procter & Gamble', WMT: 'Walmart', NFLX: 'Netflix', JNJ: 'Johnson & Johnson', ORCL: 'Oracle', BAC: 'Bank of America', KO: 'Coca-Cola', CRM: 'Salesforce', AMD: 'AMD', PEP: 'PepsiCo', MCD: "McDonald's", DIS: 'Disney', BA: 'Boeing', INTC: 'Intel', PLTR: 'Palantir' };
const COINS = { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', BNB: 'BNB', XRP: 'XRP', ADA: 'Cardano', DOGE: 'Dogecoin', AVAX: 'Avalanche', LINK: 'Chainlink' };
try { Object.assign(NAMES, JSON.parse(localStorage.getItem('sestante.names')) || {}); } catch {}
export const nameOf = id => isX(id) ? COINS[cryptoParts(id)[0]] || cryptoParts(id)[0] : isFx(id) ? 'Cambio' : NAMES[id] || '';
export const learn = (id, n) => { if (n && NAMES[id] !== n) { NAMES[id] = n; try { localStorage.setItem('sestante.names', JSON.stringify(NAMES)); } catch {} } };
export const known = () => [...Object.entries(NAMES), ...Object.entries(COINS).map(([c, n]) => [`X:${c}USDT`, n]), ...FXP.map(p => ['FX:' + p, 'Cambio'])];

const IDX = ['SPY', 'QQQ', 'DIA', 'IWM'], WORLD = ['FEZ', 'EWI', 'EWG', 'EWQ', 'EWU', 'EWJ', 'MCHI', 'INDA', 'EEM'], COMM = ['GLD', 'SLV', 'USO', 'BNO', 'UNG', 'CPER'], BONDS = ['SHY', 'IEF', 'TLT', 'LQD', 'HYG'];
const SECT = ['XLK', 'XLC', 'XLY', 'XLF', 'XLV', 'XLI', 'XLP', 'XLE', 'XLB', 'XLU', 'XLRE'], CRY = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'AVAX', 'LINK'].map(c => `X:${c}USDT`);
const SHORT = ['2H', '1G'];
export const TAPE = ['SPY', 'QQQ', 'EWI', 'GLD', 'X:BTCUSDT', 'X:ETHUSDT'];
const UNI = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AVGO', 'BRK.B', 'JPM', 'LLY', 'V', 'UNH', 'XOM', 'MA', 'COST', 'HD', 'PG', 'WMT', 'NFLX', 'JNJ', 'ORCL', 'BAC', 'KO', 'CRM', 'AMD', 'PEP', 'MCD', 'DIS', 'BA', 'INTC', 'PLTR'];
const FXP = ['EURUSD', 'EURGBP', 'EURCHF', 'EURJPY', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCNY'];

const qRow = id => h`<tr data-go="${href(id)}"><td class="nm"><a href="${href(id)}">${label(id)}</a><small>${nameOf(id)}</small></td><td class="r">${cell(id, 'p')}</td><td class="r">${cell(id, 'pct', 'pill')}</td></tr>`;
export const qTable = ids => h`<table><thead class="vh"><tr><th>Titolo<th>Ultimo<th>Variazione</tr></thead><tbody>${ids.map(qRow)}</tbody></table>`;

// ---- Cambi BCE ----
async function rates(old) {
  const r = await ecb(daysAgo(10), 'EUR', '', old), ds = Object.keys(r.rates).sort(), get = d => ({ EUR: 1, ...r.rates[d] });
  return { date: ds.at(-1), now: get(ds.at(-1)), prev: get(ds.at(-2) ?? ds.at(-1)) };
}
export async function loadFx(old) {
  const r = await rates(old);
  for (const p of FXP) {
    const [a, b] = [p.slice(0, 3), p.slice(3)], v = r.now[b] / r.now[a], pc = r.prev[b] / r.prev[a];
    quotes.set('FX:' + p, { p: v, pc, chg: v - pc, pct: (v / pc - 1) * 100, date: r.date });
  }
  return r;
}

const EXCH = [['Milano', 'Europe/Rome', 540, 1050], ['Francoforte', 'Europe/Berlin', 540, 1050], ['Londra', 'Europe/London', 480, 990], ['New York', 'America/New_York', 570, 960], ['Tokyo', 'Asia/Tokyo', 540, 930], ['Hong Kong', 'Asia/Hong_Kong', 570, 960]];
const clocks = {};
export function exchanges(us) {
  return h`<table><tbody>${EXCH.map(([n, tz, o, c]) => {
    const p = Object.fromEntries((clocks[tz] ??= new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })).formatToParts().map(x => [x.type, x.value]));
    const m = +p.hour * 60 + +p.minute, real = n === 'New York' && us;
    const open = real ? us.isOpen : !/Sat|Sun/.test(p.weekday) && m >= o && m < c;
    const st = real && !us.isOpen ? (us.session === 'pre-market' ? 'Pre-apertura' : us.session === 'post-market' ? 'Dopo chiusura' : us.holiday ? 'Festività' : 'Chiusa') : open ? 'Aperta' : 'Chiusa';
    return h`<tr><td><b>${n}</b></td><td class="dim">${p.hour}:${p.minute}</td><td class="r ${open ? 'up' : 'dim'}">${st}</td></tr>`;
  })}</tbody></table>`;
}

// Widget ufficiali di Financial Juice, in un riquadro isolato del loro sito: non vede chiavi né dati dell'app.
// I titoli non vengono letti né copiati da Blackglass, come chiedono le loro condizioni.
function juice(el, kind) {
  const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim().replace('#', ''), full = c => c.length === 3 ? [...c].map(x => x + x).join('') : c;
  const w = Math.max(300, Math.floor(el.clientWidth)), h = Math.max(420, Math.floor(innerHeight - 300)), news = kind === 'news';
  const q = new URLSearchParams({ wtype: news ? 'NEWS' : 'ECOCAL', mode: news && S.theme !== 'chiaro' ? 'Dark' : 'Standard', container: 'fj', width: w + 'px', height: h + 'px', backC: full(v('--panel')), fontC: full(v('--ink')), affurl: '' });
  const f = document.createElement('iframe');
  f.title = news ? 'Titoli in tempo reale di Financial Juice' : 'Calendario economico di Financial Juice';
  f.src = `https://feed.financialjuice.com/widgets/${news ? 'headlines' : 'ecocal'}.aspx?${q}`;
  f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'); f.style.height = h + 'px';
  el.replaceChildren(f);
}
const juicePanel = (t, kind) => h`${panel(t, raw('<div class="fj" id="fj"></div>'), raw('<a href="https://www.financialjuice.com/" target="_blank" rel="noopener">financialjuice.com</a>'))}<section><p class="note">${kind === 'news' ? 'Titoli in inglese, forniti' : 'Calendario in inglese, fornito'} dal widget ufficiale di Financial Juice. Non serve una chiave. Se il riquadro resta vuoto, apri il loro sito dal collegamento qui sopra.</p></section>`;

export { $, $$, sgn, panel, wait, errBox, put, fill, pool, heat, kv, newsRows, IDX, WORLD, COMM, BONDS, SECT, CRY, UNI, FXP, NAMES };
// Le schermate meno usate si caricano alla prima apertura.
const lazy = (t, load, fn, slow) => async (ctx, args) => {
  ctx.title(t); ctx.el.innerHTML = panel(t, wait);
  try { const m = await load(); if (slow) await frame(); if (ctx.alive()) await m[fn](ctx, args); }
  catch (e) { console.error(e); if (ctx.alive()) ctx.el.innerHTML = panel(t, raw('<p class="err">Questa schermata non si è caricata. Controlla la connessione e riaprila.</p>')); }
};
// Riquadro con iniziali e nome, in cima a Funzioni e al profilo.
export function meCard(link = true) {
  const m = S.me || {}, L = [m.name, m.sur].filter(Boolean), ini = L.map(x => [...x][0].toUpperCase()).join('');
  if (!link && !L.length) return '';
  const who = !L.length ? 'Crea il tuo profilo' : link ? `Ciao, ${m.name}` : h`<span translate="no">${L.join(' ')}</span>`, body = h`<span class="ava" aria-hidden="true" translate="no">${ini || '+'}</span><span><b>${who}</b><small>Dati personali, lingua e copia di sicurezza</small></span>`;
  return link ? h`<a class="mecard" href="#profilo">${body}</a>` : h`<div class="mecard">${body}</div>`;
}
export const langButtons = () => h`<div class="tabs pad wrap" style="margin:0" translate="no">${Object.entries(LANGS).map(([k, n]) => h`<button type="button" data-lang="${k}" lang="${k}" aria-pressed="${k === LANG}">${n}</button>`)}</div>`;

// Su schermi larghi il browser reimpagina tutte le colonne a ogni prezzo. Qui le colonne che ha scelto diventano fisse: stesso aspetto, molto meno lavoro.
export function fixCols(ctx) {
  const g = $('.grid', ctx.el); if (!g) return;
  const run = () => {
    if (!g.isConnected) return; g.querySelectorAll(':scope>.cols').forEach(c => c.replaceWith(...[...c.children].flatMap(x => [...x.children]))); g.classList.remove('fix'); if (innerWidth < 700) return;
    const L = [...g.children], groups = []; let at = null;
    L.map(e => [e, e.classList.contains('wide') ? null : e.offsetLeft]).forEach(([e, x]) => { if (x == null) return void (at = null); if (!at) groups.push(at = new Map()); (at.get(x) || at.set(x, []).get(x)).push(e); });
    for (const m of groups) { const c = document.createElement('div'); c.className = 'cols'; m.values().next().value[0].before(c); for (const k of [...m.keys()].sort((a, b) => a - b)) { const d = document.createElement('div'); d.append(...m.get(k)); c.append(d); } }
    g.classList.add('fix');
  };
  let t, w = g.clientWidth; const o = new ResizeObserver(() => { if (g.clientWidth === w) return; w = g.clientWidth; clearTimeout(t); t = setTimeout(run, 100); });
  run(); o.observe(g); ctx.leave(() => { o.disconnect(); clearTimeout(t); }); return run;
}

export const views = {
  async mercati(ctx) {
    ctx.title('Mercati'); const ex0 = demo();
    const was = i => { const e = 'prima' in ctx.el.dataset && $(i, ctx.el); return raw(e ? e.innerHTML : '<p class="note">Carico…</p>'); }, fx0 = was('#fx'), nw0 = was('#nw'); delete ctx.el.dataset.prima;
    ctx.el.innerHTML = h`<div class="grid">${keyBanner()}
      ${ex0 ? panel('Azioni e fondi', h`${qTable(DEMO)}<p class="note">Con le chiavi compaiono anche gli altri indici, i settori, le borse del mondo, le materie prime e le obbligazioni.</p>`, h`dati di esempio, ${day(DAY)}`) : panel('Borsa USA', qTable(IDX), 'tramite ETF')}
      ${panel('Crypto', qTable(CRY), 'ultime 24 ore')}
      ${ex0 ? '' : h`${panel('Settori USA oggi', raw('<div id="sec" style="padding-block:5px"></div>'), 'tramite ETF')}
      ${panel('Mondo', qTable(WORLD), 'ETF quotati a New York')}
      ${panel('Materie prime', qTable(COMM), 'tramite ETF')}
      ${panel('Obbligazioni', qTable(BONDS), 'tramite ETF')}`}
      ${panel('Cambi', h`<div id="fx">${fx0}</div>`, raw('<span id="fxd">BCE</span>'))}
      ${panel('Borse', raw('<div id="ex"></div>'), 'ora locale')}
      ${panel('Ultime notizie', h`<div id="nw">${nw0}</div>`, raw('<a href="#notizie">Tutte</a>'), 'wide')}</div>`;
    ctx.want(ex0 ? [...DEMO, ...CRY] : [...IDX, ...SECT, ...WORLD, ...COMM, ...BONDS, ...CRY]);
    const sec = () => {
      const r = SECT.map(id => ({ id, v: quotes.get(id)?.pct })), mx = Math.max(1, ...r.map(x => Math.abs(x.v || 0)));
      const el = $('#sec', ctx.el); if (!el) return;
      put(el, r.some(x => x.v != null) ? r.sort((a, b) => (b.v ?? -99) - (a.v ?? -99)).map(x => h`<a class="sector" href="${href(x.id)}"><span>${NAMES[x.id]}</span><span class="dv"><i class="${sgn(x.v)}" style="width:${Math.abs(x.v || 0) / mx * 49}%"></i></span><span class="r">${pct(x.v)}</span></a>`).join('') : h`<p class="note">${S.keys.fh ? 'Carico…' : 'Disponibile con la chiave Finnhub.'}</p>`);
    };
    sec(); ctx.live(sec);
    const cols = fixCols(ctx);
    let us; const ex = () => { const e = $('#ex', ctx.el); if (e) e.innerHTML = exchanges(us) + '<p class="note">Orari standard, senza festività (tranne New York con chiave attiva).</p>'; };
    const st = () => api.status().then(r => { us = r; if (ctx.alive()) ex(); }, () => {});
    ex(); st(); ctx.every(30000, () => { ex(); st(); });
    fill(ctx, '#fx', async () => { const r = await loadFx(OLD); if (ctx.alive()) $('#fxd', ctx.el).textContent = 'BCE, ' + day(r.date); return qTable(FXP.map(p => 'FX:' + p)); }).then(() => ctx.alive() && cols?.());
    const news = () => fill(ctx, '#nw', async () => newsRows(cleanNews(await api.news('general', 3)).slice(0, 8)));
    news(); ctx.every(60000, news); ctx.on('resume', news);
  },

  async lista(ctx, [mode]) {
    ctx.title('Lista');
    const L = S.lists[S.list] || S.lists[S.list = 0], edit = mode === 'modifica';
    const draw = () => {
      let ids = edit ? [...L.ids] : L.ids.filter(conDati); const via = L.ids.length - ids.length;
      const by = S.sort;
      if (by && !edit) ids.sort((a, b) => by === 'n' ? label(a).localeCompare(label(b)) : by === 'giu' ? (quotes.get(a)?.pct ?? 99) - (quotes.get(b)?.pct ?? 99) : (quotes.get(b)?.pct ?? -99) - (quotes.get(a)?.pct ?? -99));
      ctx.el.innerHTML = h`<div class="tabs">${S.lists.map((l, i) => h`<button data-l="${i}" aria-pressed="${i === S.list}">${l.name}</button>`)}<button data-new>Nuova lista</button></div>
        <section><h2>${L.name}<small><a href="${edit ? '#lista' : '#lista/modifica'}" class="btn" style="min-height:32px">${edit ? 'Fine' : 'Modifica'}</a></small></h2>
        <form class="f" id="add" style="grid-template-columns:1fr auto"><label class="l">Aggiungi un titolo<input class="in" id="add-id" placeholder="es. AAPL, BTC, EURUSD" autocapitalize="characters" autocorrect="off" spellcheck="false"></label><button class="btn main" style="align-self:end">Aggiungi</button></form>
        ${!ids.length && via ? '' : !ids.length ? raw('<p class="err">Lista vuota. Aggiungi il primo titolo qui sopra.</p>') : edit
          ? h`<table><tbody>${ids.map((id, i) => h`<tr><td class="nm"><b>${label(id)}</b><small>${nameOf(id)}</small></td><td class="r"><button class="btn" data-up="${i}" aria-label="Sposta su ${label(id)}">Su</button> <button class="btn x" data-rm="${i}">Togli</button></td></tr>`)}</tbody></table>
            <form class="f" id="ren"><label class="l full">Nome della lista<input class="in" id="ren-n" maxlength="30" value="${L.name}"></label><button class="btn main">Salva nome</button>${S.lists.length > 1 ? raw('<button type="button" class="btn x" data-del>Elimina lista</button>') : ''}</form>`
          : h`<table><thead><tr>${[['n', 'Titolo'], ['', 'Min–max'], ['', 'Ultimo'], ['su', 'Variaz.']].map(([k, n], i) => h`<th class="${i > 1 ? 'r' : ''}" ${by && (k === by || (k === 'su' && by === 'giu')) ? raw('aria-sort="other"') : ''}>${k ? h`<button data-s="${k}">${n}${k === 'su' && by === 'giu' ? ' ↑' : k === 'su' && by === 'su' ? ' ↓' : ''}</button>` : n}</th>`)}</tr></thead>
            <tbody>${ids.map(id => h`<tr data-go="${href(id)}"><td class="nm" style="width:36%"><a href="${href(id)}">${label(id)}</a><small>${nameOf(id)}</small></td><td>${range(id)}</td><td class="r">${cell(id, 'p')}</td><td class="r">${cell(id, 'pct', 'pill')}</td></tr>`)}</tbody></table>`}${via ? h`<p class="note"><span>${via === 1 ? 'Un altro titolo di questa lista compare con le chiavi.' : `Altri ${via} titoli di questa lista compaiono con le chiavi.`}</span> <a href="#chiavi" style="text-decoration:underline">Inserisci le chiavi</a></p>` : ''}</section>`;
      $('#add', ctx.el).onsubmit = e => { e.preventDefault(); const id = resolveId($('#add-id').value); if (!id) return ctx.toast('Scrivi un simbolo valido.'); if (!L.ids.includes(id)) { L.ids.push(id); save(); } if (!conDati(id)) ctx.toast('Aggiunto: comparirà con le chiavi.'); ctx.want(L.ids.filter(conDati)); draw(); };
      const rn = $('#ren', ctx.el); if (rn) rn.onsubmit = e => { e.preventDefault(); L.name = $('#ren-n').value.trim() || L.name; save(); ctx.reload(); };
    };
    draw(); ctx.want(L.ids.filter(conDati));
    if (L.ids.some(isFx)) loadFx().then(() => ctx.alive() && L.ids.filter(isFx).forEach(i => paint(i)), () => {});
    ctx.click(t => {
      const b = t.closest('button'); if (!b) return; const d = b.dataset;
      if (d.l) { S.list = +d.l; save(); ctx.reload(); }
      else if ('new' in d) { S.lists.push({ name: 'Lista ' + (S.lists.length + 1), ids: [] }); S.list = S.lists.length - 1; save(); ctx.go('#lista/modifica'); }
      else if (d.s) { S.sort = d.s === 'su' ? (S.sort === 'su' ? 'giu' : S.sort === 'giu' ? '' : 'su') : S.sort === d.s ? '' : d.s; save(); draw(); }
      else if (d.up) { const i = +d.up; if (i) { [L.ids[i - 1], L.ids[i]] = [L.ids[i], L.ids[i - 1]]; save(); draw(); } }
      else if (d.rm) { L.ids.splice(+d.rm, 1); save(); draw(); }
      else if ('del' in d) { if (d.sure) { S.lists.splice(S.list, 1); S.list = 0; save(); ctx.go('#lista'); } else { b.dataset.sure = 1; b.textContent = 'Conferma eliminazione'; } }
    });
  },

  async notizie(ctx, [cat = 'generali']) {
    ctx.title('Notizie');
    const C = { generali: ['Generali', 'general'], flash: ['Financial Juice'], mie: ['I miei titoli'], cambi: ['Cambi', 'forex'], crypto: ['Crypto', 'crypto'], fusioni: ['Fusioni', 'merger'] };
    if (!C[cat]) cat = 'generali';
    ctx.el.innerHTML = h`<div class="tabs">${Object.entries(C).map(([k, v]) => h`<a href="#notizie/${k}" ${k === cat ? raw('aria-current="page"') : ''}>${v[0]}</a>`)}</div>
      ${cat === 'flash' ? juicePanel('Financial Juice, dal vivo', 'news') : panel(C[cat][0], h`<div class="pad"><label class="vh" for="nf">Filtra</label><input class="in" id="nf" style="margin:0" placeholder="Filtra per parola o titolo"></div><div id="nw">${wait}</div>`, raw('<span id="nu"></span>'))}`;
    if (cat === 'flash') return juice($('#fj', ctx.el), 'news');
    let items = [], seen = null;
    const draw = () => {
      const f = ($('#nf', ctx.el)?.value || '').toLowerCase(), r = items.filter(n => !f || (n.headline + n.summary + n.related + n.source).toLowerCase().includes(f));
      return r.length ? newsRows(r.slice(0, 120), seen) : h`<p class="err">${f ? 'Nessuna notizia con questa parola.' : cat === 'mie' ? 'Nessuna notizia negli ultimi tre giorni. Aggiungi azioni USA alla tua lista per seguirne altre.' : 'La fonte non ha notizie recenti su questo tema.'}</p>`;
    };
    const state = (s, t) => { if (ctx.alive()) $('#nu', ctx.el).textContent = !items.length ? '' : s === 'ok' ? 'aggiornate alle ' + hm(Date.now()) : s === 'vecchio' ? when(t) + ', aggiorno…' : 'non aggiornate, riprovo'; };
    const load = async () => {
      const show = () => { if (ctx.alive()) put($('#nw', ctx.el), draw()); };
      await fill(ctx, '#nw', async () => {
        if (cat === 'mie') {
          const ids = [...new Set([...S.positions.map(p => p.id), ...S.lists.flatMap(l => l.ids)])].filter(isStock).slice(0, 15);
          const got = [], old = items; let bad = 0, err;
          // Le notizie compaiono man mano che ogni titolo risponde.
          await Promise.all(ids.map(i => api.companyNews(i, daysAgo(3), ymd(new Date()), 3).then(r => { got.push(...r); if (!old.length && r.length) { items = cleanNews(got); show(); } }, e => { bad++; err = e; })));
          if (ids.length && bad === ids.length) throw err;
          items = cleanNews(bad ? [...got, ...old] : got);
        } else items = cleanNews(await api.news(C[cat][1], 1));
        const out = draw(); seen = new Set([...(seen || []), ...items.map(n => n.id)]);
        return out;
      }, state);
    };
    ctx.on('resume', load);
    $('#nf', ctx.el).oninput = () => { if (items.length) put($('#nw', ctx.el), draw()); };
    await load(); ctx.every(cat === 'mie' ? 150000 : 60000, load);
  },

  async titolo(ctx, [rawId, tab = 'grafico']) {
    const id = cleanId(rawId); if (!id) return ctx.go('#mercati');
    ctx.title(label(id)); ctx.want([id], id);
    S.recent = [id, ...S.recent.filter(x => x !== id)].slice(0, 8); save();
    const T = isX(id) ? { grafico: 'Grafico', book: 'Book e scambi', analisi: 'Analisi', dati: 'Dati' } : isFx(id) ? { grafico: 'Grafico', analisi: 'Analisi' }
      : { grafico: 'Grafico', rapporto: 'Rapporto', notizie: 'Notizie', dati: 'Dati chiave', concorrenti: 'Concorrenti', analisi: 'Analisi', profilo: 'Profilo', utili: 'Utili e stime', analisti: 'Analisti', bilancio: 'Bilancio', documenti: 'Documenti SEC', insider: 'Insider', scambi: 'Scambi' };
    if (!T[tab]) tab = 'grafico';
    const inList = () => S.lists[S.list]?.ids.includes(id);
    ctx.el.innerHTML = h`<section><div class="quote"><h1>${label(id)} <span class="dim" id="nm" style="font-weight:400">${nameOf(id)}</span></h1><button class="star" id="star">${inList() ? 'In lista' : 'Aggiungi'}</button>
      ${cell(id, 'p', 'px')}<span class="ch">${cell(id, 'chg')}<br>${cell(id, 'pct')}</span></div>
      <div class="ohlc">${[['Apert.', 'o'], ['Max', 'h'], ['Min', 'l'], isX(id) ? ['Vol. 24h', 'v'] : ['Chius. prec.', 'pc']].map(([n, f]) => h`<div><small>${n}</small>${cell(id, f)}</div>`)}</div>
      <p class="note">${isX(id) ? 'Variazione sulle ultime 24 ore. ' : isFx(id) ? 'Riferimento BCE giornaliero. ' : ''}${isFx(id) ? '' : h`Ultimo scambio ${cell(id, 't')}`}</p></section>
      <div class="tabs">${Object.entries(T).map(([k, v]) => h`<a href="${href(id, k)}" ${k === tab ? raw('aria-current="page"') : ''}>${v}</a>`)}${isStock(id) ? h`<a href="#multipli/${encodeURIComponent(id)}">P/E nel tempo</a><a href="#valutazione/${encodeURIComponent(id)}">Valutazione</a>` : ''}${isFx(id) ? '' : h`<a href="#stagionalita/${encodeURIComponent(id)}">Stagionalità</a><a href="#prezzi/${encodeURIComponent(id)}">Profilo di mercato</a>`}<button data-al>Crea avviso</button><button data-pos>Aggiungi al portafoglio</button><a href="#condividi/${encodeURIComponent(id)}">Condividi</a></div><div id="tb"></div>`;
    $('.tabs [aria-current]', ctx.el)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    $('#star', ctx.el).onclick = e => { const l = S.lists[S.list].ids, i = l.indexOf(id); i < 0 ? l.push(id) : l.splice(i, 1); save(); e.target.textContent = inList() ? 'In lista' : 'Aggiungi'; ctx.toast(inList() ? `Aggiunto a ${S.lists[S.list].name}` : `Tolto da ${S.lists[S.list].name}`); };
    $('[data-al]', ctx.el).onclick = () => ctx.go('#avvisi/' + encodeURIComponent(id));
    $('[data-pos]', ctx.el).onclick = () => ctx.go('#portafoglio/' + encodeURIComponent(id));
    if (isStock(id)) api.profile(id).then(p => { if (p.name) { learn(id, p.name); if (ctx.alive()) $('#nm', ctx.el).textContent = p.name; } }, () => {});
    // Con quota libera prepara le due sezioni più aperte, così si aprono all'istante.
    if (isStock(id) && S.keys.fh) { const t = setTimeout(() => { if (spare() > 20) for (const p of [api.metric(id, 5), api.companyNews(id, daysAgo(14), ymd(new Date()), 5)]) p.catch(() => {}); }, 1500); ctx.leave(() => clearTimeout(t)); }
    if (isFx(id)) loadFx().then(async () => {
      if (!quotes.get(id)) { const r = await rates(), a = id.slice(3, 6), b = id.slice(6), v = r.now[b] / r.now[a], pc = r.prev[b] / r.prev[a]; if (v) quotes.set(id, { p: v, pc, chg: v - pc, pct: (v / pc - 1) * 100 }); else failed.set(id, 'n.d.'); }
      if (ctx.alive()) paint(id);
    }, () => {});
    const box = $('#tb', ctx.el);
    if (tab === 'grafico') return chartTab(ctx, box, id);
    if (tab === 'book' || tab === 'scambi') return tapeTab(ctx, box, id);
    box.innerHTML = h`${panel(T[tab], h`<div id="ct">${wait}</div>`, raw('<span id="cs"></span>'))}`;
    if (tab === 'bilancio') return statementsTab(ctx, box, id);
    if (tab === 'rapporto' || tab === 'utili') return void fill(ctx, '#ct', async () => { const m = await import('./pro.js'); return tab === 'utili' ? m.stime(ctx, id) : m.rapporto(ctx, id); });
    fill(ctx, '#ct', () => stockTabs[tab](id, ctx));
    if (tab === 'notizie') ctx.every(120000, () => fill(ctx, '#ct', () => stockTabs.notizie(id, ctx)));
  },

  async portafoglio(ctx, [pre]) {
    ctx.title('Portafoglio');
    pre = pre ? cleanId(pre) : ''; let fx, F = null, nf = 0, ES = null, edit = ''; const es = () => demo() && !S.positions.length, today = ymd(new Date());
    const costs = () => { F = null; const n = ++nf, ex = es(); if (ex && !ES) return void loadSample().then(x => { ES = x; if (ctx.alive()) costs(); }, () => {}); cambi(ex ? ESEMPIO : S.positions, ex ? ES.hist : undefined).then(r => { if (n === nf) { F = r; if (!$('.dt', ctx.el)) draw(); } }); };
    ctx.el.innerHTML = h`<div class="tabs"><a href="#portafoglio" aria-current="page">Posizioni</a><a href="#rischio">Risk management</a><a href="#diario">Diario</a><a href="#pac">PAC</a><a href="#esporta/portafoglio">Porta in Excel</a></div><div id="tot"></div>${panel('Posizioni', raw('<div id="pos"></div>'), raw('<button class="btn" id="cc" style="min-height:32px"></button>'))}
      ${panel('Aggiungi una posizione', h`<form class="f" id="pf"><label class="l full">Titolo<input class="in" id="p-id" value="${pre ? (isStock(pre) ? pre : label(pre)) : ''}" placeholder="es. AAPL o BTC" autocapitalize="characters" autocorrect="off" required></label>
      <label class="l">Quantità<input class="in" id="p-q" inputmode="decimal" required></label><label class="l">Prezzo medio pagato<input class="in" id="p-c" inputmode="decimal" required></label><label class="l full">Data di acquisto (facoltativa)<input class="in" id="p-d" type="date" min="1999-01-04" max="${today}"></label><button class="btn main full">Aggiungi</button></form><p class="note">Resta solo su questo dispositivo. Il prezzo va nella valuta del titolo: dollari per le azioni USA. Con la data, il guadagno tiene conto anche del cambio di quel giorno.</p>`)}`;
    const one = p => { const L = lotti(p); return L.length === 1 ? L[0][0] : ''; };
    const when1 = p => { const L = lotti(p), no = L.some(x => !x[0]); return L.length > 1 && !no ? h`<small>${L.length} acquisti</small>` : h`<button class="dtb ${no ? 'no' : ''}" data-dt="${p.k}">${no ? 'Aggiungi la data' : day(L[0][0])}</button>`; };
    const draw = () => {
      if (!ctx.alive()) return;
      $('#cc', ctx.el).textContent = 'Totali in ' + S.ccy;
      const sy = S.ccy === 'EUR' ? ' €' : ' $', ex = es(); if (ex && !ES) return put($('#pos', ctx.el), wait); const X = ex ? ES.fx : fx, P0 = ex ? ESEMPIO : S.positions, now = c => c === S.ccy ? 1 : X ? X.now[S.ccy] / X.now[c] : NaN;
      const R = P0.map(p => { const q = ex ? ES.q(p.id) : quotes.get(p.id), k = now(ccyOf(p.id)), val = q?.p * p.qty, V = val * k, C = costo(p, F, now).c; return { ...p, q, val, V, C, PL: V - C, plp: C ? (V / C - 1) * 100 : null, D: q?.chg * p.qty * k, FX: p.cost * p.qty * k - C }; }), senza = avviso(P0, F);
      const ok = R.filter(r => isFinite(r.V)), sum = k => ok.reduce((a, r) => a + r[k], 0), V = sum('V'), P = sum('PL'), D = sum('D'), Fx = sum('FX'), misto = P0.some(p => ccyOf(p.id) !== S.ccy && !manca(p)) && F?.ok;
      put($('#tot', ctx.el), R.length ? h`${ex ? h`<section><p class="note"><b>Portafoglio di esempio, non il tuo.</b> <span>Comprato il ${day('2026-01-02')}, con i prezzi del ${day(DAY)}. Aggiungi la tua prima posizione qui sotto e vedrai solo le tue.</span></p></section>` : ''}<section><div class="quote"><h1>Valore totale</h1><span class="dim r">${ex ? 'ultimo giorno' : 'oggi'}</span><span class="px">${ok.length ? num(V) + sy : '–'}</span><span class="ch ${sgn(D)}">${num(D, 2, true)}<br>${pct(V - D ? D / (V - D) * 100 : null)}</span></div>
        <div class="ohlc" style="grid-template-columns:1fr 1fr"><div><small>Guadagno totale</small><b class="${sgn(P)}">${num(P, 2, true)}${sy}</b></div><div><small>Rendimento</small><b class="${sgn(P)}">${pct(sum('C') ? P / sum('C') * 100 : null)}</b></div>${misto ? h`<div><small>Dai prezzi</small><b class="${sgn(P - Fx)}">${num(P - Fx, 2, true)}${sy}</b></div><div><small>Dal cambio</small><b class="${sgn(Fx)}">${num(Fx, 2, true)}${sy}</b></div>` : ''}</div>${senza ? h`<p class="note"><b>${senza}</b></p>` : ''}
        ${ok.length < R.length ? h`<p class="note">${R.length - ok.length} posizioni senza prezzo non sono nel totale.</p>` : ''}</section>` : '');
      put($('#pos', ctx.el), R.length ? h`<div class="scroll"><table><thead><tr><th>Titolo<th class="r">Valore<th class="r">Guadagno ${S.ccy}<th><span class="vh">Azioni</span></tr></thead><tbody>${R.map(r => h`<tr><td><a href="${href(r.id)}"><b>${label(r.id)}</b><small>${num(r.qty, r.qty % 1 ? 4 : 0)} a ${price(r.cost)}</small></a>${ex ? '' : when1(r)}</td><td class="r">${num(r.val)}<small>${ccyOf(r.id)}${isFinite(r.V) && V ? `, ${num(r.V / V * 100, 1)}%` : ''}</small></td><td class="r ${sgn(r.PL)}">${num(r.PL, 2, true)}<small class="${sgn(r.PL)}">${pct(r.plp)}</small></td><td class="r">${ex ? '' : h`<button class="btn x" data-rm="${r.k}" aria-label="Elimina ${label(r.id)}">Togli</button>`}</td></tr>${edit === r.k && !ex ? h`<tr class="dt"><td colspan="4"><form class="kf" id="dtf"><input class="in" id="dt-d" type="date" min="1999-01-04" max="${today}" value="${one(r)}" aria-label="Data di acquisto di ${label(r.id)}"><button class="btn main">Salva</button><button type="button" class="btn" data-dx>Annulla</button></form></td></tr>` : ''}`)}</tbody></table></div>` : h`<p class="err">Nessuna posizione. Aggiungi la prima qui sotto per vedere guadagni e perdite dal vivo.</p>`);
    };
    draw(); costs(); ctx.want(S.positions.map(p => p.id)); loadFx().then(r => { fx = r; if (!$('.dt', ctx.el)) draw(); }, () => {});
    ctx.live(() => { if (!$('.sure, .dt', ctx.el)) draw(); }, 500);
    $('#pf', ctx.el).onsubmit = e => {
      e.preventDefault(); const id = resolveId($('#p-id').value), qty = parse($('#p-q').value), cost = parse($('#p-c').value), d = $('#p-d').value;
      if (!id || isFx(id) || !(qty > 0) || !(cost >= 0)) return ctx.toast('Controlla titolo, quantità e prezzo.');
      if (d && !dataOk(d)) return ctx.toast('Controlla la data.'); edit = '';
      S.positions.push({ k: uid(), id, qty, cost, ...(d && { b: [[d, cost * qty || 1]] }) }); save(); e.target.reset(); ctx.want(S.positions.map(p => p.id)); costs(); draw();
    };
    // Data per gli acquisti che non ce l'hanno; se l'acquisto è uno solo si può anche correggere.
    ctx.el.addEventListener('submit', e => { if (e.target.id !== 'dtf') return; e.preventDefault(); const d = $('#dt-d').value, p = S.positions.find(x => x.k === edit); if (!p) return; if (!dataOk(d)) return ctx.toast('Controlla la data.'); const L = lotti(p); p.b = L.map(([x, v]) => [x && L.length > 1 ? x : d, v || 1]); edit = ''; save(); costs(); draw(); });
    if (pre) $('#p-q', ctx.el).focus();
    ctx.click(t => {
      if (t.id === 'cc') { S.ccy = S.ccy === 'EUR' ? 'USD' : 'EUR'; save(); costs(); return draw(); }
      if (t.dataset.dt) { edit = t.dataset.dt; draw(); return $('#dt-d', ctx.el)?.focus(); } if ('dx' in t.dataset) { edit = ''; return draw(); }
      if (t.dataset.rm) { if (t.classList.contains('sure')) { S.positions = S.positions.filter(p => p.k !== t.dataset.rm); save(); t.classList.remove('sure'); costs(); draw(); } else { t.classList.add('sure'); t.textContent = 'Conferma'; $('#pos', ctx.el)._h = null; setTimeout(() => { t.classList.remove('sure'); if (t.isConnected) draw(); }, 4000); } }
    });
  },

  async funzioni(ctx) {
    ctx.title('Funzioni');
    ctx.el.innerHTML = h`<section>${meCard()}</section>${GROUPS.map(([t, F], i) => panel(t, h`<div class="fn">${F.map(f => h`<a href="${f.go}"><b>${f.n}</b><span>${f.d}</span></a>`)}</div>`, i ? '' : h`versione <span id="ver">${VER}</span>`))}
      ${panel('Comandi rapidi', h`<table><tbody>${[['AAPL', 'apre il titolo'], ['AAPL utili', 'apre una sezione del titolo'], ['BTC book', 'profondità del mercato crypto'], ['EURUSD', 'apre un cambio'], ['AAPL MSFT NVDA', 'confronta più titoli'], ['avviso TSLA', 'crea un avviso di prezzo'], ['AAPL rapporto', 'analisi completa dell\'azienda'], ['laboratorio BTC', 'prova una strategia sul passato'], ['Come vanno i mercati?', 'risponde l\'assistente']].map(([a, b]) => h`<tr><td><b>${a}</b></td><td class="dim">${b}</td></tr>`)}</tbody></table>`)}`;
  },

  async calendario(ctx, [mode = 'utili']) {
    ctx.title('Calendario');
    ctx.el.innerHTML = h`<div class="tabs">${[['macro', 'Calendario forex'], ['utili', 'Utili'], ['miei', 'Utili dei miei titoli'], ['ipo', 'Nuove quotazioni']].map(([k, n]) => h`<a href="#calendario/${k}" ${k === mode ? raw('aria-current="page"') : ''}>${n}</a>`)}</div>${mode === 'macro' ? h`<div class="acts" style="margin:0 0 10px"><a class="btn" href="https://www.forexfactory.com/calendar" target="_blank" rel="noopener">Apri il calendario di Forex Factory ↗</a></div>${juicePanel('Calendario forex', 'eco')}` : panel(mode === 'ipo' ? 'Nuove quotazioni' : 'Trimestrali in arrivo', h`<div id="cal">${wait}</div>`, mode === 'miei' ? '30 giorni' : mode === 'ipo' ? '60 giorni' : '7 giorni')}`;
    if (mode === 'macro') return juice($('#fj', ctx.el), 'eco');
    fill(ctx, '#cal', async () => {
      const to = n => daysAgo(-n);
      if (mode === 'ipo') {
        const r = (await api.calIpo(daysAgo(14), to(46))).ipoCalendar || [], st = { expected: 'Attesa', priced: 'Prezzata', filed: 'Depositata', withdrawn: 'Ritirata' };
        return r.length ? h`<div class="scroll"><table><thead><tr><th>Società<th class="r">Data<th class="r">Prezzo $<th class="r">Stato</tr></thead><tbody>${r.sort((a, b) => a.date < b.date ? 1 : -1).map(x => h`<tr><td class="nm"><b>${x.symbol || '–'}</b><small>${x.name}</small></td><td class="r">${day(x.date)}</td><td class="r">${x.price || '–'}</td><td class="r">${st[x.status] || x.status}</td></tr>`)}</tbody></table></div>` : h`<p class="err">Nessuna quotazione in programma.</p>`;
      }
      const mine = new Set([...S.positions.map(p => p.id), ...S.lists.flatMap(l => l.ids)]);
      let r = (await api.calEarnings(ymd(new Date()), to(mode === 'miei' ? 30 : 7))).earningsCalendar || [];
      if (mode === 'miei') r = r.filter(x => mine.has(x.symbol));
      const total = r.length;
      r = r.sort((a, b) => (b.revenueEstimate || 0) - (a.revenueEstimate || 0)).slice(0, 250).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (b.revenueEstimate || 0) - (a.revenueEstimate || 0));
      let d = '';
      return r.length ? h`<div class="scroll"><table><thead><tr><th>Titolo<th class="r">Quando<th class="r">Utile atteso<th class="r">Ricavi attesi</tr></thead><tbody>${r.map(x => h`${x.date !== d ? (d = x.date, h`<tr><td colspan="4" style="background:var(--head)"><b>${day(x.date)}</b></td></tr>`) : ''}<tr data-go="${href(cleanId(x.symbol), 'utili')}"><td><b>${x.symbol}</b></td><td class="r dim">${{ bmo: 'Prima', amc: 'Dopo', dmh: 'Durante' }[x.hour] || '–'}</td><td class="r">${num(x.epsEstimate)}</td><td class="r">${big(x.revenueEstimate)}</td></tr>`)}</tbody></table></div><p class="note">Prima o dopo l'orario di borsa USA. Valori in dollari.${total > r.length ? ` Mostrate le ${r.length} società più grandi su ${total}.` : ''}</p>` : h`<p class="err">Nessuna trimestrale in questo periodo.</p>`;
    });
  },

  async crypto(ctx, [sort = 'volume']) {
    ctx.title('Classifica crypto');
    const O = { volume: 'Più scambiate', su: 'In rialzo', giu: 'In ribasso' }; if (!O[sort]) sort = 'volume';
    ctx.el.innerHTML = h`<div class="tabs">${Object.entries(O).map(([k, n]) => h`<a href="#crypto/${k}" ${k === sort ? raw('aria-current="page"') : ''}>${n}</a>`)}</div>${panel(O[sort], h`<div id="cr">${wait}</div>`, 'ultime 24 ore, volumi oltre 1 mln $')}`;
    const load = () => fill(ctx, '#cr', async () => {
      const r = (await api.cryptoAll()).filter(x => /^[A-Z0-9]+USDT$/.test(x.symbol) && +x.quoteVolume > 1e6 && +x.openPrice).map(x => ({ id: 'X:' + x.symbol, p: +x.lastPrice, c: (x.lastPrice / x.openPrice - 1) * 100, v: +x.quoteVolume }));
      r.sort((a, b) => sort === 'su' ? b.c - a.c : sort === 'giu' ? a.c - b.c : b.v - a.v);
      return h`<div class="scroll"><table><thead><tr><th>Coppia<th class="r">Ultimo $<th class="r">Volume $<th class="r">24 ore</tr></thead><tbody>${r.slice(0, 60).map(x => h`<tr data-go="${href(x.id)}"><td><a href="${href(x.id)}"><b>${cryptoParts(x.id)[0]}</b></a></td><td class="r">${price(x.p)}</td><td class="r dim">${big(x.v)}</td><td class="r"><span class="pill ${sgn(x.c)}">${pct(x.c)}</span></td></tr>`)}</tbody></table></div>`;
    });
    load(); ctx.every(31000, load);
  },

  async selezione(ctx) {
    ctx.title('Selezione titoli');
    const ids = [...new Set([...UNI, ...S.lists.flatMap(l => l.ids).filter(isStock)])].slice(0, 45), M = {}, F = { s: 'pct', d: -1 };
    const COL = { pct: ['Oggi', pct, i => quotes.get(i)?.pct], cap: ['Capitaliz.', v => big(v), i => M[i]?.marketCapitalization * 1e6], pe: ['P/E', v => num(v, 1), i => M[i]?.peTTM ?? M[i]?.peBasicExclExtraTTM], y: ['Dividendo', v => v == null ? '–' : num(v) + '%', i => M[i]?.currentDividendYieldTTM ?? M[i]?.dividendYieldIndicatedAnnual], roe: ['ROE', v => v == null ? '–' : num(v, 1) + '%', i => M[i]?.roeTTM], g: ['Crescita ricavi', pct, i => M[i]?.revenueGrowthTTMYoy], yr: ['1 anno', pct, i => M[i]?.['52WeekPriceReturnDaily']], b: ['Beta', v => num(v), i => M[i]?.beta] };
    ctx.el.innerHTML = h`${panel('Filtri', h`<form class="f" id="sf"><label class="l">P/E massimo<input class="in" id="f-pe" inputmode="decimal"></label><label class="l">Dividendo minimo %<input class="in" id="f-y" inputmode="decimal"></label><label class="l">Capitaliz. minima, mld $<input class="in" id="f-cap" inputmode="decimal"></label><label class="l">Crescita ricavi minima %<input class="in" id="f-g" inputmode="decimal"></label><label class="l">ROE minimo %<input class="in" id="f-roe" inputmode="decimal"></label><label class="l">Beta massimo<input class="in" id="f-b" inputmode="decimal"></label></form><div class="tabs pad wrap" style="margin:0;padding-top:0">${[['valore', 'Poco care'], ['crescita', 'In crescita'], ['dividendi', 'Dividendi'], ['qualita', 'Redditizie'], ['calme', 'Tranquille'], ['', 'Togli i filtri']].map(([k, n]) => h`<button data-idea="${k}">${n}</button>`)}</div>`)}
      ${panel('Risultati', h`<div id="sr">${wait}</div>`, raw('<span id="sn"></span>'))}`;
    const draw = () => {
      if (!ctx.alive() || !S.keys.fh) return; const v = k => { const x = parse($('#f-' + k, ctx.el).value); return isFinite(x) ? x : null; };
      const lim = { pe: v('pe'), y: v('y'), cap: v('cap'), g: v('g'), roe: v('roe'), b: v('b') }, val = (k, i) => COL[k][2](i);
      const r = ids.filter(i => (lim.pe == null || (val('pe', i) > 0 && val('pe', i) <= lim.pe)) && (lim.y == null || val('y', i) >= lim.y) && (lim.cap == null || val('cap', i) >= lim.cap * 1e9) && (lim.g == null || val('g', i) >= lim.g) && (lim.roe == null || val('roe', i) >= lim.roe) && (lim.b == null || val('b', i) <= lim.b))
        .sort((a, b) => { const x = val(F.s, a), y = val(F.s, b); return (Number.isFinite(x) ? 0 : 1) - (Number.isFinite(y) ? 0 : 1) || F.d * (x - y) || 0; });
      const sc = $('#sr .scroll', ctx.el)?.scrollLeft || 0;
      $('#sr', ctx.el).innerHTML = r.length ? h`<div class="scroll"><table><thead><tr><th>Titolo${Object.entries(COL).map(([k, c]) => h`<th class="r" ${k === F.s ? raw(`aria-sort="${F.d < 0 ? 'descending' : 'ascending'}"`) : ''}><button data-s="${k}">${c[0]}${k === F.s ? (F.d < 0 ? ' ↓' : ' ↑') : ''}</button></th>`)}</tr></thead><tbody>${r.map(i => h`<tr data-go="${href(i, 'dati')}"><td><a href="${href(i, 'dati')}"><b>${i}</b></a></td>${Object.keys(COL).map(k => h`<td class="r ${'pct yr g'.includes(k) ? sgn(val(k, i)) : ''}">${COL[k][1](val(k, i))}</td>`)}</tr>`)}</tbody></table></div>` : h`<p class="err">Nessun titolo rispetta tutti i filtri.</p>`;
      if (sc) $('#sr .scroll', ctx.el)?.scrollTo(sc, 0); $('#sn', ctx.el).textContent = `${r.length} di ${ids.length}, dati per ${Object.keys(M).length}`;
    };
    if (!S.keys.fh) return void ($('#sr', ctx.el).innerHTML = errBox({ kind: 'manca-fh', message: 'Serve la chiave gratuita Finnhub.' }));
    ctx.want(ids); draw(); const poke = ctx.live(draw, 1500); $('#sf', ctx.el).oninput = draw; $('#sf', ctx.el).onsubmit = e => e.preventDefault();
    ctx.click(t => { const idea = t.closest('[data-idea]')?.dataset.idea; if (idea != null) { const I = { valore: { pe: 18, roe: 10 }, crescita: { g: 15 }, dividendi: { y: 2.5 }, qualita: { roe: 25, g: 5 }, calme: { b: .8 } }[idea] || {}; for (const x of ['pe', 'y', 'cap', 'g', 'roe', 'b']) $('#f-' + x, ctx.el).value = I[x] == null ? '' : num(I[x], I[x] % 1 ? 1 : 0); return draw(); } const k = t.closest('[data-s]')?.dataset.s; if (k) { F.d = F.s === k ? -F.d : -1; F.s = k; draw(); } });
    await pool(ids, ctx.alive, async i => { try { M[i] = (await api.metric(i, 6, r => { M[i] = r.metric; poke(); })).metric || {}; poke(); } catch (e) { if (/chiave|rete/.test(e.kind)) return false; } });
  },

  async cambi(ctx) {
    ctx.title('Cambi');
    const C = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CNY', 'CAD', 'AUD'];
    ctx.el.innerHTML = h`<div class="tabs"><a href="#cambi" aria-current="page">Cambi</a><a href="#forza">Forza delle valute</a><a href="#calendario/macro">Calendario forex</a></div>${panel('Convertitore', h`<div id="cv">${wait}</div>`)}${panel('Tabella incrociata', h`<div id="mx">${wait}</div>`, raw('<span id="fd"></span>'))}${panel('Coppie principali', h`<div id="fp">${wait}</div>`, 'variazione giornaliera')}`;
    try {
      const r = await loadFx(), all = Object.keys(r.now).sort(); if (!ctx.alive()) return;
      $('#fd', ctx.el).textContent = 'BCE, ' + day(r.date);
      const opt = s => all.map(c => h`<option ${c === s ? raw('selected') : ''}>${c}</option>`);
      $('#cv', ctx.el).innerHTML = h`<form class="f" id="cf"><label class="l full">Importo<input class="in" id="c-a" inputmode="decimal" value="1000"></label><label class="l">Da<select class="in" id="c-f">${opt('EUR')}</select></label><label class="l">A<select class="in" id="c-t">${opt('USD')}</select></label></form><div class="res"><span id="c-r"></span><b id="c-o"></b></div>`;
      const calc = () => { const a = parse($('#c-a').value), f = $('#c-f').value, t = $('#c-t').value, k = r.now[t] / r.now[f]; $('#c-o').textContent = `${num(a * k)} ${t}`; $('#c-r').textContent = `1 ${f} = ${num(k, 4)} ${t}`; };
      $('#cf').oninput = calc; $('#cf').onsubmit = e => e.preventDefault(); calc();
      $('#mx', ctx.el).innerHTML = h`<div class="scroll"><table><thead><tr><th>1 unità di${C.map(c => h`<th class="r">${c}`)}</tr></thead><tbody>${C.map(a => h`<tr><td><b>${a}</b></td>${C.map(b => h`<td class="r ${a === b ? 'dim' : ''}">${a === b ? '1' : num(r.now[b] / r.now[a], r.now[b] / r.now[a] > 20 ? 2 : 4)}</td>`)}</tr>`)}</tbody></table></div>`;
      $('#fp', ctx.el).innerHTML = qTable(FXP.map(p => 'FX:' + p));
    } catch (e) { ctx.alive() && ['#cv', '#mx', '#fp'].forEach(s => $(s, ctx.el).innerHTML = errBox(e)); }
  },

  async confronto(ctx, args) {
    ctx.title('Confronto');
    if (args.length) { S.compare = [...new Set(args.map(cleanId).filter(Boolean))].slice(0, 4); save(); }
    const tf = S.cmpTf || '6M';
    ctx.el.innerHTML = h`<div class="tabs">${Object.keys(TF).map(t => h`<button data-tf="${t}" aria-pressed="${t === tf}">${t}</button>`)}</div>${panel('Rendimento a confronto', raw('<div class="chart busy" id="cc">Carico…</div>'), 'dall\'inizio del periodo')}${panel('Riepilogo', h`<div id="ct">${wait}</div>`)}<div id="co"></div>
      ${panel('Titoli', h`<form class="f" id="cf" style="grid-template-columns:1fr auto"><label class="l">Fino a quattro, separati da spazio<input class="in" id="ci" value="${S.compare.map(i => isStock(i) ? i : label(i)).join(' ')}" autocapitalize="characters" autocorrect="off" spellcheck="false"></label><button class="btn main" style="align-self:end">Confronta</button></form>`)}`;
    $('#cf', ctx.el).onsubmit = e => { e.preventDefault(); const ids = $('#ci').value.split(/[\s,;]+/).map(resolveId).filter(Boolean).slice(0, 4); if (ids.length) { S.compare = ids; save(); ctx.go('#confronto', true); } };
    ctx.click(t => { if (t.dataset.tf) { S.cmpTf = t.dataset.tf; save(); ctx.go('#confronto', true); } });
    let rc, cc; const off = () => { rc?.remove(); cc?.destroy?.(); rc = cc = null; }; ctx.leave(off);
    const go = async old => {
    const c = await compareChart($('#cc', ctx.el), S.compare, tf, ctx.alive, old, off); if (!c) return; if (!ctx.alive()) return c.destroy?.();
    cc = c; c.fresh?.then(() => ctx.alive() && go(0), () => {}); $('#cc', ctx.el).classList.toggle('stale', !!c.fresh); $('#cc', ctx.el).classList.remove('busy'); if (!c.rows.length) $('#cc', ctx.el).textContent = '';
    $('#ct', ctx.el).innerHTML = h`${c.rows.length ? h`<table><thead><tr><th>Titolo<th class="r">Rendimento<th class="r">Massimo<th class="r">Minimo</tr></thead><tbody>${c.rows.sort((a, b) => b.perf - a.perf).map(r => h`<tr><td><i class="sw" style="background:var(--s${r.k + 1})"></i><b>${label(r.id)}</b></td><td class="r ${sgn(r.perf)}">${pct(r.perf)}</td><td class="r">${pct(r.max)}</td><td class="r">${pct(r.min)}</td></tr>`)}</tbody></table>` : ''}${c.errors.map(e => h`<p class="err">${label(e.id)}: ${e.msg}</p>`)}`;
    const Z = c.series || []; if (Z.length < 2) return;
    $('#co', ctx.el).innerHTML = panel('Correlazione', h`<div class="scroll"><table><thead><tr><th>Titolo${Z.map(z => h`<th class="r">${label(z.id)}`)}</tr></thead><tbody>${Z.map(a => h`<tr><td><b>${label(a.id)}</b></td>${Z.map(b => { const v = a === b ? 1 : correlation(a, b); return h`<td class="r" style="background:${heat(v, 1)}">${num(v)}</td>`; })}</tr>`)}</tbody></table></div><p class="note">Rendimenti nel periodo scelto. 1 si muovono insieme, 0 nessun legame, −1 opposti.</p>`) + panel(`Rapporto ${label(Z[0].id)} / ${label(Z[1].id)}`, h`<div class="chart sm" id="rc"></div><div class="acts pad" style="margin:0"><a class="btn" href="#coppia/${encodeURIComponent(Z[0].id)}/${encodeURIComponent(Z[1].id)}">Differenza e legame tra i due</a></div>`, 'prezzo diviso prezzo');
    rc = ratioChart($('#rc', ctx.el), Z[0], Z[1]); if (!rc) $('#rc', ctx.el).textContent = 'Nessun istante in comune tra i due titoli.';
    }; await go(OLD);
  },

  async opzioni(ctx, [pre]) {
    ctx.title('Opzioni'); pre = pre ? cleanId(pre) : ''; const p0 = quotes.get(pre)?.p || 100, k = v => num(v).replace(/\./g, '');
    const f = (id, n, v) => h`<label class="l">${n}<input class="in" id="o-${id}" inputmode="decimal" value="${v}"></label>`;
    ctx.el.innerHTML = String(raw('<div class="tabs"><a href="#opzioni" aria-current="page">Una opzione</a><a href="#strategie">Strategie</a><a href="#dashboard/volatilita">Superficie</a></div>')) + panel('Calcolatore di opzioni', h`<form class="f" id="of"><label class="l">Tipo<select class="in" id="o-type"><option value="call">Call</option><option value="put">Put</option></select></label>${f('S', 'Prezzo del titolo', k(p0))}${f('K', 'Prezzo di esercizio', k(p0))}${f('days', 'Giorni alla scadenza', 30)}${f('vol', 'Volatilità %', 25)}${f('r', 'Tasso annuo %', '4')}${f('div', 'Dividendo annuo %', 0)}${f('mkt', 'Prezzo di mercato (facoltativo)', '')}</form><div class="res"><span>Valore teorico</span><b id="o-out"></b></div><div class="kv" id="o-g"></div><div class="pad"><b>Risultato alla scadenza, per azione</b><svg id="o-pf" role="img" aria-label="Guadagno o perdita alla scadenza" style="display:block;width:100%;height:190px;touch-action:pan-y"></svg><p class="note" id="o-pt" style="padding:4px 0">Scorri sul grafico per leggere i valori.</p></div><p class="note">Modello Black-Scholes per opzioni europee. Indica il prezzo di mercato per ricavare la volatilità implicita.</p>`);
    const calc = () => {
      const v = Object.fromEntries(['S', 'K', 'days', 'vol', 'r', 'div', 'mkt'].map(x => [x, parse($('#o-' + x).value)])); v.type = $('#o-type').value; v.div ||= 0; v.r ||= 0;
      const o = option(v), iv = v.mkt > 0 ? impliedVol(v, v.mkt) : undefined; $('#o-out').textContent = o ? num(o.price, 4) : '–';
      $('#o-g').innerHTML = o ? kv([['Delta', num(o.delta, 4)], ['Gamma', num(o.gamma, 5)], ['Theta al giorno', num(o.theta, 4)], ['Vega per punto', num(o.vega, 4)], ['Rho per punto', num(o.rho, 4)], ['Prob. di esercizio', num(o.prob, 1) + '%'], ...(iv === undefined ? [] : [['Volatilità implicita', iv == null ? 'non ricavabile' : num(iv) + '%']])]) : h`<p class="note">Servono valori maggiori di zero.</p>`;
      payoff($('#o-pf'), $('#o-pt'), v, o);
    };
    $('#of').oninput = calc; $('#of').onsubmit = e => e.preventDefault(); calc();
  },

  async obbligazioni(ctx) {
    ctx.title('Obbligazioni'); const f = (id, n, v) => h`<label class="l">${n}<input class="in" id="b-${id}" inputmode="decimal" value="${v}"></label>`;
    ctx.el.innerHTML = String(raw('<div class="tabs"><a href="#tassi">Tassi</a><a href="#spread">Spread</a><a href="#obbligazioni" aria-current="page">Calcolatore</a></div>')) + panel('Calcolatore di obbligazioni', h`<form class="f" id="bf"><label class="l full">Calcola<select class="in" id="b-mode"><option value="y">il prezzo dal rendimento</option><option value="p">il rendimento dal prezzo</option></select></label>${f('coupon', 'Cedola annua %', '3,5')}${f('years', 'Anni alla scadenza', 10)}<label class="l">Cedole l'anno<select class="in" id="b-freq"><option>1</option><option selected>2</option><option>4</option></select></label><label class="l"><span id="b-l"></span><input class="in" id="b-x" inputmode="decimal" value="${LANG === 'en' ? '3.8' : '3,8'}"></label></form><div class="res"><span id="b-n"></span><b id="b-out"></b></div><div class="kv" id="b-g"></div><p class="note">Per 100 di valore nominale, a inizio cedola e senza rateo.</p>`);
    const calc = () => {
      const m = $('#b-mode').value, p = { coupon: parse($('#b-coupon').value), years: parse($('#b-years').value), freq: +$('#b-freq').value }, x = parse($('#b-x').value);
      $('#b-l').textContent = m === 'y' ? 'Rendimento %' : 'Prezzo'; $('#b-n').textContent = m === 'y' ? 'Prezzo' : 'Rendimento a scadenza';
      const y = m === 'y' ? x : bondYield(p, x), b = y == null || isNaN(y) ? null : bond({ ...p, yield: y });
      $('#b-out').textContent = b && isFinite(b.price) ? (m === 'y' ? num(b.price, 3) : num(y, 3) + '%') : '–';
      $('#b-g').innerHTML = b && isFinite(b.price) ? kv([['Duration', num(b.mac) + ' anni'], ['Duration modificata', num(b.mod)], ['Convessità', num(b.conv)], ['Rend. immediato', num(b.current) + '%'], ['Effetto di 0,01%', num(b.dv01, 4)]]) : h`<p class="note">Controlla i valori inseriti.</p>`;
    };
    $('#b-mode').onchange = () => { $('#b-x').value = $('#b-mode').value === 'y' ? (LANG === 'en' ? '3.8' : '3,8') : '98'; calc(); }; $('#bf').oninput = calc; $('#bf').onsubmit = e => e.preventDefault(); calc();
  },

  async mappa(ctx, [mode = S.keys.fh ? 'azioni' : 'crypto']) {
    ctx.title('Mappa');
    ctx.el.innerHTML = h`<div class="tabs">${[['azioni', 'Azioni USA'], ['crypto', 'Crypto']].map(([k, n]) => h`<a href="#mappa/${k}" ${k === mode ? raw('aria-current="page"') : ''}>${n}</a>`)}</div>${panel('Mappa del mercato', raw('<div class="map" id="mp"><p class="note">Carico…</p></div>'), mode === 'crypto' ? 'area: volume 24 ore' : 'area: capitalizzazione')}<section><p class="note">Colore: rosso in calo, verde in rialzo, più intenso oltre il 3%. Tocca un riquadro per aprire il titolo.${mode === 'crypto' ? '' : ' Al primo avvio la mappa si completa in un paio di minuti, per restare nei limiti gratuiti.'}</p></section>`;
    const html = r => raw(treemap(r).map(x => h`<a href="${href(x.id)}" title="${label(x.id)} ${pct(x.c)}" style="left:${x.x}%;top:${x.y}%;width:${x.w}%;height:${x.h}%;background:${heat(x.c, 3)}">${x.w > 13 && x.h > 5 ? h`<b>${isX(x.id) ? cryptoParts(x.id)[0] : x.id}</b>${x.h > 9 && x.w > 15 ? h`<span>${pct(x.c)}</span>` : ''}` : ''}</a>`).join(''));
    const draw = r => { const el = $('#mp', ctx.el); if (el && r.length) put(el, html(r)); };
    if (mode === 'crypto') {
      const load = () => fill(ctx, '#mp', async () => html((await api.cryptoAll()).filter(x => /^[A-Z0-9]+USDT$/.test(x.symbol) && !/^(USDC|FDUSD|TUSD|USD1|DAI|EUR|USDE|XUSD|BFUSD)USDT$/.test(x.symbol) && +x.openPrice).map(x => ({ id: 'X:' + x.symbol, c: (x.lastPrice / x.openPrice - 1) * 100, v: +x.quoteVolume })).sort((a, b) => b.v - a.v).slice(0, 36)));
      load(); return ctx.every(31000, load);
    }
    if (!S.keys.fh) return void ($('#mp', ctx.el).innerHTML = errBox({ kind: 'manca-fh', message: 'Serve la chiave gratuita Finnhub.' }));
    let caps = {}; try { const c = JSON.parse(localStorage.getItem('sestante.caps')); if (Date.now() - c.t < 6048e5) caps = c.v; } catch {}
    ctx.want(UNI); const go = () => draw(UNI.filter(i => caps[i] && quotes.get(i)?.pct != null).map(i => ({ id: i, v: caps[i], c: quotes.get(i).pct })).sort((a, b) => b.v - a.v));
    const keep = () => { if (Object.keys(caps).length) try { localStorage.setItem('sestante.caps', JSON.stringify({ t: Date.now(), v: caps })); } catch {} };
    go(); const poke = ctx.live(go, 1500);
    let stop, got = 0; ctx.leave(() => got && keep()); await pool(UNI.filter(i => !caps[i]), ctx.alive, async i => { try { const m = (await api.metric(i, 6)).metric; if (m?.marketCapitalization) { caps[i] = m.marketCapitalization; got++; poke(); } } catch (e) { if (/chiave|rete/.test(e.kind)) { stop = e; return false; } } });
    if (!ctx.alive()) return; if (stop) { if (!Object.keys(caps).length) put($('#mp', ctx.el), errBox(stop)); return; }
    if (got) { keep(); got = 0; }
  },

  async dashboard(ctx, args) {
    ctx.title('Dashboard'); ctx.el.innerHTML = panel('Dashboard', wait);
    try { const m = await import('./dash.js'); if (ctx.alive()) await m.start(ctx, args); }
    catch (e) { console.error(e); if (ctx.alive()) ctx.el.innerHTML = panel('Dashboard', raw('<p class="err">La dashboard non si è caricata. Controlla la connessione e riapri questa schermata.</p>')); }
  },

  chiavi: lazy('Attiva tutta l\'app', () => import('./chiavi.js'), 'chiavi'), avvisi: lazy('Avvisi', () => import('./segnali.js'), 'avvisi'), diario: lazy('Diario', () => import('./diario.js'), 'diario'), valutazione: lazy('Valutazione', () => import('./analisi.js'), 'valutazione'), stagionalita: lazy('Stagionalità', () => import('./analisi.js'), 'stagionalita'), forza: lazy('Forza delle valute', () => import('./analisi.js'), 'forza'), economia: lazy('Economia dei Paesi', () => import('./analisi.js'), 'economia'),
  grandi: lazy('Grandi operatori', () => import('./futuri.js'), 'grandi'), mosse: lazy('Prossime mosse sui tassi', () => import('./futuri.js'), 'mosse'), multipli: lazy('P/E nel tempo', () => import('./futuri.js'), 'multipli'),
  coppia: lazy('Due titoli', () => import('./mercato.js'), 'coppia'), rotazione: lazy('Rotazione', () => import('./mercato.js'), 'rotazione'), movimenti: lazy('Movimenti di oggi', () => import('./mercato.js'), 'movimenti'), paese: lazy('Scheda di un Paese', () => import('./mercato.js'), 'paese'), prezzi: lazy('Profilo di mercato', () => import('./mercato.js'), 'prezzi'), mie: lazy('Le mie dashboard', () => import('./mie.js'), 'mie'),
  installa: lazy('Installa l\'app', () => import('./installa.js'), 'installa'), profilo: lazy('Profilo e lingua', () => import('./profilo.js'), 'profilo'), pac: lazy('PAC', () => import('./pac.js'), 'pac', true), tassi: lazy('Tassi', () => import('./pro.js'), 'tassi'), spread: lazy('Spread', () => import('./pro.js'), 'spread'), strategie: lazy('Strategie con opzioni', () => import('./pro.js'), 'strategie'), rischio: lazy('Risk management', () => import('./rischio.js'), 'rischio'), laboratorio: lazy('Laboratorio', () => import('./pro.js'), 'laboratorio'),
  assistente: lazy('Assistente', () => import('./aiuto.js'), 'assistente'), condividi: lazy('Condividi', () => import('./aiuto.js'), 'condividi'), widget: lazy('Widget', () => import('./widget.js'), 'widget'), mini: lazy('Widget', () => import('./widget.js'), 'mini'), orologio: lazy('Apple Watch', () => import('./widget.js'), 'orologio'), esporta: lazy('Dati per Excel', () => import('./aiuto.js'), 'esporta'), scuola: lazy('Scuola', () => import('./aiuto.js'), 'scuola'),

  // Il mappamondo si carica solo quando serve.
  async mappamondo(ctx, [place]) {
    ctx.title('Mappamondo'); ctx.el.innerHTML = panel('Mappamondo', wait);
    try { const m = await import('./globe.js'); await frame(); if (ctx.alive()) await m.start(ctx, place); }
    catch (e) { console.error(e); if (ctx.alive()) ctx.el.innerHTML = panel('Mappamondo', raw('<p class="err">Il mappamondo non si è caricato. Controlla la connessione e riapri questa schermata.</p>')); }
  },

  async multigrafico(ctx) {
    ctx.title('Multigrafico'); const tf = S.multiTf || '1G', ids = (S.multi ||= ['X:BTCUSDT', 'X:ETHUSDT', 'X:SOLUSDT', 'X:XRPUSDT']);
    ctx.el.innerHTML = h`<div class="tabs">${Object.keys(TF).map(t => h`<button data-tf="${t}" aria-pressed="${t === tf}">${t}</button>`)}</div><div class="multi">${ids.map((id, i) => h`<section><h2><a href="${href(id)}">${label(id)}</a><small>${cell(id, 'p')} ${cell(id, 'pct')}</small></h2><div class="chart mini" id="m${i}"><p class="note">Carico…</p></div></section>`)}</div>
      ${panel('Titoli', h`<form class="f" id="mf" style="grid-template-columns:1fr auto"><label class="l">Fino a sei, separati da spazio<input class="in" id="mi" value="${ids.map(i => isStock(i) ? i : label(i)).join(' ')}" autocapitalize="characters" autocorrect="off" spellcheck="false"></label><button class="btn main" style="align-self:end">Mostra</button></form><p class="note">Grafici: Lightweight Charts™ di TradingView.</p>`)}`;
    ctx.want(ids); $('#mf', ctx.el).onsubmit = e => { e.preventDefault(); const r = [...new Set($('#mi').value.split(/[\s,;]+/).map(resolveId).filter(Boolean))].slice(0, 6); if (r.length) { S.multi = r; save(); ctx.reload(); } };
    ctx.click(t => { if (t.dataset.tf) { S.multiTf = t.dataset.tf; save(); ctx.reload(); } });
    ids.forEach((id, i) => {
      const el = $('#m' + i, ctx.el); let off; ctx.leave(() => off?.());
      miniChart(el, id, tf, ctx.alive, OLD).then(n => { off = n; if (!ctx.alive()) off?.(); }, e => { if (ctx.alive()) el.innerHTML = errBox(e); });
    });
  },

  async impostazioni(ctx) {
    ctx.title('Impostazioni');
    const step = (n, host, url, id, v, d) => panel(n, h`<div class="pad"><p style="margin:0 0 10px">${d}</p><a class="btn" href="${url}" target="_blank" rel="noopener">Ottieni la chiave su ${host}</a></div><form class="f" data-key="${id}"><label class="l full">Chiave API<input class="in" id="k-${id}" type="password" value="${v}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label><button class="btn main">Salva e prova</button><button type="button" class="btn x" data-clr="${id}">Rimuovi</button></form><p class="note" id="r-${id}">${v ? 'Chiave salvata.' : 'Nessuna chiave salvata.'}</p>`);
    ctx.el.innerHTML = h`${S.keys.fh && S.keys.td ? '' : h`<section class="banner"><h2>Attiva tutta l'app</h2><div class="pad"><p>Bastano due chiavi gratuite. Una pagina guidata spiega dove prenderle e dove incollarle.</p><a class="btn main" href="#chiavi">Inserisci le chiavi</a></div></section>`}<div class="grid">${panel('Versione', h`<div class="pad"><div class="acts" style="margin:0"><button class="btn" id="upd">Cerca aggiornamenti</button><a class="btn" href="#installa">Installa l'app</a></div></div>`, h`<span id="ver">${VER}</span>`)}
      ${panel('Lingua', langButtons(), h`<a href="#profilo" style="text-decoration:underline">Apri il profilo</a>`)}
      ${step('1. Azioni e notizie: Finnhub', 'finnhub.io', 'https://finnhub.io/register', 'fh', S.keys.fh, 'Quotazioni USA in tempo reale, notizie, bilanci, analisti e calendari. Registrati, copia la chiave dalla pagina iniziale e incollala qui.')}
      ${step('2. Grafici storici: Twelve Data', 'twelvedata.com', 'https://twelvedata.com/register', 'td', S.keys.td, 'Serve per i grafici di azioni e cambi. Senza, i grafici crypto funzionano comunque.')}
      ${step('3. Aerei sul mappamondo: FlyItalyADSB', 'flyitalyadsb.com', 'https://flyitalyadsb.com/it/dati/api/#api-key', 'fa', S.keys.fa || '', 'Aerei e rotte in volo. Entra con Google o con la tua email: la chiave compare una volta sola, copiala e incollala qui.')}
      ${step('4. Assistente: Claude (facoltativo, a pagamento)', 'platform.claude.com', 'https://platform.claude.com/settings/keys', 'ai', S.keys.ai || '', 'Serve per parlare liberamente con l\'assistente. È a consumo: si carica un credito sul sito e ogni risposta costa in genere pochi centesimi. È separato dall\'abbonamento a Claude. Imposta un limite di spesa sul sito e non dare la chiave a nessuno.')}
      ${panel('Fonti e aggiornamento', h`<table><tbody>${[['Azioni USA', 'Finnhub, flusso in tempo reale fino a 50 titoli'], ['Mappamondo', 'FlyItalyADSB (aerei), Transitous (treni e traghetti), Digitraffic (navi del Baltico)'], ['Crypto', 'Binance, flusso in tempo reale'], ['Opzioni crypto', 'Deribit, ogni 10-60 secondi'], ['Tassi', 'Fed di New York, BCE e Fed tramite DBnomics (Treasury, con qualche settimana di ritardo)'], ['Notizie', 'Finnhub, ogni 60 secondi, e Financial Juice dal vivo, in inglese'], ['Cambi', 'BCE via Frankfurter, una volta al giorno'], ['Storico', `Twelve Data, ${tdUsed()} richieste su 800 usate oggi`], ['Dati di esempio', `Yahoo Finance, prezzi e bilanci fermi al ${day(DAY)}`]].map(([a, b]) => h`<tr><td><b>${a}</b></td><td class="dim">${b}</td></tr>`)}</tbody></table>`)}
      ${panel('Aspetto', h`<div class="pad"><div class="tabs" role="group" aria-label="Tema">${[['scuro', 'Scuro'], ['chiaro', 'Chiaro']].map(([k, n]) => h`<button data-th="${k}" aria-pressed="${k === S.theme}">${n}</button>`)}</div><button class="btn" id="dn" aria-pressed="${!!S.dense}">${S.dense ? 'Usa righe comode' : 'Usa la vista compatta'}</button><p class="note" style="padding:8px 0 0">La vista compatta mostra molte più righe per schermata.</p></div>`)}
      ${panel('Copia dei tuoi dati', h`<div class="pad"><label class="l">Liste, posizioni e avvisi, senza chiavi<textarea id="bk" spellcheck="false">${exportData()}</textarea></label><div class="acts"><button class="btn" id="cp">Copia</button><button class="btn" id="im">Ripristina da questo testo</button></div></div>`)}</div>
      <section><p class="note">Le chiavi restano su questo dispositivo e vengono inviate solo alla fonte a cui appartengono. Dati a scopo informativo, non consulenza finanziaria. Grafici: Lightweight Charts™, © TradingView, Inc. <a href="https://www.tradingview.com/" target="_blank" rel="noopener" style="text-decoration:underline">tradingview.com</a></p></section>`;
    $$('form[data-key]', ctx.el).forEach(f => f.onsubmit = async e => {
      e.preventDefault(); const k = f.dataset.key; S.keys[k] = $('#k-' + k).value.trim().replace(/\s/g, ''); save(); clearCache(); ctx.sync(true);
      const out = $('#r-' + k); if (!S.keys[k]) return void (out.textContent = 'Nessuna chiave salvata.');
      out.textContent = 'Provo la chiave…'; const r = await testKeys(); if (ctx.alive()) out.textContent = r[k]; bus.dispatchEvent(new CustomEvent('chiavi'));
    });
    $('#upd', ctx.el).onclick = () => bus.dispatchEvent(new CustomEvent('aggiorna'));
    ctx.click(async t => {
      if (t.dataset.clr) { S.keys[t.dataset.clr] = ''; save(); clearCache(); bus.dispatchEvent(new CustomEvent('chiavi')); ctx.sync(true); ctx.reload(); }
      if (t.dataset.lang && t.dataset.lang !== LANG) { setLang(t.dataset.lang); location.reload(); }
      if (t.dataset.th) { S.theme = t.dataset.th; save(); setTheme(); $$('[data-th]', ctx.el).forEach(x => x.setAttribute('aria-pressed', x === t)); }
      if (t.id === 'dn') { S.dense = !S.dense; save(); document.body.classList.toggle('dense', S.dense); ctx.reload(); }
      if (t.id === 'cp') { try { await navigator.clipboard.writeText($('#bk').value); ctx.toast('Copiato'); } catch { $('#bk').select(); } }
      if (t.id === 'im') { try { importData($('#bk').value); ctx.toast('Dati ripristinati'); ctx.sync(); ctx.reload(); } catch (e) { ctx.toast('Testo non valido: controlla di averlo incollato tutto.'); } }
    });
  },
};

export function setTheme() {
  const r = document.documentElement; r.dataset.theme = S.theme = S.theme === 'chiaro' ? 'chiaro' : 'scuro'; newTheme();
  $('meta[name=theme-color]').content = getComputedStyle(r).getPropertyValue('--bg').trim();
}
export const GROUPS = [
  ['Mercati e macro', [
    { n: 'Mercati', d: 'Quadro generale dal vivo', go: '#mercati', k: 'mercati indici borse settori' },
    { n: 'Dashboard', d: 'Quadro, volatilità, analisi, book', go: '#dashboard', k: 'dashboard cruscotto quadro' },
    { n: 'Le mie dashboard', d: 'Componi le tue, con i riquadri che vuoi', go: '#mie', k: 'mie personali componi riquadri personalizza' },
    { n: 'Movimenti di oggi', d: 'Chi si muove di più su tutti i mercati', go: '#movimenti', k: 'movimenti mossi rialzi ribassi migliori peggiori' },
    { n: 'Lista', d: 'I titoli che segui', go: '#lista', k: 'lista preferiti' },
    { n: 'Notizie', d: 'Ultime notizie per tema', go: '#notizie', k: 'notizie news' },
    { n: 'Calendario forex', d: 'Inflazione, lavoro, banche centrali', go: '#calendario/macro', k: 'calendario forex factory economico dati economici macro eventi' },
    { n: 'Financial Juice', d: 'Titoli flash in tempo reale', go: '#notizie/flash', k: 'flash juice squawk' },
    { n: 'Mappa del mercato', d: 'Riquadri per peso e variazione', go: '#mappa', k: 'mappa heatmap' },
    { n: 'Tassi', d: 'Fed, BCE, curve e spread BTP-Bund', go: '#tassi', k: 'tassi tasso treasury bund btp euribor curva fed bce monetario' },
    { n: 'Economia dei Paesi', d: 'Inflazione, PIL, lavoro e debito nel tempo', go: '#economia', k: 'economia inflazione pil disoccupazione debito paesi macro storico' },
    { n: 'Scheda di un Paese', d: 'Tassi, inflazione, valuta e borsa insieme', go: '#paese', k: 'paese scheda nazione italia germania francia spagna giappone cina svizzera canada' },
    { n: 'Grandi operatori', d: 'Dove puntano i fondi su oro, petrolio, valute e borsa', go: '#grandi', k: 'grandi operatori fondi posizioni futures speculatori' },
    { n: 'Rotazione', d: 'Settori che guadagnano e perdono forza', go: '#rotazione', k: 'rotazione settori forza relativa' },
    { n: 'Cambi', d: 'Convertitore e tabella', go: '#cambi', k: 'cambi valute convertitore' },
    { n: 'Forza delle valute', d: 'Quale valuta è forte e quale è debole', go: '#forza', k: 'forza valute valuta forte debole dollaro euro' },
    { n: 'Classifica crypto', d: 'Rialzi, ribassi, volumi', go: '#crypto', k: 'crypto criptovalute classifica' },
    { n: 'Mappamondo', d: 'Aerei, treni e navi in movimento', go: '#mappamondo', k: 'mappamondo globo voli aerei treni navi rotte trasporti' },
  ]],
  ['Aziende', [
    { n: 'Selezione titoli', d: 'Filtra per P/E, dividendo, crescita', go: '#selezione', k: 'selezione filtri screener classifica' },
    { n: 'Valutazione', d: 'Stima quanto vale un\'azione dalla sua cassa', go: '#valutazione', k: 'valutazione valore dcf fair stima cassa' },
    { n: 'P/E nel tempo', d: 'Il titolo è caro rispetto al suo passato?', go: '#multipli', k: 'multipli p/e pe caro' },
    { n: 'Stagionalità', d: 'I mesi migliori e peggiori di un titolo', go: '#stagionalita', k: 'stagionalita stagionalità mesi mese' },
    { n: 'Confronto', d: 'Fino a quattro rendimenti', go: '#confronto', k: 'confronto confronta' },
    { n: 'Due titoli', d: 'Rapporto, differenza e quanto uno segue l\'altro', go: '#coppia', k: 'coppia rapporto differenza regressione beta' },
    { n: 'Profilo di mercato', d: 'A quali prezzi si è scambiato nella giornata', go: '#prezzi', k: 'prezzi profilo fasce valore tpo' },
    { n: 'Utili in arrivo', d: 'Calendario delle trimestrali', go: '#calendario', k: 'calendario trimestrali utili' },
    { n: 'Nuove quotazioni', d: 'Calendario delle IPO', go: '#calendario/ipo', k: 'ipo quotazioni' },
    { n: 'Analisi grafica', d: 'Volumi per prezzo, distribuzione, correlazioni', go: '#dashboard/analisi', k: 'analisi distribuzione correlazioni' },
    { n: 'Multigrafico', d: 'Fino a sei grafici insieme', go: '#multigrafico', k: 'multigrafico multi' },
  ]],
  ['Reddito fisso, derivati e rischio', [
    { n: 'Prossime mosse sui tassi', d: 'Stima di tagli e rialzi di Fed e BCE', go: '#mosse', k: 'mosse taglio tagli rialzo fed bce riunione riunioni' },
    { n: 'Obbligazioni', d: 'Prezzo, rendimento, duration', go: '#obbligazioni', k: 'obbligazioni bond duration rendimento' },
    { n: 'Spread obbligazionario', d: 'Rendimento in più rispetto ai titoli di Stato', go: '#spread', k: 'spread zspread' },
    { n: 'Opzioni', d: 'Valore, greche, volatilità', go: '#opzioni', k: 'opzioni greche call put' },
    { n: 'Strategie con opzioni', d: 'Più opzioni insieme, guadagni e perdite', go: '#strategie', k: 'strategie strategia straddle condor' },
    { n: 'Superficie di volatilità', d: 'Opzioni crypto in 3D, curve e scambi', go: '#dashboard/volatilita', k: 'volatilita volatilità superficie sorriso' },
    { n: 'Libro degli ordini', d: 'Profondità e scambi crypto', go: '#dashboard/book', k: 'book ordini profondita profondità' },
    { n: 'Portafoglio', d: 'Guadagni e perdite dal vivo', go: '#portafoglio', k: 'portafoglio posizioni' },
    { n: 'Diario delle operazioni', d: 'Acquisti, vendite e guadagni realizzati', go: '#diario', k: 'diario operazioni acquisti vendite realizzati registro storico' },
    { n: 'PAC, piano di accumulo', d: 'Simula il rendimento, in futuro e sul passato', go: '#pac', k: 'pac accumulo rata rate risparmio' },
    { n: 'Risk management', d: 'Rischio del portafoglio, per titolo e diversificazione', go: '#rischio', k: 'rischio rischi risk management var stress esposizione gestione' },
    { n: 'Diversificazione', d: 'Settori, paesi e titoli che si muovono insieme', go: '#rischio/diversificazione', k: 'diversificazione settori correlazione portafoglio' },
    { n: 'Ottimizza il portafoglio', d: 'Pesi diversi per ridurre il rischio', go: '#rischio/ottimizza', k: 'ottimizza ottimizzazione pesi bilancia ribilancia' },
    { n: 'Confronto con un indice', d: 'Batti il mercato? E grazie a quali titoli', go: '#rischio/indice', k: 'indice benchmark batti mercato contributo' },
    { n: 'Limiti e quantità da comprare', d: 'I tuoi limiti di rischio e la misura della posizione', go: '#rischio/limiti', k: 'limiti limite quantita quantità posizione stop size' },
  ]],
  ['Strumenti e dati', [
    { n: 'Profilo e lingua', d: 'Dati personali, lingua, copia di sicurezza', go: '#profilo', k: 'profilo account lingua language idioma langue utente' },
    { n: 'Installa l\'app', d: 'iPhone, iPad, Android, tablet, Windows e Mac', go: '#installa', k: 'installa installare scarica download android windows pc mac iphone ipad tablet app' },
    { n: 'Widget', d: 'Portafoglio e grafici sulla schermata Home e sul Mac', go: '#widget', k: 'widget widgets home finestra scrivania' },
    { n: 'Apple Watch', d: 'Portafoglio e titoli sull\'orologio', go: '#orologio', k: 'apple watch orologio polso siri quadrante' },
    { n: 'Assistente', d: 'Fai una domanda in italiano', go: '#assistente', k: 'assistente chiedi domanda claude ai' },
    { n: 'Laboratorio', d: 'Prova una strategia sul passato', go: '#laboratorio', k: 'laboratorio backtest quantitativa quant' },
    { n: 'Avvisi', d: 'Prezzo, notizie, utili e indicatori', go: '#avvisi', k: 'avvisi avviso allarme notifica rsi' },
    { n: 'Condividi', d: 'Invia una scheda con WhatsApp o Mail', go: '#condividi', k: 'condividi invia messaggio chat' },
    { n: 'Dati per Excel', d: 'Prezzi, storico, bilanci in un file', go: '#esporta', k: 'esporta excel fogli scarica' },
    { n: 'Scuola', d: 'Percorsi guidati e domande', go: '#scuola', k: 'scuola impara corso guida aiuto' },
    { n: 'Glossario', d: 'I termini spiegati in breve', go: '#scuola/glossario', k: 'glossario termini significato' },
    { n: 'Attiva tutta l\'app', d: 'Le due chiavi gratuite, passo per passo', go: '#chiavi', k: 'chiavi chiave attiva api finnhub' },
    { n: 'Impostazioni', d: 'Lingua, aspetto, fonti, copia dati', go: '#impostazioni', k: 'impostazioni fonti' },
  ]],
];
export const FUNCS = GROUPS.flatMap(g => g[1]);

export const parse = s => { s = String(s ?? '').trim().replace(/[\s']/g, ''); if (!s) return NaN; if (LANG === 'en' && /^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ''); const c = s.lastIndexOf(','), d = s.lastIndexOf('.'); s = c > d ? s.replace(/\./g, '').replace(',', '.') : c >= 0 ? s.replace(/,/g, '') : s; return Number(s); };
const FIAT = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CNY', 'CAD', 'AUD', 'SEK', 'NOK', 'DKK', 'PLN', 'NZD', 'TRY', 'BRL', 'INR', 'MXN', 'KRW', 'ZAR', 'HKD', 'SGD'];
export function resolveId(s) {
  const id = cleanId(String(s).replace(/\//g, '')); if (!id) return '';
  if (/^(X|FX):./.test(id)) return id;
  if (id.length === 6 && FIAT.includes(id.slice(0, 3)) && FIAT.includes(id.slice(3))) return 'FX:' + id;
  if (COINS[id]) return `X:${id}USDT`;
  if (/^[A-Z0-9]{2,12}(USDT|USDC)$/.test(id) || /^(BTC|ETH|SOL|XRP|ADA|BNB|DOGE|AVAX|LINK)EUR$/.test(id)) return 'X:' + id;
  return id;
}

const heat = (v, max) => v == null || !isFinite(v) ? 'var(--head)' : `color-mix(in oklab, ${v >= 0 ? 'var(--cu)' : 'var(--cd)'} ${Math.round((x => x && (S.theme === 'chiaro' ? .25 + .75 * x : .45 + .55 * x))(Math.min(1, Math.abs(v) / max)) * 100)}%, var(--hb))`;
// Divide il riquadro in due parti di peso simile, lungo il lato maggiore, finché resta un titolo per cella.
function treemap(r, x = 0, y = 0, w = 100, hh = 100) {
  if (!r.length) return []; if (r.length === 1) return [{ ...r[0], x, y, w, h: hh }];
  const tot = r.reduce((s, a) => s + a.v, 0); let i = 0, s = 0; while (i < r.length - 1 && (!i || s + r[i].v / 2 < tot / 2)) s += r[i++].v;
  const k = s / tot, A = r.slice(0, i), B = r.slice(i);
  return w > hh * 1.25 ? [...treemap(A, x, y, w * k, hh), ...treemap(B, x + w * k, y, w * (1 - k), hh)] : [...treemap(A, x, y, w, hh * k), ...treemap(B, x, y + hh * k, w, hh * (1 - k))];
}
function payoff(svg, out, v, o) {
  if (!o) return void (svg.innerHTML = ''); const W = svg.clientWidth || 340, H = 190, cost = v.mkt > 0 ? v.mkt : o.price, f = s => Math.max(0, v.type === 'put' ? v.K - s : s - v.K) - cost;
  const lo = v.K * .75, hi = v.K * 1.25, xs = Array.from({ length: 101 }, (_, i) => lo + (hi - lo) * i / 100), ys = xs.map(f), mn = Math.min(...ys), mx = Math.max(...ys), X = s => 4 + (s - lo) / (hi - lo) * (W - 8), Y = p => 16 + (mx - p) / (mx - mn || 1) * (H - 44), z = Y(0), be = v.type === 'put' ? v.K - cost : v.K + cost;
  const path = xs.map((s, i) => `${i ? 'L' : 'M'}${X(s).toFixed(1)} ${Y(ys[i]).toFixed(1)}`).join('');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = h`<path d="M4 ${z}H${W - 4}" stroke="var(--dim)" stroke-dasharray="3 3"/><path d="${path}" fill="none" stroke="var(--s1)" stroke-width="2"/><path id="o-cr" d="" stroke="var(--ink)"/><g fill="var(--dim)" font-size="13"><text x="4" y="${H - 6}">${num(lo)}</text><text x="${W / 2}" y="${H - 6}" text-anchor="middle">Pareggio ${num(be)}</text><text x="${W - 4}" y="${H - 6}" text-anchor="end">${num(hi)}</text></g>`;
  svg.onpointermove = svg.onpointerdown = e => { const s = Math.max(lo, Math.min(hi, lo + (e.offsetX - 4) / (W - 8) * (hi - lo))); $('#o-cr').setAttribute('d', `M${X(s)} 8V${H - 24}`); out.textContent = `Titolo a ${num(s)}: ${f(s) >= 0 ? 'guadagno' : 'perdita'} ${num(Math.abs(f(s)))}`; };
}

const kv = r => h`${r.map(([a, b]) => h`<div><span>${a}</span><b>${b}</b></div>`)}`;
const plain = s => !/[&<]/.test(s ?? '') ? String(s ?? '').replace(/\s+/g, ' ').trim() : new DOMParser().parseFromString(String(s ?? ''), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
// Testo semplice, niente titoli vuoti, una sola copia di ogni notizia, dalla più recente.
const cleaned = new WeakMap();
export function cleanNews(list) {
  if (list && cleaned.has(list)) return cleaned.get(list);
  const m = new Map();
  for (const n of list || []) {
    const headline = plain(n.headline); if (!headline || !(n.datetime > 0)) continue;
    const k = headline.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || headline, old = m.get(k);
    const rel = [...new Set([...(old?.related || '').split(','), ...String(n.related || '').split(',')].map(x => x.trim()).filter(Boolean))].slice(0, 6).join(',');
    m.set(k, old && old.datetime <= n.datetime ? { ...old, related: rel } : { ...n, headline, summary: plain(n.summary), source: plain(n.source), related: rel });
  }
  const r = [...m.values()].sort((a, b) => b.datetime - a.datetime); if (list) cleaned.set(list, r);
  return r;
}
const newsStore = new Map();
function newsRows(list, seen) {
  list.forEach(n => newsStore.set(String(n.id), n)); if (newsStore.size > 1500) [...newsStore.keys()].slice(0, 500).forEach(k => newsStore.delete(k));
  return h`${list.map(n => h`<button class="row ${seen && !seen.has(n.id) ? 'new' : ''}" data-news="${n.id}"><small>${ago(n.datetime * 1000)}, ${n.source}${n.related ? ', ' + n.related : ''}</small><b translate="no">${n.headline}</b></button>`)}`;
}
export function openNews(id) {
  const n = newsStore.get(id), d = $('#sheet'); if (!n) return; const u = safeUrl(n.url), rel = String(n.related || '').split(',').map(cleanId).filter(x => /^[A-Z.]{1,6}$/.test(x)).slice(0, 6);
  d.innerHTML = h`<div class="in-d"><span class="dim">${n.source}, ${new Date(n.datetime * 1000).toLocaleString(LOC, { dateStyle: 'medium', timeStyle: 'short' })}</span><h2 translate="no">${n.headline}</h2><p ${n.summary ? raw('translate="no"') : ''}>${n.summary || 'La fonte non fornisce un riassunto.'}</p><div class="acts">${u ? h`<a class="btn main" href="${u}" target="_blank" rel="noopener">Leggi l'articolo</a>` : ''}${LANG === 'en' ? '' : h`<a class="btn" href="https://translate.google.com/?sl=auto&amp;tl=${LANG}&amp;op=translate&amp;text=${encodeURIComponent((n.headline + '\n\n' + (n.summary || '')).slice(0, 1500))}" target="_blank" rel="noopener">Traduci in italiano</a>`}${rel.map(r => h`<a class="btn" href="${href(r)}">${r}</a>`)}<button class="btn" data-close>Chiudi</button></div></div>`;
  d.showModal();
}

// ---- Sezioni del titolo ----
async function chartTab(ctx, box, id) {
  // I dati di esempio hanno un prezzo al giorno: si parte da un anno e i periodi brevi non ci sono.
  const ex = inDemo(id); if (ex && SHORT.includes(S.chart.tf)) S.chart.tf = '1A';
  const C = S.chart; let cur, run = 0, retry;
  box.innerHTML = h`<div class="ctl"><div class="tabs">${Object.keys(TF).filter(t => !ex || !SHORT.includes(t)).map(t => h`<button data-tf="${t}" aria-pressed="${t === C.tf}">${t}</button>`)}</div><div class="tabs"><label class="vh" for="ty">Tipo di grafico</label><select class="sel" id="ty">${Object.entries(TYPES).map(([k, n]) => h`<option value="${k}" ${k === C.type ? raw('selected') : ''}>${n}</option>`)}</select><label class="vh" for="sc">Scala</label><select class="sel" id="sc">${Object.entries(SCALES).map(([k, n]) => h`<option value="${k}" ${k === (C.scale || 'norm') ? raw('selected') : ''}>${n}</option>`)}</select><label class="vh" for="bx">Misura dei movimenti</label><select class="sel" id="bx">${[[.5, 'Movimenti piccoli'], [1, 'Movimenti medi'], [2, 'Movimenti grandi']].map(([k, n]) => h`<option value="${k}" ${k === (C.box || 1) ? raw('selected') : ''}>${n}</option>`)}</select></div></div>
    <section><div class="legend" id="lg"></div><div class="cw"><div class="chart" id="ch"></div><p id="cn" role="status"></p></div></section><div class="tabs" role="group" aria-label="Disegna sul grafico">${[['livello', 'Livello'], ['linea', 'Linea'], ['canale', 'Canale a mano'], ['fib', 'Fibonacci']].map(([k, n]) => h`<button data-dr="${k}" aria-pressed="false">✎ ${n}</button>`)}<button data-dz>Togli ultimo</button><button data-lx>Togli tutti</button></div><div class="tabs">${Object.entries(IND).map(([k, n]) => h`<button data-in="${k}" aria-pressed="${C.ind.includes(k)}">${n}</button>`)}<button data-tb>Tabella</button></div><div id="ev"></div><div id="tbl"></div>`;
  // Con Renko, Kagi e punto e figura il tempo non c'è: restano solo i livelli di prezzo.
  const fit = () => { const s = SHAPES.includes(C.type); $('#bx', box).hidden = !s; $('#sc', box).hidden = s; $$('[data-dr]:not([data-dr=livello]),[data-in]', box).forEach(b => { b.hidden = s || b.dataset.in === 'eventi' && !isStock(id); }); }; fit();
  const mine = [], off = () => { cur?.stop?.(); $$('[data-dr]', box).forEach(x => x.setAttribute('aria-pressed', false)); $('#cn', box).textContent = ''; };
  // `quiet`: aggiorna senza far sparire il grafico che c'è già.
  const draw = async quiet => {
    const my = ++run, el = $('#ch', box), nota = $('#cn', box), prev = cur; clearTimeout(retry); nota.textContent = ''; quiet = quiet && !!prev;
    if (!quiet) { prev?.destroy(); cur = null; el.className = 'chart busy'; el.textContent = 'Carico il grafico…'; $('#lg', box).textContent = ''; $('#tbl', box).innerHTML = $('#ev', box).innerHTML = ''; } $$('[data-dr]', box).forEach(x => x.setAttribute('aria-pressed', false));
    const ok = () => ctx.alive() && my === run, secs = () => isX(id) ? 0 : tdEta(), again = e => e.kind === 'limite' && tdUsed() < 800;
    const every = f => { const t = setInterval(() => ok() ? f(secs()) : clearInterval(t), 1000); return () => clearInterval(t); };
    const stop = every(s => { if (!quiet && s > 1) el.textContent = `La fonte gratuita consente 8 grafici al minuto. Arriva tra ${s} secondi.`; });
    try {
      const c = await priceChart(el, $('#lg', box), id, ok, OLD, () => { prev?.destroy(); }, quiet ? prev : null).finally(stop); if (!ok()) return c?.destroy?.();
      if (c?.empty) { prev?.destroy(); cur = null; el.className = 'chart busy'; el.textContent = 'Nessuno storico per questo simbolo.'; return; }
      cur = c; $('#lg', box).title = 'Fonte: ' + c.src; if (c !== prev && c.gear && isStock(id) && C.ind.includes('eventi')) import('./tecnica.js').then(m => ok() && m.events(ctx, $('#ev', box), c, id, () => ctx.alive() && cur === c)).catch(console.error); if (!c.fresh) return;
      // Sullo schermo c'è l'ultimo grafico visto: lo dico, e lo sostituisco appena arriva quello nuovo.
      const wait = s => { nota.textContent = `Grafico ${when(c.at)}, ${s > 1 ? `nuovo tra ${s} s` : 'aggiorno…'}`; }; wait(0); const off = every(wait);
      c.fresh.finally(off).then(() => ok() && draw(true), e => { if (!ok()) return; nota.textContent = `Grafico ${when(c.at)}, non aggiornato`; if (again(e)) retry = setTimeout(() => ok() && draw(true), 20000); });
    } catch (e) {
      if (!ok()) return; if (!e.kind) console.error(e);
      if (quiet) nota.textContent = `Grafico ${when(prev.at)}, non aggiornato`; else el.innerHTML = h`<div>${errBox(e)}${again(e) ? raw('<p class="note">Riprovo da solo tra 20 secondi.</p>') : ''}</div>`;
      if (again(e)) retry = setTimeout(() => ok() && draw(quiet), 20000);
    }
  };
  ctx.leave(() => { run++; clearTimeout(retry); cur?.destroy(); }); ctx.on('resume', () => draw(true));
  $('#ty', box).onchange = e => { C.type = e.target.value; save(); fit(); draw(); }; $('#bx', box).onchange = e => { C.box = +e.target.value; save(); draw(); }; $('#sc', box).onchange = e => { C.scale = e.target.value; save(); draw(); };
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.dr) { const was = b.getAttribute('aria-pressed') === 'true'; off(); if (was || !cur) return; b.setAttribute('aria-pressed', true); const n = $('#cn', box), say = s => { n.textContent = s; }, done = () => { mine.push(d.dr === 'livello' ? 'l' : 'd'); off(); }; if (d.dr === 'livello') { say('Tocca il prezzo da segnare'); return cur.place(done); } return void cur.tool(d.dr, say, done); }
    if ('dz' in d) { off(); const L = S.levels?.[id] || [], D = S.draw?.[id] || [], k = mine.pop() || (D.length ? 'd' : 'l'); if (k === 'd' && D.length) { D.pop(); save(); return cur?.ask?.(); } if (!L.length) return; L.pop(); }
    else if ('lx' in d) { off(); mine.length = 0; (S.levels ??= {})[id] = []; (S.draw ??= {})[id] = []; } else if (d.tf) C.tf = d.tf; else if (d.in) C.ind = C.ind.includes(d.in) ? C.ind.filter(x => x !== d.in) : [...C.ind, d.in];
    else if ('tb' in d) { const t = $('#tbl', box); return void (t.innerHTML = t.innerHTML || !cur ? '' : panel('Dati del grafico', h`<div class="scroll"><table><thead><tr><th>Data<th class="r">Apert.<th class="r">Max<th class="r">Min<th class="r">Chius.</tr></thead><tbody>${cur.bars.slice(-100).reverse().map(x => h`<tr><td>${new Date(x.time * 1000).toLocaleString(LOC, { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: '2-digit', ...(cur.intraday && { hour: '2-digit', minute: '2-digit' }) })}</td>${['open', 'high', 'low', 'close'].map(k => h`<td class="r">${num(x[k], cur.digits)}</td>`)}</tr>`)}</tbody></table></div>`, cur.src)); }
    else return;
    save(); $$('[data-tf],[data-in]', box).forEach(x => x.setAttribute('aria-pressed', x.dataset.tf === C.tf || C.ind.includes(x.dataset.in))); draw();
  };
  await draw();
}

function tapeTab(ctx, box, id) {
  const T = [], crypto = isX(id); let dT = false, dB = false, dp;
  box.innerHTML = h`<div class="grid">${crypto ? panel('Book', raw('<div id="bk"><p class="note">Attendo il flusso…</p></div>'), raw('<span id="sp"></span>')) : ''}${panel('Ultimi scambi', raw('<div id="tp"><p class="note">Attendo il primo scambio. A borsa chiusa possono passare minuti.</p></div>'), 'dal vivo')}</div>`;
  ctx.on('trade', e => { if (e.detail.id !== id) return; const prev = T[0]?.p, t = e.detail; T.unshift({ ...t, dir: crypto ? (t.sell ? -1 : 1) : prev == null ? 0 : Math.sign(t.p - prev) }); T.length = Math.min(T.length, 40); dT = true; });
  ctx.on('depth', e => { if (e.detail.id === id) { dp = e.detail; dB = true; } });
  ctx.every(250, () => {
    if (dT) $('#tp', box).innerHTML = h`<table><thead><tr><th>Ora<th class="r">Prezzo<th class="r">Quantità</tr></thead><tbody>${T.map(t => h`<tr><td class="dim">${hms(t.t)}</td><td class="r ${sgn(t.dir)}">${price(t.p)}</td><td class="r">${num(t.q, t.q % 1 ? 5 : 0)}</td></tr>`)}</tbody></table>`;
    dT = false;
    if (dB) {
      dB = false; const b = dp.bids.slice(0, 15), a = dp.asks.slice(0, 15), mx = Math.max(...[...a, ...b].map(x => +x[1])), d = dec2(+b[0]?.[0]);
      const col = (r, c) => h`<div>${r.map(([p, q]) => h`<div class="lv ${c}"><i style="width:${q / mx * 100}%"></i>${c === 'b' ? h`<span>${num(+q, 4)}</span><span class="up">${num(+p, d)}</span>` : h`<span class="down">${num(+p, d)}</span><span>${num(+q, 4)}</span>`}</div>`)}</div>`;
      $('#bk', box).innerHTML = h`<div class="book"><div class="note">Quantità, acquisto</div><div class="note r">Vendita, quantità</div>${col(b, 'b')}${col(a, 'a')}</div>`;
      if (a[0] && b[0]) $('#sp', box).textContent = `spread ${num((a[0][0] - b[0][0]) / a[0][0] * 100, 4)}%`;
    }
  });
}
const dec2 = p => p >= 1 ? 2 : p >= .01 ? 5 : 8;

async function statementsTab(ctx, box, id) {
  let kind = 'ic', freq = 'annual';
  const draw = () => fill(ctx, '#ct', async () => {
    const r = ((await api.statements(id, freq)).data || []).slice(0, 4); if (ctx.alive()) $('#cs', ctx.el).textContent = !r.length ? '' : demo() ? 'dati di esempio' : 'depositati alla SEC';
    const bar = h`<div class="tabs" style="padding:6px 6px 0">${[['ic', 'Conto economico'], ['bs', 'Stato patrimoniale'], ['cf', 'Flussi di cassa']].map(([k, n]) => h`<button data-k="${k}" aria-pressed="${k === kind}">${n}</button>`)}${[['annual', 'Annuale'], ['quarterly', 'Trimestrale']].map(([k, n]) => h`<button data-fr="${k}" aria-pressed="${k === freq}">${n}</button>`)}</div>`;
    if (!r.length) return h`${bar}<p class="err">Nessun bilancio disponibile per questo titolo.</p>`;
    const rows = r[0].report?.[kind] || [], maps = r.map(x => new Map((x.report?.[kind] || []).map(l => [l.concept, l.value])));
    return h`${bar}<div class="scroll"><table><thead><tr><th>Voce${r.map(x => h`<th class="r">${x.quarter ? `${LANG === 'en' ? 'Q' : 'T'}${x.quarter} ` : ''}${x.year}`)}</tr></thead><tbody>${rows.map(l => h`<tr><td style="min-width:170px">${l.label}</td>${maps.map(m => h`<td class="r">${typeof m.get(l.concept) === 'number' ? big(m.get(l.concept)) : '–'}</td>`)}</tr>`)}</tbody></table></div><p class="note">${demo() ? 'Solo le voci principali, in inglese.' : 'Voci in inglese, come nel documento ufficiale.'}</p>`;
  });
  box.onclick = e => { const b = e.target.closest('button'); if (b?.dataset.k) kind = b.dataset.k; else if (b?.dataset.fr) freq = b.dataset.fr; else return; draw(); };
  await draw();
}

const stockTabs = {
  async concorrenti(id) {
    const ids = [...new Set([id, ...await api.peers(id)])].filter(i => cleanId(i) === i && !/\.(?![AB]$)/.test(i)).slice(0, 9), M = await Promise.all(ids.map(i => api.metric(i, 2).then(r => r.metric || {}, () => ({}))));
    const C = [['Capitaliz.', m => big(m.marketCapitalization * 1e6)], ['P/E', m => num(m.peTTM, 1), m => m.peTTM], ['P/Ricavi', m => num(m.psTTM, 1), m => m.psTTM], ['EV/EBITDA', m => num(m.evEbitdaTTM, 1), m => m.evEbitdaTTM], ['Margine netto %', m => num(m.netProfitMarginTTM, 1), m => m.netProfitMarginTTM], ['ROE %', m => num(m.roeTTM, 1), m => m.roeTTM], ['Crescita %', m => num(m.revenueGrowthTTMYoy, 1, true), m => m.revenueGrowthTTMYoy], ['1 anno %', m => num(m['52WeekPriceReturnDaily'], 1, true), m => m['52WeekPriceReturnDaily']]];
    const med = f => { const a = M.map(f).filter(Number.isFinite).sort((x, y) => x - y), n = a.length; return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : NaN; };
    return h`<div class="scroll"><table><thead><tr><th>Titolo${C.map(c => h`<th class="r">${c[0]}`)}</tr></thead><tbody>${ids.map((i, k) => h`<tr ${i === id ? raw('style="background:var(--head)"') : ''}><td><a href="${href(i, 'dati')}"><b>${i}</b></a></td>${C.map(c => h`<td class="r">${c[1](M[k])}</td>`)}</tr>`)}<tr><td><b>Mediana</b></td>${C.map(c => h`<td class="r">${c[2] ? num(med(c[2]), 1) : ''}</td>`)}</tr></tbody></table></div>`;
  },
  async analisi(id, ctx) {
    const [d, mo] = await Promise.all([candles(id, '1A', ctx.alive, OLD), candles(id, 'Max', ctx.alive, OLD)]), c = d.bars.slice(-d.show).map(b => b.close); if (c.length < 30) return h`<p class="err">Storico troppo breve per l'analisi.</p>`;
    const r = c.slice(1).map((x, i) => Math.log(x / c[i])), sd = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); }, Y = Math.sqrt(isX(id) ? 365 : 252);
    let pk = c[0], dd = 0; c.forEach(x => { pk = Math.max(pk, x); dd = Math.min(dd, x / pk - 1); }); const s = [...r].sort((a, b) => a - b), P = v => pct((Math.exp(v) - 1) * 100);
    const mx = Math.max(-s[0], s.at(-1)) * 100, w = [.25, .5, 1, 2, 5].find(x => mx / x <= 9) || 10, n = Math.max(1, Math.ceil(mx / w)), H = Array.from({ length: n * 2 }, (_, i) => ({ a: (i - n) * w, k: 0 })); r.forEach(v => { H[Math.max(0, Math.min(n * 2 - 1, Math.floor(v * 100 / w) + n))].k++; }); const hm = Math.max(...H.map(x => x.k));
    const by = {}; let prev; const add = (k, v) => { const [y, m] = k.split('-'); (by[y] ??= [])[+m - 1] = v; }, last = new Map(mo.bars.map(b => [new Date(b.time * 1000).toISOString().slice(0, 7), b.close])); for (const [k, v] of last) { if (prev) add(k, (v / prev - 1) * 100); prev = v; }
    const ys = Object.keys(by).sort().reverse().slice(0, 10), avg = Array.from({ length: 12 }, (_, m) => { const a = ys.map(y => by[y][m]).filter(v => v != null); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; }), hd = t => h`<h3 style="margin:0;padding:12px 10px 4px;font-size:15px">${t}</h3>`;
    return h`${hd('Rischio nell\'ultimo anno')}<div class="kv">${kv([['Volatilità 20 sedute', num(sd(r.slice(-20)) * Y * 100, 1) + '%'], ['Volatilità 1 anno', num(sd(r) * Y * 100, 1) + '%'], ['Perdita massima', pct(dd * 100)], ['VaR 95% giorno', P(s[Math.floor(s.length * .05)])], ['Giorno migliore', P(s.at(-1))], ['Giorno peggiore', P(s[0])], ['Giorni positivi', num(r.filter(v => v > 0).length / r.length * 100, 0) + '%'], ['Resa a 1 anno', pct((c.at(-1) / c[0] - 1) * 100)]])}</div>
      ${hd('Distribuzione dei rendimenti giornalieri')}<div class="hist">${H.map(x => h`<i title="da ${num(x.a, 2, true)}% a ${num(x.a + w, 2, true)}%: ${x.k} giorni" style="height:${x.k ? Math.max(2, x.k / hm * 100) : 0}%;background:var(${x.a < 0 ? '--down' : '--up'})"></i>`)}</div><div class="axis"><span>${num(-n * w, 1, true)}%</span><span>0%</span><span>${num(n * w, 1, true)}%</span></div>
      ${hd('Stagionalità: variazione mensile %')}<div class="scroll"><table class="heat"><thead><tr><th>Anno${['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'].map(m => h`<th class="r">${m}`)}</tr></thead><tbody>${[['Media', avg], ...ys.map(y => [y, by[y]])].map(([y, a]) => h`<tr><td><b>${y}</b></td>${Array.from({ length: 12 }, (_, m) => h`<td class="r" style="background:${a[m] == null ? 'none' : heat(a[m], isX(id) ? 25 : 10)}">${a[m] == null ? '' : num(a[m], 1, true)}</td>`)}</tr>`)}</tbody></table></div><p class="note">Fonte: ${mo.src}. I risultati passati non predicono quelli futuri.</p>`;
  },
  async notizie(id) { const r = await api.companyNews(id, daysAgo(14), ymd(new Date()), 1); return cleanNews(r).length ? newsRows(cleanNews(r).slice(0, 80)) : h`<p class="err">Nessuna notizia nelle ultime due settimane.</p>`; },
  async profilo(id) {
    const [p, peers] = await Promise.all([api.profile(id), api.peers(id).catch(() => [])]); if (!p.name) return h`<p class="err">Profilo non disponibile per questo titolo.</p>`;
    const u = safeUrl(p.weburl);
    return h`<div class="kv">${kv([['Società', p.name], ['Settore', p.finnhubIndustry || '–'], ['Paese', p.country || '–'], ['Borsa', p.exchange || '–'], ['Quotata dal', day(p.ipo)], ['Capitalizzazione', big(p.marketCapitalization * 1e6) + ' ' + (p.currency || '')], ['Azioni in circolazione', big(p.shareOutstanding * 1e6)], ['Telefono', p.phone || '–']])}</div><div class="pad acts" style="margin:0">${u ? h`<a class="btn" href="${u}" target="_blank" rel="noopener">Sito ufficiale</a>` : ''}${peers.filter(x => x !== id).slice(0, 8).map(x => h`<a class="btn" href="${href(cleanId(x))}">${x}</a>`)}</div>${peers.length > 1 ? h`<div class="pad" style="padding-top:0"><a class="btn main" href="#confronto/${[id, ...peers.filter(x => x !== id)].slice(0, 4).map(encodeURIComponent).join('/')}">Confronta con i concorrenti</a></div>` : ''}`;
  },
  async dati(id) {
    if (isX(id)) { const q = quotes.get(id); return h`<div class="kv">${kv([['Moneta', nameOf(id)], ['Coppia', label(id)], ['Apertura 24h', price(q?.o)], ['Massimo 24h', price(q?.h)], ['Minimo 24h', price(q?.l)], ['Controvalore 24h', big(q?.v)], ['Escursione 24h', q ? num((q.h / q.l - 1) * 100) + '%' : '–']])}</div>`; }
    const m = (await api.metric(id, 1)).metric || {}, q = quotes.get(id), P = v => v == null ? '–' : num(v) + '%', lo = m['52WeekLow'], hi = m['52WeekHigh'];
    const g = (t, r) => h`<h2 style="margin:0;padding:8px 10px 2px;font-size:15px">${t}</h2><div class="kv">${kv(r)}</div>`;
    return h`${hi ? h`<div class="pad"><div style="display:flex;justify-content:space-between;margin-bottom:8px"><span>${price(lo)}</span><span class="dim">Minimo e massimo a 52 settimane</span><span>${price(hi)}</span></div><span class="rng"><i style="left:${rngPos({ p: q?.p ?? lo, l: lo, h: hi })}%"></i></span></div>` : ''}
      ${g('Valutazione', [['Capitalizzazione', big(m.marketCapitalization * 1e6)], ['P/E', num(m.peTTM ?? m.peBasicExclExtraTTM)], ['P/E atteso', num(m.forwardPE)], ['Prezzo / ricavi', num(m.psTTM)], ['Prezzo / patrimonio', num(m.pbAnnual ?? m.pb)], ['EV / EBITDA', num(m.evEbitdaTTM)], ['Utile per azione', num(m.epsTTM ?? m.epsBasicExclExtraItemsTTM)], ['Dividendo', P(m.currentDividendYieldTTM ?? m.dividendYieldIndicatedAnnual)]])}
      ${g('Redditività e solidità', [['Margine lordo', P(m.grossMarginTTM)], ['Margine operativo', P(m.operatingMarginTTM)], ['Margine netto', P(m.netProfitMarginTTM)], ['ROE', P(m.roeTTM)], ['ROA', P(m.roaTTM)], ['Debito / patrimonio', num(m['totalDebt/totalEquityQuarterly'])], ['Liquidità corrente', num(m.currentRatioQuarterly)], ['Crescita ricavi', pct(m.revenueGrowthTTMYoy)]])}
      ${g('Andamento', [['5 giorni', pct(m['5DayPriceReturnDaily'])], ['13 settimane', pct(m['13WeekPriceReturnDaily'])], ['26 settimane', pct(m['26WeekPriceReturnDaily'])], ['1 anno', pct(m['52WeekPriceReturnDaily'])], ['Da inizio anno', pct(m.yearToDatePriceReturnDaily)], ['Beta', num(m.beta)], ['Volume medio 10 gg', big(m['10DayAverageTradingVolume'] * 1e6)], ['Volume medio 3 mesi', big(m['3MonthAverageTradingVolume'] * 1e6)]])}`;
  },
  async analisti(id) {
    const r = (await api.recs(id)).slice(0, 4); if (!r.length) return h`<p class="err">Nessun giudizio degli analisti.</p>`;
    const K = [['strongBuy', 'Compra con forza', 'var(--up)'], ['buy', 'Compra', 'var(--r2)'], ['hold', 'Mantieni', 'var(--r3)'], ['sell', 'Vendi', 'var(--r4)'], ['strongSell', 'Vendi con forza', 'var(--down)']];
    return h`<div class="pad">${r.map(x => { const t = K.reduce((s, k) => s + (x[k[0]] || 0), 0) || 1; return h`<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;margin-bottom:4px"><b>${day(x.period)}</b><span class="dim">${t} analisti</span></div><div class="stack">${K.map(k => x[k[0]] ? h`<i style="width:${x[k[0]] / t * 100}%;background:${k[2]}"></i>` : '')}</div></div>`; })}</div>
      <div class="scroll"><table><thead><tr><th>Giudizio${r.map(x => h`<th class="r">${new Date(x.period + 'T12:00').toLocaleDateString(LOC, { month: 'short' })}`)}</tr></thead><tbody>${K.map(k => h`<tr><td><i class="sw" style="background:${k[2]};height:10px"></i>${k[1]}</td>${r.map(x => h`<td class="r">${x[k[0]] ?? '–'}</td>`)}</tr>`)}</tbody></table></div>`;
  },
  async insider(id) {
    const r = ((await api.insider(id)).data || []).slice(0, 60); if (!r.length) return h`<p class="err">Nessuna operazione recente.</p>`; const C = { P: 'Acquisto', S: 'Vendita', M: 'Esercizio', F: 'Tasse', A: 'Assegnazione', G: 'Donazione' };
    return h`<div class="scroll"><table><thead><tr><th>Persona<th class="r">Azioni<th class="r">Prezzo $<th class="r">Data</tr></thead><tbody>${r.map(x => h`<tr><td class="nm"><span>${x.name}</span><small>${C[x.transactionCode] || x.transactionCode || '–'}</small></td><td class="r ${x.transactionCode === 'P' ? 'up' : x.transactionCode === 'S' ? 'down' : ''}">${num(x.change, 0, true)}</td><td class="r">${x.transactionPrice ? num(x.transactionPrice) : '–'}</td><td class="r">${day(x.transactionDate)}</td></tr>`)}</tbody></table></div>`;
  },
  async documenti(id) {
    const r = (await api.filings(id)).slice(0, 60); if (!r.length) return h`<p class="err">Nessun documento trovato.</p>`; const N = { '10-K': 'Bilancio annuale', '10-Q': 'Relazione trimestrale', '8-K': 'Fatto rilevante', 4: 'Operazione insider', '20-F': 'Bilancio annuale (estera)', '6-K': 'Comunicazione (estera)', 'DEF 14A': 'Assemblea dei soci' };
    return h`<table><tbody>${r.map(x => { const u = safeUrl(x.reportUrl) || safeUrl(x.filingUrl); return h`<tr><td><b>${x.form}</b><small>${N[x.form] || ''}</small></td><td class="r">${day(x.filedDate)}</td><td class="r">${u ? h`<a class="btn" href="${u}" target="_blank" rel="noopener">Apri</a>` : ''}</td></tr>`; })}</tbody></table>`;
  },
};
export const TAB_WORDS = { rapporto: 'rapporto', ricerca: 'rapporto', stime: 'utili', analisi: 'analisi', stagionalità: 'analisi', rischio: 'analisi', concorrenti: 'concorrenti',  grafico: 'grafico', notizie: 'notizie', news: 'notizie', dati: 'dati', profilo: 'profilo', utili: 'utili', analisti: 'analisti', bilancio: 'bilancio', bilanci: 'bilancio', documenti: 'documenti', sec: 'documenti', insider: 'insider', scambi: 'scambi', book: 'book' };
