// Risk management: rischio del portafoglio, esposizione per titolo, diversificazione e limiti.
import { S, save, isX, isFx, isStock, label, ccyOf, h, raw, num, day, LOC } from './store.js';
import { api, candles, quotes, ecb, OLD } from './api.js';
import { cambi, costo, manca } from './cambio.js';
import { demo as senza, inDemo, DAY, ESEMPIO, portfolio as sample } from './demo.js';
import { $, sgn, panel, wait, errBox, put, pool, href, nameOf, heat, kv, loadFx, parse, resolveId, IDX, SECT, WORLD, COMM, BONDS, NAMES } from './views.js';
import { xy, msg, css, last } from './dash.js';
import { inp, short, need, tabs, D } from './pro.js';
import { ottimizza, indice } from './pesi.js';

const mean = a => a.reduce((s, v) => s + v, 0) / a.length, cov = (a, b) => { const x = mean(a), y = mean(b); let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - x) * (b[i] - y); return s / (a.length - 1); }, sdev = a => Math.sqrt(cov(a, a));
export const PORT = [['portafoglio', 'Posizioni'], ['rischio', 'Risk management'], ['diario', 'Diario'], ['pac', 'PAC']];
const TAB = [['', 'Portafoglio'], ['titoli', 'Per titolo'], ['diversificazione', 'Diversificazione'], ['limiti', 'Limiti'], ['ottimizza', 'Ottimizza'], ['indice', 'Contro un indice']];

// Perdite possibili sui giorni passati, con i pesi di oggi. `R`: rendimenti giornalieri di ogni titolo.
export function riskOf(W, R) {
  const n = R[0].length, P = Array.from({ length: n }, (_, t) => W.reduce((a, w, i) => a + w * R[i][t], 0)), s = [...P].sort((a, b) => a - b), k = Math.max(1, Math.floor(n * .05)), v = cov(P, P); let e = 1, pk = 1, dd = 0;
  const E = [], F = []; for (const x of P) { e *= 1 + x; pk = Math.max(pk, e); dd = Math.min(dd, e / pk - 1); E.push(e); F.push(e / pk - 1); }
  return { P, E, F, vol: Math.sqrt(v), var95: -s[k - 1], var99: -s[Math.max(0, Math.floor(n * .01) - 1)], es: -mean(s.slice(0, k)), dd, worst: s[0], contrib: W.map((w, i) => v ? w * cov(R[i], P) / v : 0), div: 1 - Math.sqrt(v) / W.reduce((a, w, i) => a + w * sdev(R[i]), 0) };
}
// Classi di volatilità annua usate per anni nei documenti dei fondi europei, da 1 a 7.
export const levelOf = v => 1 + [.5, 2, 5, 10, 15, 25].filter(x => v >= x).length;
const WORDS = ['', 'Molto basso', 'Molto basso', 'Basso', 'Medio', 'Medio-alto', 'Alto', 'Molto alto'];
// `OTHER`: fondi che l'app non conosce, per i quali la fonte non indica un'azienda.
// Quanto è concentrato al suo interno un fondo noto: uno sull'S&P 500 equivale a circa 50 titoli di pari peso.
const INSIDE = { SPY: .02, QQQ: .04, DIA: .045, IWM: .002, FEZ: .035, EEM: .01 }, OTHER = new Set(), inside = i => OTHER.has(i) ? .05 : INSIDE[i] ?? (SECT.includes(i) ? .09 : WORLD.includes(i) ? .06 : BONDS.includes(i) ? .01 : 1);
const fund = i => inside(i) < 1;
export const names = (W, ids) => 1 / W.reduce((a, w, n) => a + w * w * inside(ids[n]), 0);
const IND = [[/semicond|tech|software|communications/i, 'Tecnologia'], [/media|telecom/i, 'Comunicazioni'], [/bank|insur|financ/i, 'Finanza'], [/health|pharma|biotech|life sci/i, 'Salute'], [/energy|oil|gas/i, 'Energia'], [/utilit/i, 'Utility'], [/real estate/i, 'Immobiliare'], [/beverage|food|tobacco|consumer products/i, 'Beni di base'], [/retail|auto|hotel|leisure|textile|apparel|luxury|diversified consumer|distributors/i, 'Beni voluttuari'], [/chemic|metal|mining|paper|packag/i, 'Materiali'], [/aero|defense|airline|machin|industr|logist|transport|road|marine|building|construct|electrical|commercial|professional|trading/i, 'Industria']];
export const sectorOf = (id, p) => isX(id) ? 'Crypto' : isFx(id) ? 'Valute' : OTHER.has(id) ? 'Altri fondi' : BONDS.includes(id) ? 'Obbligazioni' : COMM.includes(id) ? 'Materie prime' : SECT.includes(id) ? NAMES[id] : IDX.includes(id) || WORLD.includes(id) ? 'Fondi su più settori' : p?.finnhubIndustry ? IND.find(x => x[0].test(p.finnhubIndustry))?.[1] || 'Altro' : 'Settore non disponibile';
const countryOf = (id, p) => { if (isX(id)) return 'Crypto, senza paese'; if (isFx(id)) return 'Valute, senza paese'; if (COMM.includes(id)) return 'Materie prime, senza paese'; if (id === 'EEM') return 'Emergenti'; if (id === 'FEZ') return 'Area euro'; if (WORLD.includes(id)) return NAMES[id]; if (IDX.includes(id) || SECT.includes(id) || BONDS.includes(id)) return 'Stati Uniti'; if (p?.country === 'US') return 'Stati Uniti'; try { return p?.country ? new Intl.DisplayNames(LOC, { type: 'region' }).of(p.country) : 'Paese non disponibile'; } catch { return 'Paese non disponibile'; } };
const cls = i => isX(i) ? 'c' : isFx(i) ? 'f' : BONDS.includes(i) ? 'b' : COMM.includes(i) ? 'm' : 'e', CLS = { c: 'Crypto', b: 'Obbligazioni', m: 'Materie prime', e: 'Azioni', f: 'Valute' };
const plain = v => String(+v.toFixed(2)).replace('.', ','), sign = () => ({ EUR: '€', USD: '$', GBP: '£' })[S.ccy] || S.ccy, z = (v, d) => Math.abs(v) < .5 / 10 ** d ? 0 : v;
export const cash = (v, s) => `${num(z(v, 2), Math.abs(v) < 100 ? 2 : 0, s)} ${sign()}`, per = (v, d = 1, s) => num(z(v * 100, d), d, s) + '%', two = v => num(z(v, 2));
// Limiti scelti dalla persona, in percentuale. Quelli iniziali sono un punto di partenza prudente.
const LIM = { t: 20, s: 40, c: 20, v: 2, d: 30 };
const limits = () => ({ ...LIM, ...(S.rlim || {}) });
const CRISIS = { e: -34, c: -50, b: 5, m: -5 };

