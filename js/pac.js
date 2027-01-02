// Piano di accumulo (PAC): proiezione futura e prova sul passato.
import { S, save, isX, isFx, ccyOf, h, raw, num, LOC, LANG } from './store.js';
import { candles, OLD } from './api.js';
import { $, sgn, panel, wait, put, kv, parse, resolveId, nameOf } from './views.js';
import { xy, show, msg, css, last } from './dash.js';
import { inp, txt, sel, tabs, short, need } from './pro.js';

const TAX = [['26', '26% (azioni, ETF)'], ['12.5', '12,5% (titoli di Stato)'], ['33', '33% (crypto)'], ['0', 'Non calcolarle']], TAB = [['pac', 'Nel futuro'], ['pac/passato', 'Sul passato']];
// "10.000" scritto all'italiana vale diecimila.
const euro = t => LANG === 'en' ? parse(t) : parse(/^\d{1,3}(\.\d{3})+$/.test(t.trim()) ? t.replace(/\./g, '') : t);
const net = (v, paid, tax) => v - Math.max(0, v - paid) * tax / 100;
const cur = c => c === 'EUR' ? ' €' : c === 'USD' ? ' $' : ' ' + c, P1 = v => num(v * 100, 1, true) + '%';

// Numeri casuali ripetibili: con gli stessi valori il risultato non cambia a ogni tocco.
function normals(seed) {
  const u = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; let k = null;
  return () => { if (k !== null) { const r = k; k = null; return r; } const a = Math.sqrt(-2 * Math.log(1 - u())), b = 2 * Math.PI * u(); k = a * Math.sin(b); return a * Math.cos(b); };
}
const paidIn = (p, m) => p.rate * (1 + p.grow / 100) ** Math.floor(m / 12);
// Andamento con lo stesso rendimento ogni anno: valore e versato alla fine di ogni mese.
export function plan(p, months = p.years * 12) {
  const g = ((1 + p.ret / 100) * (1 - p.cost / 100)) ** (1 / 12), V = [p.init], C = [p.init]; let v = Math.max(0, p.init - (p.init > 0 ? p.fee : 0)), c = p.init;
  for (let m = 0; m < months; m++) { const r = paidIn(p, m); c += r; v = (v + (r > 0 ? r - p.fee : 0)) * g; V.push(v); C.push(c); } return { V, C };
}
let simKey, simLast;
export function simulate(p, N = 2000) {
  const key = [p.init, p.rate, p.years, p.ret, p.vol, p.cost, p.fee, p.grow, N].join(); if (key === simKey) return simLast;
  const mu = Math.log((1 + p.ret / 100) * (1 - p.cost / 100)) / 12, sg = p.vol / 100 / Math.sqrt(12), z = normals(20260101), X = new Float64Array(N).fill(Math.max(0, p.init - (p.init > 0 ? p.fee : 0))), out = [];
  for (let m = 0; m < p.years * 12; m++) { const r = paidIn(p, m), a = r > 0 ? r - p.fee : 0; for (let i = 0; i < N; i++) X[i] = (X[i] + a) * Math.exp(mu + sg * z()); if (m % 12 === 11) { const s = Float64Array.from(X).sort(), q = f => s[Math.floor(f * (N - 1))]; out.push([q(.1), q(.5), q(.9)]); } }
  const paid = last(plan(p).C); simKey = key; return simLast = { Q: out, loss: X.reduce((a, v) => a + (v < paid), 0) / N };
}
// Rata mensile che serve per arrivare all'obiettivo, tasse comprese.
export function rateFor(p, goal) {
  const f = rate => { const r = plan({ ...p, rate }); return net(last(r.V), last(r.C), p.tax); }; let a = 0, b = goal + p.fee; if (f(0) >= goal) return 0; for (let i = 0; i < 80; i++) { const m = (a + b) / 2; f(m) < goal ? a = m : b = m; } return b;
}
export function monthsTo(p, goal) { const r = plan(p, 720); for (let m = 0; m < r.V.length; m++) if (net(r.V[m], r.C[m], p.tax) >= goal) return m; return null; }

