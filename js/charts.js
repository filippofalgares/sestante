import { S, save, h, num, price, big, isFx, isX, LOC } from './store.js';
import { candles, quotes, TF, bus, ApiError } from './api.js';
// La libreria dei grafici si carica al primo uso, o in anticipo quando l'app è ferma.
let LC = window.LightweightCharts, lib;
export const loadCharts = () => lib ??= LC ? Promise.resolve() : new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'vendor/lightweight-charts.js';
  s.onload = () => { LC = window.LightweightCharts; ok(); }; s.onerror = () => { lib = null; s.remove(); no(new ApiError('rete', 'Non riesco a caricare i grafici. Controlla la connessione.')); };
  document.head.append(s);
});
// Colori del tema, letti una volta sola: rileggerli a ogni disegno costa. `setTheme` li dimentica.
const seen = new Map();
export const css = n => { let v = seen.get(n); if (!v && (v = getComputedStyle(document.documentElement).getPropertyValue(n).trim())) seen.set(n, v); return v; };
export const newTheme = () => seen.clear();
const tzShift = t => t - new Date(t * 1000).getTimezoneOffset() * 60;

export const sma = (v, n) => { let s = 0; return v.map((x, i) => { s += x; if (i >= n) s -= v[i - n]; return i >= n - 1 ? s / n : null; }); };
export const ema = (v, n) => { const k = 2 / (n + 1); let e = null, s = 0; return v.map((x, i) => { if (i < n - 1) { s += x; return null; } e = e == null ? (s + x) / n : x * k + e * (1 - k); return e; }); };
export function rsi(v, n = 14) {
  let g = 0, l = 0;
  return v.map((x, i) => {
    if (!i) return null;
    const d = x - v[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; if (i < n) return null; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
    return l ? 100 - 100 / (1 + g / l) : g ? 100 : 50;
  });
}
export function boll(v, n = 20, k = 2) {
  const m = sma(v, n);
  const sd = m.map((a, i) => a == null ? null : Math.sqrt(v.slice(i - n + 1, i + 1).reduce((s, x) => s + (x - a) ** 2, 0) / n));
  return [m.map((a, i) => a == null ? null : a + k * sd[i]), m.map((a, i) => a == null ? null : a - k * sd[i])];
}
export function macd(v) {
  const a = ema(v, 12), b = ema(v, 26), line = v.map((_, i) => b[i] == null ? null : a[i] - b[i]);
  const from = line.findIndex(x => x != null);
  const sig = from < 0 ? line : [...Array(from).fill(null), ...ema(line.slice(from), 9)];
  return { line, sig, hist: line.map((x, i) => sig[i] == null ? null : x - sig[i]) };
}

export const heikin = b => { let o, c; return b.map((x, i) => { const cl = (x.open + x.high + x.low + x.close) / 4, op = i ? (o + c) / 2 : (x.open + x.close) / 2; o = op; c = cl; return { ...x, open: op, close: cl, high: Math.max(x.high, op, cl), low: Math.min(x.low, op, cl) }; }); };
export function vwap(b) { let d, pv, v; return b.map(x => { const k = Math.floor(x.time / 86400); if (k !== d) { d = k; pv = v = 0; } pv += (x.high + x.low + x.close) / 3 * x.volume; v += x.volume; return v ? pv / v : null; }); }
export function atr(b, n = 14) { let a = null, s = 0; return b.map((x, i) => { const p = b[i - 1]?.close ?? x.close, t = Math.max(x.high - x.low, Math.abs(x.high - p), Math.abs(x.low - p)); if (i < n) { s += t; if (i < n - 1) return null; return a = s / n; } return a = (a * (n - 1) + t) / n; }); }
export function stoch(b, n = 14) {
  const k = b.map((x, i) => { if (i < n - 1) return null; const w = b.slice(i - n + 1, i + 1), lo = Math.min(...w.map(y => y.low)), hi = Math.max(...w.map(y => y.high)); return hi > lo ? (x.close - lo) / (hi - lo) * 100 : 50; });
  return [k, k.map((_, i) => i < n + 1 ? null : (k[i] + k[i - 1] + k[i - 2]) / 3)];
}
export const obv = b => { let s = 0; return b.map((x, i) => s += i ? Math.sign(x.close - b[i - 1].close) * x.volume : 0); };
export function sar(b, st = .02, mx = .2) {
  if (b.length < 2) return b.map(() => null);
  let up = b[1].close >= b[0].close, s = up ? b[0].low : b[0].high, ep = up ? b[0].high : b[0].low, af = st;
  return b.map((x, i) => {
    if (!i) return null;
    s += af * (ep - s); const p = b[i - 1], q = b[Math.max(0, i - 2)];
    s = up ? Math.min(s, p.low, q.low) : Math.max(s, p.high, q.high);
    if (up ? x.low < s : x.high > s) { up = !up; s = ep; ep = up ? x.high : x.low; af = st; }
    else if (up ? x.high > ep : x.low < ep) { ep = up ? x.high : x.low; af = Math.min(mx, af + st); }
    return s;
  });
}
export const TYPES = { candele: 'Candele', vuote: 'Candele vuote', heikin: 'Heikin Ashi', barre: 'Barre', linea: 'Linea', gradini: 'Gradini', area: 'Area', base: 'Sopra/sotto', renko: 'Renko', kagi: 'Kagi', punto: 'Punto e figura' };
export const SHAPES = ['renko', 'kagi', 'punto']; // contano i movimenti, non il tempo
// Lascia disegnare la pagina prima di un lavoro lungo.
export const frame = () => new Promise(r => { if (document.hidden) return r(); const t = setTimeout(r, 120); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); })); });
// Più grafici insieme: se ne costruisce uno per fotogramma, così la pagina risponde anche mentre compaiono.
let queue = Promise.resolve(); const turn = () => queue = queue.then(frame);
export const SCALES = { norm: 'Scala normale', log: 'Logaritmica', perc: 'Percentuale' };
export const IND = { vol: 'Volumi', sma20: 'Media 20', sma50: 'Media 50', ema12: 'Media esp. 12', bb: 'Bollinger', vwap: 'VWAP', sar: 'SAR', rsi: 'RSI 14', macd: 'MACD', stoch: 'Stocastico', atr: 'ATR 14', obv: 'OBV', ichi: 'Ichimoku', canale: 'Canale', eventi: 'Utili e notizie' };
const base = el => LC.createChart(el, {
  autoSize: true,
  layout: { background: { color: 'transparent' }, textColor: css('--dim'), fontFamily: css('--font'), fontSize: 12, attributionLogo: true, panes: { separatorColor: css('--line'), enableResize: true } },
  grid: { vertLines: { color: css('--grid') }, horzLines: { color: css('--grid') } },
  rightPriceScale: { borderColor: css('--line') }, timeScale: { borderColor: css('--line'), timeVisible: true, secondsVisible: false },
  crosshair: { mode: 0, vertLine: { color: css('--dim'), labelBackgroundColor: css('--head') }, horzLine: { color: css('--dim'), labelBackgroundColor: css('--head') } },
  handleScroll: { vertTouchDrag: false }, localization: { locale: LOC },
});

const nyDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
// Inizio della candela a cui appartiene l'istante `ms`; null se è precedente all'ultima candela.
export function slotOf(last, step, ms, stock) {
  if (step < 86400) { const k = Math.floor((tzShift(Math.floor(ms / 1000)) - last) / step); return k < 0 ? null : last + k * step; }
  const d = Date.parse(stock ? nyDay.format(ms) : new Date(ms).toISOString().slice(0, 10)) / 1000;
  if (d < last) return null;
  if (step === 86400) return d;
  if (step === 604800) return last + Math.floor((d - last) / step) * step;
  const m = new Date(d * 1000); return Math.max(last, Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), 1) / 1000);
}
// `before` toglie il grafico precedente solo quando quello nuovo è pronto.
// Se `prev` mostra già lo stesso tipo di grafico riceve solo i dati nuovi, senza essere ricostruito.
export async function priceChart(el, legend, id, alive, old, before, prev) {
  const { tf, ind } = S.chart, [data] = await Promise.all([candles(id, tf, alive, old), loadCharts()]);
  const shape = SHAPES.includes(S.chart.type), type = data.daily && !shape ? 'area' : TYPES[S.chart.type] ? S.chart.type : 'candele'; // la BCE dà un solo valore al giorno: niente candele
  if (!alive() || !data.bars.length) return data.bars.length ? null : { empty: true };
  const intraday = data.step < 86400;
  const local = d => d.bars.map(b => ({ ...b, time: intraday ? tzShift(b.time) : b.time })), dig = v => isFx(id) ? (v >= 20 ? 3 : 5) : v >= 1 ? 2 : v >= .01 ? 4 : 8, volumes = d => d.bars.some(b => b.volume);
  const keyOf = d => [id, tf, S.chart.type, S.chart.box, S.chart.scale, ind, S.theme, !!d.daily, volumes(d), dig(d.bars.at(-1).close)].join();
  if (prev?.key === keyOf(data)) { prev.set(data); return prev; }
  if (!prev) { await turn(); if (!alive()) return null; }
  const tools = () => import('./tecnica.js'), X = shape || ind.includes('ichi') || ind.includes('canale') || S.draw?.[id]?.length ? await tools() : null; if (!alive()) return null;
  const bars = local(data), key = keyOf(data);
  if (shape) { el.style.minHeight = '300px'; before?.(); el.textContent = ''; el.classList.remove('busy'); return X.shapes(el, legend, id, { LC, base, css, type, data, local, dig, key, intraday }); }
  // L'altezza giusta da subito: il grafico non si ridimensiona appena nato.
  const nPanes = 1 + ['vol', 'rsi', 'macd', 'stoch', 'atr', 'obv'].filter(k => ind.includes(k) && (!/vol|obv/.test(k) || volumes(data))).length; el.style.minHeight = 300 + (nPanes - 1) * 85 + 'px';
  before?.(); el.textContent = ''; el.classList.remove('busy');
  const chart = base(el), up = css('--up'), dn = css('--down');
  const digits = dig(bars.at(-1).close);
  const fmt = { priceFormat: { type: 'custom', minMove: 10 ** -digits, formatter: v => num(v, digits) } };
  const line = (c, pane = 0, w = 2, extra = {}) => chart.addSeries(LC.LineSeries, { color: c, lineWidth: w, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...(pane ? {} : fmt), ...extra }, pane);
  const main = type === 'candele' || type === 'heikin' ? chart.addSeries(LC.CandlestickSeries, { upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false, ...fmt })
    : type === 'vuote' ? chart.addSeries(LC.CandlestickSeries, { upColor: 'transparent', downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: true, borderUpColor: up, borderDownColor: dn, ...fmt })
    : type === 'linea' || type === 'gradini' ? chart.addSeries(LC.LineSeries, { color: css('--s1'), lineWidth: 2, lineType: type === 'gradini' ? 1 : 0, ...fmt })
    : type === 'base' ? chart.addSeries(LC.BaselineSeries, { baseValue: { type: 'price', price: bars[Math.max(0, bars.length - data.show)].close }, topLineColor: up, bottomLineColor: dn, topFillColor1: up + '55', topFillColor2: up + '08', bottomFillColor1: dn + '08', bottomFillColor2: dn + '55', ...fmt })
    : type === 'barre' ? chart.addSeries(LC.BarSeries, { upColor: up, downColor: dn, ...fmt })
    : chart.addSeries(LC.AreaSeries, { lineColor: css('--s1'), topColor: css('--s1') + '55', bottomColor: css('--s1') + '05', lineWidth: 2, ...fmt });
  const ohlc = ['candele', 'vuote', 'heikin', 'barre'].includes(type);
  const points = () => type === 'heikin' ? heikin(bars) : ohlc ? bars : bars.map(b => ({ time: b.time, value: b.close }));
  chart.priceScale('right').applyOptions({ mode: { log: 1, perc: 2 }[S.chart.scale] || 0 });
  const levels = (S.levels ??= {})[id] ||= [], drawLevel = p => main.createPriceLine({ price: p, color: css('--s6'), lineWidth: 1, lineStyle: 2, axisLabelVisible: true });
  let placing = null;
  chart.subscribeClick(p => { if (!placing || !p.point || p.paneIndex) return; const v = main.coordinateToPrice(p.point.y); if (v > 0) { levels.push(v); save(); drawLevel(v); } placing(); placing = null; });
  const has = k => ind.includes(k), out = [], extra = [];
  const add = (name, series, fn, color, d = 2) => out.push({ name, series, fn, color, d });
  let pane = 1;
  if (has('sma20')) add('M20', line(css('--s4')), c => sma(c, 20), '--s4', digits);
  if (has('sma50')) add('M50', line(css('--s1')), c => sma(c, 50), '--s1', digits);
  if (has('ema12')) add('ME12', line(css('--s6')), c => ema(c, 12), '--s6', digits);
  if (has('bb')) { add('B+', line(css('--s5'), 0, 1), c => boll(c)[0], '--s5', digits); add('B−', line(css('--s5'), 0, 1), c => boll(c)[1], '--s5', digits); }
  if (has('vwap') && intraday && bars.some(b => b.volume)) add('VWAP', line(css('--s2')), () => vwap(bars), '--s2', digits);
  if (has('sar')) add('SAR', line(css('--s6'), 0, 1, { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 1.5 }), () => sar(bars), '--s6', digits);
  let cloud = null, show = data.show;
  if (has('ichi')) {
    let I = X.cloudOf(bars); const again = f => () => f(I); cloud = () => I.pts;
    extra.push(() => { I = X.cloudOf(bars); });
    add('Conversione', line(css('--s2'), 0, 1), again(i => i.conv), '--s2', digits); add('Base', line(css('--s1'), 0, 1), again(i => i.base), '--s1', digits); add('Ritardata', line(css('--s5'), 0, 1), c => c.map((_, i) => c[i + I.shift] ?? null), '--s5', digits);
  }
  const unshift = t => intraday ? t + new Date(t * 1000).getTimezoneOffset() * 60 : t, shift = t => intraday ? tzShift(t) : Math.floor(t / 86400) * 86400;
  const gear = { el, LC, chart, main, bars, css, digits, id, show: () => show, step: data.step, shift, unshift, cloud, channel: has('canale') };
  let over = X && (cloud || has('canale') || X.saved(id).length) ? X.overlay(gear) : null;
  let vol;
  if (has('vol') && bars.some(b => b.volume)) { vol = chart.addSeries(LC.HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat: { type: 'custom', minMove: 1, formatter: big } }, pane++); }
  if (has('rsi')) {
    const s = line(css('--s1'), pane++); add('RSI', s, c => rsi(c), '--s1', 1);
    for (const p of [30, 70]) s.createPriceLine({ price: p, color: css('--dim'), lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
  }
  if (has('macd')) {
    const hist = chart.addSeries(LC.HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane);
    extra.push(c => hist.setData(macd(c).hist.map((v, i) => v == null ? { time: bars[i].time } : { time: bars[i].time, value: v, color: v >= 0 ? up : dn })));
    add('MACD', line(css('--s1'), pane), c => macd(c).line, '--s1', 3); add('Segnale', line(css('--s4'), pane), c => macd(c).sig, '--s4', 3); pane++;
  }
  if (has('stoch')) { const s = line(css('--s1'), pane); add('%K', s, () => stoch(bars)[0], '--s1', 1); add('%D', line(css('--s4'), pane++), () => stoch(bars)[1], '--s4', 1); for (const p of [20, 80]) s.createPriceLine({ price: p, color: css('--dim'), lineWidth: 1, lineStyle: 2, axisLabelVisible: false }); }
  if (has('atr')) add('ATR', line(css('--s1'), pane++), () => atr(bars), '--s1', digits);
  if (has('obv') && bars.some(b => b.volume)) { const s = line(css('--s1'), pane++); s.applyOptions({ priceFormat: { type: 'custom', minMove: 1, formatter: big } }); add('OBV', s, () => obv(bars), '--s1', 0); }
  el.style.minHeight = 300 + (chart.panes().length - 1) * 85 + 'px';
  chart.panes().forEach((p, i) => p.setStretchFactor(i ? 1 : 3.2));
  const volBar = b => ({ time: b.time, value: b.volume, color: (b.close >= b.open ? up : dn) + 'cc' });
  let vals = [];
  // `tail`: è cambiata solo l'ultima candela, basta aggiornare l'ultimo punto di ogni linea.
  const compute = tail => {
    const c = bars.map(b => b.close), z = bars.length - 1;
    if (cloud) extra[0](); vals = out.map(o => o.fn(c)); if (tail && !extra.length) return out.forEach((o, k) => vals[k][z] != null && o.series.update({ time: bars[z].time, value: vals[k][z] }));
    out.forEach((o, k) => o.series.setData(vals[k].map((v, i) => v == null ? { time: bars[i].time } : { time: bars[i].time, value: v })));
    extra.forEach(f => f(c));
  };
  main.setData(points()); levels.forEach(drawLevel); vol?.setData(bars.map(volBar)); compute();
  const stamp = new Intl.DateTimeFormat(LOC, { ...(intraday && { hour: '2-digit', minute: '2-digit' }), day: 'numeric', month: 'short', ...(!intraday && { year: 'numeric' }), timeZone: 'UTC' });
  const showLegend = i => {
    const b = bars[i] || bars.at(-1), k = bars[i] ? i : bars.length - 1; if (!b) return;
    legend.innerHTML = h`<span>${stamp.format(b.time * 1000)}</span>
      <span>A <b>${num(b.open, digits)}</b></span><span>Max <b>${num(b.high, digits)}</b></span><span>Min <b>${num(b.low, digits)}</b></span><span>C <b>${num(b.close, digits)}</b></span>
      ${b.volume ? h`<span>Vol <b>${big(b.volume)}</b></span>` : ''}
      ${out.map((x, j) => h`<span><i style="background:var(${x.color})"></i>${x.name} <b>${num(vals[j][k], x.d)}</b></span>`)}${cloud && cloud()[k - 26]?.b != null ? h`<span><i style="background:var(--up)"></i><i style="background:var(--down)"></i>Nuvola <b>${num(cloud()[k - 26].a, digits)} / ${num(cloud()[k - 26].b, digits)}</b></span>` : ''}`;
  };
  const index = new Map(); const reindex = () => { index.clear(); bars.forEach((b, i) => index.set(b.time, i)); }; reindex();
  let cross = -1;
  chart.subscribeCrosshairMove(p => { cross = p.time != null ? index.get(p.time) ?? -1 : -1; showLegend(cross); });
  showLegend(-1);
  chart.timeScale().setVisibleLogicalRange({ from: bars.length - Math.min(data.show, bars.length) - .5, to: bars.length + (cloud ? 26 : 1.5) });

  // Prezzi dal vivo: la candela si ridisegna al massimo cinque volte al secondo, anche se gli scambi sono molti di più.
  let lastCalc = 0, wait = 0, grown = false;
  const refresh = () => {
    wait = 0; const b = bars.at(-1); main.update(points().at(-1));
    if (grown || Date.now() - lastCalc > 2000) { lastCalc = Date.now(); vol?.update(volBar(b)); compute(!grown); grown = false; }
    if (cross < 0) showLegend(-1);
  };
  const onQuote = e => {
    if (e.detail !== id || data.daily || me.fresh) return; // uno storico vecchio non si allunga con il prezzo di adesso
    const q = quotes.get(id); if (!q?.p || q.stale || !q.t) return;
    let b = bars.at(-1);
    const slot = slotOf(b.time, data.step, q.t, !isX(id));
    if (slot == null) return;
    if (slot > b.time) { b = { time: slot, open: q.p, high: q.p, low: q.p, close: q.p, volume: 0 }; clearTimeout(wait); if (wait) refresh(); bars.push(b); reindex(); grown = true; }
    b.close = q.p; b.high = Math.max(b.high, q.p); b.low = Math.min(b.low, q.p); wait ||= setTimeout(refresh, 200);
  };
  bus.addEventListener('quote', onQuote);
  let gone = false;
  const me = { key, at: data.at, fresh: data.fresh, src: data.src, bars, intraday, digits, gear, place(done) { placing = done; },
    async tool(t, say, done) { if (!over) { const m = await tools(); if (gone) return; over = m.overlay(gear); } over.start(t, say, done); }, stop() { placing = null; over?.stop(); }, ask() { over?.ask(); },
    set(d) {
      clearTimeout(wait); wait = 0; grown = false; show = d.show; const r = chart.timeScale().getVisibleLogicalRange(), n = bars.length, next = local(d); bars.length = 0; bars.push(...next); reindex(); cross = -1;
      if (type === 'base') main.applyOptions({ baseValue: { type: 'price', price: bars[Math.max(0, bars.length - d.show)].close } });
      main.setData(points()); vol?.setData(bars.map(volBar)); compute(); showLegend(-1); if (r) chart.timeScale().setVisibleLogicalRange({ from: r.from + bars.length - n, to: r.to + bars.length - n });
      Object.assign(me, { at: d.at, fresh: d.fresh, src: d.src });
    },
    destroy() { if (gone) return; gone = true; over?.stop(); clearTimeout(wait); bus.removeEventListener('quote', onQuote); chart.remove(); } };
  return me;
}

// Confronto: ogni serie parte da 0% all'inizio del periodo comune.
// Con `old` mostra subito lo storico già visto; `fresh` avvisa quando c'è quello nuovo. `before` toglie il grafico precedente.
export async function compareChart(el, ids, tf, alive, old, before) {
  const [res] = await Promise.all([Promise.allSettled(ids.map(i => candles(i, tf, alive, old))), loadCharts()]);
  await turn(); if (!alive()) return null; before?.();
  const late = res.map(r => r.value?.fresh).filter(Boolean), fresh = late.length ? Promise.allSettled(late).then(L => { if (!L.some(x => x.status === 'fulfilled')) throw L[0].reason; }) : undefined; fresh?.catch(() => {});
  const ok = res.map((r, i) => r.status === 'fulfilled' && r.value.bars.length ? { id: ids[i], k: i, bars: r.value.bars.slice(-r.value.show), step: r.value.step } : null).filter(Boolean);
  const errors = res.map((r, i) => r.status === 'rejected' ? { id: ids[i], msg: r.reason.message } : null).filter(Boolean);
  if (!ok.length) return { errors, rows: [], fresh };
  const start = Math.max(...ok.map(o => o.bars[0].time));
  el.textContent = '';
  const chart = base(el);
  const rows = ok.map(o => {
    const b = o.bars.filter(x => x.time >= start); if (!b.length) return null;
    const p0 = b[0].close, pts = b.map(x => ({ time: o.step < 86400 ? tzShift(x.time) : x.time, value: (x.close / p0 - 1) * 100 }));
    const s = chart.addSeries(LC.LineSeries, { color: css('--s' + (o.k + 1)), lineWidth: 2, priceLineVisible: false, title: '', priceFormat: { type: 'custom', minMove: .01, formatter: v => num(v, 2, true) + '%' } });
    s.setData(pts);
    return { id: o.id, k: o.k, perf: pts.at(-1).value, max: Math.max(...pts.map(p => p.value)), min: Math.min(...pts.map(p => p.value)) };
  }).filter(Boolean);
  chart.timeScale().fitContent();
  return { rows, errors, fresh, series: ok, destroy: () => chart.remove() };
}

// Rapporto tra due titoli, sugli istanti in comune.
export function ratioChart(el, A, B) {
  const m = new Map(B.bars.map(b => [b.time, b.close])), pts = A.bars.filter(b => m.get(b.time)).map(b => ({ time: A.step < 86400 ? tzShift(b.time) : b.time, value: b.close / m.get(b.time) }));
  if (pts.length < 3) return null;
  const chart = base(el), l = pts.at(-1).value, d = l >= 1 ? 3 : l >= .01 ? 5 : 8;
  chart.addSeries(LC.LineSeries, { color: css('--s1'), lineWidth: 2, priceLineVisible: false, priceFormat: { type: 'custom', minMove: 10 ** -d, formatter: v => num(v, d) } }).setData(pts); chart.timeScale().fitContent();
  return chart;
}
export function correlation(A, B) {
  const m = new Map(B.bars.map(b => [b.time, b.close])), t = A.bars.filter(b => m.has(b.time)); if (t.length < 12) return null;
  const x = [], y = []; for (let i = 1; i < t.length; i++) { x.push(Math.log(t[i].close / t[i - 1].close)); y.push(Math.log(m.get(t[i].time) / m.get(t[i - 1].time))); }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length, mx = mean(x), my = mean(y); let xy = 0, xx = 0, yy = 0;
  x.forEach((v, i) => { xy += (v - mx) * (y[i] - my); xx += (v - mx) ** 2; yy += (y[i] - my) ** 2; }); return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}
// Più serie, anche in riquadri sovrapposti, ognuno con la sua scala.
export async function multi(el, series, alive, before) {
  await loadCharts(); await turn(); if (!alive()) return null; before?.(); el.textContent = ''; el.classList.remove('busy');
  const chart = base(el), col = c => c?.startsWith('--') ? css(c) : c;
  for (const s of series) {
    const c = col(s.color), o = { priceLineVisible: false, lastValueVisible: s.type !== 'hist', lineWidth: 2, priceFormat: { type: 'custom', minMove: 1e-6, formatter: s.f }, ...(s.type === 'area' ? { lineColor: c, topColor: c + '55', bottomColor: c + '08' } : c ? { color: c } : {}) };
    chart.addSeries({ line: LC.LineSeries, area: LC.AreaSeries, hist: LC.HistogramSeries }[s.type], o, s.pane || 0).setData(s.data);
  }
  chart.applyOptions({ layout: { attributionLogo: false } }); chart.panes().forEach((p, i) => p.setStretchFactor(i ? 1 : 2.4)); chart.timeScale().fitContent(); return chart;
}
// Grafico piccolo. Quando arriva lo storico nuovo cambia solo i dati, senza ricostruirsi.
export async function miniChart(el, id, tf, alive, old) {
  let [d] = await Promise.all([candles(id, tf, alive, old), loadCharts()]); await turn(); if (!alive()) return; el.textContent = ''; el.classList.toggle('stale', !!d.fresh); if (!d.bars.length) return;
  const local = d => d.bars.slice(-d.show).map(b => ({ ...b, time: d.step < 86400 ? tzShift(b.time) : b.time })), chart = base(el); let bars = local(d), gone = false; const up = css('--up'), dn = css('--down');
  chart.applyOptions({ handleScroll: false, handleScale: false, layout: { attributionLogo: false } });
  const s = chart.addSeries(LC.CandlestickSeries, { upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false, priceFormat: { type: 'custom', minMove: 1e-8, formatter: v => price(v, id) } });
  s.setData(bars); chart.timeScale().fitContent();
  d.fresh?.then(() => candles(id, tf, alive)).then(n => { if (gone || !n.bars.length) return; d = { ...n, fresh: null }; bars = local(d); s.setData(bars); chart.timeScale().fitContent(); el.classList.remove('stale'); }).catch(() => {});
  const on = e => { if (e.detail !== id || d.daily || d.fresh) return; const q = quotes.get(id); let b = bars.at(-1); if (!q?.p || q.stale || !q.t) return; const t = slotOf(b.time, d.step, q.t, !isX(id)); if (t == null) return; if (t > b.time) bars.push(b = { time: t, open: q.p, high: q.p, low: q.p, close: q.p }); b.close = q.p; b.high = Math.max(b.high, q.p); b.low = Math.min(b.low, q.p); s.update(b); };
  bus.addEventListener('quote', on); return () => { gone = true; bus.removeEventListener('quote', on); chart.remove(); };
}
export { TF };
