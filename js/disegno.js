// Conti e disegno dei widget. Lo stesso codice gira nell'app (canvas) e in Scriptable sull'iPhone:
// widget.js lo unisce a scriptable.js quando prepara il codice da copiare. Per questo qui non ci sono import.
export const CODICE = 4; // da aumentare quando il codice in Scriptable va copiato di nuovo
export const TAGLIE = { p: [170, 170], m: [364, 170], g: [364, 382] };
export const GIORNI = { '1G': 1, '1M': 31, '3M': 92, '6M': 183, '1A': 366 };
const TEMI = {
  scuro: { bg: '#0c0c0e', ink: '#fafafa', dim: '#a3a3aa', line: '#29292d', up: '#2fd896', down: '#ff6b70', s1: '#3987e5', bup: '#0a8754', bdn: '#d92d36' },
  chiaro: { bg: '#ffffff', ink: '#0b0b0c', dim: '#5a5f6b', line: '#dcdfe6', up: '#0a8050', down: '#cf222e', s1: '#1f6fe5', bup: '#0a8754', bdn: '#dc2f36' },
};
export const tema = n => TEMI[n] || TEMI.scuro;

const fini = v => typeof v === 'number' && isFinite(v);
export function formati(loc) {
  const F = {}, num = (v, d = 2, segno = false) => fini(v) ? (F[d + '' + segno] ??= new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always', signDisplay: segno ? 'exceptZero' : 'auto' })).format(v) : '–';
  const ora = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit' }), giorno = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' });
  return {
    num, pct: v => fini(v) ? num(v, 2, true) + '%' : '–',
    prezzo: (v, id = '') => { const a = Math.abs(v); return num(v, id.startsWith('FX:') ? (a >= 20 ? 2 : 4) : a >= 1 || !a ? 2 : a >= .01 ? 4 : 8); },
    ora: t => new Date(t).toDateString() === new Date().toDateString() ? ora.format(t) : giorno.format(t),
  };
}
const valuta = id => id.startsWith('X:') ? (id.endsWith('EUR') ? 'EUR' : 'USD') : id.startsWith('FX:') ? id.slice(6) : 'USD';
export const sigla = id => id.startsWith('X:') ? id.slice(2).replace(/USDT$/, '') : id.startsWith('FX:') ? id.slice(3, 6) + '/' + id.slice(6) : id;

// Titoli che servono a un widget. D: { pos: [[id, quantità, costo, cambio del giorno di acquisto se si sa]], ... }
export const servono = (w, D) => [...new Set(w.t === 'portafoglio' ? D.pos.map(p => p[0]) : w.t === 'titolo' ? [w.id] : w.ids || [])].slice(0, 30);

const taglia = (h, tf, p) => { const da = Date.now() - GIORNI[tf] * 864e5, L = (h || []).filter(x => x[0] >= da).map(x => x[1]); if (L.length && fini(p)) L.push(p); return L.length > 1 ? L : null; };