// ---- Dati: un anno di prezzi per titolo, riusati passando da una pagina all'altra ----
let KEEP = null;
async function gather(ctx, ids, tick, es) {
  // Senza chiavi il portafoglio di esempio usa solo dati salvati, tutti alla stessa data.
  if (es) { const x = await sample().catch(() => null); if (x && ids.every(i => x.bars[i])) return { ...x, bad: {}, ids, es: true }; }
  const mix = ids.some(inDemo), SPY = S.keys.td || mix, key = JSON.stringify([ids, S.ccy, !!S.keys.td, senza()]); if (KEEP?.key === key && Date.now() - KEEP.at < 6e5) return KEEP;
  const bars = {}, bad = {}, prof = {}, cc = [...new Set([...ids.map(ccyOf), S.ccy])].filter(c => c !== 'EUR'), from = new Date((mix ? Date.parse(DAY) : Date.now()) - 372 * D).toISOString().slice(0, 10); let fx = null, hist = null, done = 0;
  await Promise.all([loadFx(OLD).then(r => { fx = r; }, () => {}), cc.length && ids.some(i => ccyOf(i) !== S.ccy) ? ecb(from, 'EUR', cc.sort().join(','), OLD).then(r => { hist = Object.entries(r.rates).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([d, v]) => [Date.parse(d) / 1000, v]); }, () => {}) : null,
    pool([...new Set([...ids, ...(SPY ? ['SPY'] : [])])], ctx.alive, async i => { try { bars[i] = (await candles(i, mix && !isStock(i) ? '4A' : '1A', ctx.alive, OLD)).bars; } catch (e) { bad[i] = e; } if (ids.includes(i)) tick(++done, ids.length); }, 4),
    S.keys.fh || mix ? pool(ids.filter(i => isStock(i) && !fund(i) && cls(i) === 'e'), ctx.alive, async i => { try { const p = prof[i] = await api.profile(i); p && !p.name && !p.finnhubIndustry ? OTHER.add(i) : OTHER.delete(i); } catch {} }, 4) : null]);
  const o = { key, at: Date.now(), bars, bad, prof, fx, hist, ids }; if (ctx.alive() && !Object.keys(bad).length) KEEP = o; return o;
}
// Cambio di ogni giorno verso la valuta dei totali: l'ultimo noto a quella data.
export function rateOn(hist, c) { if (!hist || c === S.ccy) return null; let i = 0; return t => { if (hist[i][0] > t) i = 0; while (i + 1 < hist.length && hist[i + 1][0] <= t) i++; const v = hist[i][1], a = c === 'EUR' ? 1 : v[c], b = S.ccy === 'EUR' ? 1 : v[S.ccy]; return b / a; }; }
function prepare(G) {
  const ok = G.ids.filter(i => G.bars[i]?.length > 40), lost = G.ids.filter(i => !ok.includes(i)); if (!ok.length) return { err: Object.values(G.bad)[0] || need('Prezzi non disponibili in questo momento.') };
  const all = [...new Set([...ok, ...(G.bars.SPY ? ['SPY'] : [])])], M = all.map(i => new Map(G.bars[i].map(b => [b.time, b.close]))), T0 = [...M[0].keys()].filter(t => M.every(m => m.has(t))), T = T0.filter(t => t >= last(T0) - 366 * 86400); if (T.length < 40) return { err: need('I titoli non hanno abbastanza giorni in comune.') };
  const ret = m => T.slice(1).map((t, k) => m.get(t) / m.get(T[k]) - 1), L = M.map(ret), R = ok.map((i, n) => { const f = rateOn(G.hist, ccyOf(i)); return f ? ret(new Map(T.map(t => [t, M[n].get(t) * f(t)]))) : L[n]; }), spy = G.bars.SPY ? L[all.indexOf('SPY')] : null, sv = spy && cov(spy, spy);
  const sd = R.map(sdev); return { ok, lost, T: T.slice(1), R, spy, sd, hist: G.hist, T0: T, betas: spy ? ok.map((_, n) => cov(L[n], spy) / sv) : null, C: R.map((a, i) => R.map((b, j) => i === j ? 1 : cov(a, b) / (sd[i] * sd[j]))), Y: Math.sqrt((T.length - 1) / ((last(T) - T[0]) / 31557600)), fxIn: !!G.hist, mixed: ok.some(i => ccyOf(i) !== S.ccy) };
}
// Tutti i numeri della pagina, con i prezzi di questo momento.
function model(G, A, pos, cost) {
  const conv = i => { const c = ccyOf(i); return c === S.ccy ? 1 : G.fx ? G.fx.now[S.ccy] / G.fx.now[c] : NaN; }, px = i => ((G.es ? null : quotes.get(i)?.p) ?? last(G.bars[i]).close) * conv(i), V = A.ok.map(i => pos[i] * px(i)); if (V.some(v => !isFinite(v))) return null;
  const tot = V.reduce((a, b) => a + b, 0), W = V.map(v => v / tot), k = riskOf(W, A.R), ids = A.ok, n = ids.length, vol = k.vol * A.Y;
  const sum = f => { const g = new Map(); ids.forEach((i, j) => { const q = f(i); g.set(q, (g.get(q) || 0) + W[j]); }); return [...g].sort((a, b) => b[1] - a[1]); };
  // Effetto di uno scenario: le azioni seguono il loro legame con la borsa USA.
  const hit = ({ e = 0, c = null, b = 0, m = 0, d = 0 }, w = W) => ids.reduce((a, i, j) => { const be = A.betas ? A.betas[j] : 1, x = { c: c ?? be * e, b, m, f: 0, e: be * e }[cls(i)], f = S.ccy !== 'USD' && ccyOf(i) === 'USD' ? d : S.ccy === 'USD' && ccyOf(i) !== 'USD' ? -d : 0; return a + w[j] * ((1 + Math.max(-100, x) / 100) * (1 + f / 100) - 1); }, 0);
  let cs = 0, cw = 0; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { cs += W[i] * W[j] * A.C[i][j]; cw += W[i] * W[j]; }
  return { ...A, k, V, W, tot, ids, vol, hit, px, pos, cost, level: levelOf(vol * 100), beta: A.betas ? A.betas.reduce((a, b, i) => a + b * W[i], 0) : null, sector: sum(i => sectorOf(i, G.prof[i])), country: sum(i => countryOf(i, G.prof[i])), type: sum(i => CLS[cls(i)]), money: sum(ccyOf), nn: names(W, ids), corr: cw ? cs / cw : null, crisis: hit(CRISIS), secOf: i => sectorOf(i, G.prof[i]) };
}