// Una rata all'inizio di ogni mese, comprata al prezzo di apertura.
export function history(B, { init, rate, fee }) {
  let q = 0, c = 0; const V = [], C = [], n = B.length, tot = init + rate * n, one = (tot - fee) / B[0].open;
  B.forEach((b, i) => { const x = rate + (i ? 0 : init), f = x > 0 ? fee : 0; c += x; q += (x - f) / b.open; V.push(q * b.close); C.push(c); });
  let lo = -.99, hi = 1; const end = last(V), fv = r => { let s = 0; for (let i = 0; i < n; i++) s = (s + rate + (i ? 0 : init)) * (1 + r); return s; }; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; fv(m) < end ? lo = m : hi = m; }
  return { V, C, one: B.map(b => one * b.close), q, avg: c / q, irr: (1 + lo) ** 12 - 1, low: Math.min(...V.map((v, i) => v / C[i] - 1)) };
}

const TYPES = [['3', '5', 'Prudente'], ['5', '10', 'Bilanciato'], ['7', '15', 'Azionario']];
export async function pac(ctx, [a, b]) {
  if (a) return passato(ctx, a === 'passato' ? b : a); ctx.title('PAC');
  const D = { init: '1000', rate: S.me?.rate || '200', years: '20', ret: S.me?.risk?.split('/')[0] || '5', vol: S.me?.risk?.split('/')[1] || '10', cost: '0,4', fee: '0', grow: '0', infl: '2', tax: '26', goal: '' }, F = { ...D, ...(S.pac || {}) }, U = cur(S.ccy), eu = v => num(v, 0) + U;
  ctx.el.innerHTML = h`${tabs(TAB, 'pac')}<div class="grid">${panel('Il tuo piano', h`<form class="f" id="pcf">${inp('c-init', 'Importo iniziale' + U, F.init)}${inp('c-rate', 'Rata al mese' + U, F.rate)}${inp('c-years', 'Durata in anni', F.years)}${inp('c-goal', 'Obiettivo' + U + ' (facoltativo)', F.goal)}<div class="tabs full" style="margin:0">${TYPES.map(([r, v, n]) => h`<button type="button" data-pt="${r}/${v}">${n}</button>`)}</div>${inp('c-ret', 'Rendimento annuo %', F.ret)}${inp('c-vol', 'Oscillazione annua %', F.vol)}${inp('c-cost', 'Costi annui %', F.cost)}${inp('c-fee', 'Commissione a rata' + U, F.fee)}${inp('c-grow', 'Aumento rata ogni anno %', F.grow)}${inp('c-infl', 'Inflazione %', F.infl)}<label class="l full">Tasse sul guadagno${sel('c-tax', TAX, F.tax)}</label></form>`)}
    ${panel('Quanto potresti avere', raw('<div class="res"><span id="c-n"></span><b id="c-o">–</b></div><div id="c-ch"></div><div class="kv" id="c-k"></div><div id="c-g"></div>'), 'grafico prima delle tasse')}
    ${panel('Se va meglio o peggio', raw('<div id="c-s"></div>'), 'alla fine, dopo le tasse')}${panel('Anno per anno', raw('<div class="scroll" id="c-t"></div>'), 'prima delle tasse')}</div>
    <section><p class="note">Sono simulazioni, non previsioni: Prudente, Bilanciato e Azionario sono ipotesi di partenza, puoi cambiare ogni valore. Gli scenari vengono da 2.000 andamenti casuali e i crolli veri possono essere peggiori. Nei costi annui metti spese del fondo e imposta di bollo (0,2%). Verifica le tasse per il tuo caso: qui si pagano una sola volta, alla fine.</p></section>`;
  const K = Object.keys(D); let t = 0;
  const calc = () => {
    for (const k of K) F[k] = $('#c-' + k).value; S.pac = { ...F }; save(); const p = Object.fromEntries(K.map(k => [k, F[k].trim() === '' ? 0 : k === 'tax' ? +F.tax : (['init', 'rate', 'goal', 'fee'].includes(k) ? euro : parse)(F[k])])), bad = K.some(k => !isFinite(p[k])) ? 'Controlla i valori: servono solo numeri.' : !(p.years >= 1 && p.years <= 50) || p.years % 1 ? 'La durata va da 1 a 50 anni interi.' : p.init < 0 || p.rate < 0 || !(p.init + p.rate > 0) ? 'Inserisci un importo iniziale o una rata.' : p.fee < 0 || (p.rate > 0 && p.fee >= p.rate) || (p.init > 0 && p.fee >= p.init) ? 'La commissione deve essere più bassa della rata.' : p.ret < -50 || p.ret > 50 || p.vol < 0 || p.vol > 100 || p.cost < 0 || p.cost > 20 || Math.abs(p.grow) > 50 || p.infl < -10 || p.infl > 50 ? 'Uno dei valori in percentuale è troppo alto o troppo basso.' : null;
    document.querySelectorAll('[data-pt]').forEach(x => x.setAttribute('aria-pressed', x.dataset.pt === `${p.ret}/${p.vol}`));
    if (bad) { $('#c-o').textContent = '–'; $('#c-n').textContent = ''; ['#c-k', '#c-s', '#c-t', '#c-g'].forEach(x => put($(x), '')); put($('#c-k'), msg(bad)); return; }
    const r = plan(p), s = simulate(p), v = last(r.V), c = last(r.C), n = net(v, c, p.tax), free = last(plan({ ...p, cost: 0, fee: 0 }).V), real = x => x / (1 + p.infl / 100) ** p.years, Y = [...Array(p.years + 1).keys()], q = k => Y.map(y => [y, y ? s.Q[y - 1][k] : r.V[0]]);
    $('#c-n').textContent = `Dopo ${p.years} ${p.years > 1 ? 'anni' : 'anno'}${p.tax ? ', tasse pagate' : ''}`; $('#c-o').textContent = eu(n);
    xy(ctx, $('#c-ch'), { h: 240, name: 'Valore del piano anno per anno', series: [{ name: 'Centrale', color: css('--s1'), zero: true, pts: Y.map(y => [y, r.V[y * 12]]) }, { name: 'Peggio', color: css('--s2'), pts: q(0) }, { name: 'Meglio', color: css('--s3'), pts: q(2) }, { name: 'Versato', color: css('--s5'), pts: Y.map(y => [y, r.C[y * 12]]) }], xf: x => num(x, x % 1 ? 1 : 0) + (LANG === 'en' ? 'y' : 'a'), xl: x => 'Anno ' + num(x, 0), yf: x => Math.abs(x) >= 1e6 ? num(x / 1e6, x % 1e6 ? 1 : 0) + ' mln' : Math.abs(x) >= 1e4 ? num(x / 1e3, 0) + ' mila' : num(x, 0) });
    put($('#c-k'), kv([['Versato', eu(c)], ['Guadagno', num(n - c, 0, true) + U], ['Tasse', eu(v - n)], ['Peso dei costi', eu(free - v)], ['In soldi di oggi', eu(real(n))], ['Ogni 100 versati', num(n / c * 100, 0)]]));
    if (p.goal > 0) { const x = rateFor(p, p.goal), m = monthsTo(p, p.goal), tm = m == null ? 'non basta nemmeno in 60 anni' : m === 0 ? 'ci sei già' : `ci arrivi in circa ${m < 12 ? m + (m === 1 ? ' mese' : ' mesi') : num(m / 12, m % 12 ? 1 : 0) + (m === 12 ? ' anno' : ' anni')}`; put($('#c-g'), h`<p class="txt"><b>Obiettivo ${eu(p.goal)}.</b> ${x === 0 ? `Per arrivarci in ${p.years} anni basta l'importo iniziale.` : h`Per arrivarci in ${p.years} ${p.years > 1 ? 'anni' : 'anno'} servono circa <b>${eu(Math.ceil(x))} al mese</b>.`} Con il tuo piano ${tm}.</p>`); } else put($('#c-g'), '');
    const e = last(s.Q).map(x => net(x, c, p.tax)); put($('#c-s'), h`<table class="lines"><tbody>${[['Meglio', 'va così o meglio in 1 caso su 10', e[2]], ['Nel mezzo', 'metà dei casi sopra, metà sotto', e[1]], ['Peggio', 'va così o peggio in 1 caso su 10', e[0]]].map(([x, d, w]) => h`<tr><td><b>${x}</b><small>${d}</small></td><td class="r"><b>${eu(w)}</b><small class="${sgn(w - c)}">${num(w - c, 0, true)}${U}</small></td></tr>`)}</tbody></table>${msg(`Probabilità di finire con meno di quanto hai versato: ${s.loss > 0 && s.loss < .005 ? 'meno dell\'1' : num(s.loss * 100, 0)}%.`)}`);
    const st = Math.ceil(p.years / 10), R = Y.filter(y => y && (y % st === 0 || y === p.years)); put($('#c-t'), h`<table><thead><tr><th>Anno<th class="r">Versato<th class="r">Valore<th class="r">Guadagno</tr></thead><tbody>${R.map(y => { const w = r.V[y * 12], k = r.C[y * 12]; return h`<tr><td>${y}</td><td class="r">${eu(k)}</td><td class="r"><b>${eu(w)}</b></td><td class="r ${sgn(w - k)}">${num(w - k, 0, true)}${U}</td></tr>`; })}</tbody></table>`);
  };
  $('#pcf').onsubmit = e => { e.preventDefault(); $(':focus')?.blur(); }; $('#pcf').oninput = () => { clearTimeout(t); t = setTimeout(() => ctx.alive() && calc(), 150); };
  ctx.click(x => { const d = x.closest('[data-pt]')?.dataset.pt; if (!d) return; [$('#c-ret').value, $('#c-vol').value] = d.split('/'); calc(); }); calc();
}

async function passato(ctx, pre) {
  ctx.title('PAC sul passato'); const F = { id: S.keys.td ? 'SPY' : 'X:BTCUSDT', init: '0', rate: '200', fee: '0', years: '5', tax: '26', ...(S.pacp || {}) }; const was = S.pacp && isX(S.pacp.id); if (pre) F.id = resolveId(pre) || F.id; const id = F.id; if (was !== isX(id)) F.tax = isX(id) ? '33' : '26'; const U = cur(ccyOf(id)), eu = v => num(v, 0) + U; let B = null;
  ctx.el.innerHTML = h`${tabs(TAB, 'pac/passato')}<div class="grid">${panel('Se avessi iniziato allora', h`<form class="f" id="phf">${txt('h-id', 'Titolo', short(id))}${inp('h-init', 'Importo iniziale' + U, F.init)}${inp('h-rate', 'Rata al mese' + U, F.rate)}<label class="l">Partenza${sel('h-years', [[1, '1 anno fa'], [3, '3 anni fa'], [5, '5 anni fa'], [10, '10 anni fa'], [15, '15 anni fa'], [20, '20 anni fa']], F.years)}</label>${inp('h-fee', 'Commissione a rata' + U, F.fee)}<label class="l full">Tasse sul guadagno${sel('h-tax', TAX, F.tax)}</label></form>`)}
    ${panel('Risultato', h`<div class="res"><span>Oggi avresti</span><b id="h-o">–</b></div><div id="h-ch">${wait}</div><div class="kv" id="h-k"></div><div id="h-m"></div>`, nameOf(id) || short(id))}${panel('A rate o tutto subito?', raw('<div id="h-p"></div>'), 'stessi soldi, dopo le tasse')}${panel('E partendo in altri mesi?', raw('<div id="h-w"></div>'), 'dopo le tasse')}</div>
    <section><p class="note">Compra all'inizio di ogni mese al prezzo di apertura. I dividendi non sono contati, quindi per azioni ed ETF che li pagano il risultato vero sarebbe un po' più alto.${ccyOf(id) === 'EUR' ? '' : ' I conti sono nella valuta del titolo: il cambio con l\'euro può cambiare il risultato.'} Il passato non garantisce il futuro.</p></section>`;
  const calc = () => {
    for (const k of ['init', 'rate', 'fee', 'years', 'tax']) F[k] = $('#h-' + k).value; S.pacp = { ...F, id }; save(); if (!B) return; const [init, rate, fee] = [F.init, F.rate, F.fee].map(x => x.trim() === '' ? 0 : euro(x)), tax = +F.tax;
    if (![init, rate, fee].every(x => x >= 0) || !(init + rate > 0) || (rate > 0 && fee >= rate) || (init > 0 && fee >= init + rate)) { $('#h-o').textContent = '–'; put($('#h-m'), msg('Inserisci una rata o un importo iniziale, più alti della commissione.')); return; }
    const want = +F.years * 12, n = Math.min(want, B.length), L = B.slice(-n), p = { init, rate, fee }, r = history(L, p), v = last(r.V), c = last(r.C), w = net(v, c, tax), o = net(last(r.one), c, tax), T = i => L[i].time * 1000;
    $('#h-o').textContent = eu(w); put($('#h-m'), n < want ? msg(`Storico disponibile solo da ${new Date(T(0)).toLocaleDateString(LOC, { month: 'long', year: 'numeric' })}: ho usato quello.`) : '');
    xy(ctx, $('#h-ch'), { h: 240, name: 'Valore del piano di accumulo nel passato', series: [{ name: 'A rate', color: css('--s1'), zero: true, pts: r.V.map((x, i) => [T(i), x]) }, { name: 'Tutto subito', color: css('--s2'), pts: r.one.map((x, i) => [T(i), x]) }, { name: 'Versato', color: css('--s5'), pts: r.C.map((x, i) => [T(i), x]) }], xf: x => new Date(x).toLocaleDateString(LOC, { month: 'short', year: '2-digit' }), yf: x => Math.abs(x) >= 1e6 ? num(x / 1e6, 1) + ' mln' : Math.abs(x) >= 1e4 ? num(x / 1e3, 0) + ' mila' : num(x, 0) });
    put($('#h-k'), kv([['Versato', eu(c)], ['Guadagno', num(w - c, 0, true) + U], ['Tasse', eu(v - w)], ['Rendimento annuo', P1(r.irr)], ['Prezzo medio', num(r.avg)], ['Prezzo di oggi', num(last(L).close)], ['Momento peggiore', P1(Math.min(0, r.low))], ['Rate versate', String(rate > 0 ? n : 0)]]));
    put($('#h-p'), h`<table class="lines"><tbody>${[['A rate', 'un po\' ogni mese', w], ['Tutto subito', eu(c) + ' il primo giorno', o]].map(([a, d, x]) => h`<tr><td><b>${a}</b><small>${d}</small></td><td class="r"><b>${eu(x)}</b><small class="${sgn(x - c)}">${P1(x / c - 1)}</small></td></tr>`)}</tbody></table>${msg(Math.abs(w - o) / c < .01 ? 'Il risultato sarebbe stato quasi uguale.' : w > o ? 'Qui le rate hanno reso di più, perché i prezzi sono scesi dopo la partenza.' : 'Qui sarebbe stato meglio investire tutto subito. Le rate però riducono il rischio di partire nel momento sbagliato.')}`);
    const W = []; for (let i = 0; i + n <= B.length; i++) { const x = history(B.slice(i, i + n), p); W.push({ t: B[i].time * 1000, g: net(last(x.V), c, tax) / c - 1 }); } const M = x => new Date(x).toLocaleDateString(LOC, { month: 'short', year: 'numeric' }), Z = [...W].sort((a, b) => a.g - b.g);
    put($('#h-w'), W.length < 12 ? msg('Lo storico non basta per provare altre partenze. Scegli una durata più breve.') : h`<table class="lines"><tbody>${[['Partenza migliore', Z.at(-1)], ['Nel mezzo', Z[Z.length >> 1]], ['Partenza peggiore', Z[0]]].map(([a, x]) => h`<tr><td><b>${a}</b><small>${a === 'Nel mezzo' ? 'metà sopra, metà sotto' : M(x.t)}</small></td><td class="r"><b class="${sgn(x.g)}">${P1(x.g)}</b></td></tr>`)}</tbody></table>${msg(`${W.length} partenze possibili, sempre con ${n} rate: in guadagno ${W.filter(x => x.g > 0).length} volte (${num(W.filter(x => x.g > 0).length / W.length * 100, 0)}%). I periodi si sovrappongono, quindi non sono prove indipendenti.`)}`);
  };
  $('#phf').onsubmit = e => { e.preventDefault(); $(':focus')?.blur(); }; $('#phf').oninput = e => { if (e.target.id !== 'h-id') calc(); };
  $('#phf').onchange = e => { if (e.target.id !== 'h-id') return; const n = resolveId(e.target.value); if (n && n !== id) ctx.go('#pac/passato/' + encodeURIComponent(n)); };
  show(ctx, $('#h-ch'), async () => { if (isFx(id)) throw need('Il PAC si può provare su azioni, ETF e crypto, non sui cambi.'); const c = await candles(id, 'Max', ctx.alive, OLD); return { v: c, fresh: c.fresh }; }, c => { const L = c.bars.filter(b => b.open > 0 && b.close > 0); if (L.length < 6) throw need('Storico troppo breve per questo titolo.'); if (!$('#h-ch')._o) $('#h-ch').textContent = ''; B = L; calc(); });
}