// Dai dati grezzi a quello che si legge nel widget. Q: prezzi { id: { p, pct, chg } }, H: storici { id: [[ora, chiusura]] }, fx: cambi per 1 euro.
export function modello(w, D, Q, H, fx) {
  const f = formati(D.loc), T = D.tx, nome = id => D.nomi[id] || sigla(id), M = { t: w.t, titolo: w.n, tf: w.tf };
  const riga = id => { const q = Q[id]; return { id, n: sigla(id), nome: nome(id), p: q ? f.prezzo(q.p, id) : '–', pct: q?.pct, pt: f.pct(q?.pct), linea: taglia(H[id], w.tf, q?.p) }; };
  if (w.t === 'dashboard' || w.t === 'lista') { M.righe = servono(w, D).map(riga); if (!M.righe.length) M.vuoto = T.senzaTitoli; return M; }
  if (w.t === 'titolo') {
    const q = Q[w.id]; if (!w.id) return { ...M, vuoto: T.senzaTitoli }; M.linea = taglia(H[w.id], w.tf, q?.p);
    return { ...M, titolo: sigla(w.id), nome: nome(w.id), grande: f.prezzo(q?.p, w.id), segno: q?.pct, cambio: `${f.pct(q?.pct)}   ${f.num(q?.chg, w.id.startsWith('FX:') ? 4 : 2, true)}`, sotto: M.linea ? [[T.min, f.prezzo(Math.min(...M.linea), w.id)], [T.max, f.prezzo(Math.max(...M.linea), w.id)]] : [] };
  }
  // Portafoglio: le posizioni sullo stesso titolo si sommano.
  if (!D.pos.length) return { ...M, vuoto: T.senzaPosizioni };
  const P = new Map(), conv = (v, c) => c === D.ccy ? v : fx ? v / (c === 'EUR' ? 1 : fx[c]) * (D.ccy === 'EUR' ? 1 : fx[D.ccy]) : NaN;
  let senza = false; for (const [id, n, c, x] of D.pos) { const o = P.get(id) || { id, n: 0, c: 0, k: 0 }; o.n += n; if (x > 0) o.k += n * c * x; else { o.c += n * c; if (valuta(id) !== D.ccy) senza = true; } P.set(id, o); }
  const R = [...P.values()].map(o => { const q = Q[o.id], v = valuta(o.id), V = conv(q?.p * o.n, v), C = o.k + conv(o.c, v); return { ...o, q, V, G: V - C, O: conv((q?.chg ?? 0) * o.n, v), C }; }).sort((a, b) => (b.V || 0) - (a.V || 0));
  const ok = R.filter(r => fini(r.V)), S = k => ok.reduce((a, r) => a + r[k], 0), V = S('V'), O = S('O'), G = S('G'), C = S('C'), sy = { EUR: ' €', USD: ' $', GBP: ' £' }[D.ccy] || ' ' + D.ccy;
  if (ok.length < R.length) M.titolo += ` (${R.length - ok.length} ${T.senza})`; // il totale è parziale: va detto
  // Andamento con le quantità di oggi: si mostra solo se gli storici coprono quasi tutto il valore.
  const con = ok.filter(r => H[r.id]?.length > 1), da = Date.now() - GIORNI[w.tf] * 864e5, fermi = ok.filter(r => !con.includes(r)).reduce((a, r) => a + r.V, 0);
  if (ok.length && fermi <= V * .2) {
    const gg = t => Math.floor(t / 864e5), G2 = [...new Set(con.flatMap(r => H[r.id].map(x => gg(x[0]))))].sort((a, b) => a - b), i = con.map(() => 0), L = [];
    for (const d of G2) { let s = fermi, pieno = true; con.forEach((r, k) => { const h = H[r.id]; while (i[k] < h.length && gg(h[i[k]][0]) <= d) i[k]++; i[k] ? s += conv(h[i[k] - 1][1] * r.n, valuta(r.id)) : pieno = false; }); if (pieno && d >= gg(da)) L.push(s); }
    if (L.length) L.push(V); if (L.length > 1) M.linea = L;
  }
  const pg = V - O ? O / (V - O) * 100 : null;
  return { ...M, grande: ok.length ? f.num(V, V >= 1e6 ? 0 : 2) + sy : '–', segno: ok.length ? O : null, cambio: ok.length ? `${f.pct(pg)}   ${f.num(O, 2, true)}${sy}` : '–', lato: ok.length ? [senza && T.senzaCambio || T.guadagno, f.num(G, 2, true) + sy, f.pct(C ? G / C * 100 : null), G] : null,
    righe: R.map(r => ({ id: r.id, n: sigla(r.id), nome: nome(r.id), p: fini(r.V) ? f.num(r.V) + sy : '–', pct: r.q?.pct, pt: f.pct(r.q?.pct) })) };
}