// ---- Giudizi ----
const ICON = { ok: '✓', mid: '!', low: '✕' }, mark = s => h`<i class="ck ${s}" aria-label="${{ ok: 'a posto', mid: 'da guardare', low: 'fuori' }[s]}">${ICON[s]}</i>`;
export function checks(m, L = limits()) {
  const out = [], add = (n, what, v, lim, fix, unit = 1) => out.push({ n, what, v, lim, s: v > lim ? 'low' : v > lim * .85 ? 'mid' : 'ok', fix, d: unit });
  const one = m.ids.map((i, j) => [i, m.W[j]]).filter(x => !fund(x[0])).sort((a, b) => b[1] - a[1])[0], cut = (w, l) => (w - l) * m.tot, sec = m.sector.filter(x => !['Crypto', 'Valute', 'Materie prime', 'Altri fondi', 'Fondi su più settori', 'Settore non disponibile', 'Obbligazioni'].includes(x[0]))[0], cr = m.type.find(x => x[0] === 'Crypto')?.[1] || 0, t = L.t / 100, s = L.s / 100, c = L.c / 100;
  add('Titolo più grande', one ? short(one[0]) : 'solo fondi', one?.[1] || 0, t, one && one[1] > t && t < 1 ? [cut(one[1], t), one[0]] : null);
  add('Settore più grande', sec?.[0] || 'nessun settore singolo', sec?.[1] || 0, s, sec && sec[1] > s && s < 1 ? [cut(sec[1], s)] : null);
  add('Crypto', 'quota del portafoglio', cr, c, cr > c && c < 1 ? [cut(cr, c)] : null);
  add('Perdita in un giorno', 'superata circa un giorno al mese', m.k.var95, L.v / 100, m.k.var95 > L.v / 100 ? [(1 - L.v / 100 / m.k.var95) * m.tot, '', 1] : null, 1);
  add('Calo in una crisi', 'stima con cali come a marzo 2020', Math.max(0, -m.crisis), L.d / 100, -m.crisis > L.d / 100 ? [(1 - L.d / 100 / -m.crisis) * m.tot, '', 1] : null); return out;
}
export function variety(m) {
  const top = m.sector[0], broad = /fondi/i.test(top[0]), L = [
    { n: 'Titoli equivalenti', v: num(m.nn, m.nn < 10 ? 1 : 0), s: m.nn >= 8 ? 'ok' : m.nn >= 4 ? 'mid' : 'low', d: `${m.ids.length === 1 ? 'ne hai 1' : `ne hai ${m.ids.length}`}: contano i pesi, non solo il numero` },
    { n: 'Si muovono insieme', v: m.corr == null ? '–' : two(m.corr), s: m.corr == null ? 'mid' : m.corr < .4 ? 'ok' : m.corr < .7 ? 'mid' : 'low', d: m.corr == null ? 'serve almeno un secondo titolo' : 'correlazione media: 1 = sempre insieme, 0 = per conto proprio' },
    { n: 'Settore più grande', v: per(top[1], 0), s: broad ? 'ok' : top[1] <= .4 ? 'ok' : top[1] <= .6 ? 'mid' : 'low', d: top[0] }], low = L.filter(x => x.s === 'low').length, ok = L.filter(x => x.s === 'ok').length;
  return { L, g: low >= 2 ? 'Bassa' : !low && ok >= 2 ? 'Buona' : 'Media', s: low >= 2 ? 'low' : !low && ok >= 2 ? 'ok' : 'mid' };
}
const rows = L => h`<table class="lines"><tbody>${L}</tbody></table>`, line = (s, n, d, v, v2, c = '') => h`<tr><td>${s ? mark(s) : ''}<b>${n}</b><small>${d}</small></td><td class="r"><b class="${c}">${v}</b><small>${v2}</small></td></tr>`;
const bars = (L, max) => h`<table class="brs"><tbody>${L.map(([n, v]) => h`<tr><td>${n}</td><td class="bars one"><i style="width:${v / max * 100}%;background:var(--s1)"></i></td><td class="r"><b>${per(v, v < .1 ? 1 : 0)}</b></td></tr>`)}</tbody></table>`;

