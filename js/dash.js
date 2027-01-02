// Dashboard: quadro generale, volatilità, analisi e book.
import { S, save, isX, label, h, raw, num, price, pct, big, hms, LOC } from './store.js';
import { api, bn, dr, candles, quotes, OLD } from './api.js';
import { multi, css } from './charts.js';
import { option } from './calc.js';
import { $, $$, sgn, panel, wait, errBox, put, fill, pool, cell, href, nameOf, heat, kv, newsRows, cleanNews, loadFx, IDX, WORLD, COMM, BONDS, SECT, CRY, UNI, FXP, NAMES, resolveId } from './views.js';

const D = 864e5, TABS = { quadro: 'Quadro', volatilita: 'Volatilità', analisi: 'Analisi', book: 'Book', mie: 'Le mie' };
export { css };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), last = a => a[a.length - 1];
const dm = t => new Date(t).toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
// Numeri corti per assi e riquadri.
export const ax = v => num(v, Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 10 ? 1 : 4), pa = v => num(v, Number.isInteger(+v.toFixed(6)) ? 0 : 1) + '%';
export const msg = t => h`<p class="note">${t}</p>`;

// ---- Grafico SVG leggero: linee, aree, barre, aree impilate. Si legge scorrendo il dito. ----
const live = new Set(); addEventListener('resize', () => live.forEach(f => f()));
function nice(a, b, n = 4) { const s = (b - a) / n || 1, p = 10 ** Math.floor(Math.log10(s)), k = [1, 2, 2.5, 5, 10].find(m => m * p >= s) * p, o = []; for (let v = Math.ceil(a / k - 1e-9) * k; v <= b + k * 1e-6; v += k) o.push(+v.toPrecision(12)); return o; }
export function xy(ctx, el, o) {
  if (!el) return; for (const s of o.series) s.pts = s.pts.filter(p => isFinite(p[0]) && isFinite(p[1])); o.series = o.series.filter(s => s.pts.length);
  if (!o.series.length) { if (!el._xy) el.innerHTML = msg('Dati non disponibili in questo momento.'); return; } el._o = o; if (el._xy) return el._xy();
  let sel = null; el.classList.add('xy'); el.innerHTML = '<div class="legend"></div><svg role="img"></svg>'; const lg = el.firstChild, svg = el.lastChild; let X, W;
  const draw = () => {
    const o = el._o; W = el.clientWidth; if (!W) return; const H = o.h || 210, L = 8, R = 52, T = 8, B = 24, xs = o.series.flatMap(s => s.pts.map(p => p[0])), all = o.series.flatMap(s => s.pts.map(p => p[1])).concat(o.series.some(s => s.type === 'bar' || s.type === 'stack' || s.zero) ? [0] : []).concat(o.inc || []);
    if (!xs.length) return; const [x0, x1] = o.xd || [Math.min(...xs), Math.max(...xs)]; let y0 = Math.min(...all), y1 = Math.max(...all); const pad = (y1 - y0 || Math.abs(y1) || 1) * .06; if (y0 !== 0) y0 -= pad; if (y1 !== 0) y1 += pad; if (y0 === y1) y1 = y0 + 1;
    X = v => L + (v - x0) / (x1 - x0 || 1) * (W - L - R); const Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B), f = n => n.toFixed(1), line = p => p.map((q, i) => (i ? 'L' : 'M') + f(X(q[0])) + ' ' + f(Y(q[1]))).join('');
    let g = nice(y0, y1).map(v => `<line x1="${L}" x2="${W - R}" y1="${f(Y(v))}" y2="${f(Y(v))}" class="gr"/><text x="${W - R + 6}" y="${f(Y(v) + 4)}">${o.yf(v)}</text>`).join('');
    let px = -99; for (const [v, t] of (o.xt || nice(x0, x1).map(v => [v, o.xf(v)]))) { const x = X(v), w = String(t).length * 6.2; if (x - w / 2 < px + 6 || x > W - R + 10) continue; px = Math.max(L, x - w / 2) + w; g += `<text x="${f(clamp(x, L + w / 2, W - R + 8))}" y="${H - 7}" text-anchor="middle">${t}</text>`; }
    if (o.h0) g += o.h0(X, Y, W - L - R, L);
    let under = null;
    for (const s of o.series) {
      if (s.type === 'bar') { const bw = Math.max(1, (W - L - R) / s.pts.length - 2); g += s.pts.map(p => `<rect x="${f(X(p[0]) - bw / 2)}" width="${f(bw)}" y="${f(Math.min(Y(p[1]), Y(0)))}" height="${f(Math.max(.5, Math.abs(Y(p[1]) - Y(0))))}" rx="${Math.min(3, bw / 3)}" fill="${p[2] || s.color}"/>`).join(''); }
      else if (s.type === 'stack') { const lo = under || s.pts.map(p => [p[0], 0]); g += `<path d="${line(s.pts)}${line([...lo].reverse()).replace('M', 'L')}Z" fill="${s.color}" stroke="${css('--panel')}" stroke-width="1"/>`; under = s.pts; }
      else g += (s.type === 'area' ? `<path d="${line(s.pts)}L${f(X(last(s.pts)[0]))} ${f(Y(Math.max(y0, 0)))}L${f(X(s.pts[0][0]))} ${f(Y(Math.max(y0, 0)))}Z" fill="${s.color}" opacity=".22"/>` : '') + `<path d="${line(s.pts)}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>` + (s.dots ? s.pts.map(p => `<circle cx="${f(X(p[0]))}" cy="${f(Y(p[1]))}" r="4" fill="${s.color}" stroke="${css('--panel')}" stroke-width="2"/>`).join('') : '');
    }
    for (const m of o.marks || []) g += `<line x1="${f(X(m[0]))}" x2="${f(X(m[0]))}" y1="${T}" y2="${H - B}" class="mk"/><text x="${f(clamp(X(m[0]) + 5, 0, W - R - 40))}" y="${T + 10}" class="mt">${m[1]}</text>`;
    const at = sel == null ? null : o.series[0].pts.reduce((a, p) => Math.abs(X(p[0]) - sel) < Math.abs(X(a[0]) - sel) ? p : a), v = at || o.now || last(o.series[0].pts);
    if (at) g += `<line x1="${f(X(at[0]))}" x2="${f(X(at[0]))}" y1="${T}" y2="${H - B}" class="cr"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.setAttribute('aria-label', o.name || 'Grafico'); svg.innerHTML = g;
    const near = s => s.pts.reduce((a, p) => Math.abs(p[0] - v[0]) < Math.abs(a[0] - v[0]) ? p : a);
    lg.innerHTML = h`<span>${o.xl ? o.xl(v[0]) : o.xf(v[0])}</span>${o.series.map(s => { const p = near(s); return h`<span>${o.series.length > 1 ? h`<i style="background:${s.color}"></i>` : ''}${s.name} <b>${(s.vf || o.yf)(s.raw ? s.raw(p[0]) : p[1])}</b></span>`; })}`;
  };
  const mv = e => { sel = e.clientX - svg.getBoundingClientRect().left; draw(); };
  svg.onpointerdown = svg.onpointermove = e => { if (e.pointerType === 'mouse' || e.type === 'pointerdown' || e.buttons) mv(e); }; svg.onpointerleave = () => { sel = null; draw(); };
  el._xy = draw; live.add(draw); ctx.leave(() => live.delete(draw)); draw();
}
export const spark = (v, up, w = 100, ht = 30, k) => { if (v.length < 2) return ''; const a = Math.min(...v), b = Math.max(...v), p = v.map((y, i) => `${(i / (v.length - 1) * w).toFixed(1)} ${(2 + (1 - (y - a) / (b - a || 1)) * (ht - 4)).toFixed(1)}`).join('L'), c = `var(${k || (up ? '--up' : '--down')})`; return raw(`<svg class="sp" viewBox="0 0 ${w} ${ht}" preserveAspectRatio="none" aria-hidden="true"><path d="M${p}L${w} ${ht}L0 ${ht}Z" fill="${c}" opacity=".18"/><path d="M${p}" fill="none" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`); };
// Grafico della libreria principale, sostituito senza lasciare copie in memoria.
async function lc(ctx, el, series, hgt) { if (!el) return; const c = await multi(el, series, ctx.alive, () => el._c?.remove()); if (!c) return; el.style.height = hgt + 'px'; if (!el._l) { el._l = true; ctx.leave(() => { el._c?.remove(); el._c = null; }); } el._c = c; }
// Mostra subito i dati già visti e poi quelli nuovi, per i grafici che non sono testo.
export async function show(ctx, el, get, draw) {
  try { const r = await get(); if (!ctx.alive()) return; await draw(r.v ?? r); el.classList.remove('busy'); if (r.fresh) { el.classList.add('stale'); r.fresh.then(async () => { const n = await get(); if (!ctx.alive()) return; await draw(n.v ?? n); el.classList.remove('stale'); }, () => {}); } }
  catch (e) { if (!e.kind) console.error(e); if (ctx.alive() && !el._o && !el._c) el.innerHTML = errBox(e); }
}

// ---- Quadro ----
const GROUP = { XLK: ['AAPL', 'MSFT', 'NVDA', 'AVGO', 'ORCL', 'CRM', 'AMD', 'INTC', 'PLTR'], XLC: ['GOOGL', 'META', 'NFLX', 'DIS'], XLY: ['AMZN', 'TSLA', 'HD', 'MCD'], XLF: ['BRK.B', 'JPM', 'V', 'MA', 'BAC'], XLV: ['LLY', 'UNH', 'JNJ'], XLI: ['BA'], XLP: ['COST', 'PG', 'WMT', 'KO', 'PEP'], XLE: ['XOM'], XLB: [], XLU: [], XLRE: [] };
const SHORT = { XLK: 'Tecnologia', XLC: 'Comunic.', XLY: 'Voluttuari', XLF: 'Finanza', XLV: 'Salute', XLI: 'Industria', XLP: 'Beni base', XLE: 'Energia', XLB: 'Materiali', XLU: 'Utility', XLRE: 'Immobili' };
const ringPath = (a, b, r, R) => { const p = (t, q) => `${(200 + Math.sin(t) * q).toFixed(1)} ${(200 - Math.cos(t) * q).toFixed(1)}`, l = b - a > Math.PI ? 1 : 0; return `M${p(a, R)}A${R} ${R} 0 ${l} 1 ${p(b, R)}L${p(b, r)}A${r} ${r} 0 ${l} 0 ${p(a, r)}Z`; };
function ring() {
  const n = SECT.reduce((s, k) => s + Math.max(2, GROUP[k].length), 0); let a = 0, g = '';
  const v = id => quotes.get(id)?.pct, col = id => v(id) == null ? css('--neutral') : heat(v(id), 3);
  for (const k of SECT) {
    const w = Math.max(2, GROUP[k].length) / n * Math.PI * 2, m = a + w / 2, L = GROUP[k], R = L.length ? 148 : 196, x = 200 + Math.sin(m) * (R + 66) / 2, y = 200 - Math.cos(m) * (R + 66) / 2; let deg = m * 180 / Math.PI; deg = deg > 180 ? deg - 270 : deg - 90; if (m < Math.PI) deg = m * 180 / Math.PI - 90;
    g += h`<a href="${href(k)}" aria-label="${NAMES[k]} ${pct(v(k))}"><path d="${ringPath(a, a + w, 66, R)}" fill="${col(k)}"/><text transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${deg.toFixed(1)})"><tspan x="0" dy="-2">${SHORT[k]}</tspan><tspan x="0" dy="14" class="n">${pct(v(k))}</tspan></text></a>`;
    L.forEach((id, i) => { const b = a + w * i / L.length, c = a + w * (i + 1) / L.length, q = (b + c) / 2; g += h`<a href="${href(id)}" aria-label="${id} ${pct(v(id))}"><path d="${ringPath(b, c, 150, 196)}" fill="${col(id)}"/><text class="s" transform="translate(${(200 + Math.sin(q) * 173).toFixed(1)} ${(200 - Math.cos(q) * 173).toFixed(1)}) rotate(${(q < Math.PI ? q * 180 / Math.PI - 90 : q * 180 / Math.PI + 90).toFixed(1)})" dy="4">${id}</text></a>`; });
    a += w;
  }
  return h`<svg class="ring" viewBox="0 0 400 400">${raw(g)}<text x="200" y="194" class="c">S&P 500</text><text x="200" y="218" class="c b">${pct(v('SPY'))}</text></svg>`;
}
async function quadro(ctx, box) {
  const TILE = ['SPY', 'QQQ', 'GLD', 'TLT', ...CRY.slice(0, 4)], line = {}, SETS = [['Azioni nel mondo', [...IDX, ...WORLD]], ['Materie prime', COMM], ['Obbligazioni', BONDS], ['Cambi', FXP.map(p => 'FX:' + p)], ['Crypto, 24 ore', CRY]];
  box.innerHTML = h`<div class="tiles" id="kt"></div><p class="cap">Linee: ultimi 60 giorni. Percentuale: oggi.</p><div class="grid">
    ${panel('Settori e titoli di oggi', h`${raw('<div id="rg"></div>')}${msg('Anello interno: i settori. Anello esterno: i titoli principali. Gli spicchi non indicano il peso. Tocca per aprire.')}`, 'verde sale, rosso scende')}
    ${panel('Migliori e peggiori', raw('<div class="two" id="lead"></div>'), 'tra 32 grandi titoli USA')}
    ${panel('Movimenti nel mondo', raw('<div id="wm"></div>'), 'variazione del giorno')}
    ${panel('Ultime notizie', h`<div id="dn">${wait}</div>`, raw('<a href="#notizie">Tutte</a>'))}
    ${panel('Altre viste', h`<div class="fn">${[['#calendario/macro', 'Calendario forex', 'Calendario dal vivo'], ['#multigrafico', 'Multigrafico', 'Fino a sei grafici insieme'], ['#mappa', 'Mappa del mercato', 'Riquadri per peso'], ['#mappamondo', 'Mappamondo', 'Aerei, treni e navi']].map(([a, b, c]) => h`<a href="${a}"><b>${b}</b><span>${c}</span></a>`)}</div>`)}</div>`;
  ctx.want([...new Set([...TILE, ...SECT, ...IDX, ...COMM, ...BONDS, ...WORLD, ...UNI, ...CRY])]);
  const draw = () => {
    const q = id => quotes.get(id), P = $('#kt', box); if (!P) return;
    put(P, h`${TILE.map(id => h`<a class="tile" href="${href(id)}"><small>${nameOf(id)}</small><b>${q(id)?.p == null ? '–' : q(id).p >= 1e4 ? num(q(id).p, 0) : price(q(id).p, id)}</b><em class="${sgn(q(id)?.pct)}">${pct(q(id)?.pct)}</em>${line[id] ? spark(line[id], true, 100, 30, '--s1') : raw('<span class="sp"></span>')}</a>`)}`);
    put($('#rg', box), ring());
    const r = UNI.filter(i => q(i)?.pct != null).sort((a, b) => q(b).pct - q(a).pct), n = Math.min(8, r.length >> 1), mx = Math.max(1, ...r.map(i => Math.abs(q(i).pct))), col = (t, L) => h`<div><h3>${t}</h3>${L.map(i => h`<a href="${href(i)}"><span>${i}</span><b class="${sgn(q(i).pct)}">${pct(q(i).pct)}</b><i class="${sgn(q(i).pct)}" style="width:${Math.abs(q(i).pct) / mx * 100}%"></i></a>`)}</div>`;
    put($('#lead', box), n ? h`${col('Migliori', r.slice(0, n))}${col('Peggiori', r.slice(-n).reverse())}` : msg(S.keys.fh ? 'Carico…' : 'Disponibile con la chiave Finnhub.'));
    put($('#wm', box), h`${SETS.map(([t, L]) => h`<h3>${t}</h3><div class="hm">${[...L].sort((a, b) => (q(b)?.pct ?? -99) - (q(a)?.pct ?? -99)).map(id => h`<a href="${href(id)}" style="background:${q(id)?.pct == null ? 'var(--neutral)' : heat(q(id).pct, isX(id) ? 6 : /^FX/.test(id) ? 1 : 3)}"><span>${isX(id) || /^FX/.test(id) ? label(id).replace('/USDT', '') : nameOf(id)}</span><b>${pct(q(id)?.pct)}</b></a>`)}</div>`)}`);
  };
  draw(); const poke = ctx.live(draw, 1500); loadFx(OLD).then(() => ctx.alive() && draw(), () => {});
  const news = () => fill(ctx, '#dn', async () => newsRows(cleanNews(await api.news('general', 3)).slice(0, 8))); news(); ctx.every(60000, news);
  await pool(TILE, ctx.alive, async id => { try { const c = await candles(id, '6M', ctx.alive, OLD); line[id] = c.bars.slice(-60).map(b => b.close); poke(); } catch {} });
  if (ctx.alive() && !line.SPY && !S.keys.td) $('#kt', box).insertAdjacentHTML('afterend', String(h`<section><p class="note">Le linee di azioni ed ETF compaiono con la chiave gratuita Twelve Data, nelle Impostazioni.</p></section>`));
}

