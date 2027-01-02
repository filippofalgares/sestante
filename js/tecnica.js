// Aggiunte al grafico di un titolo, caricate solo quando servono: grafici senza tempo, nuvola di Ichimoku, canali, disegni a mano, eventi.
import { S, save, uid, h, num, pct, big, isX, isFx, LOC, day, ymd, daysAgo } from './store.js';
import { api, bus, quotes } from './api.js';
import { renko, kagi, figure, swing, round, ichimoku, trend, FIB, last } from './figure.js';
import { newsRows, cleanNews, errBox, sgn } from './views.js';

// ---- Renko, Kagi, punto e figura: una colonna per ogni movimento, non per ogni giorno ----
export const BOX = { renko: 1, kagi: 1.5, punto: .5 };
const NOTE = { renko: 'Un mattoncino ogni', kagi: 'La linea gira dopo', punto: 'Ogni casella vale' };
// Serie su misura: la libreria gestisce scala, dita e zoom, qui si disegnano solo le forme.
const forme = (LC, kind, C) => {
  let D = null, O = null; const draw = (target, toY) => target.useBitmapCoordinateSpace(({ context: g, horizontalPixelRatio: hx, verticalPixelRatio: vy }) => {
    if (!D?.visibleRange || !D.bars.length) return; const w = D.barSpacing * hx, Y = p => toY(p) * vy; g.lineCap = 'butt';
    for (let i = D.visibleRange.from; i < D.visibleRange.to; i++) {
      const b = D.bars[i], o = b.originalData, x = b.x * hx;
      if (kind === 'kagi') {
        const col = t => t ? C.up : C.dn, th = t => (t ? 3.5 : 1.5) * hx, seg = (a, c, t) => { g.strokeStyle = col(t); g.lineWidth = th(t); g.beginPath(); g.moveTo(x, Y(a)); g.lineTo(x, Y(c)); g.stroke(); };
        o.k == null ? seg(o.a, o.b, o.w) : (seg(o.a, o.k, o.w), seg(o.k, o.b, !o.w)); const n = D.bars[i + 1]; if (n) { const t = o.k == null ? o.w : !o.w; g.strokeStyle = col(t); g.lineWidth = th(t); g.beginPath(); g.moveTo(x - th(t) / 2, Y(o.b)); g.lineTo(n.x * hx + th(t) / 2, Y(o.b)); g.stroke(); }
      } else {
        const r = Math.max(1, Math.min(w * .42, 9 * hx)); g.strokeStyle = g.fillStyle = o.up ? C.up : C.dn; g.lineWidth = Math.max(1, Math.min(2 * hx, r * .35));
        for (let k = o.lo; k <= o.hi; k++) { const y1 = Y((k + .5) * o.box), y0 = Y((k - .5) * o.box), q = Math.min(r, Math.abs(y0 - y1) * .42), y = (y0 + y1) / 2; if (q < 1.6 * hx) { g.fillRect(x - r * .7, Math.min(y0, y1), r * 1.4, Math.max(1, Math.abs(y0 - y1))); continue; } g.beginPath(); if (o.up) { g.moveTo(x - q, y - q); g.lineTo(x + q, y + q); g.moveTo(x + q, y - q); g.lineTo(x - q, y + q); } else g.ellipse(x, y, q, q, 0, 0, 7); g.stroke(); }
      }
    }
  });
  return { renderer: () => ({ draw }), update(d, o) { D = d; O = o; }, priceValueBuilder: o => [o.low, o.high, o.close], isWhitespace: o => o.close === undefined, defaultOptions: () => ({ ...LC.customSeriesDefaultOptions }) };
};
export function shapes(el, legend, id, T) {
  const { LC, base, css, type, data, local, dig, key, intraday } = T, bars = local(data), digits = dig(last(bars).close), up = css('--up'), dn = css('--down'), chart = base(el); let L = [], size = 0;
  const stamp = new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'short', ...(intraday ? { hour: '2-digit', minute: '2-digit' } : { year: '2-digit' }), timeZone: 'UTC' }), at = t => { const x = L[Math.round(t / 86400) - 1]; return x ? stamp.format(x.t * 1000) : ''; };
  chart.applyOptions({ timeScale: { timeVisible: false, tickMarkFormatter: at, minBarSpacing: 2 }, localization: { timeFormatter: at } });
  const fmt = { priceLineVisible: false, priceFormat: { type: 'custom', minMove: 10 ** -digits, formatter: v => num(v, digits) } };
  const main = type === 'renko' ? chart.addSeries(LC.CandlestickSeries, { upColor: up, downColor: dn, borderVisible: false, wickVisible: false, ...fmt }) : chart.addCustomSeries(forme(LC, type, { up, dn }), { ...fmt });
  const build = () => {
    size = round(swing(bars, 20) * BOX[type] * (+S.chart.box || 1)); const time = i => (i + 1) * 86400;
    if (type === 'renko') { L = renko(bars, size); return L.map((x, i) => ({ time: time(i), open: x.a, close: x.b, high: Math.max(x.a, x.b), low: Math.min(x.a, x.b) })); }
    if (type === 'kagi') { L = kagi(bars, size); return L.map((x, i) => ({ ...x, time: time(i), high: Math.max(x.a, x.b), low: Math.min(x.a, x.b), close: x.b })); }
    L = figure(bars, size); return L.map((x, i) => ({ ...x, box: size, time: time(i), high: (x.hi + .5) * size, low: (x.lo - .5) * size, close: (x.up ? x.hi : x.lo) * size }));
  };
  const info = i => { const x = L[i] || last(L); legend.innerHTML = h`${x ? h`<span>${stamp.format(x.t * 1000)}</span>` : ''}<span>C <b>${num(last(bars).close, digits)}</b></span><span>${NOTE[type]} <b>${num(size, digits)}</b></span>${x && type === 'punto' ? h`<span>${x.up ? 'Colonna in salita' : 'Colonna in discesa'} <b>${x.hi - x.lo + 1}</b></span>` : ''}`; };
  const levels = (S.levels ??= {})[id] ||= [], drawLevel = p => main.createPriceLine({ price: p, color: css('--s6'), lineWidth: 1, lineStyle: 2, axisLabelVisible: true }); let placing = null, cross = -1;
  const draw = first => { const d = build(); main.setData(d); info(cross); if (first) { const n = Math.max(20, Math.floor(el.clientWidth / (type === 'punto' ? 11 : 9))); chart.timeScale().setVisibleLogicalRange({ from: d.length - Math.min(n, d.length) - .5, to: d.length + 1.5 }); } };
  draw(true); levels.forEach(drawLevel);
  chart.subscribeCrosshairMove(p => { cross = p.time != null ? Math.round(p.time / 86400) - 1 : -1; info(cross); });
  chart.subscribeClick(p => { if (!placing || !p.point) return; const v = main.coordinateToPrice(p.point.y); if (v > 0) { levels.push(v); save(); drawLevel(v); } placing(); placing = null; });
  let wait = 0, gone = false; const on = e => { if (e.detail !== id || data.daily || me.fresh) return; const q = quotes.get(id), b = last(bars); if (!q?.p || q.stale || !q.t) return; b.close = q.p; b.high = Math.max(b.high, q.p); b.low = Math.min(b.low, q.p); wait ||= setTimeout(() => { wait = 0; if (!gone) draw(); }, 1000); };
  bus.addEventListener('quote', on);
  const me = { key, at: data.at, fresh: data.fresh, src: data.src, bars, intraday, digits, shape: true, place(d) { placing = d; }, set(d) { bars.length = 0; bars.push(...local(d)); draw(); Object.assign(me, { at: d.at, fresh: d.fresh, src: d.src }); }, destroy() { if (gone) return; gone = true; clearTimeout(wait); bus.removeEventListener('quote', on); chart.remove(); } };
  return me;
}