// ---- Pagine ----
const PAGES = {
  '': {
    html: () => h`<div class="grid">${panel('Livello di rischio', h`<div id="r0">${wait}</div>`, raw('<span id="rn"></span>'))}${panel('Cosa guardare', h`<div id="r1">${wait}</div>`, 'rispetto ai tuoi limiti')}${panel('Quanto può perdere', h`<div id="r2">${wait}</div>`)}${panel('Prove di stress', h`<div id="r3">${wait}</div>`, 'stima')}
      ${panel('Il tuo scenario', h`<form class="f" id="rf">${inp('q-e', 'Borsa USA %', '-15')}${inp('q-c', 'Crypto %', '-25')}${inp('q-b', 'Obbligazioni %', '3')}${inp('q-d', 'Dollaro sull\'euro %', '0')}</form><div class="res"><span>Effetto stimato</span><b id="q-o">–</b></div>`)}
      ${panel('Calo dai massimi', raw('<div id="r6"></div>'), 'ultimo anno')}${panel('Andamento con i pesi di oggi', raw('<div id="r5"></div>'), 'ultimo anno')}</div>`,
    note: 'Calcoli sull\'ultimo anno di prezzi, con i pesi di oggi. La perdita possibile (VaR) è quella superata solo in 5 giorni su 100, o in 1 su 100: nei crolli può andare peggio. Il livello da 1 a 7 usa le classi di volatilità dei documenti dei fondi europei. Il passato non garantisce il futuro.',
    once(ctx, get, el) {
      const mine = () => { const m = get(); if (!m) return; const v = m.hit({ e: parse($('#q-e', ctx.el).value) || 0, c: parse($('#q-c', ctx.el).value) || 0, b: parse($('#q-b', ctx.el).value) || 0, d: parse($('#q-d', ctx.el).value) || 0 }); $('#q-o', ctx.el).textContent = `${cash(v * m.tot, true)} (${per(v, 1, true)})`; }; $('#rf', ctx.el).oninput = mine; $('#rf', ctx.el).onsubmit = e => e.preventDefault(); this.mine = mine;
      const m = get(), xf = v => new Date(v * 1000).toLocaleDateString(LOC, { month: 'short', year: '2-digit' }), xl = v => day(new Date(v * 1000).toISOString().slice(0, 10));
      xy(ctx, el('#r6'), { name: 'Calo dai massimi con i pesi di oggi', series: [{ type: 'area', zero: true, name: 'Portafoglio', color: css('--s6'), pts: m.k.F.map((v, i) => [m.T[i], v * 100]) }], xf, xl, yf: v => num(v, v % 1 ? 1 : 0) + '%', h: 170 });
      xy(ctx, el('#r5'), { name: 'Rendimento del portafoglio con i pesi di oggi', series: [{ type: 'area', zero: true, name: 'Portafoglio', color: css('--s1'), pts: m.k.E.map((e, i) => [m.T[i], (e - 1) * 100]) }, ...(m.spy && !(m.ids.length === 1 && m.ids[0] === 'SPY') ? [{ name: 'S&P 500', color: css('--s2'), pts: (() => { let e = 1; return m.spy.map((x, i) => [m.T[i], ((e *= 1 + x) - 1) * 100]); })() }] : [])], xf, xl, yf: v => num(v, 0, true) + '%' });
    },
    draw(m, el) {
      const k = m.k, want = +(S.me?.risk || '').split('/')[1], vr = variety(m), row = (n, d, v) => line('', n, d, cash(-v * m.tot), per(-v), 'down'), q = m.vol * 100;
      el('#rn').textContent = `Totale: ${cash(m.tot)}`;
      put(el('#r0'), h`<div class="lvl"><b>${m.level}</b><span><b>${WORDS[m.level]}</b><small>su una scala da 1 a 7</small></span></div><div class="lvb ${m.level < 4 ? 'ok' : m.level < 6 ? 'mid' : 'low'}" role="img" aria-label="Livello ${m.level} su 7">${[1, 2, 3, 4, 5, 6, 7].map(i => h`<i class="${i <= m.level ? 'on' : ''}"></i>`)}</div>
        <div class="kv">${kv([['Volatilità annua', per(m.vol)], ['Calo massimo nell\'anno', per(k.dd)], ['Beta sulla borsa USA', m.beta == null ? '–' : two(m.beta)], ['Diversificazione', vr.g]])}</div>${want ? msg(q > want * 1.25 ? `Più rischioso di quanto hai scelto nel profilo: lì la volatilità di riferimento è circa ${want}%.` : q < want * .7 ? `Più prudente di quanto hai scelto nel profilo: lì la volatilità di riferimento è circa ${want}%.` : 'In linea con il rischio scelto nel tuo profilo.') : ''}`);
      const C = checks(m), bad = C.filter(c => c.s !== 'ok'), top = m.ids.map((i, j) => [i, m.W[j], k.contrib[j]]).sort((a, b) => b[2] - a[2])[0], sfx = m.demo ? '/esempio' : '';
      put(el('#r1'), h`${bad.length ? rows(bad.map(c => line(c.s, c.n, c.what, per(c.v), `limite ${per(c.lim, c.lim * 100 % 1 ? 1 : 0)}`))) : h`<p class="note">${mark('ok')}Tutto dentro i tuoi limiti.</p>`}${m.ids.length > 1 ? msg(`Chi porta più rischio: ${short(top[0])}, con ${per(top[1], 0)} del valore e ${per(top[2], 0)} del rischio.`) : ''}<div class="acts pad"><a class="btn" href="#rischio/titoli${sfx}">Vedi ogni titolo</a><a class="btn" href="#rischio/limiti${sfx}">Cambia i limiti</a></div>`);
      put(el('#r2'), rows([row('In un giorno, 95%', 'superata circa un giorno al mese', k.var95), row('In un giorno, 99%', 'superata 2 o 3 giorni all\'anno', k.var99), row('Media dei giorni peggiori', 'quando la soglia del 95% è superata', k.es), row('In 10 giorni, 95%', 'stima dalla perdita giornaliera', k.var95 * Math.sqrt(10)), row('Giorno peggiore dell\'anno', 'con i pesi di oggi', Math.max(0, -k.worst))]));
      const SC = [['Borsa USA −10%', m.betas ? 'crypto secondo il legame dell\'ultimo anno' : 'crypto −10%: legame con la borsa non calcolabile', { e: -10 }], ['Come a marzo 2020', 'borsa −34%, crypto −50%, obbligazioni +5%', CRISIS], ['Come nel 2022', 'borsa −25%, crypto −65%, obbligazioni −20%', { e: -25, c: -65, b: -20, m: 5 }], ['Come nel 2008', 'borsa −55%, obbligazioni +10%, crypto −70%', { e: -55, c: -70, b: 10, m: -30 }], ['Crypto −30%', 'il resto fermo', { c: -30 }], ['Dollaro −10%', 'contro euro', { d: -10 }]];
      put(el('#r3'), h`${rows(SC.map(([n, d, s]) => { const v = m.hit(s); return line('', n, d, cash(v * m.tot, true), per(v, 1, true), sgn(v)); }))}${msg('Valori arrotondati ispirati a quei periodi. Nel 2008 le crypto non esistevano ancora: il −70% è un\'ipotesi.')}`); this.mine?.();
    },
  },
  titoli: {
    html: () => h`<div class="grid">${panel('Esposizione per titolo', h`<div id="t1">${wait}</div>`, raw('<span id="rn"></span>'))}${panel('In sintesi', h`<div id="t2">${wait}</div>`)}${panel('Prova a cambiare una posizione', h`<div id="t3">${wait}</div>`, 'simulazione')}</div>`,
    note: 'Il peso dice quanto vale un titolo, il rischio dice quanto fa oscillare il portafoglio: tiene conto di volatilità e legami con gli altri titoli. Un rischio negativo vuol dire che nell\'ultimo anno quel titolo ha compensato gli altri. Tocca un titolo per i dettagli.',
    once(ctx, get, el) {
      const m = get(), open = this.open = new Set([m.ids.map((i, j) => [i, m.k.contrib[j]]).sort((a, b) => b[1] - a[1])[0][0]]); el('#t1').addEventListener('toggle', e => { const k = e.target.dataset?.k; if (k) e.target.open ? open.add(k) : open.delete(k); }, true);
      el('#t3').innerHTML = h`<form class="f" id="tf"><label class="l">Titolo<select class="in" id="t-i">${m.ids.map(i => h`<option value="${i}">${short(i)}</option>`)}</select></label>${inp('t-p', 'Variazione quantità %', '-50')}</form><div class="tabs pad" style="margin:0">${[-100, -50, -25, 25, 50, 100].map(v => h`<button type="button" data-v="${v}">${v > 0 ? '+' : '−'}${Math.abs(v)}%</button>`)}</div><div id="t4"></div>`;
      const sim = this.sim = () => {
        const m = get(), i = $('#t-i', ctx.el).value, j = m.ids.indexOf(i), p = Math.max(-100, Math.min(1000, parse($('#t-p', ctx.el).value) || 0)), V = m.V.map((v, n) => n === j ? v * (1 + p / 100) : v), T = V.reduce((a, b) => a + b, 0), box = el('#t4'); if (!(T > 0)) return put(box, msg('Resterebbe un portafoglio vuoto.'));
        const W = V.map(v => v / T), k = riskOf(W, m.R), top = w => Math.max(...w), r = (n, d, a, b, f, up = false) => h`<tr><td><b>${n}</b><small>${d}</small></td><td class="r">${f(a)}</td><td class="r"><b class="${up == null || Math.abs(a - b) < Math.abs(a) * .005 ? '' : (b > a) === up ? 'up' : 'down'}">${f(b)}</b></td></tr>`;
        put(box, h`<table class="lines"><thead><tr><th><span class="vh">Voce</span><th class="r">Oggi<th class="r">Dopo</tr></thead><tbody>${r('Valore investito', p < 0 ? 'il resto in contanti' : 'con denaro nuovo', m.tot, T, v => cash(v), null)}${r('Perdita in un giorno', '95%', m.k.var95 * m.tot, k.var95 * T, v => cash(-v))}${r('Calo in una crisi', 'come a marzo 2020', -m.crisis * m.tot, -m.hit(CRISIS, W) * T, v => cash(-v))}${r('Volatilità annua', 'della parte investita', m.vol, k.vol * m.Y, v => per(v))}${r('Titolo più grande', 'peso', top(m.W), top(W), v => per(v, 0))}${r('Titoli equivalenti', 'diversificazione', m.nn, names(W, m.ids), v => num(v, 1), true)}</tbody></table>`);
      };
      $('#tf', ctx.el).oninput = sim; $('#tf', ctx.el).onsubmit = e => e.preventDefault(); el('#t3').addEventListener('click', e => { const v = e.target.dataset?.v; if (v) { $('#t-p', ctx.el).value = v; sim(); } });
    },
    draw(m, el) {
      const k = m.k, L = m.ids.map((i, j) => ({ i, j, w: m.W[j], c: k.contrib[j] })).sort((a, b) => b.c - a.c), mx = Math.max(...L.map(x => Math.max(x.w, x.c))), W3 = [...m.W].sort((a, b) => b - a); el('#rn').textContent = `Totale: ${cash(m.tot)}`;
      put(el('#t1'), h`<div class="legend"><span><i style="background:var(--s1)"></i>Quota del valore</span><span><i style="background:var(--s2)"></i>Quota del rischio</span></div>${L.map(({ i, j, w, c }) => {
        const r = riskOf([1], [m.R[j]]), rest = m.W.map((x, n) => n === j ? 0 : x / (1 - w)), P = w < .9999 ? riskOf(rest, m.R) : null, cor = P ? cov(m.R[j], P.P) / (m.sd[j] * P.vol) : null, gain = m.cost[i] > 0 ? m.V[j] - m.paid(i) : null, heavy = m.ids.length > 1 && c > w * 1.3 && c > .1, calm = c < w * .6;
        return h`<details class="tt" data-k="${i}" ${this.open.has(i) ? raw('open') : ''}><summary><span class="tn"><b translate="no">${short(i)}</b><small>${nameOf(i)}</small></span><span class="bars"><i style="width:${w / mx * 100}%;background:var(--s1)"></i><i style="width:${Math.max(0, c) / mx * 100}%;background:var(--s2)"></i></span><span class="r">${per(w, 0)}<small>valore</small></span><span class="r"><b>${per(c, 0)}</b><small>rischio</small></span></summary>
          ${heavy ? msg('Porta più rischio di quanto vale: una piccola variazione qui si sente su tutto il portafoglio.') : calm && m.ids.length > 1 ? msg('Porta meno rischio di quanto vale: aiuta a stabilizzare il portafoglio.') : ''}<div class="kv">${kv([['Valore', cash(m.V[j])], ...(gain != null ? [[m.nofx(i) ? 'Guadagno, senza l\'effetto del cambio' : 'Guadagno o perdita', h`<span class="${sgn(gain)}" style="color:inherit">${cash(gain, true)}</span>`]] : []), ['Perdita in un giorno', `${cash(-r.var95 * m.V[j])} (${per(-r.var95)})`], ['Volatilità annua', per(r.vol * m.Y)], ['Calo massimo nell\'anno', per(r.dd)], ['Giorno peggiore', per(r.worst)], ['Beta sulla borsa USA', m.betas ? two(m.betas[j]) : '–'], ['Legame con il resto', cor == null ? '–' : two(cor)], ['Se scende del 20%', cash(-.2 * m.V[j])], ['Effetto sul totale', per(-.2 * w)], ['Volatilità senza questo titolo', P ? per(P.vol * m.Y) : '–']])}</div><div class="acts pad"><a class="btn" href="${href(i)}">Apri il titolo</a><a class="btn" href="#avvisi/${encodeURIComponent(i)}">Crea avviso</a></div></details>`; })}`);
      put(el('#t2'), h`<div class="kv">${kv([['Titoli in portafoglio', m.ids.length], ['Il più grande', `${short(L.reduce((a, b) => b.w > a.w ? b : a).i)}, ${per(W3[0], 0)}`], ['I primi tre', per(W3.slice(0, 3).reduce((a, b) => a + b, 0), 0)], ['Chi porta più rischio', `${short(L[0].i)}, ${per(L[0].c, 0)}`], [`Esposizione in altre valute`, per(m.money.filter(x => x[0] !== S.ccy).reduce((a, x) => a + x[1], 0), 0)], ['Esposizione crypto', per(m.type.find(x => x[0] === 'Crypto')?.[1] || 0, 0)]])}</div>`); this.sim?.();
    },
  },
  diversificazione: {
    html: () => h`<div class="grid">${panel('Quanto sei diversificato', h`<div id="d1">${wait}</div>`, raw('<span id="rn"></span>'))}${panel('Per settore', h`<div id="d2">${wait}</div>`)}${panel('Per tipo e valuta', h`<div id="d3">${wait}</div>`)}${panel('Per paese', h`<div id="d4">${wait}</div>`)}${panel('Chi si muove insieme', h`<div id="d5">${wait}</div>`, 'correlazione, ultimo anno')}${panel('Cosa cambierebbe aggiungendo…', h`<div id="d6"><p class="note">Prova ad aggiungere il 10% di altri investimenti e guarda come cambia l'oscillazione del portafoglio.</p><div class="acts pad"><button class="btn" id="d-go">Calcola</button></div></div>`, 'simulazione')}</div>`,
    note: 'I titoli equivalenti dicono a quante posizioni di pari peso corrisponde il portafoglio. I fondi più noti contano come il paniere che contengono, con una stima. Il settore arriva da Finnhub, raggruppato dall\'app; quello dei fondi generici non è scomposto. Non è un consiglio di investimento.',
    once(ctx, get, el) {
      $('#d-go', ctx.el).onclick = async () => {
        const m0 = get(), L = ['SPY', 'FEZ', 'EEM', 'IEF', 'GLD', 'X:BTCUSDT'].filter(i => !m0.pos[i] && (isX(i) || S.keys.td)), box = el('#d6'); if (!L.length) return put(box, msg(S.keys.td ? 'Hai già tutti gli investimenti di questa prova.' : 'Per questa prova serve la chiave gratuita Twelve Data.')); put(box, wait); const ids = [...m0.ids, ...L];
        const G = await gather(ctx, ids, (a, b) => { if (ctx.alive()) put(box, msg(`Scarico un anno di prezzi: ${a} di ${b}`)); }); if (!ctx.alive()) return; const A = prepare(G); if (A.err) return put(box, errBox(A.err));
        const m = get(), base = A.ok.map(i => { const j = m.ids.indexOf(i); return j < 0 ? 0 : m.W[j]; }), v0 = riskOf(base, A.R), R = A.ok.filter(i => L.includes(i)).map(i => { const n = A.ok.indexOf(i), k = riskOf(base.map((w, j) => w * .9 + (j === n ? .1 : 0)), A.R); return [i, k.vol * A.Y, k.var95]; }).sort((a, b) => a[1] - b[1]);
        put(box, h`<table class="lines"><thead><tr><th>Con il 10% di<th class="r">Volatilità<th class="r">Perdita 95%</tr></thead><tbody><tr><td><b>Oggi</b><small>senza aggiunte</small></td><td class="r">${per(v0.vol * A.Y)}</td><td class="r">${per(-v0.var95)}</td></tr>${R.map(([i, v, x]) => h`<tr><td><b>${nameOf(i)}</b><small translate="no">${short(i)}</small></td><td class="r"><b class="${v < v0.vol * A.Y * .995 ? 'up' : v > v0.vol * A.Y * 1.005 ? 'down' : ''}">${per(v)}</b></td><td class="r">${per(-x)}</td></tr>`)}</tbody></table>${msg('Verde: il portafoglio avrebbe oscillato meno nell\'ultimo anno. Conta solo il rischio, non il rendimento, e non è un consiglio di acquisto.')}`);
      };
    },
    draw(m, el) {
      const v = variety(m), n = m.ids.length; el('#rn').textContent = ''; put(el('#d1'), h`<div class="lvl ${v.s}"><b>${mark(v.s)}</b><span><b>${{ Bassa: 'Diversificazione bassa', Media: 'Diversificazione media', Buona: 'Diversificazione buona' }[v.g]}</b><small>${m.k.div > .005 ? `rischio tolto dalla varietà: ${num(m.k.div * 100, 0)}%` : 'nessun rischio tolto dalla varietà'}</small></span></div>${rows(v.L.map(x => line(x.s, x.n, x.d, x.v, '')))}`);
      const fold = L => L.length > 8 ? [...L.slice(0, 7), ['Altri', L.slice(7).reduce((a, x) => a + x[1], 0)]] : L; for (const [q, L] of [['#d2', m.sector], ['#d4', m.country]]) put(el(q), h`${bars(fold(L), L[0][1])}${q === '#d2' && !S.keys.fh && L.some(x => x[0] === 'Settore non disponibile') ? msg('Per sapere il settore delle azioni serve la chiave gratuita Finnhub.') : ''}`); put(el('#d3'), h`${bars(m.type, m.type[0][1])}<h3 class="sb">Valuta</h3>${bars(m.money, m.money[0][1])}`);
      if (n < 2) return put(el('#d5'), msg('Serve almeno un secondo titolo.')); const P = []; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) P.push([m.ids[i], m.ids[j], m.C[i][j]]); P.sort((a, b) => b[2] - a[2]); const big = m.ids.map((i, j) => [i, j, m.W[j]]).sort((a, b) => b[2] - a[2]).slice(0, 10), tw = P.filter(x => x[2] > .75).slice(0, 4), lo = last(P), nm = x => `${short(x[0])} / ${short(x[1])}`;
      put(el('#d5'), h`<div class="scroll"><table class="heat cm"><thead><tr><th><span class="vh">Titolo</span>${big.map(x => h`<th class="r" translate="no">${short(x[0])}`)}</tr></thead><tbody>${big.map(a => h`<tr><th translate="no">${short(a[0])}</th>${big.map(b => h`<td class="r" style="background:${a[1] === b[1] ? 'var(--head)' : heat(-m.C[a[1]][b[1]], 1)}${a[1] === b[1] ? '' : ';color:var(--cink)'}">${a[1] === b[1] ? '·' : two(m.C[a[1]][b[1]])}</td>`)}</tr>`)}</tbody></table></div>
        ${tw.length ? msg(`Quasi doppioni: ${tw.map(x => `${nm(x)} (${two(x[2])})`).join(', ')}. Averli insieme diversifica poco.`) : msg('Nessuna coppia di titoli quasi doppioni.')}${n > 2 ? msg(`La coppia che si compensa di più: ${nm(lo)} (${two(lo[2])}).`) : ''}${msg(`Rosso: si muovono insieme. Verde: in direzioni opposte.${n > 10 ? ' Nella tabella ci sono i 10 titoli più grandi.' : ''}`)}`);
    },
  },
  limiti: {
    html: () => { const L = limits(); return h`<div class="grid">${panel('I tuoi limiti', h`<div id="l1">${wait}</div>`, raw('<span id="rn"></span>'))}${panel('Cambia i limiti', h`<form class="f" id="lf">${inp('l-t', 'Un solo titolo, max %', plain(L.t))}${inp('l-s', 'Un solo settore, max %', plain(L.s))}${inp('l-c', 'Crypto, max %', plain(L.c))}${inp('l-v', 'Perdita in un giorno, max %', plain(L.v))}${inp('l-d', 'Calo in una crisi, max %', plain(L.d), true)}<button class="btn main">Salva</button><button type="button" class="btn" id="l-r">Valori iniziali</button></form><p class="note">I valori iniziali sono solo un punto di partenza: scegli quelli adatti a te. Il limite sul singolo titolo non vale per i fondi che contengono molti titoli.</p>`)}
      ${panel('Quanto comprare', h`<form class="f" id="cf">${inp('c-k', `Capitale (${sign()})`, '')}${inp('c-r', 'Quanto accetti di perdere %', '1')}<label class="l">Titolo<input class="in" id="c-i" placeholder="es. AAPL o BTC" autocapitalize="characters" autocorrect="off" spellcheck="false"></label><label class="l">Prezzo di acquisto<input class="in" id="c-p" inputmode="decimal"></label>${inp('c-s', 'Esci se scende del %', '8', true)}</form><div id="c-o"></div>`, 'misura della posizione')}</div>`; },
    note: 'Gli importi per rientrare sono un calcolo, non un consiglio: vendere può avere costi e tasse. Uscire a un prezzo stabilito non è garantito, perché un titolo può aprire molto più in basso. Blackglass non invia ordini.',
    once(ctx, get, el) {
      const keys = ['t', 's', 'c', 'v', 'd']; $('#lf', ctx.el).onsubmit = e => { e.preventDefault(); const o = {}; for (const k of keys) { const v = parse($('#l-' + k, ctx.el).value); if (!(v > 0 && v <= 100)) return ctx.toast('I limiti vanno da 0 a 100.'); o[k] = v; } S.rlim = o; save(); this.draw(get(), el); ctx.toast('Limiti salvati'); };
      $('#l-r', ctx.el).onclick = () => { delete S.rlim; save(); for (const k of keys) $('#l-' + k, ctx.el).value = LIM[k]; this.draw(get(), el); ctx.toast('Limiti salvati'); };
      const q = i => $('#' + i, ctx.el), m = get(); q('c-k').value = String(Math.round(m.tot)); let typed = false; q('c-p').oninput = () => { typed = q('c-p').value !== ''; };
      const calc = () => {
        const K = parse(q('c-k').value), r = parse(q('c-r').value), p = parse(q('c-p').value), s = parse(q('c-s').value), id = q('c-i').value.trim() && resolveId(q('c-i').value), m = get(), fx = id && m.rate(id), box = q('c-o'); if (!(K > 0 && r > 0 && p > 0 && s > 0 && s <= 100)) return put(box, msg('Scrivi un titolo o un prezzo per vedere il risultato.'));
        const f = fx || 1, lose = K * r / 100, val = lose / (s / 100), n = val / (p * f), lim = limits().t, w = val / K, cur = id ? ccyOf(id) : S.ccy, qt = n >= 100 || !id || isStock(id) ? Math.floor(n) : n;
        put(box, h`<div class="res"><span>Quantità massima</span><b>${num(qt, qt % 1 ? 4 : 0)}</b></div><div class="kv">${kv([['Valore della posizione', cash(qt * p * f)], ['Peso sul capitale', per(qt * p * f / K)], ['Prezzo di uscita', `${num(p * (1 - s / 100), p < 1 ? 4 : 2)} ${cur}`], ['Perdita se esci lì', cash(-qt * p * f * s / 100)]])}</div>${w * 100 > lim && !(id && fund(id)) ? msg(`Supera il tuo limite per un solo titolo (${num(lim, lim % 1 ? 1 : 0)}%): la quantità che lo rispetta è ${num(K * lim / 100 / (p * f), id && isX(id) ? 4 : 0)}.`) : ''}`);
      };
      let asked = ''; const price = () => { const id = q('c-i').value.trim() && resolveId(q('c-i').value); if (id && id !== asked) { asked = id; ctx.want([...m.ids, id]); typed = false; q('c-p').value = ''; } const p = id && quotes.get(id)?.p; if (p && !typed) { const v = num(p, p < 1 ? 6 : 2).replace(/\s/g, ''); if (q('c-p').value !== v && document.activeElement !== q('c-p')) { q('c-p').value = v; } } calc(); }; this.price = price;
      q('cf').oninput = e => { if (e.target.id !== 'c-i') calc(); }; q('c-i').onchange = price; q('cf').onsubmit = e => { e.preventDefault(); price(); }; calc();
    },
    draw(m, el) {
      const C = checks(m), bad = C.filter(c => c.s === 'low').length; el('#rn').textContent = bad ? (bad === 1 ? '1 superato' : `${bad} superati`) : 'tutti rispettati';
      put(el('#l1'), h`<table class="lines"><tbody>${C.map(c => h`<tr><td>${mark(c.s)}<b>${c.n}</b><small>${c.what}</small><span class="lim"><i class="${c.s}" style="width:${Math.min(100, c.v / c.lim * 80)}%"></i></span>${c.fix ? h`<small>Per rientrare: ${c.fix[2] ? 'tenere in contanti circa' : 'spostare su altro circa'} ${cash(c.fix[0])}${c.fix[1] ? ` (${num(c.fix[0] / m.px(c.fix[1]), c.fix[0] / m.px(c.fix[1]) < 10 ? 2 : 0)} ${short(c.fix[1])})` : ''}</small>` : ''}</td><td class="r"><b class="${c.s === 'low' ? 'down' : ''}">${per(c.v)}</b><small>limite ${per(c.lim, c.lim * 100 % 1 ? 1 : 0)}</small></td></tr>`)}</tbody></table>`); this.price?.();
    },
  },
  ottimizza, indice,
};