// ---- Volatilità: opzioni Deribit ----
const MES = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
export function parseOpt(n) { const m = n.match(/^([A-Z0-9_]+)-(\d+)([A-Z]{3})(\d\d)-([\dd]+)-([CP])$/); return m && { u: m[1], t: Date.UTC(2000 + +m[4], MES[m[3]], +m[2], 8), k: +m[5].replace('d', '.'), c: m[6] === 'C' }; }
// Per ogni scadenza: volatilità secondo il delta, dalle opzioni fuori dal denaro.
export function smiles(book, unit, now = Date.now()) {
  const E = new Map();
  for (const x of book) { const p = parseOpt(x.instrument_name); if (!p || p.u !== unit || !(x.mark_iv > 0) || !(x.underlying_price > 0)) continue; const F = x.underlying_price; if (p.c ? p.k < F : p.k >= F) continue; const days = (p.t - now) / D; if (days < 1.5) continue; const d = option({ S: F, K: p.k, days, vol: x.mark_iv, r: 0, div: 0, type: 'call' })?.delta; if (!(d > .01 && d < .99)) continue; let e = E.get(p.t); if (!e) E.set(p.t, e = { t: p.t, days, F, p: [] }); e.p.push({ k: p.k, d, iv: x.mark_iv, oi: x.open_interest }); }
  return [...E.values()].filter(e => e.p.length >= 5).map(e => { e.p.sort((a, b) => a.k - b.k); const i = e.p.findIndex(q => q.k >= e.F), a = e.p[i - 1], b = e.p[i]; e.atm = a && b ? a.iv + (b.iv - a.iv) * Math.log(e.F / a.k) / Math.log(b.k / a.k) : (a || b).iv; return e; }).sort((a, b) => a.t - b.t);
}
export function ivAt(e, d) { if (d === .5) return e.atm; const p = e.p; if (d >= p[0].d) return p[0].iv; if (d <= last(p).d) return last(p).iv; const i = p.findIndex(q => q.d <= d), a = p[i - 1], b = p[i]; return a.iv + (b.iv - a.iv) * (a.d - d) / (a.d - b.d || 1); }
// Tra due scadenze si interpola la varianza totale, come si usa per le volatilità.
export function ivDays(E, days, d = .5) { if (!E.length) return null; if (days <= E[0].days) return ivAt(E[0], d); if (days >= last(E).days) return ivAt(last(E), d); const i = E.findIndex(e => e.days >= days), a = E[i - 1], b = E[i], va = ivAt(a, d) ** 2 * a.days, vb = ivAt(b, d) ** 2 * b.days; return Math.sqrt((va + (vb - va) * (days - a.days) / (b.days - a.days)) / days); }
export function hvol(bars, n = 20, year = 365) { const r = bars.map((b, i) => i ? Math.log(b.close / bars[i - 1].close) : null); return bars.map((b, i) => { if (i < n) return null; const w = r.slice(i - n + 1, i + 1), m = w.reduce((a, x) => a + x, 0) / n; return Math.sqrt(w.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1) * year) * 100; }); }

