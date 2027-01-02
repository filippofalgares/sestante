// Mappamondo: aerei, treni, navi e pullman in movimento.
import { S, save, h, raw, num, hm, when } from './store.js';
import { bus } from './api.js';
import { css } from './charts.js';
import { t as tr } from './i18n.js';
import { gpu } from './globe-gl.js';
import { geoOrthographic, geoPath, geoGraticule10, geoInterpolate, geoDistance, geoCircle, feature, mesh } from '../vendor/geo.js';

const RAD = Math.PI / 180, KM = 6371, MIN = 6e4;
const LAYERS = { aerei: 'Aerei', rotte: 'Rotte', treni: 'Treni', navi: 'Navi', pullman: 'Pullman' }, KIND = { 1: 'treni', 2: 'navi', 3: 'pullman' };
const PLACES = { Mondo: [15, 25, 1], Europa: [12, 49, 3.6], Italia: [12.3, 42.3, 11], 'Nord America': [-97, 40, 2.3], Asia: [105, 32, 2], 'Sud America': [-60, -18, 2], Africa: [20, 3, 1.9], Oceania: [140, -25, 2.2] };
const CITY = `Roma 12.5 41.9 1|Milano 9.19 45.46 1|Napoli 14.25 40.85 2|Torino 7.68 45.07 3|Palermo 13.36 38.12 2|Bologna 11.34 44.49 3|Firenze 11.25 43.77 3|Bari 16.87 41.12 3|Cagliari 9.11 39.22 3|Venezia 12.33 45.44 3|Londra -0.13 51.5 1|Parigi 2.35 48.86 1|Madrid -3.7 40.42 1|Barcellona 2.17 41.39 2|Lisbona -9.14 38.72 2|Berlino 13.4 52.52 1|Francoforte 8.68 50.11 3|Monaco 11.58 48.14 2|Amburgo 9.99 53.55 3|Vienna 16.37 48.21 2|Zurigo 8.54 47.37 3|Amsterdam 4.9 52.37 2|Bruxelles 4.35 50.85 3|Copenaghen 12.57 55.68 2|Stoccolma 18.07 59.33 2|Oslo 10.75 59.91 2|Helsinki 24.94 60.17 2|Varsavia 21.01 52.23 2|Praga 14.42 50.09 3|Budapest 19.04 47.5 2|Atene 23.73 37.98 2|Istanbul 28.98 41.01 1|Kiev 30.52 50.45 2|Mosca 37.62 55.75 1|Dublino -6.26 53.35 2|Il Cairo 31.24 30.04 1|Casablanca -7.59 33.57 2|Lagos 3.38 6.52 1|Nairobi 36.82 -1.29 1|Johannesburg 28.05 -26.2 1|Dubai 55.27 25.2 1|Riad 46.68 24.71 2|Teheran 51.39 35.69 2|Mumbai 72.88 19.08 1|Delhi 77.21 28.61 1|Bangkok 100.5 13.76 1|Singapore 103.82 1.35 1|Giacarta 106.85 -6.21 1|Hong Kong 114.17 22.32 1|Shanghai 121.47 31.23 1|Pechino 116.4 39.9 1|Seul 126.98 37.57 1|Tokyo 139.69 35.69 1|Osaka 135.5 34.69 3|Manila 120.98 14.6 2|Sydney 151.21 -33.87 1|Melbourne 144.96 -37.81 2|Perth 115.86 -31.95 2|Auckland 174.76 -36.85 1|New York -74.01 40.71 1|Boston -71.06 42.36 3|Washington -77.04 38.91 2|Chicago -87.63 41.88 1|Miami -80.19 25.76 2|Atlanta -84.39 33.75 2|Dallas -96.8 32.78 2|Denver -104.99 39.74 2|Los Angeles -118.24 34.05 1|San Francisco -122.42 37.77 2|Seattle -122.33 47.61 2|Toronto -79.38 43.65 2|Montréal -73.57 45.5 3|Vancouver -123.12 49.28 3|Città del Messico -99.13 19.43 1|Bogotà -74.07 4.71 2|Lima -77.04 -12.05 1|Santiago -70.67 -33.45 2|Buenos Aires -58.38 -34.6 1|San Paolo -46.63 -23.55 1`
  .split('|').map(s => { const [, n, x, y, r] = s.match(/^(.*) (\S+) (\S+) (\S+)$/); return { n, x: +x, y: +y, r: +r }; });
// Modelli più diffusi: per la vista sul mondo si chiede un modello alla volta, dal più comune.
const TYPES = 'B738 A320 A321 B38M A20N A21N A319 B77W B789 A359 A333 E75L B739 B39M B788 A332 B763 CRJ9 E190 B752 BCS3 AT76 A306 B77L B737 B744 A388 E195 E295 BCS1 CRJ7 B748 A35K B78X B772 A339 DH8D E170 E75S E145 B764 CRJ2 AT75 MD11 B734 B733 E290 C919 A21A B753 C17 GLF6 GLEX CL35 C68A E55P'.split(' ');
const API = 'https://api.flyitalyadsb.com/v2/', ASK = 'fields=hex,flight,r,t,lat,lon,alt_baro,alt_geom,gs,track,baro_rate,seen_pos&with=route', PER_MIN = 28, BURST = 15;
let ports = null; const loadPorts = () => ports ? Promise.resolve(ports) : fetch('vendor/aeroporti.txt').then(r => r.text()).then(t => ports = new Map(t.split('\n').map(l => { const p = l.split('|'); return [p[0], { p: [+p[3], +p[2]], n: p[4], c: p[1] || p[0] }]; })));
const DIR = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest'];
const norm = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
const lonFix = x => ((x + 540) % 360 + 360) % 360 - 180;

const atlas = {}, land = res => atlas[res] ??= fetch(`vendor/mondo-${res}.json`).then(r => r.json()).then(w => ({ land: feature(w, w.objects.land), edge: mesh(w, w.objects.countries, (a, b) => a !== b) })).catch(() => { atlas[res] = null; return null; });

// Notte: metà del globo opposta al Sole.
function night(now) {
  const d = (now / 864e5) - 10957.5, g = (357.529 + .98560028 * d) * RAD, L = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)) / RAD, ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / RAD, gmst = 280.46062 + 360.98564737 * d;
  return geoCircle().center([lonFix(ra - gmst + 180), -dec]).radius(90)();
}