// ---- Disegni sopra il grafico: nuvola, canale automatico e disegni a mano ----
const alpha = (c, a) => c + Math.round(a * 255).toString(16).padStart(2, '0');
// Posizione di un istante tra le barre, anche a metà o oltre i bordi: così un disegno fatto sui giorni resta al suo posto anche sulle ore.
export function spot(bars, t) { const n = bars.length; if (n < 2) return 0; let a = 0, b = n - 1; if (t <= bars[0].time) return (t - bars[0].time) / (bars[1].time - bars[0].time); if (t >= bars[b].time) return b + (t - bars[b].time) / ((bars[b].time - bars[Math.max(0, b - 20)].time) / Math.min(20, b)); while (b - a > 1) { const m = (a + b) >> 1; bars[m].time <= t ? a = m : b = m; } return a + (t - bars[a].time) / (bars[b].time - bars[a].time); }
const good = d => d && ['linea', 'canale', 'fib'].includes(d.t) && [d.a, d.b].every(p => Array.isArray(p) && p.every(Number.isFinite)) && (d.t !== 'canale' || Number.isFinite(d.d));
export const saved = id => { const L = S.draw?.[id]; return Array.isArray(L) ? L.filter(good) : []; };
export function overlay({ el, chart, main, bars, css, digits, id, show, shift, unshift, cloud, channel }) {
  let ask, temp = null, tool = null; const ts = chart.timeScale(), L = i => { const f = Math.floor(i), x = ts.logicalToCoordinate(f); return x == null || i === f ? x : x + (i - f) * (ts.logicalToCoordinate(f + 1) - x); }, X = t => L(spot(bars, shift(t))), Y = p => main.priceToCoordinate(p);
  const line = (g, x0, y0, x1, y1, c, w = 2, dash = []) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]); };
  const under = g => {
    if (cloud) { const c = cloud(), up = css('--up'), dn = css('--down'); for (let i = 1; i < c.length; i++) { const p = c[i - 1], q = c[i]; if (p.a == null || q.a == null || p.b == null || q.b == null) continue; const x0 = L(p.i), x1 = L(q.i); if (x1 < -20 || x0 > ts.width() + 20) continue; g.fillStyle = alpha(q.a >= q.b ? up : dn, .2); g.beginPath(); g.moveTo(x0, Y(p.a)); g.lineTo(x1, Y(q.a)); g.lineTo(x1, Y(q.b)); g.lineTo(x0, Y(p.b)); g.fill(); } }
    if (channel) { const n = Math.min(show(), bars.length), f = bars.length - n, r = trend(bars.slice(f).map(b => b.close)); if (!r) return; const x0 = L(f), x1 = L(bars.length - 1), v = (i, k) => Y(r.a + r.b * i + k * r.sd), c = css('--s3'), E = [-2, 0, 2].map(k => [v(0, k), v(n - 1, k)]); if (E.flat().some(y => y == null)) return; g.fillStyle = alpha(c, .09); g.beginPath(); g.moveTo(x0, E[0][0]); g.lineTo(x1, E[0][1]); g.lineTo(x1, E[2][1]); g.lineTo(x0, E[2][0]); g.fill(); E.forEach((l, i) => line(g, x0, l[0], x1, l[1], c, i === 1 ? 1 : 1.5, i === 1 ? [5, 4] : [])); }
  };
  const over = (g, W) => {
    const c = css('--s2'), dot = (x, y) => { g.fillStyle = css('--panel'); g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.stroke(); };
    for (const d of temp ? [...saved(id), temp] : saved(id)) {
      const x0 = X(d.a[0]), y0 = Y(d.a[1]); if (x0 == null || y0 == null) continue; if (!d.b) { dot(x0, y0); continue; } const x1 = X(d.b[0]), y1 = Y(d.b[1]); if (x1 == null || y1 == null) continue;
      if (d.t === 'fib') {
        const a = Math.min(x0, x1); line(g, x0, y0, x1, y1, alpha(c, .6), 1, [3, 3]); g.font = `12px ${css('--font')}`; g.textBaseline = 'bottom';
        let was = -99; for (const f of FIB) { const p = d.b[1] + (d.a[1] - d.b[1]) * f, y = Y(p); if (y == null) continue; line(g, Math.max(0, a), y, W, y, c, f === 0 || f === 1 ? 1.5 : 1, f === .5 ? [5, 4] : []); if (Math.abs(y - was) < 15) continue; was = y; const s = `${num(f * 100, f * 1000 % 10 ? 1 : 0)}%  ${num(p, digits)}`, x = Math.max(4, a + 4), w = g.measureText(s).width; g.fillStyle = alpha(css('--panel'), .8); g.fillRect(x - 2, y - 15, w + 4, 14); g.fillStyle = css('--ink'); g.fillText(s, x, y - 1); }
      } else {
        const go = (k, w) => { const a = Y(d.a[1] + k), b = Y(d.b[1] + k); if (a == null || b == null) return null; line(g, x0, a, x1, b, c, w); const [xl, yl, xr, yr] = x1 >= x0 ? [x0, a, x1, b] : [x1, b, x0, a]; if (xr > xl && xr < W) line(g, xr, yr, W, yr + (yr - yl) / (xr - xl) * (W - xr), alpha(c, .7), w, [5, 4]); return [a, b]; };
        const A = go(0, 2), B = d.t === 'canale' && d.d != null ? go(d.d, 2) : null; if (A && B) { g.fillStyle = alpha(c, .1); g.beginPath(); g.moveTo(x0, A[0]); g.lineTo(x1, A[1]); g.lineTo(x1, B[1]); g.lineTo(x0, B[0]); g.fill(); }
      }
      if (d === temp) { dot(x0, y0); dot(x1, y1); }
    }
  };
  const view = (z, f) => ({ zOrder: () => z, renderer: () => ({ draw: t => t.useMediaCoordinateSpace(({ context: g, mediaSize: m }) => { g.save(); f(g, m.width); g.restore(); }) }) }), V = [view('bottom', under), view('top', over)];
  main.attachPrimitive({ attached: p => { ask = p.requestUpdate; }, detached() {}, updateAllViews() {}, paneViews: () => V, autoscaleInfo: (a, b) => { if (!cloud) return null; let lo = Infinity, hi = -Infinity; for (const p of cloud()) if (p.i >= a && p.i <= b && p.a != null && p.b != null) { lo = Math.min(lo, p.a, p.b); hi = Math.max(hi, p.a, p.b); } return hi > -Infinity ? { priceRange: { minValue: lo, maxValue: hi } } : null; } });
  // Il dito va sulla barra più vicina; se è a pochi pixel da massimo, minimo o chiusura si aggancia lì.
  const pin = pt => { const i = Math.max(0, Math.min(bars.length - 1, Math.round(ts.coordinateToLogical(pt.x)))), b = bars[i]; let p = main.coordinateToPrice(pt.y), best = 12; for (const k of ['high', 'low', 'close', 'open']) { const e = Math.abs(Y(b[k]) - pt.y); if (e < best) { best = e; p = b[k]; } } return [unshift(b.time), p]; };
  chart.subscribeCrosshairMove(p => { if (!tool || !temp || !p.point || p.paneIndex) return; const q = pin(p.point); if (tool.n === 1) temp.b = q; else if (tool.n === 2) temp.d = off(q); ask(); });
  const off = q => { const a = spot(bars, shift(temp.a[0])), b = spot(bars, shift(temp.b[0])), x = spot(bars, shift(q[0])); return q[1] - (temp.a[1] + (b === a ? 0 : (temp.b[1] - temp.a[1]) * (x - a) / (b - a))); };
  // I tocchi si leggono qui: la libreria prende due tocchi ravvicinati per un doppio tocco e perderebbe il secondo.
  let ear = null, from = null; const listen = () => { ear?.abort(); ear = new AbortController(); const o = { signal: ear.signal }; el.addEventListener('pointerdown', e => { from = e.isPrimary ? [e.clientX, e.clientY] : null; }, o); el.addEventListener('pointerup', e => { const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8 && x < ts.width() && y < chart.panes()[0].getHeight()) hit({ x, y }); from = null; }, o); };
  const hit = pt => {
    if (!tool) return; const q = pin(pt); if (!(q[1] > 0)) return; const { t, say, done } = tool;
    if (!tool.n) { temp = { t, a: q }; tool.n = 1; say('Tocca il secondo punto'); }
    else if (tool.n === 1) { if (q[0] === temp.a[0]) return say('Scegli un punto più lontano'); temp.b = q; if (t === 'canale') { tool.n = 2; say('Tocca dove passa l\'altra linea'); } else end(); }
    else { temp.d = off(q); end(); } ask?.();
    function end() { ((S.draw ??= {})[id] = saved(id)).push({ k: uid(), ...temp }); ear.abort(); temp = tool = null; save(); done(); }
  };
  return { ask: () => ask?.(), start(t, say, done) { temp = null; tool = { t, n: 0, say, done }; listen(); say('Tocca il primo punto'); ask?.(); }, stop() { ear?.abort(); temp = tool = null; ask?.(); } };
}

