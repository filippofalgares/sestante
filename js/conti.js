// Solo calcoli, senza schermo: valutazione, pesi del portafoglio, stagionalità, diario, indicatori.
const mean = a => a.reduce((s, v) => s + v, 0) / a.length, sdev = a => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
export const median = a => { a = a.filter(Number.isFinite).sort((x, y) => x - y); const n = a.length; return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : null; };

// ---- Valutazione: flussi di cassa dei prossimi dieci anni più il valore di tutti quelli dopo ----
// Crescita piena per cinque anni, poi scende in modo graduale fino a quella di lungo periodo. Tassi in percentuale.
export function dcf({ f, g, r, t }) {
  const F = [], P = []; let v = f; if (!(r > t)) return null;
  for (let y = 1; y <= 10; y++) { v *= 1 + (y <= 5 ? g : g + (t - g) * (y - 5) / 6) / 100; F.push(v); P.push(v / (1 + r / 100) ** y); }
  const end = v * (1 + t / 100) / ((r - t) / 100) / (1 + r / 100) ** 10, ten = P.reduce((a, b) => a + b, 0); return { F, P, ten, end, v: ten + end };
}
// Crescita che giustifica un prezzo: quella con cui la stima coincide con quanto costa oggi.
export function implied({ f, r, t }, price) {
  if (!(f > 0 && price > 0 && r > t)) return null; let a = -60, b = 150; const F = g => dcf({ f, g, r, t }).v; if (F(a) > price || F(b) < price) return null;
  for (let i = 0; i < 70; i++) { const m = (a + b) / 2; F(m) < price ? a = m : b = m; } return (a + b) / 2;
}

// ---- Pesi del portafoglio, sempre positivi e con un massimo per titolo ----
// Punto più vicino tra i pesi ammessi: somma 1, ognuno tra 0 e il suo massimo.
export function fit(x, cap) { let a = Math.min(...x) - 1, b = Math.max(...x); for (let i = 0; i < 60; i++) { const m = (a + b) / 2; x.reduce((s, v, k) => s + Math.min(cap[k], Math.max(0, v - m)), 0) > 1 ? a = m : b = m; } const o = x.map((v, k) => Math.min(cap[k], Math.max(0, v - (a + b) / 2))), s = o.reduce((p, v) => p + v, 0); return o.map(v => v / s); }
export const covar = R => { const M = R.map(mean), n = R[0].length; return R.map((a, i) => R.map((b, j) => { let s = 0; for (let k = 0; k < n; k++) s += (a[k] - M[i]) * (b[k] - M[j]); return s / (n - 1); })); };
const mul = (C, w) => C.map(c => c.reduce((s, v, j) => s + v * w[j], 0));
// Oscillazione più bassa possibile: discesa accelerata, che riparte quando smette di migliorare.
export function calm(C, cap) {
  const L = Math.max(...C.map(c => c.reduce((s, v) => s + Math.abs(v), 0))) || 1, q = w => mul(C, w).reduce((s, v, i) => s + v * w[i], 0); let w = fit(cap.map(() => 1 / cap.length), cap), y = w, t = 1, best = q(w);
  for (let i = 0; i < 4000; i++) { const g = mul(C, y), n = fit(y.map((v, k) => v - g[k] / L), cap), e = q(n); if (e > best + 1e-18) { if (t === 1) break; t = 1; y = w; continue; } const u = (1 + Math.sqrt(1 + 4 * t * t)) / 2, d = Math.max(...n.map((v, k) => Math.abs(v - w[k]))); y = n.map((v, k) => v + (t - 1) / u * (v - w[k])); w = n; t = u; best = e; if (d < 1e-9 && i > 20) break; }
  return w.map(v => v < 5e-4 ? 0 : v).map((v, _, a) => v / a.reduce((s, x) => s + x, 0));
}
// Ogni titolo porta la stessa parte di rischio. Chi supera il massimo si ferma lì e il resto si divide tra gli altri.
export function even(C, cap) {
  C = C.map((c, i) => c.map((v, j) => i === j ? Math.max(v, 1e-10) : v)); const n = C.length, sd = C.map((c, i) => Math.sqrt(c[i])); let w = sd.map(s => 1 / s);
  for (let k = 0; k < 500; k++) for (let i = 0; i < n; i++) { const b = mul(C, w)[i] - C[i][i] * w[i]; w[i] = (-b + Math.sqrt(b * b + 4 * C[i][i] / n)) / (2 * C[i][i]); }
  const s = w.reduce((a, b) => a + b, 0); w = w.map(v => v / s); const stop = new Set();
  for (let k = 0; k < n; k++) { const over = w.findIndex((v, i) => !stop.has(i) && v > cap[i] + 1e-9); if (over < 0) break; w.forEach((v, i) => { if (v > cap[i] && !stop.has(i)) stop.add(i); }); const used = [...stop].reduce((a, i) => a + cap[i], 0), free = w.reduce((a, v, i) => a + (stop.has(i) ? 0 : v), 0); w = w.map((v, i) => stop.has(i) ? cap[i] : v / free * (1 - used)); }
  return w;
}

