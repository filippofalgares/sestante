// Solo calcoli, senza schermo: mattoncini, Kagi, punto e figura, Ichimoku, canali, profilo di mercato, coppie, rotazione.
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
export const last = a => a[a.length - 1];

// Passo "tondo" più vicino a un valore: 1, 2, 2,5, 5 per una potenza di dieci.
export function round(v) { if (!(v > 0)) return 1; const p = 10 ** Math.floor(Math.log10(v)); return +([1, 2, 2.5, 5, 10].reduce((a, k) => Math.abs(k * p - v) < Math.abs(a * p - v) ? k : a) * p).toPrecision(6); }
// Escursione media delle ultime 14 barre: da qui nasce la misura dei mattoncini.
export function swing(b, n = 14) { const L = b.slice(-n - 1); if (L.length < 2) return 0; return mean(L.slice(1).map((x, i) => Math.max(x.high - x.low, Math.abs(x.high - L[i].close), Math.abs(x.low - L[i].close)))); }

// ---- Grafici senza tempo ----
// Renko: un mattoncino ogni `box` di strada. Per girare serve il doppio, perché il primo passo è già occupato.
export function renko(b, box) {
  const o = [], e = box * 1e-9; if (!b.length || !(box > 0)) return o; let p = Math.round(b[0].close / box) * box, d = 0;
  for (const x of b) for (;;) {
    const up = d >= 0 ? p + box : p + 2 * box, dn = d <= 0 ? p - box : p - 2 * box;
    if (x.close >= up - e) { o.push({ t: x.time, a: up - box, b: up }); p = up; d = 1; } else if (x.close <= dn + e) { o.push({ t: x.time, a: dn + box, b: dn }); p = dn; d = -1; } else break;
  }
  return o;
}
// Kagi: una linea che prosegue finché il prezzo non torna indietro di `rev`. `k`: punto in cui la linea cambia spessore, `w`: spessore all'inizio.
export function kagi(b, rev) {
  const L = []; if (!b.length || !(rev > 0)) return L; let d = 0, a = b[0].close, p = a, t = b[0].time;
  for (const x of b) {
    const c = x.close;
    if (!d) { if (Math.abs(c - a) >= rev) { d = Math.sign(c - a); p = c; } continue; }
    if (d * (c - p) > 0) p = c; else if (d * (p - c) >= rev) { L.push({ t, a, b: p }); a = p; p = c; d = -d; t = x.time; }
  }
  if (d) L.push({ t, a, b: p }); let w = L[0]?.b > L[0]?.a;
  return L.map((s, i) => { const at = L[i - 1]?.a, up = s.b > s.a, o = { ...s, w, k: null }; if (at != null && (up ? s.b > at && !w : s.b < at && w)) { o.k = at; w = !w; } return o; });
}
// Punto e figura: colonne di X quando sale e di O quando scende. Si cambia colonna dopo `rev` caselle al contrario.
export function figure(b, box, rev = 3) {
  const C = []; if (!b.length || !(box > 0)) return C; const fl = v => Math.floor(v / box + 1e-9), ce = v => Math.ceil(v / box - 1e-9); let c = null, f = fl(b[0].close);
  for (const x of b) {
    const hi = fl(x.high), lo = ce(x.low);
    if (!c) { if (hi >= f + 1) C.push(c = { t: x.time, up: true, lo: f, hi }); else if (lo <= f - 1) C.push(c = { t: x.time, up: false, lo, hi: f }); continue; }
    if (c.up) { if (hi > c.hi) c.hi = hi; else if (lo <= c.hi - rev) C.push(c = { t: x.time, up: false, lo, hi: c.hi - 1 }); }
    else if (lo < c.lo) c.lo = lo; else if (hi >= c.lo + rev) C.push(c = { t: x.time, up: true, lo: c.lo + 1, hi });
  }
  return C;
}

// ---- Analisi tecnica ----
// Ichimoku classico 9, 26, 52. I due bordi della nuvola valgono 26 barre più avanti.
export function ichimoku(b, p = 9, q = 26, r = 52) {
  const mid = n => b.map((_, i) => { if (i < n - 1) return null; let h = -Infinity, l = Infinity; for (let k = i - n + 1; k <= i; k++) { h = Math.max(h, b[k].high); l = Math.min(l, b[k].low); } return (h + l) / 2; });
  const a = mid(p), c = mid(q); return { conv: a, base: c, A: a.map((v, i) => v == null || c[i] == null ? null : (v + c[i]) / 2), B: mid(r), shift: q };
}
// Retta che passa più vicino ai punti, e quanto se ne allontanano.
export function trend(y) {
  const n = y.length; if (n < 3) return null; const mx = (n - 1) / 2, my = mean(y); let xy = 0, xx = 0; y.forEach((v, i) => { xy += (i - mx) * (v - my); xx += (i - mx) ** 2; });
  const b = xy / xx, a = my - b * mx, sd = Math.sqrt(y.reduce((s, v, i) => s + (v - a - b * i) ** 2, 0) / n); return { a, b, sd };
}
export const FIB = [0, .236, .382, .5, .618, .786, 1];

