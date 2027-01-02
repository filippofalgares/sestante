// Posizioni dei grandi operatori sui futures, prossime mosse di Fed e BCE, multipli di un'azienda nel tempo.
import { S, save, isStock, h, raw, num, day, dateFmt } from './store.js';
import { demo } from './demo.js';
import { api, cot, cotOne, fedCurve, ecbData, OLD } from './api.js';
import { $, sgn, panel, wait, errBox, put, href, nameOf, kv, resolveId, IDX, SECT, WORLD, COMM, BONDS } from './views.js';
import { xy, show, msg, css, last } from './dash.js';
import { txt, tabs, short, RED } from './pro.js';
import { mosse as calcola, daily } from './conti.js';

const D = 864e5, mY = dateFmt({ month: 'short', year: '2-digit', timeZone: 'UTC' }), dY = dateFmt({ day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), dL = dateFmt({ day: 'numeric', month: 'long', timeZone: 'UTC' });
const bar = p => h`<div class="prog"><i style="width:${Math.max(0, Math.min(100, p)).toFixed(0)}%;background:var(--s1)"></i></div>`, seg = (L, on) => h`<div class="tabs seg">${L.map(([k, n]) => h`<a href="#${k}" ${k === on ? raw('aria-current="page"') : ''}>${n}</a>`)}</div>`;

// ---- Grandi operatori (CFTC, ogni settimana) ----
// Nome, codice del contratto, titolo collegato nell'app, cosa vuol dire puntare al rialzo se non è ovvio.
const MERC = [
  ['Borsa', { sp500: ['S&P 500', '13874A', 'SPY'], nasdaq: ['Nasdaq 100', '209742', 'QQQ'], russell: ['Russell 2000', '239742', 'IWM'], vix: ['VIX', '1170E1', '', 'Chi punta al rialzo del VIX si aspetta una borsa più agitata.'] }],
  ['Metalli', { oro: ['Oro', '088691', 'GLD'], argento: ['Argento', '084691', 'SLV'], rame: ['Rame', '085692', 'CPER'], platino: ['Platino', '076651', ''] }],
  ['Energia', { petrolio: ['Petrolio WTI', '067651', 'USO'], gas: ['Gas naturale', '023651', 'UNG'], benzina: ['Benzina', '111659', ''] }],
  ['Valute contro dollaro', { euro: ['Euro', '099741', 'FX:EURUSD'], sterlina: ['Sterlina', '096742', 'FX:GBPUSD'], yen: ['Yen', '097741', 'FX:USDJPY'], franco: ['Franco svizzero', '092741', 'FX:USDCHF'], australiano: ['Dollaro australiano', '232741', 'FX:AUDUSD'], canadese: ['Dollaro canadese', '090741', 'FX:USDCAD'] }],
  ['Titoli di Stato USA', { t2: ['Treasury a 2 anni', '042601', 'SHY', 'Chi punta al rialzo dei Treasury si aspetta tassi più bassi.'], t10: ['Treasury a 10 anni', '043602', 'IEF', 'Chi punta al rialzo dei Treasury si aspetta tassi più bassi.'] }],
  ['Crypto', { bitcoin: ['Bitcoin', '133741', 'X:BTCUSDT'], ether: ['Ethereum', '146021', 'X:ETHUSDT'] }],
  ['Agricoltura', { mais: ['Mais', '002602', ''], grano: ['Grano', '001602', ''], soia: ['Soia', '005602', ''], caffe: ['Caffè', '083731', ''], cacao: ['Cacao', '073732', ''], zucchero: ['Zucchero', '080732', ''] }],
], ALLM = Object.assign({}, ...MERC.map(g => g[1])), CODES = Object.values(ALLM).map(m => m[1]);
const net = r => r.l - r.s, pos = (v, r) => r.hi > r.lo ? Math.max(0, Math.min(100, (v - r.lo) / (r.hi - r.lo) * 100)) : 50, K = v => num(v, 0, true);
export async function grandi(ctx, [k0]) {
  ctx.title('Grandi operatori'); const k = ALLM[k0] ? k0 : ALLM[S.cot] ? S.cot : 'oro', M = ALLM[k]; if (k0 === k && S.cot !== k) { S.cot = k; save(); }
  ctx.el.innerHTML = h`<div class="grid">${panel(M[0], h`<div id="g-s">${wait}</div><div id="g-c"></div><div class="kv" id="g-k"></div>${M[3] ? msg(M[3]) : ''}${M[2] ? h`<div class="acts pad" style="margin:0"><a class="btn" href="${href(M[2])}">Apri il titolo</a></div>` : ''}`, raw('<span id="g-d"></span>'))}
    ${panel('Tutti i mercati', h`<div class="scroll" id="g-t">${wait}</div>`, 'tocca per aprire')}</div>
    <section class="after"><p class="note">Ogni settimana la CFTC, l'ente americano che vigila sui futures, pubblica quanti contratti hanno in mano i grandi operatori. Fondi e speculatori puntano sul prezzo; le aziende del settore usano i futures soprattutto per proteggersi. Posizione netta = contratti al rialzo meno contratti al ribasso. I dati fotografano di solito il martedì ed escono il venerdì. Posizioni molto sbilanciate a volte precedono un'inversione, ma possono restare così a lungo: non è un segnale di acquisto o vendita.</p></section>`;
  show(ctx, $('#g-t', ctx.el), () => cot(CODES, OLD), R => put($('#g-t', ctx.el), h`<table><thead><tr><th>Mercato<th class="r">Fondi, netto<th class="r">Settimana<th class="r">In 3 anni</tr></thead><tbody>${MERC.map(([g, L]) => h`<tr class="blk"><td colspan="4"><b>${g}</b></td></tr>${Object.entries(L).map(([id, m]) => { const r = R[m[1]]; if (!r) return ''; const n = net(r.now), p = pos(n, r); return h`<tr data-go="#grandi/${id}"><td><a href="#grandi/${id}"><b>${m[0]}</b></a></td><td class="r ${sgn(n)}">${K(n)}</td><td class="r ${sgn(r.was ? n - net(r.was) : 0)}">${r.was ? K(n - net(r.was)) : '–'}</td><td class="r">${num(p, 0)}${bar(p)}</td></tr>`; })}`)}</tbody></table>${msg('In 3 anni: 0 è la posizione più bassa degli ultimi tre anni, 100 la più alta.')}`));
  show(ctx, $('#g-s', ctx.el), () => cotOne(M[1], OLD), L => {
    const r = last(L), w = L.at(-2), n = net(r), N = L.map(net), R = { hi: Math.max(...N), lo: Math.min(...N) }, p = pos(n, R), c = r.cl - r.cs; $('#g-d', ctx.el).textContent = 'dati del ' + day(r.d);
    put($('#g-s', ctx.el), h`<p class="txt"><b>${n >= 0 ? 'Fondi e speculatori puntano nel complesso al rialzo.' : 'Fondi e speculatori puntano nel complesso al ribasso.'}</b> <span>${p >= 90 ? 'La posizione è vicina al massimo degli ultimi tre anni.' : p <= 10 ? 'La posizione è vicina al minimo degli ultimi tre anni.' : `Su una scala da 0 a 100 degli ultimi tre anni è a ${num(p, 0)}.`}</span> <span>${w ? n > net(w) ? 'Nell\'ultima settimana si è spostata verso il rialzo.' : n < net(w) ? 'Nell\'ultima settimana si è spostata verso il ribasso.' : '' : ''}</span></p>`);
    xy(ctx, $('#g-c', ctx.el), { h: 230, name: 'Posizione netta in contratti', series: [{ name: 'Fondi e speculatori', color: css('--s1'), zero: true, pts: L.map(x => [Date.parse(x.d), net(x)]) }, { name: 'Aziende del settore', color: css('--s2'), pts: L.map(x => [Date.parse(x.d), x.cl - x.cs]) }], xf: mY, xl: dY, yf: v => Math.abs(v) >= 1e6 ? num(v / 1e6, 1) + 'M' : Math.abs(v) >= 1e4 ? num(v / 1e3, 0) + 'k' : num(v, 0) });
    put($('#g-k', ctx.el), kv([['Fondi al rialzo', num(r.l, 0)], ['Fondi al ribasso', num(r.s, 0)], ['Fondi, netto', K(n)], ['Netto sul totale', num(n / r.o * 100, 1, true) + '%'], ['Aziende, netto', K(c)], ['Piccoli, netto', K(r.nl - r.ns)], ['Contratti aperti', num(r.o, 0)], ['Massimo 3 anni', K(R.hi)], ['Minimo 3 anni', K(R.lo)]]));
  });
}

// ---- Prossime mosse di Fed e BCE ----
// Giorni in cui viene annunciata la decisione. Da allungare quando escono i calendari nuovi: la Fed salta la riunione di ottobre 2027, che non decide sui tassi.
const CAL = {
  fed: ['2026-04-29', '2026-06-17', '2026-07-29', '2026-09-16', '2026-10-28', '2026-12-09', '2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-11-17', '2028-01-26'],
  bce: ['2026-10-29', '2026-12-17', '2027-02-04', '2027-03-18', '2027-04-29', '2027-06-10', '2027-07-22', '2027-09-09', '2027-10-28', '2027-12-16'],
};
// Prova sul passato con lo stesso calcolo, fatta prima di pubblicare: riunioni, indicazioni giuste con dati di 3 giorni prima, di 21 giorni prima, e dicendo sempre "fermi".
const PROVA = { fed: [64, 54, 49, 35], bce: [36, 26, 23, 15] };
async function fed(old) {
  const r = await fedCurve(old), v = r.v, T = last(v.R), L = calcola({ P: v.P, R: v.R.map(x => [x[0], x[1]]), G: v.R.map(x => [x[0], x[3]]), M: CAL.fed, eff: 1, conv: daily });
  return { fresh: r.fresh, v: { ...L, now: (T[2] + T[3]) / 2, txt: `${num(T[2])} - ${num(T[3])}%` } };
}
async function bce(old) {
  const [c, e, k] = await Promise.all([ecbData('BR', old), ecbData('EST', old), ecbData('KEY', old)]), dfr = k.v.find(s => s.n === 'DFR').p, d = last(c.v[0].p)[0], now = last(dfr)[1];
  const L = calcola({ P: [[d, c.v.map(s => [s.y, last(s.p)[1]]).sort((a, b) => a[0] - b[0])]], R: e.v[0].p, G: dfr, M: CAL.bce, eff: 6, conv: (t, y) => y * 360 / 365, flat: true }), fresh = [c, e, k].map(x => x.fresh).filter(Boolean);
  return { fresh: fresh.length ? Promise.all(fresh) : undefined, v: { ...L, now, txt: num(now) + '%' } };
}
// Da mossa attesa a probabilità: 0,10% su passi di 0,25% vuol dire 40%. Mai più sicuri del 95%: è una stima.
export const odds = x => { const a = Math.abs(x) / .25, m = Math.min(.95, Math.max(.05, a)); return { up: x > 0 ? m : 0, dn: x < 0 ? m : 0, no: 1 - m, big: a > 1.5 }; };
const P5 = p => p < .03 ? 'meno del 5%' : num(Math.round(p * 20) * 5, 0) + '%';
export async function mosse(ctx) {
  ctx.title('Prossime mosse sui tassi'); const today = new Date().toISOString().slice(0, 10), OUT = {}, B = [['fed', 'Fed', 'Stati Uniti', fed], ['bce', 'BCE', 'area euro', bce]];
  ctx.el.innerHTML = h`${tabs(RED, 'mosse')}<div class="grid">${B.map(([k, n, z]) => panel(`${n}: prossima riunione`, h`<div id="q-${k}">${wait}</div>`, z))}${panel('Tasso atteso nei prossimi mesi', h`<div id="q-c">${wait}</div>`, 'stima')}${B.map(([k, n]) => panel(`${n}: riunione per riunione`, h`<div class="scroll" id="q-${k}t">${wait}</div>`, 'stima'))}
    ${panel('Quanto è affidabile', h`<table class="lines"><tbody>${B.map(([k, n]) => h`<tr><td><b>${n}</b><small>${`${PROVA[k][0]} riunioni passate`}</small></td><td class="r"><b>${`${PROVA[k][1]} giuste`}</b><small>${`${PROVA[k][2]} con dati vecchi di 3 settimane`}</small><small>${`${PROVA[k][3]} dicendo sempre "fermi"`}</small></td></tr>`)}</tbody></table>${msg('Giusta vuol dire aver indicato fermi, taglio o rialzo tre giorni prima. Prova fatta sulle riunioni passate, senza il periodo della pandemia per la Fed e dal luglio 2022 per la BCE. In futuro può andare peggio.')}`)}</div>
    <section class="after"><p class="note">È una stima, non una previsione ufficiale. Parte dai rendimenti dei titoli di Stato a breve, da 1 mese a 1 anno: se sono più alti del tasso di oggi, il mercato si aspetta rialzi. Le probabilità che leggi sui giornali usano i futures sui tassi e sono più precise. I rendimenti contengono anche altro, per esempio la ricerca di sicurezza: in media la mossa stimata sbaglia di circa 0,10% per la Fed e 0,16% per la BCE, su passi di 0,25%. 100 punti base (pb) = 1%.</p></section>`;
  const chart = () => { const Ls = B.filter(b => OUT[b[0]]); if (!Ls.length) return; const t0 = Date.parse(today); if (!$('#q-c')._o) $('#q-c').textContent = '';
    xy(ctx, $('#q-c'), { h: 220, name: 'Tasso atteso di Fed e BCE', series: Ls.map(([k, n]) => { const o = OUT[k], p = [[t0, o.now + o.off]]; for (const x of o.N) p.push([Date.parse(x.m), last(p)[1]], [Date.parse(x.m) + 1, x.y]); p.push([t0 + 360 * D, last(p)[1]]); return { name: n, color: css(k === 'fed' ? '--s1' : '--s2'), pts: p.filter((a, i) => a[0] >= t0 && a[0] <= t0 + 361 * D), vf: v => num(v) + '%' }; }), xf: mY, xl: dY, yf: v => num(v, 2) + '%', now: [t0] }); };
  for (const [k, n, , get] of B) show(ctx, $(`#q-${k}`, ctx.el), () => get(OLD), o => {
    // Le riunioni già passate ma non ancora in vigore contano nel totale, senza comparire.
    let s = 0; o.off = 0; o.N = []; for (const x of o.L) { s += x.x; if (x.m < today) o.off = s; else o.N.push({ m: x.m, x: x.x, c: s, y: o.now + s }); } OUT[k] = o; const f = o.N[0];
    if (!f) { put($(`#q-${k}`), msg('Il calendario delle prossime riunioni non è ancora nell\'app.')); return put($(`#q-${k}t`), ''); }
    const p = odds(f.x), best = Math.max(p.up, p.dn, p.no), days = Math.round((Date.parse(f.m) - Date.parse(today)) / D), old = Math.round((Date.parse(today) - Date.parse(o.d)) / D);
    put($(`#q-${k}`), h`<div class="res"><span>${dL(f.m)}${h`<br><small>${days < 1 ? 'oggi' : days === 1 ? 'domani' : `tra ${days} giorni`}</small>`}</span><b>${best < .6 ? 'Incerta' : best === p.no ? 'Fermi' : p.up ? 'Rialzo' : 'Taglio'}</b></div><table class="lines"><tbody>${[['Taglio', p.dn], ['Fermi', p.no], ['Rialzo', p.up]].map(([a, v]) => h`<tr><td><b>${a}</b>${bar(v * 100)}</td><td class="r"><b>${P5(v)}</b></td></tr>`)}</tbody></table><div class="kv">${kv([['Tasso di oggi', o.txt], ['Mossa attesa', num(f.x * 100, 0, true) + ' pb'], ['Dati del', day(o.d)]])}</div>${p.big ? msg('Il mercato considera possibile anche una mossa più grande di 0,25%.') : ''}${old > 14 ? msg(`La fonte pubblica i rendimenti in ritardo: questi sono di ${old} giorni fa, quindi le notizie più recenti non sono comprese.`) : ''}`);
    put($(`#q-${k}t`), h`<table><thead><tr><th>Riunione<th class="r">Tasso atteso<th class="r">Da oggi</tr></thead><tbody>${o.N.map(x => h`<tr><td>${dY(x.m)}</td><td class="r"><b>${num(x.y)}%</b></td><td class="r ${sgn(-x.c)}">${num(x.c * 100, 0, true)} pb</td></tr>`)}</tbody></table>${k === 'fed' ? msg('Per la Fed è indicata la metà dell\'intervallo deciso. Più la riunione è lontana, meno la stima è sicura.') : msg('Per la BCE è il tasso sui depositi. Più la riunione è lontana, meno la stima è sicura.')}`); chart();
  }).then(() => { if (ctx.alive() && !OUT[k]) { put($(`#q-${k}t`), msg('Dati non disponibili in questo momento.')); if (B.every(b => !OUT[b[0]])) put($('#q-c'), msg('Dati non disponibili in questo momento.')); } });
}

// ---- Multipli nel tempo ----
const ETF = [...IDX, ...SECT, ...WORLD, ...COMM, ...BONDS, 'GLD', 'SLV', 'USO', 'UNG', 'CPER', 'SHY', 'IEF', 'IWM'];
const MUL = { pe: ['P/E', 'Prezzo diviso gli utili degli ultimi 12 mesi'], ps: ['Prezzo/vendite', 'Prezzo diviso i ricavi degli ultimi 12 mesi'], pb: ['Prezzo/patrimonio', 'Prezzo diviso il patrimonio dell\'azienda'], pc: ['Prezzo/cassa', 'Prezzo diviso la cassa libera degli ultimi 12 mesi'] };
export async function multipli(ctx, [pre, m0]) {
  const id = resolveId(pre || S.recent.find(i => isStock(i) && !ETF.includes(i)) || 'AAPL') || 'AAPL', k = MUL[m0] ? m0 : 'pe', E = encodeURIComponent(id), yrs = S.mulY ?? 10, [nome, cosa] = MUL[k]; ctx.title('P/E nel tempo');
  ctx.el.innerHTML = h`${tabs([['multipli/' + E, 'P/E nel tempo'], ['valutazione/' + E, 'Valutazione']], 'multipli/' + E)}${seg(Object.entries(MUL).map(([x, v]) => [`multipli/${E}/${x}`, v[0]]), `multipli/${E}/${k}`)}<div class="grid">${panel('Scegli il titolo', h`<form class="f" id="m-f">${txt('m-id', 'Titolo', short(id))}<label class="l full">Periodo<select class="in" id="m-y">${[[5, 'Ultimi 5 anni'], [10, 'Ultimi 10 anni'], [0, 'Tutto lo storico']].map(([v, n]) => h`<option value="${v}" ${v === yrs ? raw('selected') : ''}>${n}</option>`)}</select></label></form><div id="m-v">${wait}</div>`, nameOf(id) || '')}${panel(nome, raw('<div id="m-c"></div><div class="kv" id="m-k"></div><div id="m-n"></div>'), cosa)}${panel('Anno per anno', raw('<div class="scroll tall" id="m-t"></div>'), 'ultimo trimestre')}</div>
    <section class="after"><p class="note">Un valore più alto del solito vuol dire che il mercato paga di più per ogni dollaro guadagnato: può aspettarsi più crescita, oppure il titolo è caro. Confronta un'azienda con il suo passato e con aziende simili, non con settori diversi. I trimestri in perdita non hanno un P/E e non compaiono. Ogni punto usa il prezzo di fine trimestre. Non è un consiglio.</p></section>`;
  $('#m-f').onsubmit = e => { e.preventDefault(); $(':focus')?.blur(); }; let V = null, n = yrs;
  const draw = () => {
    const o = V.s[k] || [], from = n ? new Date(Date.now() - n * 365.25 * D).toISOString().slice(0, 10) : '', L = o.filter(x => x[1] > 0 && x[0] >= from), lost = o.filter(x => x[0] >= from).length - L.length, cur = V.m[k] > 0 ? V.m[k] : null;
    if (L.length < 4) { $('#m-c').textContent = ''; $('#m-c')._xy = $('#m-c')._o = null; put($('#m-k'), ''); put($('#m-n'), ''); return put($('#m-v'), msg(lost ? 'In questo periodo l\'azienda è stata quasi sempre in perdita: questo valore non si può calcolare.' : 'La fonte non ha abbastanza storia per questo valore.')); }
    const s = L.map(x => x[1]).sort((a, b) => a - b), q = s.length, med = q % 2 ? s[q >> 1] : (s[q / 2 - 1] + s[q / 2]) / 2, now = cur ?? null, pc = now == null ? null : s.filter(v => v <= now).length / q * 100, top = Math.max(med * 3, now || 0), cut = s.at(-1) > top, t = x => Date.parse(x), R = new Map(L.map(x => [t(x[0]), x[1]])), pts = L.map(x => [t(x[0]), Math.min(x[1], top)]), T = Date.now(); if (now != null) { R.set(T, now); pts.push([T, now]); }
    const d = now == null ? null : (now / med - 1) * 100;
    put($('#m-v'), h`<p class="txt"><b>${now == null ? 'Oggi l\'azienda è in perdita, oppure la fonte non dà il valore attuale.' : pc >= 75 ? 'Oggi il titolo costa più del solito.' : pc <= 25 ? 'Oggi il titolo costa meno del solito.' : 'Oggi il titolo costa più o meno come al solito.'}</b> <span>${now == null ? '' : d >= 0 ? `Rispetto al suo valore tipico è più alto del ${num(d, 0)}%.` : `Rispetto al suo valore tipico è più basso del ${num(-d, 0)}%.`}</span> <span>${now == null ? '' : `Era più basso di oggi nel ${num(pc, 0)}% dei trimestri.`}</span></p>`);
    if (!$('#m-c')._xy) $('#m-c').textContent = '';
    xy(ctx, $('#m-c'), { h: 240, name: nome, series: [{ name: nome, color: css('--s1'), pts, raw: x => R.get(x) }, { name: 'Valore tipico', color: css('--s2'), pts: [[pts[0][0], med], [last(pts)[0], med]] }], xf: mY, xl: v => v === T ? 'Oggi' : dY(v), yf: v => num(v, v < 10 ? 1 : 0), now: [last(pts)[0]] });
    put($('#m-k'), h`${kv([['Oggi', now == null ? '–' : num(now, 1)], ['Valore tipico', num(med, 1)], ['Più basso', num(s[0], 1)], ['Più alto', num(s.at(-1), 1)], ['Trimestri', num(q, 0)], ['In perdita', num(lost, 0)]])}`);
    put($('#m-n'), demo() ? msg('Dati di esempio: un valore per la fine di ogni anno di bilancio dal 2023, e poi uno a trimestre.') : cut ? msg(`Nel grafico i valori oltre ${num(top, 0)} sono tagliati, per non schiacciare gli altri.`) : '');
  };
  $('#m-f').onchange = e => { if (e.target.id === 'm-y') { n = +e.target.value; S.mulY = n; save(); return V && draw(); } const i = resolveId(e.target.value); if (i && i !== id) ctx.go(`#multipli/${encodeURIComponent(i)}/${k}`); };
  if (!isStock(id) || ETF.includes(id)) return put($('#m-v'), msg('Il P/E esiste solo per le azioni di singole aziende: fondi, crypto e cambi non hanno utili propri.'));
  try { V = await api.multiples(id); } catch (e) { if (!e.kind) console.error(e); if (ctx.alive()) put($('#m-v'), errBox(e)); return; }
  if (!ctx.alive()) return; draw();
  const Y = {}; for (const x in MUL) for (const [d, v] of V.s[x] || []) (Y[d.slice(0, 4)] ??= {})[x] = v; const yy = Object.keys(Y).sort().reverse();
  put($('#m-t'), yy.length ? h`<table><thead><tr><th>Anno${['P/E', 'Ricavi', 'Patrimonio', 'Cassa'].map(v => h`<th class="r">${v}`)}</tr></thead><tbody>${yy.map(y => h`<tr><td><b>${y}</b></td>${Object.keys(MUL).map(x => h`<td class="r">${Y[y][x] == null ? '–' : Y[y][x] <= 0 ? 'perdita' : num(Y[y][x], 1)}</td>`)}</tr>`)}</tbody></table>` : msg('Dati non disponibili in questo momento.'));
}