// ---- Confronto con un indice: le quantità di oggi, tenute ferme per tutto il periodo ----
// `V`: valore di oggi di ogni titolo. `R`: rendimenti giornalieri. `B`: quelli dell'indice.
export function versus(V, R, B) {
  const n = B.length, S0 = V.map((v, i) => R[i].reduce((a, x) => a / (1 + x), v)), P = [S0.reduce((a, b) => a + b, 0)], now = [...S0], I = [1];
  for (let k = 0; k < n; k++) { now.forEach((v, i) => { now[i] = v * (1 + R[i][k]); }); P.push(now.reduce((a, b) => a + b, 0)); I.push(I[k] * (1 + B[k])); }
  const E = P.map(v => v / P[0]), rp = E[n] - 1, rb = I[n] - 1, D = E.slice(1).map((v, k) => v / E[k] - 1), W = S0.map(v => v / P[0]), T = V.map((v, i) => { const r = v / S0[i] - 1; return { i, w: W[i], r, c: W[i] * r, x: W[i] * (r - rb) }; });
  const mb = mean(B), md = mean(D), cv = D.reduce((s, v, k) => s + (v - md) * (B[k] - mb), 0) / (n - 1), vb = sdev(B), vd = sdev(D); return { E, I, D, rp, rb, T, beta: vb ? cv / vb ** 2 : null, corr: vb && vd ? cv / vb / vd : null, te: sdev(D.map((v, k) => v - B[k])) };
}

// ---- Stagionalità ----
// Da barre di qualunque durata alla variazione di ogni mese completo.
export function months(bars, now = Date.now()) {
  const m = new Map(); for (const b of bars) { const d = new Date(b.time * 1000), k = d.getUTCFullYear() * 12 + d.getUTCMonth(); if (b.close > 0) m.set(k, b.close); }
  const d = new Date(now), cur = d.getUTCFullYear() * 12 + d.getUTCMonth(); return [...m.keys()].sort((a, b) => a - b).filter(k => m.has(k - 1)).map(k => ({ y: Math.floor(k / 12), m: k % 12, v: (m.get(k) / m.get(k - 1) - 1) * 100, open: k === cur }));
}
// `t`: quante volte la media supera l'errore tipico. Con dodici mesi da guardare serve almeno 3 per non scambiare il caso per una regola.
export const season = L => Array.from({ length: 12 }, (_, m) => { const v = L.filter(x => x.m === m && !x.open).map(x => x.v); return { m, n: v.length, avg: v.length ? mean(v) : null, med: median(v), up: v.length ? v.filter(x => x > 0).length / v.length : null, max: v.length ? Math.max(...v) : null, min: v.length ? Math.min(...v) : null, t: v.length > 4 && sdev(v) ? mean(v) / (sdev(v) / Math.sqrt(v.length)) : 0 }; });

// ---- Diario: costo medio ponderato, commissioni comprese ----
// `rate(id, data)`: cambio verso la valuta dei totali in quel giorno, oppure null.
export function journal(ops, rate = () => 1) {
  const H = {}, out = [], byDate = [...ops].map((o, i) => [o, i]).sort((a, b) => a[0].d < b[0].d ? -1 : a[0].d > b[0].d ? 1 : (a[0].s ? 1 : 0) - (b[0].s ? 1 : 0) || a[1] - b[1]);
  for (const [o] of byDate) {
    const h = H[o.id] ??= { q: 0, c: 0, C: 0 }, x = rate(o.id, o.d), fee = o.fee || 0;
    if (!o.s) { h.q += o.qty; h.c += o.qty * o.price + fee; h.C += (o.qty * o.price + fee) * x; out.push({ ...o, avg: h.c / h.q }); continue; }
    const q = Math.min(o.qty, h.q), lack = o.qty - q > 1e-9 * Math.max(1, o.qty), c = h.q ? h.c * q / h.q : 0, C = h.q ? h.C * q / h.q : 0, take = o.qty * o.price - fee;
    h.q -= q; h.c -= c; h.C -= C; if (h.q < 1e-9) h.q = h.c = h.C = 0;
    out.push(lack ? { ...o, lack } : { ...o, cost: c, g: take - c, G: take * x - C, p: c ? (take / c - 1) * 100 : null });
  }
  return { out, H };
}