export async function rischio(ctx, args) {
  ctx.title('Risk management'); const es = senza() && !S.positions.length, demo = es || args.includes('esempio'), key = args.find(a => a !== 'esempio' && PAGES[a]) || '', src = demo ? ESEMPIO : S.positions, pos = {}, cost = {}; for (const p of src) { const q = pos[p.id] || 0; cost[p.id] = ((cost[p.id] || 0) * q + p.cost * p.qty) / (q + p.qty); pos[p.id] = q + p.qty; } const ids = Object.keys(pos);
  if (!ids.length) return void (ctx.el.innerHTML = h`${tabs(PORT, 'rischio')}${panel('Risk management', h`<p class="err">Aggiungi almeno una posizione per vedere il rischio del portafoglio, l'esposizione per titolo e la diversificazione.</p><div class="acts pad"><a class="btn main" href="#portafoglio">Aggiungi una posizione</a><a class="btn" href="#rischio/esempio">Prova con un esempio</a></div>`)}`);
  const sfx = demo ? '/esempio' : '', page = Object.create(PAGES[key]);
  ctx.el.innerHTML = h`${tabs(PORT, 'rischio')}<div class="tabs seg">${TAB.map(([k, n]) => h`<a href="#rischio${k ? '/' + k : ''}${sfx}" ${k === key ? raw('aria-current="page"') : ''}>${n}</a>`)}</div>${demo ? h`<section><p class="note">Portafoglio di esempio, non il tuo. ${es ? h`<span>Prezzi del ${day(DAY)}.</span> ` : ''}<a href="#portafoglio" style="text-decoration:underline">Inserisci le tue posizioni</a></p></section>` : ''}<div id="rw"></div>${page.html()}<section class="after"><p class="note">${page.note}</p></section>`;
  $('.seg [aria-current]', ctx.el)?.scrollIntoView({ block: 'nearest', inline: 'center' }); ctx.want([...ids, 'SPY']); const el = s => $(s, ctx.el);
  const ns = ids.filter(isStock).length, slow = ns > 7 && setTimeout(() => { if (ctx.alive()) put(el('#rw'), h`<section>${msg(`Sto scaricando un anno di prezzi per ${ns} titoli. La fonte gratuita ne dà 8 al minuto: la prima volta servono circa ${Math.ceil(ns / 8)} minuti, poi restano in memoria.`)}</section>`); }, 2500);
  const G = await gather(ctx, ids, (a, b) => { if (ctx.alive() && el('#rn')) el('#rn').textContent = `${a} di ${b} titoli pronti`; }, es); clearTimeout(slow); const F = await cambi(src, es && G.es ? G.hist : undefined); if (!ctx.alive()) return;
  const A = prepare(G), fail = e => { el('#rn').textContent = ''; ctx.el.querySelectorAll('.grid').forEach(g => { g.innerHTML = panel('Dati non disponibili', errBox(e)); }); }; if (A.err) return el('#rn') && fail(A.err);
  const get = () => { const m = model(G, A, pos, cost); if (m) { m.demo = demo; m.nofx = i => !F.ok && ccyOf(i) !== S.ccy || src.some(p => p.id === i && manca(p)); m.paid = i => src.filter(p => p.id === i).reduce((a, p) => a + costo(p, F, m.rate).c, 0); m.rate = i => { const c = ccyOf(i); return c === S.ccy ? 1 : G.fx ? G.fx.now[S.ccy] / G.fx.now[c] : null; }; } return m; }; let m = get(); if (!m) return fail(need('I cambi non sono disponibili in questo momento. Riprova tra poco.')); const now = () => m;
  put(el('#rw'), A.lost.length || A.mixed && !A.fxIn ? h`<section>${A.lost.length ? msg(`Non inclusi per mancanza di storico: ${A.lost.map(short).join(', ')}.${G.bad[A.lost[0]]?.kind === 'manca-td' ? ' Serve la chiave gratuita Twelve Data.' : ''}`) : ''}${A.mixed && !A.fxIn ? msg('Storico dei cambi non disponibile: il rischio di cambio non è compreso.') : ''}</section>` : '');
  page.once(ctx, now, el); page.draw(m, el); ctx.live(() => { m = get() || m; page.draw(m, el); }, 4000);
}