const RAMPS = {}, ramp = (t, k = 1) => { const c = css('--ramp'), RAMP = RAMPS[c] ??= c.split(',').map(x => [1, 3, 5].map(i => parseInt(x.trim().slice(i, i + 2), 16))); t = clamp(t, 0, 1) * 4; const i = Math.min(3, Math.floor(t)), f = t - i; return `rgb(${RAMP[i].map((a, j) => Math.round((a + (RAMP[i + 1][j] - a) * f) * k)).join(',')})`; };
const DEL = Array.from({ length: 17 }, (_, i) => .9 - i * .05), DN = d => Math.abs(d - .5) < .001 ? 'ATM' : d > .5 ? `${Math.round((1 - d) * 100)}P` : `${Math.round(d * 100)}C`;
function surface(ctx, cv, info) {
  let E, Z, T, lo, hi, yaw = -.65, pit = .5, pick = null, hit = []; const g = cv.getContext('2d'), N = 26;
  const draw = () => {
    if (!E) return; const W = cv.clientWidth, H = cv.clientHeight, r = Math.min(2, devicePixelRatio || 1); if (!W) return; if (cv.width !== W * r) { cv.width = W * r; cv.height = H * r; } g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
    const s = Math.min(W * .54, H * .86), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), P = (x, y, z) => { const a = x * cy - y * sy, b = x * sy + y * cy; return [W / 2 + a * s, H * .5 + (b * sp - z * cp) * s, b * cp + z * sp]; };
    const xo = i => i / N * 1.1 - .55, yo = j => j / 16 * 1.1 - .55, zo = v => ((v - lo) / (hi - lo || 1) - .5) * .62;
    // Pareti dietro la superficie.
    const bx = sy > 0 ? -.55 : .55, by = cy > 0 ? -.55 : .55; g.strokeStyle = css('--line'); g.lineWidth = 1; g.fillStyle = css('--dim'); g.font = `12px ${css('--font')}`; g.textBaseline = 'middle';
    const ln = (a, b) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }, z0 = -.31, tk = nice(lo, hi, 4);
    for (const v of tk) { ln(P(bx, -.55, zo(v)), P(bx, .55, zo(v))); ln(P(-.55, by, zo(v)), P(.55, by, zo(v))); const e = P(bx, -by, zo(v)), left = e[0] < W / 2; g.textAlign = left ? 'right' : 'left'; g.fillText(pa(v), left ? Math.max(38, e[0] - 5) : Math.min(W - 38, e[0] + 5), e[1]); }
    for (const [x, y] of [[-.55, -.55], [.55, -.55], [.55, .55], [-.55, .55]].map((p, i, a) => [p, a[(i + 1) % 4]])) ln(P(...x, z0), P(...y, z0));
    const Q = Z.map((R, i) => R.map((v, j) => P(xo(i), yo(j), zo(v)))), F = []; for (let i = 0; i < N; i++) for (let j = 0; j < 16; j++) { const q = [Q[i][j], Q[i + 1][j], Q[i + 1][j + 1], Q[i][j + 1]]; F.push([q.reduce((a, p) => a + p[2], 0), q, (Z[i][j] + Z[i + 1][j] + Z[i + 1][j + 1] + Z[i][j + 1]) / 4, j]); }
    F.sort((a, b) => a[0] - b[0]); g.lineJoin = 'round';
    for (const [, q, v, j] of F) { g.beginPath(); q.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = ramp((v - lo) / (hi - lo || 1)); g.fill(); g.strokeStyle = 'rgba(6,16,44,.45)'; g.lineWidth = .6; g.stroke(); if (j === 7 || j === 8) { const [a, b] = j === 7 ? [q[2], q[3]] : [q[0], q[1]]; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = css('--s4'); g.lineWidth = 3; g.stroke(); } }
    // Assi: scadenze e delta, sul bordo più vicino.
    g.fillStyle = css('--dim'); const put = [], lab = (p, t) => { if (put.some(q => Math.abs(p[0] - q[0]) < 30 && Math.abs(p[1] - q[1]) < 15)) return; put.push(p); g.textAlign = 'center'; g.fillText(t, clamp(p[0], 16, W - 16), Math.min(H - 8, p[1])); };
    for (const t of [2, 7, 14, 30, 60, 90, 180, 365, 540]) { const u = (Math.log(t) - Math.log(T[0])) / (Math.log(T[N]) - Math.log(T[0])); if (u >= -.01 && u <= 1.01) { const p = P(u * 1.1 - .55, -by * 1.12, z0); lab([p[0], p[1] + 8], t < 30 ? t + 'g' : t < 360 ? Math.round(t / 30) + 'm' : num(t / 365, t % 365 ? 1 : 0) + 'a'); } }
    for (const j of [0, 3, 8, 13, 16]) { const p = P(-bx * 1.12, yo(j), z0); lab([p[0], p[1] + 8], DN(DEL[j])); }
    hit = Q; const k = pick || [Math.round(N / 2), 8], p = Q[k[0]][k[1]]; g.beginPath(); g.arc(p[0], p[1], 5, 0, 7); g.fillStyle = css('--panel'); g.fill(); g.strokeStyle = css('--ink'); g.lineWidth = 2; g.stroke();
    info(h`<span>${num(T[k[0]], 0)} giorni</span><span>${DN(DEL[k[1]])}</span><span>Volatilità implicita <b>${num(Z[k[0]][k[1]], 1)}%</b></span>`);
  };
  let d = null, raf = 0; cv.onpointerdown = e => { d = { x: e.clientX, y: e.clientY, a: yaw, b: pit, m: 0 }; try { cv.setPointerCapture(e.pointerId); } catch {} };
  cv.onpointermove = e => { if (!d) return; const x = e.clientX - d.x, y = e.clientY - d.y; d.m = Math.max(d.m, Math.hypot(x, y)); if (d.m < 5) return; yaw = d.a - x / 130; if (e.pointerType === 'mouse') pit = clamp(d.b + y / 200, .12, 1.3); raf ||= requestAnimationFrame(() => { raf = 0; draw(); }); };
  cv.onpointerup = e => { if (d && d.m < 5) { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let m = 40; hit.forEach((R, i) => R.forEach((p, j) => { const q = Math.hypot(p[0] - x, p[1] - y); if (q < m) { m = q; pick = [i, j]; } })); draw(); } d = null; }; cv.onpointercancel = () => { d = null; };
  live.add(draw); ctx.leave(() => live.delete(draw));
  return { set(e) { E = e; const a = Math.log(E[0].days), b = Math.log(last(E).days); T = Array.from({ length: N + 1 }, (_, i) => Math.exp(a + (b - a) * i / N)); Z = T.map(t => DEL.map(q => ivDays(E, t, q))); const f = Z.flat(); lo = Math.min(...f); hi = Math.max(...f); draw(); return [lo, hi]; }, tilt() { pit = pit > 1 ? .2 : pit + .3; draw(); }, turn() { yaw += Math.PI / 2; draw(); } };
}
const unitOf = c => c === 'BTC' || c === 'ETH' ? c : c + '_USDC', bookOf = c => dr('get_book_summary_by_currency', { currency: c === 'BTC' || c === 'ETH' ? c : 'USDC', kind: 'option' }, 30e3, { old: D, disk: true });
const dvol = c => { const e = Math.floor(Date.now() / 36e5) * 36e5; return dr('get_volatility_index_data', { currency: c, start_timestamp: e - 366 * D, end_timestamp: e, resolution: '1D' }, 6e5, { id: 'dvol' + c, old: 4 * D, disk: true }); };
async function volatilita(ctx, box, [c0]) {
  const c = ['BTC', 'ETH', 'SOL'].includes(c0) ? c0 : 'BTC', X = `X:${c}USDT`, hasIx = c !== 'SOL'; let E = [], ex = null, min = 0, sf;
  box.innerHTML = h`<div class="tabs">${['BTC', 'ETH', 'SOL'].map(k => h`<a href="#dashboard/volatilita/${k}" ${k === c ? raw('aria-current="page"') : ''}>${nameOf(`X:${k}USDT`)}</a>`)}</div><div class="grid">
    ${panel('Superficie di volatilità', h`<div class="legend" id="si"></div><canvas id="sf" role="img" aria-label="Superficie tridimensionale della volatilità implicita. I valori sono nella tabella più sotto."></canvas><div class="bar3"><span id="s0"></span><i></i><span id="s1"></span></div><div class="acts pad" style="margin:0"><button class="btn" data-turn>Ruota</button><button class="btn" data-tilt>Inclina</button></div>`, 'scorri di lato per girarla')}
    ${panel('Curva per scadenza', raw('<div id="tc" class="busy"></div><div class="kv" id="tk"></div>'), 'opzioni ATM')}
    ${panel('Sorriso di volatilità', raw('<div class="tabs pad" id="se" style="margin:0;padding-bottom:0"></div><div id="sm"></div>'), 'per prezzo di esercizio')}
    ${hasIx ? panel('Implicita e storica', raw('<div class="kv" id="hk"></div><div class="legend" id="hl"></div><div class="chart busy" id="hc">Carico…</div>'), 'ultimo anno') : ''}
    ${panel('Scambi di opzioni', h`<div class="tabs pad" style="margin:0;padding-bottom:4px">${[[0, 'Tutti'], [5e4, 'Oltre 50.000 $'], [5e5, 'Oltre 500.000 $']].map(([v, n]) => h`<button data-min="${v}" aria-pressed="${v === min}">${n}</button>`)}</div><div class="scroll tall" id="of">${wait}</div>`, 'dal vivo')}
    ${panel('Volatilità cara o economica', h`<div class="scroll" id="rc">${wait}</div>${msg('Giudizio: cara se l\'implicita a 30 giorni supera la storica a 20 giorni di oltre il 30%, economica se è sotto del 10%. Non è un consiglio.')}`)}
    ${panel('Valori della superficie', h`<div class="scroll" id="vt">${wait}</div>`)}
    ${panel('Calcolatore di opzioni', h`<div class="pad"><a class="btn" href="#opzioni/${encodeURIComponent(X)}">Valore e greche di un'opzione</a></div>`)}</div>
    <section><p class="note">Dati: <a href="https://www.deribit.com" target="_blank" rel="noopener" style="text-decoration:underline">Deribit</a>, opzioni su crypto, senza chiave. Per le opzioni su azioni non esiste una fonte gratuita affidabile: per i titoli trovi la volatilità storica nella scheda Analisi. ATM: prezzo di esercizio uguale al prezzo attuale. 25P e 25C: put e call con delta 25. Put-call 25: quanto le put costano più delle call, in punti di volatilità. Percentile: giorni dell'anno, su 100, con volatilità più bassa di oggi.</p></section>`;
  ctx.want([X]); const col = css('--s1'), pc = v => num(v, 1) + '%';
  sf = surface(ctx, $('#sf', box), t => put($('#si', box), t));
  const smile = () => { const e = E.find(e => e.t === ex) || E.find(e => e.days >= 25) || last(E); ex = e.t; put($('#se', box), h`${E.map(x => h`<button data-ex="${x.t}" aria-pressed="${x === e}">${dm(x.t)}</button>`)}`); const on = $('#se [aria-pressed=true]', box), se = $('#se', box); if (on && se._ex !== ex) { se._ex = ex; se.scrollLeft = on.offsetLeft - se.offsetLeft - se.clientWidth / 2 + on.clientWidth / 2; } xy(ctx, $('#sm', box), { name: 'Volatilità implicita per prezzo di esercizio', series: [{ name: 'Implicita', vf: pc, color: col, dots: e.p.length < 26, pts: e.p.filter(q => q.d > .03 && q.d < .97).map(q => [Math.log(q.k), q.iv]) }], xt: nice(e.p[0].k, last(e.p).k, 5).filter(k => k > 0 && e.p.some(q => q.d > .03 && q.d < .97 && q.k >= k) && e.p.some(q => q.d > .03 && q.d < .97 && q.k <= k)).map(k => [Math.log(k), ax(k)]), xf: v => ax(Math.exp(v)), xl: v => `Esercizio ${ax(Math.exp(v))}`, yf: pa, now: [Math.log(e.F), 0], marks: [[Math.log(e.F), 'prezzo']] }); };
  const opts = () => show(ctx, $('#tc', box), () => bookOf(c), book => {
    E = smiles(book, unitOf(c)); if (E.length < 2) throw Object.assign(Error('Poche opzioni disponibili in questo momento.'), { kind: 'fonte' });
    const [lo, hi] = sf.set(E); $('#s0', box).textContent = pc(lo); $('#s1', box).textContent = pc(hi);
    xy(ctx, $('#tc', box), { name: 'Volatilità implicita per scadenza', series: [{ name: 'Implicita ATM', vf: pc, color: col, dots: true, pts: E.map(e => [Math.log(e.days), e.atm]) }], xt: [2, 7, 30, 90, 180, 365].filter(d => d >= E[0].days * .9 && d <= last(E).days * 1.1).map(d => [Math.log(d), d < 30 ? d + 'g' : d < 365 ? d / 30 + 'm' : '1a']), xf: v => num(Math.exp(v), 0) + ' giorni', yf: pa });
    const a = ivDays(E, 30), b = ivDays(E, 90); put($('#tk', box), kv([['A 30 giorni', pc(a)], ['A 90 giorni', pc(b)], ['Forma', b > a + .5 ? 'In salita (contango)' : b < a - .5 ? 'In discesa (backwardation)' : 'Piatta'], ['Put-call 25', num(ivDays(E, 30, .75) - ivDays(E, 30, .25), 1, true) + ' punti']]));
    smile(); const K = [.9, .75, .5, .25, .1]; put($('#vt', box), h`<table><thead><tr><th>Scadenza${K.map(d => h`<th class="r">${DN(d)}`)}</tr></thead><tbody>${E.map(e => h`<tr><td>${dm(e.t)}</td>${K.map(d => h`<td class="r">${num(ivAt(e, d), 1)}</td>`)}</tr>`)}</tbody></table>`);
  });
  const flow = () => fill(ctx, '#of', async () => {
    const r = (await dr('get_last_trades_by_currency', { currency: hasIx ? c : 'USDC', kind: 'option', count: 500, sorting: 'desc' }, 8e3)).v.trades, L = r.map(t => ({ ...t, o: parseOpt(t.instrument_name) })).filter(t => t.o?.u === unitOf(c)).map(t => ({ ...t, n: t.amount * t.index_price, pr: t.price * t.amount * (hasIx ? t.index_price : 1) })).filter(t => t.n >= min).slice(0, 80);
    return L.length ? h`<table><thead><tr><th>Ora<th>Tipo<th class="r">Esercizio<th class="r">Scadenza<th class="r">Valore $<th>Lato<th class="r">Premio $<th class="r">Vol.</tr></thead><tbody>${L.map(t => h`<tr class="${t.block_trade_id ? 'blk' : ''}"><td class="dim">${hms(t.timestamp)}</td><td><b class="${t.o.c ? 'up' : 'down'}">${t.o.c ? 'Call' : 'Put'}</b>${t.block_trade_id ? ' blocco' : ''}</td><td class="r">${ax(t.o.k)}</td><td class="r">${dm(t.o.t)}</td><td class="r"><b>${big(t.n)}</b></td><td>${t.direction === 'buy' ? 'Compra' : 'Vende'}</td><td class="r">${big(t.pr)}</td><td class="r">${num(t.iv, 1)}</td></tr>`)}</tbody></table>` : msg('Nessuno scambio così grande tra gli ultimi 500.');
  });
  const hist = async () => show(ctx, $('#hc', box), async () => { const [a, b] = await Promise.all([dvol(c), candles(X, '1A', ctx.alive, OLD)]); return { v: [a.v.data, b.bars], fresh: a.fresh }; }, async ([d, bars]) => {
    const hv = hvol(bars), H = new Map(bars.map((b, i) => [b.time, hv[i]])), iv = d.map(x => ({ time: Math.floor(x[0] / D) * 86400, value: x[4] })), hl = iv.filter(x => H.get(x.time) != null).map(x => ({ time: x.time, value: H.get(x.time) })), df = iv.filter(x => H.get(x.time) != null).map(x => ({ time: x.time, value: x.value - H.get(x.time) })), n = last(iv).value, v = iv.map(x => x.value), z = last(hl)?.value;
    put($('#hk', box), kv([['Implicita (DVOL)', pc(n)], ['Storica 20 giorni', pc(z)], ['Differenza', num(n - z, 1, true) + ' punti'], ['Percentile annuo', num(v.filter(x => x < n).length / v.length * 100, 0)]]));
    put($('#hl', box), h`<span><i style="background:var(--s1)"></i>Implicita</span><span><i style="background:var(--s2)"></i>Storica</span><span>Sotto: differenza tra le due</span>`);
    const f = v => num(v, 1) + '%'; await lc(ctx, $('#hc', box), [{ type: 'line', color: '--s1', data: iv, f }, { type: 'line', color: '--s2', data: hl, f }, { type: 'hist', pane: 1, data: df.map(x => ({ ...x, color: css(x.value >= 0 ? '--up' : '--down') })), f: v => num(v, 0) }], 330);
  });
  const rich = () => fill(ctx, '#rc', async () => {
    const [b, e, u] = await Promise.all([bookOf('BTC'), bookOf('ETH'), bookOf('SOL')]), R = await Promise.all(['BTC', 'ETH', 'SOL', 'XRP', 'AVAX', 'TRX'].map(async k => { try { const E = smiles(k === 'BTC' ? b.v : k === 'ETH' ? e.v : u.v, unitOf(k)); if (E.length < 2) return null; const bars = (await candles(`X:${k}USDT`, '1A', ctx.alive, OLD)).bars, hv = last(hvol(bars)), iv = ivDays(E, 30); let p = null; if (k === 'BTC' || k === 'ETH') { const v = (await dvol(k)).v.data.map(x => x[4]); p = v.filter(x => x < last(v)).length / v.length * 100; } return { k, iv, hv, p, d: iv - ivDays(E, 90), s: ivDays(E, 30, .75) - ivDays(E, 30, .25) }; } catch (x) { if (!x.kind) console.error(x); return null; } }));
    return h`<table><thead><tr><th>Moneta<th class="r">Impl. 30g<th class="r">Storica<th class="r">Rapporto<th>Giudizio<th class="r">30-90g<th class="r">Put-call 25<th class="r">Percentile</tr></thead><tbody>${R.filter(Boolean).map(r => { const q = r.iv / r.hv; return h`<tr><td><b>${r.k}</b></td><td class="r">${pc(r.iv)}</td><td class="r">${pc(r.hv)}</td><td class="r">${num(q)}</td><td>${q > 1.3 ? '▲ Cara' : q < .9 ? '▼ Economica' : 'Nella media'}</td><td class="r">${num(r.d, 1, true)}</td><td class="r">${num(r.s, 1, true)}</td><td class="r">${r.p == null ? '–' : num(r.p, 0)}</td></tr>`; })}</tbody></table>`;
  });
  ctx.click(t => { const b = t.closest('button'); if (!b) return; if ('turn' in b.dataset) sf.turn(); if ('tilt' in b.dataset) sf.tilt(); if (b.dataset.ex) { ex = +b.dataset.ex; smile(); } if (b.dataset.min) { min = +b.dataset.min; $$('[data-min]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); flow(); } });
  opts(); flow(); if (hasIx) hist(); rich(); ctx.every(10000, flow); ctx.every(60000, opts);
}

// ---- Analisi ----
async function analisi(ctx, box) {
  const C = S.dash ??= { a: 'X:BTCUSDT', b: 'X:ETHUSDT' }, L = (S.lists[S.list]?.ids || []).filter(i => !/^FX/.test(i));
  box.innerHTML = h`<section><form class="f" id="af"><label class="l">Titolo<input class="in" id="aa" value="${label(C.a).replace('/USDT', '')}" autocapitalize="characters" autocorrect="off" spellcheck="false"></label><label class="l">Confronta con<input class="in" id="ab" value="${label(C.b).replace('/USDT', '')}" autocapitalize="characters" autocorrect="off" spellcheck="false"></label><button class="btn main full">Aggiorna i grafici</button></form></section><div class="grid">
    ${panel(h`Prezzo e variazioni: ${label(C.a)}`, raw('<div class="chart busy" id="g1">Carico…</div>'), 'ultimo anno')}
    ${panel('Volumi per fascia di prezzo', h`${raw('<div id="g2"></div>')}${msg('Barre di sfondo: quanto si è scambiato a ogni prezzo. La più intensa è la fascia con più scambi.')}`)}
    ${panel(h`${label(C.a)} contro ${label(C.b)}`, h`<div class="legend"><span><i style="background:var(--s1)"></i>${label(C.a)}</span><span><i style="background:var(--s2)"></i>${label(C.b)}</span><span>Sotto: distanza in punti</span></div><div class="chart busy" id="g3">Carico…</div>`, 'partenza da 0%')}
    ${panel('Distribuzione dei rendimenti', raw('<div id="g4"></div><div class="kv" id="k4"></div>'), 'giorno per giorno')}
    ${panel('Volumi crypto nel tempo', raw('<div id="g5"></div>'), 'media di 7 giorni, in dollari')}
    ${panel('Griglia di grafici', h`<div class="six" id="g6">${wait}</div>`, 'la tua lista, 6 mesi')}
    ${panel('Tabella dei rendimenti', h`<div class="scroll" id="g7">${wait}</div>`, 'crypto e la tua lista')}
    ${panel('Correlazioni', h`<div class="scroll" id="g8">${wait}</div>${msg('Da +1, si muovono insieme, a −1, si muovono all\'opposto. Rendimenti giornalieri di un anno.')}`)}</div>`;
  ctx.want([...new Set([C.a, C.b, ...L])]);
  $('#af', box).onsubmit = e => { e.preventDefault(); const a = resolveId($('#aa', box).value), b = resolveId($('#ab', box).value); if (!a || !b) return ctx.toast('Titolo non riconosciuto.'); C.a = a; C.b = b; save(); ctx.reload(); };
  const get = id => candles(id, '1A', ctx.alive, OLD), one = c => ({ v: c, fresh: c.fresh }), f = v => price(v, C.a);
  show(ctx, $('#g1', box), async () => one(await get(C.a)), async c => {
    const B = c.bars.slice(-c.show), r = c.bars.map((b, i) => i ? (b.close / c.bars[i - 1].close - 1) * 100 : 0).slice(-c.show);
    await lc(ctx, $('#g1', box), [{ type: 'area', color: '--s1', data: B.map(b => ({ time: b.time, value: b.close })), f }, { type: 'hist', pane: 1, data: B.map((b, i) => ({ time: b.time, value: r[i], color: css(r[i] >= 0 ? '--up' : '--down') })), f: v => num(v, 1) + '%' }], 330);
    const lo = Math.min(...B.map(b => b.low)), hi = Math.max(...B.map(b => b.high)), n = 24, V = Array(n).fill(0); for (const b of B) { const i = clamp(Math.floor((b.low - lo) / (hi - lo) * n), 0, n - 1), j = clamp(Math.floor((b.high - lo) / (hi - lo) * n), 0, n - 1); for (let k = i; k <= j; k++) V[k] += b.volume / (j - i + 1); } const mx = Math.max(...V), top = V.indexOf(mx);
    if (mx > 0) xy(ctx, $('#g2', box), { h: 260, name: 'Prezzo con volumi per fascia', series: [{ name: 'Chiusura', color: css('--s1'), pts: B.map(b => [b.time, b.close]) }], xf: v => new Date(v * 1000).toLocaleDateString(LOC, { month: 'short', year: '2-digit' }), xl: v => dm(v * 1000), yf: ax, h0: (X, Y, w, L) => V.map((v, k) => { const a = Y(lo + (hi - lo) * (k + 1) / n), b = Y(lo + (hi - lo) * k / n); return `<rect x="${L}" y="${(a + .5).toFixed(1)}" width="${(v / mx * w * .55).toFixed(1)}" height="${Math.max(1, b - a - 1.5).toFixed(1)}" rx="2" fill="${css('--s5')}" opacity="${S.theme === 'chiaro' ? (k === top ? .55 : .24) : k === top ? 1 : .5}"/>`; }).join('') });
    else $('#g2', box).innerHTML = msg('Volumi non disponibili per questo titolo.');
    const m = r.reduce((a, x) => a + x, 0) / r.length, sd = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1)), w = [.25, .5, 1, 2, 5].find(k => k * 20 >= sd * 7) || 5, bins = new Map(); for (const x of r) { const k = Math.floor(clamp(x, -10 * w, 10 * w - 1e-9) / w); bins.set(k, (bins.get(k) || 0) + 1); } const pts = Array.from({ length: 20 }, (_, i) => [(i - 10 + .5) * w, bins.get(i - 10) || 0, css(i < 10 ? '--down' : '--up')]);
    xy(ctx, $('#g4', box), { name: 'Distribuzione dei rendimenti giornalieri', series: [{ type: 'bar', name: 'Giorni', color: css('--s1'), pts }], xd: [-10 * w, 10 * w], xf: v => num(v, w < 1 ? 1 : 0, true) + '%', xl: v => `Tra ${num(v - w / 2, 2, true)}% e ${num(v + w / 2, 2, true)}%`, yf: v => num(v, 0), now: pts[10] });
    put($('#k4', box), kv([['Giorni in rialzo', num(r.filter(x => x > 0).length / r.length * 100, 0) + '%'], ['Giorno migliore', pct(Math.max(...r))], ['Giorno peggiore', pct(Math.min(...r))], ['Volatilità 20 giorni', num(last(hvol(c.bars, 20, isX(C.a) ? 365 : 252)), 1) + '%']]));
  });
  show(ctx, $('#g3', box), async () => { const [a, b] = await Promise.all([get(C.a), get(C.b)]); return { v: [a, b], fresh: a.fresh || b.fresh }; }, async ([a, b]) => {
    const M = new Map(b.bars.map(x => [x.time, x.close])), t = a.bars.slice(-a.show).filter(x => M.has(x.time)); if (t.length < 3) throw Object.assign(Error('I due titoli non hanno giorni in comune.'), { kind: 'fonte' });
    const p = t.map(x => ({ time: x.time, value: (x.close / t[0].close - 1) * 100 })), q = t.map(x => ({ time: x.time, value: (M.get(x.time) / M.get(t[0].time) - 1) * 100 })), g = v => num(v, 0, true) + '%';
    await lc(ctx, $('#g3', box), [{ type: 'line', color: '--s1', data: p, f: g }, { type: 'line', color: '--s2', data: q, f: g }, { type: 'area', pane: 1, color: '--s5', data: p.map((x, i) => ({ time: x.time, value: x.value - q[i].value })), f: v => num(v, 0, true) }], 330);
  });
  // Volumi crypto impilati: quattro monete e il resto insieme.
  show(ctx, $('#g5', box), async () => { const r = await Promise.all(CRY.map(id => bn('klines', { symbol: id.slice(2), interval: '1d', limit: 187 }, 3e5, { old: OLD, disk: true, info: true }))); return { v: r.map(x => x.v), fresh: r.find(x => x.fresh)?.fresh }; }, R => {
    const n = Math.min(...R.map(r => r.length)) - 1, s = R.map(r => { const v = r.slice(-n - 1, -1).map(k => +k[7]); return v.map((_, i) => i < 6 ? null : v.slice(i - 6, i + 1).reduce((a, x) => a + x, 0) / 7).slice(6); }), t = R[0].slice(-n - 1, -1).slice(6).map(k => k[0]), G = [0, 1, 2, 4].map(i => ({ n: label(CRY[i]).split('/')[0], v: s[i] })); G.push({ n: 'Altre 5', v: t.map((_, i) => [3, 5, 6, 7, 8].reduce((a, k) => a + s[k][i], 0)) });
    const sum = t.map(() => 0), cl = ['--s1', '--s2', '--s3', '--s4', '--s5'].map(css); xy(ctx, $('#g5', box), { h: 240, name: 'Volumi giornalieri per criptovaluta', series: G.map((g, j) => ({ type: 'stack', name: g.n, color: cl[j], pts: t.map((x, i) => [x, sum[i] += g.v[i]]), raw: x => g.v[t.indexOf(x)] })), xf: v => new Date(v).toLocaleDateString(LOC, { month: 'short' }), xl: dm, yf: v => big(v) });
  });
  // Tabelle: crypto subito, poi i titoli della lista, nei limiti gratuiti.
  const ids = [...new Set([...CRY.slice(0, 6), ...L.slice(0, 8)])], H = {}, six = [...new Set([...L, ...CRY])].slice(0, 6);
  const tables = () => {
    const P = [['1 g', 1], ['1 sett', 7], ['1 mese', 30], ['3 mesi', 91], ['6 mesi', 182], ['1 anno', 365]], K = ids.filter(i => H[i]); if (!K.length) return;
    put($('#g7', box), h`<table class="heat"><thead><tr><th>Titolo${P.map(p => h`<th class="r">${p[0]}`)}<th class="r">Volat.</tr></thead><tbody>${K.map(i => { const b = H[i], e = last(b), back = d => { if (d === 1) return b[b.length - 2]?.close; const t = e.time - d * 86400; let r = null; for (const x of b) { if (x.time > t) break; r = x.close; } return r ?? (b[0].time - t < 7 * 86400 ? b[0].close : null); }; return h`<tr><td><a href="${href(i)}"><b>${label(i).replace('/USDT', '')}</b></a></td>${P.map(([, d]) => { const o = back(d), v = o ? (e.close / o - 1) * 100 : null; return h`<td class="r" style="background:${v == null ? 'none' : heat(v, [3, 8, 15, 30, 45, 70][P.findIndex(p => p[1] === d)])}">${v == null ? '–' : num(v, 1, true)}</td>`; })}<td class="r">${num(last(hvol(b, 20, isX(i) ? 365 : 252)), 0)}%</td></tr>`; })}</tbody></table>`);
    const rt = i => { const m = new Map(); H[i].forEach((b, k, a) => k && m.set(b.time, Math.log(b.close / a[k - 1].close))); return m; }, RR = K.slice(0, 10).map(rt), cor = (A, B) => { let n = 0, x = 0, y = 0, xy = 0, xx = 0, yy = 0; for (const [t, a] of A) { const b = B.get(t); if (b == null) continue; n++; x += a; y += b; xy += a * b; xx += a * a; yy += b * b; } return n < 20 ? null : (xy - x * y / n) / Math.sqrt((xx - x * x / n) * (yy - y * y / n)); }, nm = i => label(i).split('/')[0];
    put($('#g8', box), h`<table class="heat"><thead><tr><th>${K.slice(0, 10).map(i => h`<th class="r">${nm(i)}`)}</tr></thead><tbody>${RR.map((A, i) => h`<tr><td><b>${nm(K[i])}</b></td>${RR.map((B, j) => { const v = i === j ? 1 : cor(A, B); return h`<td class="r" style="background:${v == null ? 'none' : `color-mix(in oklab, var(${v < 0 ? '--s2' : '--hp'}) ${Math.round(Math.abs(v) * 70)}%, var(--neutral))`}">${v == null ? '–' : num(v)}</td>`; })}</tr>`)}</tbody></table>`);
    put($('#g6', box), h`${six.filter(i => H[i]).map(i => { const v = H[i].slice(isX(i) ? -182 : -126).map(b => b.close); return h`<a href="${href(i)}"><span><b>${label(i).replace('/USDT', '')}</b><em class="${sgn(last(v) - v[0])}">${pct((last(v) / v[0] - 1) * 100)}</em></span>${spark(v, last(v) >= v[0], 100, 60)}<small><span>${price(Math.min(...v), i)}</span><span>${price(Math.max(...v), i)}</span></small></a>`; })}`);
  };
  let bad = null; await pool([...new Set([...ids.filter(isX), ...six.filter(isX), ...ids, ...six])], ctx.alive, async i => { try { H[i] = (await get(i)).bars; if (ctx.alive()) tables(); } catch (e) { if (!isX(i)) bad = e; } }, 4);
  if (ctx.alive() && bad?.kind === 'manca-td') $('#g7', box).insertAdjacentHTML('beforeend', String(msg('I titoli azionari compaiono con la chiave gratuita Twelve Data, nelle Impostazioni.')));
}

// ---- Book ----
async function book(ctx, box, [s0]) {
  const id = CRY.includes(s0) ? s0 : CRY[0], T = []; let dp = null, dirty = true, buy = 0, sell = 0;
  box.innerHTML = h`<div class="tabs">${CRY.map(k => h`<a href="#dashboard/book/${encodeURIComponent(k)}" ${k === id ? raw('aria-current="page"') : ''}>${nameOf(k)}</a>`)}</div><div class="grid">
    ${panel(label(id), h`<div class="kv">${[['Ultimo', 'p'], ['24 ore', 'pct'], ['Massimo', 'h'], ['Minimo', 'l'], ['Volume $', 'v'], ['Ora', 't']].map(([n, f]) => h`<div><span>${n}</span><b>${cell(id, f)}</b></div>`)}</div>`, raw(`<a href="${href(id)}">Apri il titolo</a>`))}
    ${panel('Profondità del mercato', h`${raw('<div id="dc"></div>')}${msg('Verde: ordini di acquisto in attesa. Rosso: ordini di vendita. Più sale la curva, più ordini ci sono fino a quel prezzo.')}`, 'somma degli ordini')}
    ${panel('Libro degli ordini', h`<div id="bk">${wait}</div>`, 'dal vivo')}
    ${panel('Chi spinge', raw('<div id="pw"></div>'), 'da quando hai aperto')}
    ${panel('Ultimi scambi', h`<div id="tp">${wait}</div>`, 'dal vivo')}</div><section><p class="note">Dati: Binance. Il libro degli ordini è gratuito solo per le crypto. Da qui non si possono inviare ordini: serve il tuo intermediario.</p></section>`;
  ctx.want([id], id);
  ctx.on('trade', e => { const t = e.detail; if (t.id !== id) return; T.unshift(t); T.length = Math.min(T.length, 30); t.sell ? sell += t.p * t.q : buy += t.p * t.q; dirty = true; });
  ctx.on('depth', e => { if (e.detail.id === id) { dp = e.detail; dirty = true; } });
  const side = (L, c) => { let s = 0; const r = L.slice(0, 14).map(([p, q]) => [+p, +q, s += +q]), m = s || 1; return h`<div>${r.map(([p, q, k]) => h`<div class="lv ${c}"><i style="width:${k / m * 100}%"></i><span class="${c === 'b' ? 'up' : 'down'}">${price(p, id)}</span><span>${num(q, q >= 100 ? 0 : q >= 1 ? 3 : 5)}</span></div>`)}</div>`; };
  const draw = () => {
    if (!dirty) return; dirty = false;
    if (dp) { const b = +dp.bids[0]?.[0], a = +dp.asks[0]?.[0]; put($('#bk', box), h`<div class="book"><small>Acquisti: prezzo e quantità</small><small>Vendite: prezzo e quantità</small>${side(dp.bids, 'b')}${side(dp.asks, 'a')}</div>${msg(`Distanza tra acquisto e vendita: ${num(a - b, Math.max(2, ((dp.asks[0][0] + '').replace(/0+$/, '').split('.')[1] || '').length))} (${num((a / b - 1) * 1e4, 2)} punti base)`)}`); }
    if (T.length) put($('#tp', box), h`<table><thead><tr><th>Ora<th>Lato<th class="r">Prezzo<th class="r">Valore $</tr></thead><tbody>${T.slice(0, 18).map(t => h`<tr><td class="dim">${hms(t.t)}</td><td class="${t.sell ? 'down' : 'up'}">${t.sell ? 'Vende' : 'Compra'}</td><td class="r">${price(t.p, id)}</td><td class="r">${t.p * t.q >= 5e4 ? h`<b>${big(t.p * t.q)}</b>` : big(t.p * t.q)}</td></tr>`)}</tbody></table>`);
    const s = buy + sell; put($('#pw', box), s ? h`<div class="push"><i style="width:${buy / s * 100}%"></i></div><div class="kv"><div><span>Acquisti ${num(buy / s * 100, 0)}%</span><b class="up">${big(buy)} $</b></div><div><span>Vendite ${num(sell / s * 100, 0)}%</span><b class="down">${big(sell)} $</b></div></div>` : wait);
  };
  const depth = async () => {
    try {
      const d = await bn('depth', { symbol: id.slice(2), limit: 1000 }), cum = L => { let s = 0; return L.map(([p, q]) => [+p, s += +q]); }; if (!ctx.alive()) return; const b = cum(d.bids), a = cum(d.asks), m = (b[0][0] + a[0][0]) / 2, w = Math.min(m - last(b)[0], last(a)[0] - m), cut = (L, n = 160) => { const k = Math.ceil(L.length / n); return L.filter((_, i) => i % k === 0 || i === L.length - 1); }, B = cut(b.filter(p => p[0] >= m - w)), A = cut(a.filter(p => p[0] <= m + w));
      xy(ctx, $('#dc', box), { h: 230, name: 'Ordini cumulati di acquisto e vendita', series: [{ type: 'area', zero: true, name: 'Acquisti', color: css('--up'), pts: B.reverse() }, { type: 'area', zero: true, name: 'Vendite', color: css('--down'), pts: A }], xd: [m - w, m + w], xt: [[m - w * .6, ax(m - w * .6)], [m, ax(m)], [m + w * .6, ax(m + w * .6)]], xf: v => price(v, id), yf: big, now: [m] });
    } catch (e) { if (ctx.alive() && !$('#dc', box)._o) $('#dc', box).innerHTML = errBox(e); }
  };
  draw(); ctx.every(400, draw); depth(); ctx.every(5000, depth);
}

// Le schede in alto, comuni anche alle dashboard composte dall'utente.
export const heads = on => h`<div class="tabs four five">${Object.entries(TABS).map(([k, n]) => h`<a href="#${k === 'mie' ? 'mie' : 'dashboard/' + k}" ${k === on ? raw('aria-current="page"') : ''}>${n}</a>`)}</div>`;
export async function start(ctx, [tab, ...args]) {
  if (tab === 'mie' || !tab && S.dtab === 'mie') return ctx.go('#mie');
  const t = TABS[tab] ? tab : TABS[S.dtab] ? S.dtab : 'quadro'; if (S.dtab !== t) { S.dtab = t; save(); } ctx.title(TABS[t]);
  ctx.el.innerHTML = h`${heads(t)}<div id="db"></div>`;
  await { quadro, volatilita, analisi, book }[t](ctx, $('#db', ctx.el), args);
}