// ---- Indicatori sulle chiusure, l'ultima è il prezzo di adesso ----
export function rsi(C, n = 14) { if (C.length <= n) return null; let g = 0, l = 0; for (let i = 1; i < C.length; i++) { const d = C[i] - C[i - 1], u = Math.max(0, d), w = Math.max(0, -d); if (i <= n) { g += u / n; l += w / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + w) / n; } } return l ? 100 - 100 / (1 + g / l) : g ? 100 : 50; }
export const sma = (C, n) => C.length < n ? null : mean(C.slice(-n));

// ---- Prossime mosse delle banche centrali ----
const msD = s => Date.parse(s) / 864e5, at = (L, d) => { let a = 0, b = L.length - 1, r = null; while (a <= b) { const m = a + b >> 1; if (L[m][0] <= d) { r = L[m]; a = m + 1; } else b = m - 1; } return r; };
// Rendimento di un titolo USA a breve -> tasso medio a un giorno fino alla scadenza, su 360 giorni come i Fed funds.
export const daily = (t, y) => Math.log(t <= .5 ? 1 + y / 100 * t : (1 + y / 200) ** (2 * t)) / t * 100 * 360 / 365;
// `P`: [giorno, [[anni, rendimento], …]]; `R`: tasso a un giorno; `G`: tasso deciso; `M`: riunioni; `eff`: giorni prima che la decisione valga.
// Il rendimento a T anni è la media dei tassi a un giorno fino a T, più uno scarto. Minimi quadrati con un freno a mosse ampie e cambi bruschi.
export function mosse({ P, R, G, M, eff, conv, flat }) {
  const [d, C] = P.at(-1), r0 = at(R, d)[1], when = (m, d0) => (msD(m) + eff - msD(d0)) / 365.25, todo = M.map(m => ({ m, t: when(m, d) })).filter(x => x.t > 0 && x.t < .98), G1 = G.at(-1)[0], known = [], L = [];
  for (const x of todo) { const e = new Date((msD(x.m) + eff) * 864e5).toISOString().slice(0, 10); if (e <= G1) { const a = at(G, x.m), b = G.find(g => g[0] >= e); known.push([x.t, b.at(-1) - a.at(-1)]); } else L.push(x); }
  const Q = C.map(([t, y]) => [t, conv(t, y) - known.reduce((s, [u, v]) => s + v * Math.max(0, t - u) / t, 0)]), n = L.length, T = L.map(x => x.t); let b = 0;
  if (!flat) { // Lo scarto si legge sul titolo più corto quando scade prima della riunione; altrimenti vale quello delle ultime volte.
    const free = Q.filter(p => !n || p[0] <= T[0] + .02); if (free.length) b = free.at(-1)[1] - r0;
    else { const H = []; for (let i = P.length - 1; i >= 0 && H.length < 15 && msD(d) - msD(P[i][0]) <= 120; i--) { const [q, c] = P[i], w = M.map(m => when(m, q)).find(t => t > 0), r = at(R, q); if (w >= c[0][0] && r) H.push(conv(...c[0]) - r[1]); } if (H.length) b = H.sort((x, y) => x - y)[H.length >> 1]; }
  }
  const A = T.map(() => Array(n).fill(0)), B = Array(n).fill(0), x = Array(n); for (const [t, y] of Q) { const f = T.map(u => Math.max(0, t - u) / t), e = y - r0 - b; for (let i = 0; i < n; i++) { B[i] += f[i] * e; for (let j = 0; j < n; j++) A[i][j] += f[i] * f[j]; } }
  for (let i = 0; i < n; i++) { A[i][i] += .01; if (i) { A[i][i] += .05; A[i - 1][i - 1] += .05; A[i][i - 1] -= .05; A[i - 1][i] -= .05; } }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const k = A[j][i] / A[i][i]; for (let c = i; c < n; c++) A[j][c] -= k * A[i][c]; B[j] -= k * B[i]; }
  for (let i = n - 1; i >= 0; i--) { let s = B[i]; for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
  return { d, r0, b, L: L.map((l, i) => ({ m: l.m, x: x[i] })) };
}

// ---- Forza delle valute ----
// `a`, `b`: cambi contro euro di inizio e fine periodo. Forza: variazione media contro tutte le altre, in percentuale.
export function strength(L, a, b) { const g = L.map(c => -Math.log(b[c] / a[c])), m = g.reduce((s, v) => s + v, 0); return L.map((c, i) => ({ c, v: (Math.exp((g[i] * L.length - m) / (L.length - 1)) - 1) * 100 })).sort((x, y) => y.v - x.v); }