// ---- Disegno ----
// Punti di un andamento dentro un rettangolo.
export const punti = (L, x, y, w, h, sp = 2) => { const a = Math.min(...L), b = Math.max(...L), n = Math.min(L.length, Math.round(w)); return Array.from({ length: n }, (_, i) => [x + i / (n - 1) * w, y + h - ((L[Math.round(i / (n - 1) * (L.length - 1))] - a) / (b - a || 1) * (h - sp * 2) + sp)]); };
// Pennello per un canvas (app e Mac).
export const pennello = g => {
  const via = P => { g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); }; g.lineJoin = 'round';
  return {
    testo(s, x, y, q, lato, z, b, k) { g.font = `${b ? 600 : 400} ${z}px system-ui,-apple-system,sans-serif`; g.fillStyle = k; g.textAlign = lato === 'd' ? 'right' : lato === 'c' ? 'center' : 'left'; g.fillText(s, lato === 'd' ? x + q : lato === 'c' ? x + q / 2 : x, y + z * .95); },
    linea(P, k, s) { via(P); g.strokeStyle = k; g.lineWidth = s; g.stroke(); },
    area(P, base, k, o) { via([...P, [P[P.length - 1][0], base], [P[0][0], base]]); g.globalAlpha = o; g.fillStyle = k; g.fill(); g.globalAlpha = 1; },
    box(x, y, q, a, raggio, k) { g.beginPath(); g.roundRect(x, y, q, a, raggio); g.fillStyle = k; g.fill(); },
  };
};
// Larghezza stimata di un testo: Scriptable non sa misurarla.
const largo = (s, z, b) => { let w = 0; for (const c of s) w += /[.,:;'|!il ]/.test(c) ? .29 : /[0-9+\-−]/.test(c) ? .63 : /[A-ZÀ-Ý%€$MW]/.test(c) ? .7 : .56; return w * z * (b ? 1.04 : 1); };
// g: { testo(s, x, y, w, lato, misura, grassetto, colore), linea(punti, colore, spessore), area(punti, base, colore, opacità), box(x, y, w, h, raggio, colore) }
export function disegna(g, tg, M, c, at) {
  const [W, H] = TAGLIE[tg], X = 14, U = W - 28;
  const scrivi = (s, x, y, w, z, o = {}) => { s = String(s ?? ''); while (z > (o.min || z * .72) && largo(s, z, o.b) > w) z -= .5; if (largo(s, z, o.b) > w) { while (s.length > 1 && largo(s + '…', z, o.b) > w) s = s.slice(0, -1).trimEnd(); s += '…'; } g.testo(s, x, y, w, o.a || 's', z, !!o.b, o.c || c.ink); };
  const tinta = v => v > 0 ? c.up : v < 0 ? c.down : c.dim;
  const grafico = (L, x, y, w, h, col, sp = 2) => { if (!L) return; const P = punti(L, x, y, w, h, sp); g.area(P, y + h, col, .2); g.linea(P, col, sp); };
  const targa = (t, v, x, y, w = 62, h = 20) => { g.box(x, y, w, h, 5, v == null || !v ? c.line : v > 0 ? c.bup : c.bdn); scrivi(t, x + 4, y + 2.5, w - 8, 12, { a: 'c', b: true, c: v ? '#ffffff' : c.ink }); };
  const pz = tg === 'p' ? 58 : 98, ora = () => (at || tg !== 'p') && scrivi(tg === 'p' ? at : `${M.tf}   ${at}`.trim(), W - X - pz + 4, 14, pz - 4, 11, { a: 'd', c: c.dim }); // periodo e ora dell'ultimo prezzo
  if (M.vuoto) {
    scrivi(M.titolo, X, 14, U, 13, { b: true }); let r = '', y = 44; const giu = () => { g.testo(r, X, y, U, 's', 13, false, c.dim); y += 18; };
    for (const p of M.vuoto.split(' ')) { if (r && largo(r + ' ' + p, 13) > U) { giu(); r = p; } else r = r ? r + ' ' + p : p; } giu(); return;
  }
  if (M.t === 'titolo' || M.t === 'portafoglio') {
    const p = tg === 'p', meta = p ? U : M.lato ? 206 : U - 70;
    scrivi(M.nome && !p && M.nome !== M.titolo ? `${M.titolo}  ${M.nome}` : M.titolo, X, 13, U - pz, 13, { b: true, min: 11 }); ora();
    scrivi(M.grande, X, 32, meta, p ? 24 : 27, { b: true, min: 13 }); scrivi(M.cambio, X, p ? 62 : 66, meta, 13, { b: true, c: tinta(M.segno), min: 9 });
    if (!p && M.lato) { const [n, v, q, s] = M.lato; scrivi(n, X + 206, 34, U - 206, 11, { a: 'd', c: c.dim }); scrivi(v, X + 206, 48, U - 206, 14, { a: 'd', b: true, c: tinta(s) }); scrivi(q, X + 206, 67, U - 206, 12, { a: 'd', c: tinta(s) }); }
    const n = Math.min(5, M.righe?.length || 0), alto = tg !== 'g' ? H - 14 - 92 : M.t === 'titolo' ? 236 : 264 - n * 32, y = 92; grafico(M.linea, X, y, U, alto, c.s1); if (!M.linea) g.linea([[X, y + alto / 2], [W - X, y + alto / 2]], c.line, 1);
    if (tg !== 'g') return;
    if (M.t === 'titolo') return (M.sotto || []).forEach(([n, v], i) => { scrivi(n, i ? W / 2 + 8 : X, 344, 40, 12, { c: c.dim }); scrivi(v, i ? W / 2 + 46 : X + 38, 343, 110, 14, { b: true }); });
    M.righe.slice(0, n).forEach((r, i) => { const v = 372 - (n - i) * 32; g.linea([[X, v - 5], [W - X, v - 5]], c.line, .7); scrivi(r.n, X, v + 1, 110, 14, { b: true }); scrivi(r.p, X + 112, v + 1, 150, 14, { a: 'd' }); targa(r.pt, r.pct, W - X - 62, v); });
    return;
  }
  if (M.t === 'lista' || tg === 'p') {
    const p = tg === 'p', n = p ? 4 : tg === 'm' ? 4 : 10, h = p || tg === 'm' ? 30 : 33; scrivi(M.titolo, X, 13, U - pz, 13, { b: true, min: 11 }); ora();
    M.righe.slice(0, n).forEach((r, i) => {
      const y = 38 + i * h; if (i) g.linea([[X, y - 4], [W - X, y - 4]], c.line, .7);
      if (p) { scrivi(r.n, X, y + 2, 74, 13, { b: true }); scrivi(r.pt, X + 74, y + 2, U - 74, 13, { a: 'd', b: true, c: tinta(r.pct) }); return; }
      scrivi(r.n, X, y + 2, 92, 14, { b: true }); grafico(r.linea, X + 98, y, 70, 20, c.s1, 1.6); scrivi(r.p, X + 174, y + 2, 94, 14, { a: 'd' }); targa(r.pt, r.pct, W - X - 62, y);
    });
    return;
  }
  // Dashboard: riquadri con una linea ciascuno.
  const g8 = tg === 'g', col = g8 ? 2 : 3, rig = g8 ? 4 : 2, y0 = g8 ? 40 : 12, w = (U - (col - 1) * 14) / col, h = (H - y0 - 12) / rig;
  if (g8) { scrivi(M.titolo, X, 13, U - pz, 13, { b: true, min: 11 }); ora(); }
  M.righe.slice(0, col * rig).forEach((r, i) => {
    const x = X + i % col * (w + 14), k = Math.floor(i / col), y = y0 + k * h; if (k) g.linea([[x, y - 3], [x + w, y - 3]], c.line, .7);
    scrivi(r.nome, x, y + 1, w, 11, { c: c.dim, min: 10 }); scrivi(r.p, x, y + 15, w * .56, g8 ? 16 : 13, { b: true, min: 9 }); scrivi(r.pt, x + w * .56, y + (g8 ? 18 : 16), w * .44, g8 ? 13 : 11.5, { a: 'd', b: true, c: tinta(r.pct), min: 9 });
    grafico(r.linea, x, y + (g8 ? 39 : 34), w, h - (g8 ? 47 : 41), c.s1, 1.6);
  });
}