export async function start(ctx, place) {
  const G = S.globe ??= {}; G.on ??= { aerei: true, treni: true, navi: true, pullman: false }; G.on.rotte ??= true; G.fast ??= !matchMedia('(prefers-reduced-motion:reduce)').matches; delete G.used; delete G.day;
  const p0 = PLACES[Object.keys(PLACES).find(k => norm(k) === norm(place || ''))], cam = { x: 12, y: 40, k: 1, ...(p0 ? { x: p0[0], y: p0[1], k: p0[2] } : G.cam) };
  ctx.el.innerHTML = h`<div class="tabs" id="gl">${Object.entries(LAYERS).map(([k, n]) => h`<button data-ly="${k}" aria-pressed="${!!G.on[k]}"><i class="g-${k}"></i>${n}</button>`)}</div>
    <section class="globe" id="gs"><div class="gc"><canvas id="g0"></canvas><canvas id="gv"></canvas><canvas id="g1" role="img" aria-label="Mappamondo con i mezzi in movimento. Per trovare un mezzo usa la ricerca qui sotto."></canvas>
      <div class="gt"><div><button data-fast="" aria-pressed="${!G.fast}">Dal vivo</button><button data-fast="1" aria-pressed="${!!G.fast}">Accelerato</button></div><span id="gt" translate="no"></span></div>
      <div class="gz"><button data-z="1.7" aria-label="Ingrandisci">+</button><button data-z=".588" aria-label="Riduci">−</button><button data-big aria-label="Mappa più alta">⤢</button></div></div>
      <p class="note" id="gn" role="status">Carico il mappamondo…</p></section>
    <div id="gk"></div><div id="gi"></div>
    <div class="tabs">${Object.keys(PLACES).map(k => h`<button data-pl="${k}">${k}</button>`)}</div>
    <section><form class="f" id="gf" style="grid-template-columns:1fr auto"><label class="l">Cerca un volo o un treno<input class="in" id="gq" placeholder="es. FR816 o FR 9560" autocapitalize="characters" autocorrect="off" spellcheck="false"></label><button class="btn main" style="align-self:end">Trova</button></form></section>
    <section><h2>Come si muovono i mezzi</h2><p class="note"><b>Dal vivo:</b> posizioni di adesso, a velocità reale. Sul globo intero un aereo sembra fermo: ingrandisci per vederlo avanzare.<br><b>Accelerato:</b> parte da adesso e mostra in pochi secondi i minuti successivi, poi ricomincia. È una previsione: gli aerei seguono la rotta fino all'arrivo, i treni i binari secondo l'orario, le navi la direzione attuale. L'ora mostrata sulla mappa è quella simulata. Nella vista sul mondo i treni avanzano fino alla prossima fermata, perché la fonte non dà orari più lunghi.</p></section>
    <section><h2>Da dove arrivano i dati</h2><p class="note"><b>Aerei:</b> <a href="https://flyitalyadsb.com" target="_blank" rel="noopener">Flight data: FlyItalyADSB (flyitalyadsb.com)</a>, CC BY-SA 4.0, da circa 3.200 antenne di volontari. Su oceani e zone senza antenne molti non si vedono. La rotta è quella che il volo ha fatto più spesso negli ultimi 7 giorni, disegnata come percorso più breve. Nella vista sul mondo gli aerei si aggiornano a turno, circa ogni 2 minuti, e intanto avanzano secondo velocità e direzione; ingrandendo l'aggiornamento è molto più rapido. Compagnia: <a href="https://www.adsbdb.com" target="_blank" rel="noopener">adsbdb</a>. Aeroporti: OurAirports.<br>
      <b>Treni, traghetti e pullman:</b> <a href="https://transitous.org/sources/" target="_blank" rel="noopener">Transitous e le sue fonti</a>, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>. La posizione è calcolata tra una stazione e l'altra in base agli orari: simbolo pieno se l'orario è aggiornato dal vivo con i ritardi, vuoto se è solo quello previsto. Metropolitane e bus urbani non sono inclusi, e alcuni paesi mancano.<br>
      <b>Navi:</b> segnali AIS del Mar Baltico, <a href="https://www.digitraffic.fi/en/marine-traffic/" target="_blank" rel="noopener">Fintraffic / digitraffic.fi</a>, licenza CC BY 4.0. Per il resto del mondo ci sono solo i traghetti di linea, visibili ingrandendo. Confini: Natural Earth.<br>
      Ingrandendo compaiono anche i treni regionali. La mappa può usare circa 50 MB l'ora: con la rete cellulare spegni i mezzi che non ti servono. Solo a scopo informativo, non per la navigazione. <a href="https://github.com/filippofalgares/sestante/issues" target="_blank" rel="noopener">Contatti e codice</a></p></section>`;
  const $ = s => ctx.el.querySelector(s), box = $('.gc'), c0 = $('#g0'), c1 = $('#g1'), g0 = c0.getContext('2d'), g1 = c1.getContext('2d');
  const C = { sea: css('--sea'), land: css('--land'), line: css('--coast'), grid: css('--grid'), ink: css('--ink'), dim: css('--dim'), panel: css('--panel'), aerei: css('--ink'), way: css('--g-rotte'), treni: css('--g-treni'), navi: css('--g-navi'), pullman: css('--g-pullman') };
  let V = null; const late = setTimeout(() => { if (ctx.alive()) V = gpu($('#gv')); }, 250); // dopo il primo disegno, così la pagina compare subito
  let W = 0, H = 0, R0 = 1, dpr = 1, moving = false, idle, raf = 0, sel = null, A = null, B = null;
  const proj = geoOrthographic().clipAngle(90), path0 = geoPath(proj, g0), path1 = geoPath(proj, g1), grat = geoGraticule10();
  land(110).then(a => { A = a; if (ctx.alive()) { if (!a) $('#gn').textContent = 'Non riesco a caricare la carta. Controlla la connessione.'; paint(); } });

  // ---- Geometria ----
  const R = () => R0 * cam.k;
  let sy, cy, px, py;
  function aim() { proj.scale(R()).translate([W / 2, H / 2]).rotate([-cam.x, -cam.y]).clipExtent([[-4, -4], [W + 4, H + 4]]); sy = Math.sin(cam.y * RAD); cy = Math.cos(cam.y * RAD); basis(); }
  // Proiezione rapida di un punto: true se è sul lato visibile e dentro il riquadro.
  function put(lon, lat) {
    const d = (lon - cam.x) * RAD, f = lat * RAD, s = Math.sin(f), c = Math.cos(f), cd = Math.cos(d); if (sy * s + cy * c * cd < 0) return false;
    px = W / 2 + R() * c * Math.sin(d); py = H / 2 - R() * (cy * s - sy * c * cd); return px > -8 && py > -8 && px < W + 8 && py < H + 8;
  }

  const front = (lon, lat) => { const d = (lon - cam.x) * RAD, f = lat * RAD, s = Math.sin(f), c = Math.cos(f), cd = Math.cos(d); if (sy * s + cy * c * cd < 0) return false; px = W / 2 + R() * c * Math.sin(d); py = H / 2 - R() * (cy * s - sy * c * cd); return true; };
  let shown = null;

  // ---- Tempo mostrato ----
  // Dal vivo è l'ora vera. Accelerato parte da adesso, corre in avanti e ricomincia: più si ingrandisce, meno corre.
  const pace = () => cam.k < 2.5 ? [180, 60] : cam.k < 6 ? [120, 40] : cam.k < 15 ? [60, 30] : cam.k < 30 ? [30, 15] : [15, 8];
  let off = 0, hold = 800, veil = 1; const clock = () => Date.now() + off;
  function step(ms) {
    if (!G.fast) { off = 0; veil = 1; return; } const [x, w] = pace(), end = w * MIN;
    if (hold > 0) hold -= ms; else off += ms * x; if (off >= end) { off = 0; hold = 1200; }
    veil = Math.max(0, Math.min(1, (end - off) / x / 400, hold > 0 ? (1200 - hold) / 400 : 1));
  }
  let told = ''; function tell() { const s = G.fast ? `${pace()[0]}× · ${hm(clock())} (+${Math.floor(off / MIN)} min)` : hm(Date.now()); if (s !== told) $('#gt').textContent = told = s; }

  // ---- Aerei e navi come punti e direzioni sulla sfera: a ogni fotogramma restano poche moltiplicazioni ----
  const ball = (lon, lat) => { const a = lon * RAD, b = lat * RAD, c = Math.cos(b); return [c * Math.cos(a), c * Math.sin(a), Math.sin(b)]; };
  function course(F) {
    const key = `${!!G.fast},${!!ports}`; if (F.key === key) return; F.key = key; const n = F.n, V = F.V = new Float32Array(n * 6), w = F.w = new Float32Array(n), lim = F.lim = new Float32Array(n).fill(9);
    for (let i = 0; i < n; i++) {
      const P = ball(F.lon[i], F.lat[i]), a = F.lon[i] * RAD, b = F.lat[i] * RAD; let U = [0, 0, 0], v = F.v[i] > 0 && F.trk[i] >= 0 ? F.v[i] : 0;
      if (v) { const r = F.trk[i] * RAD, e = Math.sin(r), o = Math.cos(r); U = [-Math.sin(a) * e - Math.sin(b) * Math.cos(a) * o, Math.cos(a) * e - Math.sin(b) * Math.sin(a) * o, Math.cos(b) * o]; }
      if (v && G.fast && F.a) {
        const A = ports?.get(F.a[i]), B = F.a[i] !== F.b[i] && ports?.get(F.b[i]), low = F.alt[i] < 4000 && F.vr[i] < -1.5;
        if (A && B && !odd(A.p, B.p, [F.lon[i], F.lat[i]])) {
          const Q = ball(...B.p), d = P[0] * Q[0] + P[1] * Q[1] + P[2] * Q[2], T = Q.map((q, j) => q - d * P[j]), l = Math.hypot(...T);
          if (l > 1e-6) { U = T.map(x => x / l); lim[i] = Math.atan2(l, d); if (F.vr[i] > 1.5 && lim[i] * KM > 400) v = Math.max(v, 210); }
        } else if (low) lim[i] = 80 / KM;
      }
      V.set(P, i * 6); V.set(U, i * 6 + 3); w[i] = v / 1000 / KM;
    }
  }
  const E = new Float64Array(9), pos = [0, 0, 0], head = [0, 0, 0];
  const basis = () => { const a = cam.x * RAD, sa = Math.sin(a), ca = Math.cos(a); E.set([-sa, ca, 0, -sy * ca, -sy * sa, cy, cy * ca, cy * sa, sy]); };
  // Punto raggiunto all'ora t. Falso se il segnale è troppo vecchio o se il volo è già arrivato.
  function reach(F, i, t, real) {
    if (real - F.t[i] > (F === now.ships ? 9e5 : 3e5)) return false; const g = F.w[i] * Math.max(0, t - F.t[i]) / 1000; if (g > F.lim[i]) return false;
    const c = Math.cos(g), s = Math.sin(g), V = F.V, o = i * 6; for (let j = 0; j < 3; j++) { pos[j] = V[o + j] * c + V[o + 3 + j] * s; head[j] = V[o + 3 + j] * c - V[o + j] * s; } return true;
  }
  let hx = 0, hy = 0;
  function spotOf() { if (E[6] * pos[0] + E[7] * pos[1] + E[8] * pos[2] < 0) return false; px = W / 2 + R() * (E[0] * pos[0] + E[1] * pos[1]); py = H / 2 - R() * (E[3] * pos[0] + E[4] * pos[1] + E[5] * pos[2]); if (px < -8 || py < -8 || px > W + 8 || py > H + 8) return false; hx = E[0] * head[0] + E[1] * head[1]; hy = -(E[3] * head[0] + E[4] * head[1] + E[5] * head[2]); return true; }

  // ---- Disegno ----
  function ground() {
    // Durante il movimento il fondo ha una risoluzione più bassa, così resta fluido.
    aim(); const q = moving ? 1 : dpr; if (c0.width !== Math.round(W * q)) { c0.width = Math.round(W * q); c0.height = Math.round(H * q); }
    g0.setTransform(q, 0, 0, q, 0, 0); g0.clearRect(0, 0, W, H);
    const fill = (o, c) => { g0.beginPath(); path0(o); g0.fillStyle = c; g0.fill(); }, stroke = (o, c, w) => { g0.beginPath(); path0(o); g0.strokeStyle = c; g0.lineWidth = w; g0.stroke(); };
    fill({ type: 'Sphere' }, C.sea); if (cam.k < 6 && !moving) stroke(grat, C.grid, 1);
    const m = !moving && cam.k > 2.2 && B || A;
    if (m) { const L = new Path2D(); geoPath(proj, L)(m.land); g0.fillStyle = C.land; g0.fill(L); g0.strokeStyle = C.line; g0.lineWidth = .8; g0.stroke(L); stroke(m.edge, C.line, moving ? .5 : 1); }
    g0.globalAlpha = +css('--shade'); fill(night(Date.now()), '#000'); g0.globalAlpha = 1;
    if (!moving) { ways(); lines(); wakes(); }
    stroke({ type: 'Sphere' }, C.line, 1.5);
    if (cam.k > 2.2 && !B) land(50).then(b => { if (b && !B) { B = b; if (ctx.alive()) paint(); } });
  }
  // Rotte degli aerei in vista: se sono troppe se ne disegna un campione, sempre lo stesso.
  function ways() {
    const F = now.sky; shown = null; if (!F || !ports || !G.on.aerei || !G.on.rotte) return; const t = Date.now(), L = [];
    for (let i = 0; i < F.n; i++) { if (!F.a[i] || F.a[i] === F.b[i] || !drift(F, i, t) || !put(at[0], at[1])) continue; const a = ports.get(F.a[i]), b = ports.get(F.b[i]); if (a && b) L.push([i, a.p, b.p, at[0], at[1]]); }
    const max = 600, cut = max / L.length; let n = 0; g0.beginPath();
    for (const [i, a, b, x, y] of L) { if (cut < 1 && (Math.imul(parseInt(F.id[i], 16) || i, 2654435761) >>> 0) / 4294967296 > cut) continue; const p = [x, y]; if (odd(a, b, p)) continue; n++; arc(a, p); arc(p, b); }
    g0.strokeStyle = C.way; g0.globalAlpha = n > 150 ? .3 : .5; g0.lineWidth = cam.k < 4 ? .8 : 1.1; g0.stroke(); g0.globalAlpha = 1; shown = [n, L.length]; drawn = F.n;
  }
  let drawn = 0;
  // Navi: il tratto previsto nei prossimi minuti, visibile ingrandendo.
  function wakes() {
    const F = now.ships; if (!F || !G.on.navi || !G.fast || cam.k < 6) return; course(F); const t = Date.now(), e = pace()[1] * MIN; g0.beginPath();
    for (let i = 0; i < F.n; i++) { if (!reach(F, i, t, t) || !spotOf()) continue; const x = px, y = py; if (reach(F, i, t + e, t) && spotOf()) { g0.moveTo(x, y); g0.lineTo(px, py); } }
    g0.strokeStyle = C.navi; g0.globalAlpha = .5; g0.lineWidth = 1.1; g0.stroke(); g0.globalAlpha = 1;
  }
  const odd = (a, b, p) => (geoDistance(a, p) + geoDistance(p, b)) * KM > geoDistance(a, b) * KM * 1.35 + 250;
  function arc(a, b) { const d = geoDistance(a, b), n = Math.max(1, Math.ceil(d / .06)), f = geoInterpolate(a, b); let pen = false; for (let i = 0; i <= n; i++) { const q = f(i / n); if (!front(q[0], q[1])) { pen = false; continue; } pen ? g0.lineTo(px, py) : g0.moveTo(px, py); pen = true; } }
  // Tratti che i mezzi stanno percorrendo adesso.
  function lines() {
    const T = rail(); if (!T) return; const t = Date.now(), ahead = t + (G.fast ? pace()[1] * MIN : 0), lim = cam.k < 2.5 ? 2 : 1;
    for (const kd of [3, 1, 2]) {
      if (!G.on[KIND[kd]]) continue; g0.beginPath();
      for (let i = 0; i < T.n; i++) {
        if (T.kind[i] !== kd || ahead < T.dep[i] || t > T.end[i]) continue; let pen = false, lx = 0, ly = 0;
        for (let q = T.off[i]; q < T.off[i + 1]; q++) { const last = q === T.off[i + 1] - 1; if (!put(T.pts[q * 2], T.pts[q * 2 + 1])) { pen = false; continue; } if (pen && !last && Math.abs(px - lx) < lim && Math.abs(py - ly) < lim) continue; pen ? g0.lineTo(px, py) : g0.moveTo(px, py); pen = true; lx = px; ly = py; }
      }
      g0.strokeStyle = C[KIND[kd]]; g0.globalAlpha = cam.k < 2.5 ? .3 : .45; g0.lineWidth = cam.k < 4 ? .7 : 1.2; g0.stroke(); g0.globalAlpha = 1;
    }
  }
  function names() {
    const max = cam.k > 5 ? 3 : cam.k > 2.4 ? 2 : cam.k > 1.5 ? 1 : 0, used = []; g1.font = `600 12px ${css('--font')}`; g1.textBaseline = 'middle'; g1.lineJoin = 'round';
    for (const c of CITY) {
      if (c.r > max || !put(c.x, c.y)) continue; const w = g1.measureText(tr(c.n)).width, r = [px + 6, py - 8, px + 10 + w, py + 8]; if (r[2] > W || used.some(u => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])) continue; used.push(r);
      g1.beginPath(); g1.arc(px, py, 2, 0, 7); g1.fillStyle = C.dim; g1.fill(); g1.strokeStyle = C.panel; g1.lineWidth = 3; g1.strokeText(tr(c.n), px + 6, py); g1.fillStyle = C.ink; g1.fillText(tr(c.n), px + 6, py);
    }
  }
  const tri = (x, y, u, v, s) => { g1.moveTo(x + u * s * 1.7, y + v * s * 1.7); g1.lineTo(x - u * s - v * s, y - v * s + u * s); g1.lineTo(x - u * s * .4, y - v * s * .4); g1.lineTo(x - u * s + v * s, y - v * s - u * s); g1.closePath(); };
  const count = { aerei: 0, treni: 0, vivi: 0, navi: 0, pullman: 0 };
  // Quanti mezzi ci sono adesso: sempre le posizioni vere, anche quando la mappa corre in avanti.
  function tally() {
    aim(); const t = Date.now(), all = cam.k < 1.5, T = rail(); for (const k in count) count[k] = 0;
    if (T) for (let i = 0; i < T.n; i++) { const k = KIND[T.kind[i]]; if (!G.on[k] || t < T.dep[i] || t > T.end[i] || !all && !(along(T, i, t) && put(at[0], at[1]))) continue; count[k]++; if (T.kind[i] === 1 && T.live[i]) count.vivi++; }
    for (const [k, F] of [['navi', now.ships], ['aerei', now.sky]]) if (F && G.on[k]) { course(F); for (let i = 0; i < F.n; i++) if (reach(F, i, t, t) && (all || spotOf())) count[k]++; }
  }
  // Con la scheda grafica: treni calcolati qui, aerei e navi calcolati direttamente lì.
  let D = new Float32Array(9000);
  function paintV() {
    const real = Date.now(), t = clock(), z = Math.min(6, 1.3 + Math.log2(cam.k) * 1.05), dot = Math.max(1.3, z * .62), far = cam.k < 2.5, T = rail(), L = []; let n = 0;
    if (T) { if (D.length < T.n * 3) D = new Float32Array(T.n * 3); for (const kd of [3, 1, 2]) if (G.on[KIND[kd]]) for (let i = 0; i < T.n; i++) { if (T.kind[i] !== kd || !seg(T, i, t, real) || !spot3(T.ball)) continue; D[n * 3] = px; D[n * 3 + 1] = py; D[n * 3 + 2] = T.live[i] ? kd : -kd; n++; } }
    for (const [k, F, s, old] of [['navi', now.ships, .75, 900], ['aerei', now.sky, 1, 300]]) if (F && G.on[k]) { course(F); L.push({ k, F, c: C[k], size: z * s, old }); }
    const at2 = sel && where(sel, t) && put(at[0], at[1]) ? [px, py] : null;
    V.draw({ W, H, R: R(), dpr, E, t, real, veil, far, back: G.fast && !moving ? Math.min(off / 1000, pace()[0] * 3.5) : 0 }, L, D, n, { dot, ring: z + 7, at: at2, c1: C.treni, c2: C.navi, c3: C.pullman, sea: C.sea, ink: C.ink });
  }
  function vehicles() {
    aim(); g1.setTransform(dpr, 0, 0, dpr, 0, 0); g1.clearRect(0, 0, W, H); const real = Date.now(), t = clock(), z = Math.min(6, 1.3 + Math.log2(cam.k) * 1.05), dot = Math.max(1.3, z * .62), far = cam.k < 2.5;
    if (sel) route(); if (V?.on) { paintV(); names(); return tell(); }
    const T = rail();
    if (T) for (const kd of [3, 1, 2]) for (const live of [0, 1]) {
      const k = KIND[kd]; if (!G.on[k]) continue; g1.globalAlpha = (live ? 1 : .6) * veil; g1.fillStyle = C[k]; g1.beginPath();
      for (let i = 0; i < T.n; i++) { if (T.kind[i] !== kd || T.live[i] !== live || !along(T, i, t, real) || !put(at[0], at[1])) continue; if (far) { g1.fillRect(px - dot, py - dot, dot * 2, dot * 2); continue; } if (kd === 3) g1.rect(px - dot, py - dot, dot * 2, dot * 2); else if (kd === 2) { g1.moveTo(px, py - dot * 1.5); g1.lineTo(px + dot * 1.5, py); g1.lineTo(px, py + dot * 1.5); g1.lineTo(px - dot * 1.5, py); g1.closePath(); } else { g1.moveTo(px + dot, py); g1.arc(px, py, dot, 0, 7); } }
      if (far) ; else if (live) g1.fill(); else { g1.globalAlpha = veil; g1.fillStyle = C.sea; g1.fill(); g1.strokeStyle = C[k]; g1.lineWidth = 1.3; g1.stroke(); }
    }
    // Scia: la strada fatta negli ultimi secondi di corsa.
    const tail = G.fast && !moving ? Math.min(off / 1000, pace()[0] * 3.5) * R() : 0;
    for (const [k, F] of [['navi', now.ships], ['aerei', now.sky]]) {
      if (!F || !G.on[k]) continue; course(F); g1.fillStyle = C[k]; g1.lineWidth = .8; g1.globalAlpha = veil; const L = []; let m = 0;
      for (let i = 0; i < F.n; i++) if (reach(F, i, t, real) && spotOf()) L.push(px, py, hx, hy, F.w[i]);
      if (tail) { g1.beginPath(); for (let i = 0; i < L.length; i += 5) { const q = tail * L[i + 4]; if (!q) continue; g1.moveTo(L[i], L[i + 1]); g1.lineTo(L[i] - L[i + 2] * q, L[i + 1] - L[i + 3] * q); } g1.strokeStyle = C[k]; g1.globalAlpha = .4 * veil; g1.lineWidth = far ? 1 : 1.4; g1.stroke(); g1.globalAlpha = veil; g1.lineWidth = .8; }
      if (far) { for (let i = 0; i < L.length; i += 5) g1.fillRect(L[i] - .8, L[i + 1] - .8, 1.6, 1.6); continue; }
      g1.strokeStyle = C.sea; g1.beginPath();
      for (let i = 0; i < L.length; i += 5) { if (++m % 150 === 0) { g1.fill(); if (!moving) g1.stroke(); g1.beginPath(); } const l = Math.hypot(L[i + 2], L[i + 3]); l > .01 ? tri(L[i], L[i + 1], L[i + 2] / l, L[i + 3] / l, k === 'navi' ? z * .75 : z) : tri(L[i], L[i + 1], 0, -1, k === 'navi' ? z * .75 : z); }
      g1.fill(); if (!moving) g1.stroke();
    }
    g1.globalAlpha = 1; names(); if (sel && where(sel, t) && put(at[0], at[1])) { g1.beginPath(); g1.arc(px, py, z + 7, 0, 7); g1.strokeStyle = C.ink; g1.lineWidth = 2; g1.stroke(); } tell();
  }
  function route() {
    const r = sel.route; if (!r) return; const c = C[sel.kind];
    const go = (o, dash, w) => { g1.beginPath(); path1(o); g1.setLineDash(dash); g1.strokeStyle = c; g1.lineWidth = w; g1.stroke(); g1.setLineDash([]); };
    if (r.line) go(r.line, [], 2.5); else if (where(sel, clock())) { const p = [...at]; go({ type: 'LineString', coordinates: [r.a, p] }, [], 2.5); go({ type: 'LineString', coordinates: [p, r.b] }, [5, 5], 2); }
    g1.font = `600 13px ${css('--font')}`; g1.textBaseline = 'middle';
    for (const [q, n] of [[r.a, r.an], [r.b, r.bn]]) if (put(q[0], q[1])) { g1.beginPath(); g1.arc(px, py, 4, 0, 7); g1.fillStyle = c; g1.fill(); g1.strokeStyle = C.panel; g1.lineWidth = 4; const left = px > W * .7; g1.textAlign = left ? 'right' : 'left'; g1.strokeText(n, px + (left ? -8 : 8), py - 10); g1.fillStyle = C.ink; g1.fillText(n, px + (left ? -8 : 8), py - 10); g1.textAlign = 'left'; }
  }
  function paint() { raf ||= requestAnimationFrame(() => { raf = 0; if (!ctx.alive()) return; ground(); vehicles(); }); }
  function moved() { moving = true; clearTimeout(idle); idle = setTimeout(() => { moving = false; G.cam = { x: +cam.x.toFixed(3), y: +cam.y.toFixed(3), k: +cam.k.toFixed(3) }; save(); paint(); say(); due(); }, 220); paint(); }

  // ---- Posizioni ----
  const at = [0, 0], now = {};
  // Treni: punto del tracciato raggiunto a quest'ora, a velocità costante tra due fermate.
  // Andando avanti nel tempo, dopo l'ultimo tratto conosciuto il treno resta alla fermata.
  // `seg` trova il tratto (lo, hi) e la frazione già percorsa. Ricorda l'ultimo tratto: di solito è ancora quello.
  let lo = 0, hi = 0, part = 0;
  function seg(T, i, t, real) {
    if (t < T.dep[i] || t > T.end[i] && !(t > real && real <= T.end[i] && T.id[i + 1] !== T.id[i])) return false; const a = T.off[i], b = T.off[i + 1] - 1, f = T.arr[i] > T.dep[i] ? Math.min(1, (t - T.dep[i]) / (T.arr[i] - T.dep[i])) : 1, d = f * T.cum[b];
    const mark = T.mark ??= new Uint32Array(T.n); lo = mark[i]; if (lo >= a && lo < b && T.cum[lo] <= d && (lo + 1 === b || d < T.cum[lo + 1])) hi = lo + 1;
    else { lo = a; hi = b; while (hi - lo > 1) { const m = (lo + hi) >> 1; T.cum[m] <= d ? lo = m : hi = m; } mark[i] = lo; }
    part = hi > lo && T.cum[hi] > T.cum[lo] ? Math.min(1, (d - T.cum[lo]) / (T.cum[hi] - T.cum[lo])) : 0; return true;
  }
  function along(T, i, t, real = t) { if (!seg(T, i, t, real)) return false; at[0] = T.pts[lo * 2] + (T.pts[hi * 2] - T.pts[lo * 2]) * part; at[1] = T.pts[lo * 2 + 1] + (T.pts[hi * 2 + 1] - T.pts[lo * 2 + 1]) * part; return true; }
  // Il punto del tratto portato sullo schermo senza passare da longitudine e latitudine.
  function spot3(B) {
    const a = lo * 3, b = hi * 3, x = B[a] + (B[b] - B[a]) * part, y = B[a + 1] + (B[b + 1] - B[a + 1]) * part, z = B[a + 2] + (B[b + 2] - B[a + 2]) * part; if (E[6] * x + E[7] * y + E[8] * z < 0) return false;
    px = W / 2 + R() * (E[0] * x + E[1] * y); py = H / 2 - R() * (E[3] * x + E[4] * y + E[5] * z); return px > -8 && py > -8 && px < W + 8 && py < H + 8;
  }
  // Aerei e navi: ultima posizione ricevuta, spostata lungo la rotta per il tempo trascorso.
  function drift(F, i, t) { course(F); if (!reach(F, i, t, Date.now())) return false; at[0] = Math.atan2(pos[1], pos[0]) / RAD; at[1] = Math.asin(Math.max(-1, Math.min(1, pos[2]))) / RAD; return true; }
  // Una zona ingrandita ha più treni, ma vale solo finché la vista ci sta dentro.
  const rail = () => now.near && inside(now.near.box) && Date.now() - now.near.got < Math.max(5, now.near.win * .6) * MIN ? now.near : now.world;
  const find = (s, t = Date.now()) => { const F = s.kind === 'aerei' ? now.sky : s.src === 'ships' ? now.ships : rail(); if (!F) return null; let i = s.F === F ? s.i : -1; if (i < 0) { i = F.id.indexOf(s.id); if (i < 0) return null; } if (F.arr) { while (i + 1 < F.n && F.id[i + 1] === s.id && t > F.end[i]) i++; while (i > 0 && F.id[i - 1] === s.id && t < F.dep[i]) i--; } s.F = F; s.i = i; return F; };
  const where = (s, t) => { const F = find(s, t); return !!F && (F.arr ? along(F, s.i, t, Date.now()) : drift(F, s.i, t)); };

  // ---- Richieste ----
  const wk = new Worker(new URL('./globe-worker.js', import.meta.url), { type: 'module' }), wait = new Map(); let seq = 0;
  wk.onmessage = ({ data: m }) => { const w = wait.get(m.n); wait.delete(m.n); m.err ? w?.no(m.err) : w?.ok(m.v); }; wk.onerror = () => { wait.forEach(w => w.no('fonte')); wait.clear(); };
  const ask = m => new Promise((ok, no) => { const n = ++seq; wait.set(n, { ok, no }); wk.postMessage({ ...m, n }); });
  const span = q => Math.min(90, Math.asin(Math.min(1, q / 2 / R())) / RAD);
  const view = pad => { const a = span(H) * pad, w = span(W) * pad / Math.max(.05, Math.cos(Math.min(89, Math.abs(cam.y) + a / pad) * RAD)); return { s: Math.max(-85, cam.y - a), n: Math.min(85, cam.y + a), w: cam.x - w, e: cam.x + w }; };
  const flat = b => b.w > -180 && b.e < 180 && b.e - b.w < 180;
  const inside = b => { if (!b) return true; const v = view(1); return v.s >= b.s && v.n <= b.n && v.w >= b.w && v.e <= b.e; };
  const src = { sky: { on: ['aerei'] }, transit: { on: ['treni', 'navi', 'pullman'] }, ships: { on: ['navi'] } };
  const WHO = { sky: 'FlyItalyADSB (aerei)', transit: 'Transitous (treni)', ships: 'Digitraffic (navi)' };
  async function load(k, job, keep) {
    const s = src[k]; s.busy = true; s.last = Date.now(); say();
    try { const v = await ask(job); s.err = null; s.tries = 0; keep(v); if (ctx.alive()) { vehicles(); if (k === 'transit') paint(); } }
    catch (e) { if (e === 'troppi' && s.lv === 4 && s.win > 1) { s.most = s.win >> 1; s.free = Date.now() + 2 * MIN; s.busy = false; return ctx.alive() && due(); }
      if (e === 'troppi' && (s.win > 5 && s.lv > 4 || s.lv > 5)) { if (s.win > 5) s.most = Math.max(5, s.win >> 1); else s.cap = s.lv - 1; s.free = Date.now() + 2 * MIN; s.busy = false; return ctx.alive() && due(); } s.err = e; s.tries = (s.tries || 0) + 1; s.stop = Date.now() + (e === 'limite' ? 10 * MIN : Math.min(5 * MIN, 4000 * 2 ** (s.tries - 1))); }
    s.busy = false; if (ctx.alive()) { say(); due(); }
  }
  // ---- Aerei: una richiesta alla volta, entro 30 al minuto ----
  const seenAt = new Map(); let open = 0, left = 0, sig = '';
  // Le prime richieste partono subito, poi una ogni 2 secondi: mai più di 28 in un minuto qualsiasi, anche riaprendo l'app.
  const room = t => { const a = G.air = (Array.isArray(G.air) ? G.air : []).filter(x => x <= t && t - x < MIN); return a.length < BURST || a.length < PER_MIN && t - a.at(-1) >= 2000; }, spend = t => { G.air.push(t); save(); };
  // Zone da chiedere: un cerchio se la vista è piccola, riquadri fissi se è media, i modelli più diffusi se è grande.
  function tasks() {
    const v = view(1.1), r = Math.max(geoDistance([cam.x, cam.y], [v.w, v.s]), geoDistance([cam.x, cam.y], [v.w, v.n])) * KM;
    if (flat(v) && r < 490) { const q = Math.ceil(Math.max(60, r)); return [{ k: `c${cam.x.toFixed(1)},${cam.y.toFixed(1)},${Math.round(q / 40)}`, u: `lat/${cam.y.toFixed(3)}/lon/${cam.x.toFixed(3)}/dist/${q}?`, circle: [cam.y, cam.x, q], every: 9000 }]; }
    const L = []; if (flat(v)) for (let a = Math.floor(v.s / 6) * 6; a < v.n && L.length < 25; a += 6) { const m = Math.min(Math.abs(a), Math.abs(a + 6)), n = Math.ceil(60 * Math.cos(m * RAD)), w = 360 / n; for (let i = Math.floor((v.w + 180) / w); i * w - 180 < v.e; i++) { const o = i * w - 180, b = [a, a + 6, o, o + w].map(x => +x.toFixed(3)); L.push({ k: 'b' + b, u: `box/${b.join('/')}?`, box: b, every: 30000 }); } }
    return L.length && L.length < 25 ? L : TYPES.map(k => ({ k, u: `type/${k}?`, every: 120000 }));
  }
  function fly1(t) {
    if (open >= 4) return false; const L = tasks(); left = L.filter(x => !seenAt.has(x.k)).length; if (!room(t)) return false;
    let best = null, bs = 1; for (const x of L) { const o = seenAt.get(x.k), s = o ? (t - o.t) / (x.every * (o.n ? 1 : 4)) : 1e6; if (s > bs) { bs = s; best = x; } } if (!best) return false;
    spend(t); open++; const s = src.sky, old = seenAt.get(best.k); seenAt.set(best.k, { t, n: old?.n ?? 1 }); s.busy = true;
    ask({ job: 'air', url: API + best.u + ASK, key: S.keys.fa, box: best.box, circle: best.circle }).then(r => { seenAt.get(best.k).n = r.got; now.sky = r; s.err = null; s.tries = 0; }, e => {
      seenAt.delete(best.k); s.err = e; s.tries = (s.tries || 0) + 1; s.stop = Date.now() + (e === 'chiave' ? 1e12 : e === 'limite' ? MIN : Math.min(2 * MIN, 4000 * 2 ** (s.tries - 1))); if (e === 'chiave') keyBox();
    }).finally(() => { open--; s.busy = open > 0; if (!ctx.alive()) return; vehicles(); if (seenAt.size < 6) paint(); say(); setTimeout(due, 50); });
    return true;
  }
  // Senza chiave gli aerei non si possono chiedere: si inserisce qui, una volta sola.
  function keyBox() {
    const el = $('#gk'), bad = src.sky.err === 'chiave'; if (!el) return; if (!G.on.aerei || S.keys.fa && !bad) return void (el.innerHTML = '');
    el.innerHTML = h`<section class="banner"><h2>${bad ? 'La chiave degli aerei non è valida' : 'Attiva gli aerei'}</h2><div class="pad"><p>${bad ? 'Controlla di averla copiata tutta e incollala di nuovo.' : 'Serve una chiave gratuita di FlyItalyADSB, la rete italiana che riceve i segnali degli aerei. Treni e navi funzionano già.'}</p><ol style="margin:0 0 10px;padding-left:20px"><li>Tocca il pulsante: si apre "Ottieni una API key".</li><li>Scegli "Solo per me" e "Fino a 500 km", poi entra con Google o con la tua email.</li><li>Copia la chiave: compare una volta sola.</li><li>Torna qui e incollala.</li></ol><a class="btn" href="https://flyitalyadsb.com/it/dati/api/#api-key" target="_blank" rel="noopener">Ottieni la chiave gratuita</a></div>
      <form class="f" id="gkf" style="grid-template-columns:1fr auto"><label class="l">Chiave<input class="in" id="gkv" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label><button class="btn main" style="align-self:end">Attiva</button></form></section>`;
    $('#gkf').onsubmit = e => { e.preventDefault(); const v = $('#gkv').value.replace(/\s/g, ''); if (!v) return; $('#gkv').blur(); S.keys.fa = v; save(); Object.assign(src.sky, { err: null, stop: 0, tries: 0 }); seenAt.clear(); keyBox(); due(); say(); };
  }
  const WORLD2 = [{ s: -60, n: 80, w: -179.9, e: 35 }, { s: -60, n: 80, w: 35, e: 179.9 }]; // un solo riquadro supera il massimo di viaggi del servizio
  // Decide che cosa serve per la vista attuale, senza superare le quote gratuite.
  function due() {
    if (!ctx.alive() || document.hidden || moving) return; const t = Date.now(), free = k => !src[k].busy && t > (src[k].stop || 0) && src[k].on.some(l => G.on[l]);
    if (S.keys.fa && G.on.aerei) while (t > (src.sky.stop || 0) && fly1(t)) ;
    if (free('transit')) {
      const v = view(1.4), area = (v.n - v.s) * (v.e - v.w), s = src.transit; if (t > (s.free || 0)) { s.cap = 8; s.most = 99; }
      const lv = !now.world || !flat(v) || area > 1500 ? 4 : Math.min(s.cap, area > 250 ? 6 : area > 40 ? 7 : 8), T = lv === 4 ? now.world : now.near, need = lv > 4 && G.fast ? pace()[1] : 5, ok = T && T.lv >= lv && inside(T.box) && (lv === 4 || T.need >= need);
      if ((!ok || t - T.got > (lv === 4 ? Math.min(4, T.win) : Math.min(6, Math.max(3, T.win * .3))) * MIN) && t - (s.last || 0) > 3000) {
        const b = v, prec = { 4: 2, 6: 3, 7: 3, 8: 4 }[lv]; s.lv = lv; s.win = Math.min(lv === 4 ? 6 : need, s.most); const win = s.win, iso = x => new Date(x).toISOString().slice(0, 19) + 'Z';
        const ask1 = b => 'https://api.transitous.org/api/v5/map/trips?' + new URLSearchParams({ zoom: lv, min: `${b.s.toFixed(3)},${b.w.toFixed(3)}`, max: `${b.n.toFixed(3)},${b.e.toFixed(3)}`, startTime: iso(t - MIN), endTime: iso(t + win * MIN), precision: prec });
        load('transit', { job: 'transit', urls: (lv === 4 ? WORLD2 : [b]).map(ask1), page: location.origin + location.pathname, prec }, r => { r.got = Date.now(); r.lv = lv; r.win = win; r.need = need; if (lv === 4) now.world = r; else { r.box = b; now.near = r; } });
      }
    }
    if (free('ships') && t - (now.ships?.got || 0) > MIN && t - (src.ships.last || 0) > 5000) load('ships', { job: 'ships', url: 'https://meri.digitraffic.fi/api/ais/v1/locations' }, r => { r.got = Date.now(); now.ships = r; });
  }
  function say() {
    if (!ctx.alive()) return; tally(); const n = v => num(v, 0), out = [], c = count;
    const T = rail(); if (G.on.aerei && now.sky) out.push(`${n(c.aerei)} aerei`); if (G.on.treni && T) out.push(`${n(c.treni)} treni, ${n(c.vivi)} con orario dal vivo`); if (G.on.navi && (now.ships || T)) out.push(`${n(c.navi)} navi`); if (G.on.pullman && T) out.push(`${n(c.pullman)} pullman`);
    const bad = [], load = []; for (const k in src) { const s = src[k]; if (!s.on.some(l => G.on[l]) || k === 'sky' && (!S.keys.fa || s.err === 'chiave')) continue; if (s.err) bad.push(s.err === 'limite' ? `${WHO[k]}: limite gratuito raggiunto, riprovo più tardi` : `${WHO[k]} non risponde, riprovo`); else if (s.busy && !(k === 'sky' ? now.sky : k === 'transit' ? T : now[k])) load.push(WHO[k]); }
    $('#gn').innerHTML = h`${out.length ? (cam.k < 1.5 ? 'Nel mondo: ' : 'In vista: ') + out.join(' · ') : load.length || bad.length ? '' : 'Nessun mezzo scelto. Accendine uno qui sopra.'}${load.length ? h`${out.length ? raw('<br>') : ''}Carico ${load.join(', ')}…` : ''}${G.on.aerei && now.sky && left > 3 && !src.sky.err ? raw('<br>Sto aggiungendo altri aerei…') : ''}${G.on.aerei && G.on.rotte && shown && shown[0] < shown[1] * .8 ? h`<br>Rotte: ne mostro ${n(shown[0])} su ${n(shown[1])}. Ingrandisci per vederle tutte.` : ''}${bad.map(b => h`<br><span class="down">${b}</span>`)}`;
  }

  // ---- Scheda del mezzo scelto ----
  const kv = r => h`<div class="kv">${r.filter(x => x[1] != null).map(([a, b]) => h`<div><span>${a}</span><b>${b}</b></div>`)}</div>`, spd = v => v >= 0 ? num(v * 3.6, 0) + ' km/h' : null, dir = a => a >= 0 ? DIR[Math.round(a / 45) % 8] : null;
  function card() {
    const s = sel, el = $('#gi'); if (!el) return; if (!s) return void (el.innerHTML = ''); const F = find(s), i = s.i, x = s.info || {}; let body = '', title = s.name || 'Senza nome';
    if (!F) body = h`<p class="note">Non più visibile: è arrivato, oppure è uscito dalla copertura.</p>`;
    else if (s.kind === 'aerei') body = h`${x.rows ? kv(x.rows) : ''}${kv([['Quota', F.alt[i] >= 0 ? num(F.alt[i], 0) + ' m' : null], ['Velocità', spd(F.v[i])], ['Direzione', dir(F.trk[i])], ['Assetto', F.vr[i] > 1.5 ? 'in salita' : F.vr[i] < -1.5 ? 'in discesa' : 'in crociera'], ['Modello', F.ty[i] || null], ['Marche', F.reg[i] || null], ['Ultimo segnale', when(F.t[i]).replace(/^delle /, '')]])}`;
    else if (s.src === 'ships') body = h`${x.rows ? kv(x.rows) : ''}${kv([['Velocità', spd(F.v[i])], ['Direzione', dir(F.trk[i])], ['Ultimo segnale', hm(F.t[i])]])}`;
    else { const stop = Date.now() > F.arr[i]; body = h`${x.rows ? kv(x.rows) : ''}${kv([[stop ? 'Fermo a' : 'Ultima fermata', stop ? F.to[i] : F.from[i]], stop ? ['Arrivato alle', hm(F.arr[i])] : ['Prossima', `${F.to[i]}, ${hm(F.arr[i])}`], ['Ritardo', F.live[i] ? (F.late[i] > 0 ? F.late[i] + ' min' : F.late[i] < 0 ? `${-F.late[i]} min di anticipo` : 'In orario') : 'Non comunicato'], ['Posizione', F.live[i] ? 'Stimata, orario dal vivo' : 'Stimata, solo orario previsto']])}`; }
    const html = String(h`<section><h2>${title}<small><button class="btn" data-x style="min-height:32px">Chiudi</button></small></h2>${body}${x.msg ? h`<p class="note">${x.msg}</p>` : ''}${x.stops || ''}</section>`);
    if (el._h !== html) { const sc = el.querySelector('.stops')?.scrollTop; el.innerHTML = el._h = html; if (sc) el.querySelector('.stops').scrollTop = sc; }
  }
  const json = async (u, page) => { const r = await fetch(u, { signal: AbortSignal.timeout(15000), ...(page ? { referrerPolicy: 'no-referrer-when-downgrade' } : {}) }); if (r.status === 404) return null; if (!r.ok) throw Error(r.status); return r.json(); };
  async function choose(s) {
    sel = s; if (!s) { card(); return vehicles(); } s.info = { msg: 'Cerco la rotta…' }; card(); vehicles(); const F = find(s); if (!F) return;
    try {
      if (s.kind === 'aerei') {
        const db = s.name && s.name !== F.reg[s.i] ? json('https://api.adsbdb.com/v0/callsign/' + encodeURIComponent(s.name)).then(x => x?.response?.flightroute, () => null) : null, A0 = await loadPorts().catch(() => null), seen = F.a[s.i] && [A0?.get(F.a[s.i]), A0?.get(F.b[s.i])];
        const show = (o, d, r, obs) => {
          where(s, Date.now()); const p = [...at], ab = geoDistance(o.p, d.p), far = o.p + '' === d.p + '' || odd(o.p, d.p, p), nm = x => `${x.n} (${x.c})`;
          s.info = { rows: [['Compagnia', r?.airline?.name], ['Volo', r?.callsign_iata], ['Da', nm(o)], ['A', nm(d)], ...(far ? [] : [['Distanza', num(ab * KM, 0) + ' km'], ['Mancano circa', num(geoDistance(p, d.p) * KM, 0) + ' km']])], msg: far ? 'La posizione è lontana da questa tratta: oggi il volo potrebbe avere un percorso diverso, quindi non disegno la rotta.' : `${obs ? 'Rotta fatta più spesso da questo volo negli ultimi 7 giorni' : 'Rotta abituale di questo numero di volo'}, disegnata come percorso più breve. Il percorso reale può cambiare.` };
          s.route = far ? null : { a: o.p, b: d.p, an: o.n, bn: d.n }; if (sel === s && ctx.alive()) { card(); vehicles(); }
        };
        if (seen?.[0] && seen[1]) { show(...seen, null, true); const r = await db; if (r) show(...seen, r, true); }
        else { const r = await db, m = x => ({ p: [x.longitude, x.latitude], n: x.municipality, c: x.iata_code }); if (r) show(m(r.origin), m(r.destination), r); else s.info = { msg: 'Partenza e arrivo non disponibili per questo volo.' }; }
      } else if (s.src === 'ships') {
        const v = await json('https://meri.digitraffic.fi/api/ais/v1/vessels/' + s.id), ty = v?.shipType; if (v?.name) s.name = v.name;
        s.info = v ? { rows: [['Tipo', ty >= 60 && ty < 70 ? 'Passeggeri' : ty >= 70 && ty < 80 ? 'Merci' : ty >= 80 && ty < 90 ? 'Petroliera o cisterna' : ty === 30 ? 'Peschereccio' : ty === 52 ? 'Rimorchiatore' : 'Altro'], ['Destinazione dichiarata', v.destination || null]] } : { msg: 'Nome non disponibile.' };
      } else {
        const l = (await json('https://api.transitous.org/api/v5/trip?' + new URLSearchParams({ tripId: s.id }), true))?.legs?.[0]; if (!l) { s.info = { msg: 'Dettaglio della corsa non disponibile.' }; }
        else {
          const all = [l.from, ...(l.intermediateStops || []), l.to], line = poly(l.legGeometry.points, +l.legGeometry.precision || 6), tm = x => x.departure || x.arrival, sch = x => x.scheduledDeparture || x.scheduledArrival;
          s.info = { rows: [['Gestore', l.agencyName || null], ['Da', l.from.name], ['A', l.to.name]], stops: h`<div class="scroll stops"><table><thead><tr><th>Fermata<th class="r">Orario<th class="r">${l.realTime ? 'Ritardo' : ''}</tr></thead><tbody>${all.map(x => { const d = Math.round((Date.parse(tm(x)) - Date.parse(sch(x))) / 6e4) || 0; return h`<tr><td class="${Date.parse(tm(x)) < Date.now() ? 'dim' : ''}">${x.name}${x.cancelled ? raw(' <b class="down">soppressa</b>') : ''}</td><td class="r">${hm(Date.parse(tm(x)))}</td><td class="r ${d > 0 ? 'down' : 'dim'}">${l.realTime ? (d ? `${d > 0 ? '+' : '−'}${Math.abs(d)} min` : '0') : ''}</td></tr>`; })}</tbody></table></div><p class="note">Orari secondo l'ora del tuo iPhone.</p>` };
          if (line.length > 1) s.route = { line: { type: 'LineString', coordinates: line }, a: line[0], b: line.at(-1), an: l.from.name, bn: l.to.name };
        }
      }
    } catch { s.info = { msg: 'Non riesco a caricare i dettagli. Riprova tra poco.' }; }
    if (sel === s && ctx.alive()) { card(); vehicles(); }
  }
  const poly = (str, prec) => { const o = [], k = 10 ** -prec; let i = 0, a = 0, b = 0; const nx = () => { let r = 0, m = 1, c; do { c = str.charCodeAt(i++) - 63; r += (c & 31) * m; m *= 32; } while (c >= 32); return r % 2 ? -(r + 1) / 2 : r / 2; }; while (i < str.length) { a += nx(); b += nx(); o.push([b * k, a * k]); } const st = Math.ceil(o.length / 1500); return o.filter((_, j) => !(j % st) || j === o.length - 1); };
  const mk = (F, i, kind, from) => ({ kind, src: from, F, i, id: F.id[i], name: F.name[i] });
  const sets = () => [['transit', rail()], ['ships', now.ships], ['sky', now.sky]].filter(x => x[1]);
  const kindOf = (k, F, i) => k === 'sky' ? 'aerei' : k === 'ships' ? 'navi' : KIND[F.kind[i]];
  function pick(x, y) {
    let best = null, bd = 24; const t = clock(), real = Date.now(); aim();
    for (const [k, F] of sets()) for (let i = 0; i < F.n; i++) { const kd = kindOf(k, F, i); if (!G.on[kd] || !(k === 'transit' ? along(F, i, t, real) : drift(F, i, t)) || !put(at[0], at[1])) continue; const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = [F, i, kd, k]; } }
    choose(best && mk(...best));
  }
  async function search(q) {
    const n = norm(q); if (n.length < 2) return; const t = Date.now();
    const look = n => { let part = null; for (const [k, F] of sets()) for (let i = 0; i < F.n; i++) { const m = norm(F.name[i]); if (!m.includes(n) || !(k === 'transit' ? along(F, i, t) : drift(F, i, t))) continue; const r = [F, i, kindOf(k, F, i), k]; if (m === n) return r; part ??= r; } return part; };
    let r = look(n); if (!r || norm(r[0].name[r[1]]) !== n) { const f = /^[A-Z0-9]{2}\d{1,4}$/.test(n) && await json('https://api.adsbdb.com/v0/callsign/' + n).then(x => x?.response?.flightroute, () => null); if (f?.callsign_icao) r = look(norm(f.callsign_icao)) || r; }
    if (!r && S.keys.fa && /^[A-Z]{2,3}\d[A-Z0-9]{0,4}$|^[A-Z0-9]{2}\d{1,4}$/.test(n) && room(Date.now())) { spend(Date.now()); const x = await ask({ job: 'air', url: `${API}callsign/${n},?${ASK}`, key: S.keys.fa }).catch(() => null); if (x) { now.sky = x; if (x.got) { r = [x, x.id.indexOf(x.hit), 'aerei', 'sky']; } } }
    if (!ctx.alive()) return; if (!r) return ctx.toast('Non trovato tra i mezzi sulla mappa in questo momento.');
    G.on[r[2]] = true; lights(); const s = mk(...r); if (where(s, clock())) fly(at[0], at[1], Math.max(cam.k, 6)); choose(s); box.scrollIntoView({ block: 'nearest' });
  }
  const lights = () => { ctx.el.querySelectorAll('[data-ly]').forEach(b => b.setAttribute('aria-pressed', !!G.on[b.dataset.ly])); save(); };

  // ---- Movimento della vista ----
  let anim = 0; const zoom = k => { cam.k = Math.max(.9, Math.min(60, k)); };
  function fly(x, y, k) {
    cancelAnimationFrame(anim); const a = [cam.x, cam.y], ip = geoInterpolate(a, [x, y]), k0 = cam.k, t0 = performance.now(), ms = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 700;
    const f = t => { const u = ms ? Math.min(1, Math.max(0, t - t0) / ms) : 1, e = u * u * (3 - 2 * u), p = ip(e); if (geoDistance(a, [x, y])) [cam.x, cam.y] = p; zoom(k0 * (k / k0) ** e); moved(); if (u < 1 && ctx.alive()) anim = requestAnimationFrame(f); }; anim = requestAnimationFrame(f);
  }
  const drag = (dx, dy) => { const r = R() * RAD; cam.x = lonFix(cam.x - dx / r / Math.max(.2, Math.cos(cam.y * RAD))); cam.y = Math.max(-89, Math.min(89, cam.y + dy / r)); moved(); };
  const fing = new Map(); let gap = 0, far = 0, vx = 0, vy = 0, lt = 0;
  const spot = e => { const r = c1.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c1.onpointerdown = e => { cancelAnimationFrame(anim); c1.setPointerCapture(e.pointerId); fing.set(e.pointerId, spot(e)); if (fing.size === 1) { far = 0; vx = vy = 0; } else far = 99; gap = 0; };
  c1.onpointermove = e => {
    const o = fing.get(e.pointerId); if (!o) return; const p = spot(e), n = fing.size, dx = (p[0] - o[0]) / n, dy = (p[1] - o[1]) / n; fing.set(e.pointerId, p); far += Math.hypot(dx, dy); if (far < 6) return; lt = e.timeStamp;
    if (n === 2) { const [a, b] = [...fing.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(cam.k * g / gap); gap = g; vx = vy = 0; } else { vx = vx * .6 + dx * .4; vy = vy * .6 + dy * .4; } drag(dx, dy);
  };
  const up = e => { const o = fing.get(e.pointerId); if (!fing.delete(e.pointerId)) return; gap = 0; if (e.type === 'pointerup' && far < 6 && !fing.size) return pick(o[0], o[1]); if (fing.size || e.timeStamp - lt > 60 || Math.hypot(vx, vy) < 2) return; const f = () => { vx *= .93; vy *= .93; if (Math.hypot(vx, vy) < .4 || !ctx.alive()) return; drag(vx, vy); anim = requestAnimationFrame(f); }; f(); };
  c1.onpointerup = c1.onpointercancel = up;
  c1.onwheel = e => { e.preventDefault(); zoom(cam.k * 1.0015 ** -e.deltaY); moved(); };
  $('#gf').onsubmit = e => { e.preventDefault(); $('#gq').blur(); search($('#gq').value); };
  ctx.click(t => {
    const b = t.closest('button'); if (!b) return; const d = b.dataset;
    if (d.ly) { G.on[d.ly] = !G.on[d.ly]; lights(); if (sel && !G.on[sel.kind]) choose(null); keyBox(); paint(); requestAnimationFrame(() => requestAnimationFrame(say)); due(); }
    else if ('fast' in d) { G.fast = !!d.fast; off = 0; hold = 800; save(); ctx.el.querySelectorAll('[data-fast]').forEach(x => x.setAttribute('aria-pressed', !!x.dataset.fast === G.fast)); paint(); due(); }
    else if (d.z) fly(cam.x, cam.y, cam.k * d.z); else if (d.pl) fly(...PLACES[d.pl]); else if ('x' in d) choose(null); else if ('big' in d) { G.big = !G.big; save(); size(); }
  });

  function size() {
    if (!ctx.alive()) return; W = box.clientWidth; const top = ctx.el.clientHeight; H = Math.round(G.big ? Math.max(320, top - 64) : Math.max(280, Math.min(W * 1.05, top * (W > 700 ? .84 : .62)))); dpr = Math.min(2, devicePixelRatio || 1); box.style.height = H + 'px'; R0 = Math.min(W, H) / 2 - 8;
    for (const c of [c0, c1]) { c.width = W * dpr; c.height = H * dpr; } $('[data-big]').setAttribute('aria-pressed', !!G.big); paint();
  }
  const ro = new ResizeObserver(() => { if (box.clientWidth !== W) size(); }); ro.observe(box); addEventListener('resize', size); size();
  const seen = () => { if (!document.hidden) due(); }; document.addEventListener('visibilitychange', seen);
  // Accelerato: circa 25 immagini al secondo, meno se il dispositivo fatica. Dal vivo bastano quelle che servono a vedere il movimento.
  let lag = 0, cost = 2, last = performance.now(), tm = 0, near = true; const io = new IntersectionObserver(e => { near = e.at(-1).isIntersecting; }); io.observe(box);
  const rest = () => Math.max(cost * 3, !near || document.hidden ? 1000 : G.fast ? document.hasFocus() ? 26 : 100 : Math.min(1000, Math.max(100, 5000 / cam.k)));
  const spin = () => { tm = setTimeout(() => requestAnimationFrame(x => { if (!ctx.alive()) return; step(Math.min(250, Math.max(0, x - last))); last = x; if (near && !moving) { const a = performance.now(); if (V?.on && !(sel?.route && ++lag % 8 === 0)) { aim(); paintV(); tell(); } else vehicles(); cost = cost * .9 + (performance.now() - a) * .1; } spin(); }), rest()); }; spin();
  let n = 0; ctx.every(1000, () => { if (!moving) { const every = G.on.rotte && G.on.aerei && now.sky && (!G.fast || now.sky.n > drawn * 1.08) ? 6 : 20; if (++n % every === 0) paint(); say(); if (sel) card(); } due(); });
  ctx.leave(() => { wk.terminate(); ro.disconnect(); removeEventListener('resize', size); document.removeEventListener('visibilitychange', seen); cancelAnimationFrame(anim); clearTimeout(idle); clearTimeout(tm); io.disconnect(); clearTimeout(late); V?.end(); });
  loadPorts().then(() => ctx.alive() && paint(), () => {}); keyBox(); due();
}