// ---- Profilo di mercato: in quanti periodi della giornata il prezzo è passato da ogni fascia ----
// `slot(barra)`: numero del periodo. Torna le fasce dall'alto in basso, la più visitata e quelle che tengono insieme il 70%.
export function profile(b, step, slot) {
  const R = new Map(), fl = v => Math.floor(v / step + 1e-9); for (const x of b) { const s = slot(x); for (let k = fl(x.low); k <= fl(x.high); k++) { const r = R.get(k) || R.set(k, new Set()).get(k); r.add(s); } }
  if (!R.size) return null; const ks = [...R.keys()], lo = Math.min(...ks), hi = Math.max(...ks), rows = []; for (let k = hi; k >= lo; k--) rows.push({ k, p: k * step, s: [...(R.get(k) || [])].sort((a, c) => a - c) });
  const N = rows.map(r => r.s.length), tot = N.reduce((a, c) => a + c, 0), mid = (rows.length - 1) / 2, mx = Math.max(...N); let poc = 0; N.forEach((n, i) => { if (n === mx && (N[poc] !== mx || Math.abs(i - mid) < Math.abs(poc - mid))) poc = i; });
  let a = poc, c = poc, sum = N[poc]; while (sum < tot * .7 - 1e-9) { const u = a > 0 ? N[a - 1] : -1, d = c < N.length - 1 ? N[c + 1] : -1; if (u >= d) sum += N[--a]; else sum += N[++c]; }
  return { rows, poc, top: a, bottom: c, step, high: Math.max(...b.map(x => x.high)), low: Math.min(...b.map(x => x.low)), open: b[0].open, close: last(b).close, vah: (rows[a].k + 1) * step, val: rows[c].p, mid: rows[poc].p + step / 2 };
}

// ---- Due titoli insieme ----
export function align(A, B) { const m = new Map(B.map(b => [b.time, b.close])); return A.filter(x => x.close > 0 && m.get(x.time) > 0).map(x => ({ t: x.time, a: x.close, b: m.get(x.time) })); }
// Rendimenti di A spiegati da quelli di B: pendenza, quota spiegata, legame.
export function regress(P) {
  const x = [], y = []; for (let i = 1; i < P.length; i++) { x.push((P[i].b / P[i - 1].b - 1) * 100); y.push((P[i].a / P[i - 1].a - 1) * 100); } const n = x.length; if (n < 10) return null;
  const mx = mean(x), my = mean(y); let xy = 0, xx = 0, yy = 0; x.forEach((v, i) => { xy += (v - mx) * (y[i] - my); xx += (v - mx) ** 2; yy += (y[i] - my) ** 2; }); if (!xx || !yy) return null;
  const beta = xy / xx, alpha = my - beta * mx, r = xy / Math.sqrt(xx * yy), se = Math.sqrt(Math.max(0, (yy - beta * xy) / (n - 2))); return { x, y, beta, alpha, r, r2: r * r, se, n };
}
export function stat(v) { const m = mean(v), sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1 || 1)); return { m, sd, z: sd ? (last(v) - m) / sd : 0, lo: Math.min(...v), hi: Math.max(...v) }; }

// ---- Rotazione ----
// Forza: quanto il titolo va meglio del riferimento rispetto alla sua media di sei mesi. Slancio: di quanto è cambiata in quattro settimane.
export function rotation(A, B, n = 26, k = 4) {
  const P = align(A, B), r = P.map(p => p.a / p.b), o = []; let e = null; const F = []; r.forEach((v, i) => { e = e == null ? v : e + (v - e) * .4; if (i < n - 1) return F.push(null); let s = 0; for (let j = i - n + 1; j <= i; j++) s += r[j]; F.push((e / (s / n) - 1) * 100); });
  let y = null; F.forEach((f, i) => { const g = F[i - k]; if (f == null || g == null) return; y = y == null ? f - g : y + (f - g - y) * .6; o.push({ t: P[i].t, x: f, y }); }); return o;
}
export const phase = p => p.x >= 0 ? p.y >= 0 ? 'guida' : 'rallenta' : p.y >= 0 ? 'recupera' : 'indietro';