// ---- Nuvola di Ichimoku ----
export function cloudOf(bars) { const r = ichimoku(bars); return { ...r, pts: r.A.map((a, i) => ({ i: i + r.shift, a, b: r.B[i] })) }; }

// ---- Eventi: conti depositati e giornate più forti, numerati sul grafico e spiegati sotto ----
const FORM = { '10-Q': 'Conti del trimestre', '10-K': 'Conti dell\'anno', '20-F': 'Conti dell\'anno', '40-F': 'Conti dell\'anno' };
export async function events(ctx, box, cur, id, ok) {
  const { LC, main, css, show, unshift, step } = cur.gear, B = cur.bars, f = Math.max(1, B.length - show()), iso = t => new Date(t * 1000).toISOString().slice(0, 10), ny = t => cur.intraday ? iso(t - 5 * 3600) : iso(t), from = iso(B[f].time);
  box.innerHTML = h`<section><h2>Utili e notizie<small>i numeri sono sul grafico</small></h2><p class="note">Carico…</p></section>`; const E = [], dayOf = new Map(); B.forEach((b, i) => dayOf.set(iso(b.time), i));
  const at = d => { const t = Date.parse(d) / 1000; let i = B.length - 1; while (i >= 0 && B[i].time > t + (cur.intraday ? 86399 : 0)) i--; return i; }, move = (a, b) => (B[b].close / B[a].close - 1) * 100;
  const [fil, cal] = await Promise.all([api.filings(id).catch(() => []), api.yearEarnings(id, daysAgo(365), ymd(new Date(Date.now() + 100 * 864e5))).then(r => r.earningsCalendar || [], () => [])]); if (!ok()) return;
  const C = cal.filter(x => x.symbol === id && x.date), past = C.filter(x => x.epsActual != null && x.date >= from), next = C.filter(x => x.epsActual == null && x.date >= ymd(new Date())).sort((a, b) => a.date < b.date ? -1 : 1)[0];
  for (const x of past) { const i = at(x.date), j = Math.min(B.length - 1, x.hour === 'amc' && step <= 86400 ? i + 1 : i); if (i > 0) E.push({ i, d: x.date, kind: 'conti', n: 'Risultati pubblicati', x: x.epsEstimate ? `Utile ${num(x.epsActual)}, atteso ${num(x.epsEstimate)}` : `Utile ${num(x.epsActual)}`, v: cur.intraday ? null : move(j - 1, j) }); }
  for (const x of Array.isArray(fil) ? fil : []) { const d = String(x.filedDate || '').slice(0, 10), n = FORM[x.form]; if (!n || d < from || E.some(e => e.kind === 'conti' && Math.abs(Date.parse(e.d) - Date.parse(d)) < 12 * 864e5)) continue; const i = at(d); if (i > 0) E.push({ i, d, kind: 'conti', n, x: 'Giorno del deposito presso la SEC', v: cur.intraday ? null : move(i - 1, i) }); }
  // Le sei barre con il movimento più grande, lontane tra loro.
  const M = []; for (let i = f; i < B.length; i++) M.push([i, move(i - 1, i)]); M.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); let k = 0; const gap = Math.max(1, Math.round((B.length - f) / 40)); for (const [i, v] of M) { if (k >= 6) break; if (E.some(e => Math.abs(e.i - i) < gap)) continue; k++; E.push({ i, d: ny(unshift(B[i].time)), kind: 'mossa', n: v >= 0 ? 'Salita forte' : 'Discesa forte', v }); }
  E.sort((a, b) => a.i - b.i || (a.kind < b.kind ? -1 : 1)); E.forEach((e, i) => { e.k = i + 1; e.t = B[e.i].time; }); const pin = LC.createSeriesMarkers(main, []);
  const marks = on => pin.setMarkers(E.map(e => ({ time: e.t, position: e.kind === 'conti' ? 'belowBar' : 'aboveBar', shape: e.kind === 'conti' ? 'square' : 'circle', color: e.k === on ? css('--ink') : css(e.kind === 'conti' ? '--s1' : '--s4'), text: String(e.k), size: 1 })));
  marks(); const old = daysAgo(360);
  box.innerHTML = h`<section><h2>Utili e notizie<small>i numeri sono sul grafico</small></h2>${E.length ? h`<table class="lines"><tbody>${E.map(e => h`<tr data-e="${e.k}" role="button" tabindex="0" aria-expanded="false" style="cursor:pointer"><td><i class="evn ${e.kind}">${e.k}</i><b>${e.n}</b><small>${day(e.d)}${e.x ? h`, <span>${e.x}</span>` : ''}</small></td><td class="r"><b class="${sgn(e.v)}">${e.v == null ? '' : pct(e.v)}</b><small>${e.kind === 'mossa' ? 'Leggi le notizie' : ''}</small></td></tr>`)}</tbody></table>` : h`<p class="note">Nessun evento in questo periodo.</p>`}${next ? h`<p class="note">Prossimi conti: <b>${day(next.date)}</b></p>` : ''}<p class="note"><span>Quadrato: conti. Cerchio: le giornate con il movimento più grande.</span> <span>Le notizie sono quelle uscite in quei giorni: possono non essere la causa.</span></p></section>`;
  box.onclick = async ev => {
    if (ev.target.closest('[data-news]')) return; const r = ev.target.closest('[data-e]'); if (!r) return; const e = E[r.dataset.e - 1], open = r.getAttribute('aria-expanded') === 'true'; box.querySelectorAll('.evx').forEach(x => x.remove()); box.querySelectorAll('[data-e]').forEach(x => x.setAttribute('aria-expanded', false)); marks(open ? 0 : e.k); if (open) return;
    r.setAttribute('aria-expanded', true); r.insertAdjacentHTML('afterend', '<tr class="evx"><td colspan="2"><p class="note">Carico…</p></td></tr>'); const c = r.nextElementSibling.firstChild, a = Date.parse(e.d), wk = step > 7 * 86400 ? 30 : step > 86400 ? 6 : 0;
    if (e.d < old) return void (c.innerHTML = h`<p class="note">Le notizie gratuite arrivano fino a un anno fa.</p>`);
    try { const w = String(id).split('.')[0], L = cleanNews(await api.companyNews(id, ymd(new Date(a - 864e5)), ymd(new Date(a + wk * 864e5)), 1)).filter(n => n.datetime * 1000 < a + (wk + 1.2) * 864e5); if (!c.isConnected) return; c.innerHTML = L.length ? h`${newsRows(L.sort((x, y) => y.headline.includes(w) - x.headline.includes(w)).slice(0, 6))}` : h`<p class="note">Nessuna notizia trovata per quei giorni.</p>`; } catch (x) { if (c.isConnected) c.innerHTML = errBox(x); }
  };
  box.onkeydown = ev => { if (ev.key === 'Enter' && ev.target.dataset?.e) ev.target.click(); };
}
