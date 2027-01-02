// Scarica ed elabora fuori dallo schermo i dati pesanti del mappamondo.
const RAIL = { HIGHSPEED_RAIL: 1, LONG_DISTANCE: 1, NIGHT_RAIL: 1, REGIONAL_FAST_RAIL: 1, REGIONAL_RAIL: 1, SUBURBAN: 1, SUBWAY: 1, FERRY: 2, COACH: 3 };
const fail = kind => { throw { kind }; };
async function get(url, page, headers) {
  let r;
  // Transitous chiede di sapere da quale app arriva la richiesta: basta l'indirizzo della pagina. Le altre fonti non lo ricevono.
  try { r = await fetch(url, { signal: AbortSignal.timeout(30000), headers, ...(page ? { referrer: page, referrerPolicy: 'no-referrer-when-downgrade' } : { referrerPolicy: 'no-referrer' }) }); } catch { fail('rete'); }
  if (r.status === 401) fail('chiave'); if (r.status === 429) fail('limite'); if (r.status === 422) fail('troppi');
  if (!r.ok) fail('fonte');
  return r.json().catch(() => fail('fonte'));
}
// Tracciato compresso in coppie longitudine, latitudine; salta i punti ripetuti.
function decode(s, prec, out) {
  const k = 10 ** -prec; let i = 0, a = 0, b = 0, x = NaN, y = NaN;
  const next = () => { let r = 0, m = 1, c; do { c = s.charCodeAt(i++) - 63; r += (c & 31) * m; m *= 32; } while (c >= 32); return r % 2 ? -(r + 1) / 2 : r / 2; };
  while (i < s.length) { a += next(); b += next(); if (a !== x || b !== y) out.push((y = b, x = a, b * k), a * k); }
}
const len = (p, i) => { const c = Math.cos(p[i + 1] * Math.PI / 180); return Math.hypot((p[i + 2] - p[i]) * c, p[i + 3] - p[i + 1]); };

// Più indirizzi: il mondo è chiesto a pezzi, perché il servizio rifiuta le risposte troppo grandi. I viaggi a cavallo di due pezzi arrivano due volte.
async function transit({ urls, page, prec }) {
  const d = (await Promise.all(urls.map(u => get(u, page)))).flat(), by = new Map(), dup = new Set();
  for (const x of d) { const kind = RAIL[x.mode], t = x.trips?.[0]; if (!kind || !t || !x.polyline) continue; if (urls.length > 1) { const k = t.tripId + x.departure + x.from?.stopId; if (dup.has(k)) continue; dup.add(k); } const a = by.get(t.tripId); a ? a.push(x) : by.set(t.tripId, [x]); }
  const n = [...by.values()].reduce((s, a) => s + a.length, 0), kind = new Uint8Array(n), live = new Uint8Array(n), late = new Int16Array(n), dep = new Float64Array(n), arr = new Float64Array(n), end = new Float64Array(n), off = new Uint32Array(n + 1), pts = [], cum = [], id = [], name = [], from = [], to = [];
  let i = 0;
  for (const [trip, a] of by) {
    a.sort((x, y) => x.departure < y.departure ? -1 : 1);
    a.forEach((x, j) => {
      const s = pts.length; decode(x.polyline, prec, pts); if (pts.length - s < 2) pts.push(x.from.lon, x.from.lat);
      let l = 0; cum.push(0); for (let q = s; q + 3 < pts.length; q += 2) cum.push(l += len(pts, q));
      off[i + 1] = pts.length / 2; kind[i] = RAIL[x.mode]; live[i] = x.realTime ? 1 : 0;
      dep[i] = Date.parse(x.departure); arr[i] = Date.parse(x.arrival); late[i] = Math.round((arr[i] - Date.parse(x.scheduledArrival)) / 6e4) || 0;
      // Durante la sosta resta fermo in stazione fino alla ripartenza.
      const nx = a[j + 1] && Date.parse(a[j + 1].departure); end[i] = nx && nx - arr[i] < 24e5 ? Math.max(nx, arr[i]) : arr[i] + 6e4;
      id.push(trip); name.push(x.trips[0].displayName || ''); from.push(x.from.name); to.push(x.to.name); i++;
    });
  }
  // Gli stessi punti sulla sfera: chi disegna non deve più calcolare seni e coseni per ogni treno.
  const P = new Float32Array(pts), C = new Float32Array(cum), B = new Float32Array(pts.length / 2 * 3); for (let i = 0, o = 0; i < pts.length; i += 2) { const a = pts[i] * Math.PI / 180, b = pts[i + 1] * Math.PI / 180, c = Math.cos(b); B[o++] = c * Math.cos(a); B[o++] = c * Math.sin(a); B[o++] = Math.sin(b); }
  return [{ n, kind, live, late, dep, arr, end, off, pts: P, ball: B, cum: C, id, name, from, to }, [kind.buffer, live.buffer, late.buffer, dep.buffer, arr.buffer, end.buffer, off.buffer, P.buffer, B.buffer, C.buffer]];
}
// Aerei: ogni risposta copre una zona o un modello; qui si uniscono tutte e si tolgono quelli non più ricevuti.
const planes = new Map(), dist = (a, b, c, d) => { const r = Math.PI / 180; return 12742 * Math.asin(Math.min(1, Math.sqrt(Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2))); };
async function air({ url, key, box, circle }) {
  const d = await get(url, null, { 'X-Api-Key': key }), now = Date.now(), N = v => typeof v === 'number' ? v : NaN; let got = 0, hit = ''; if (!Array.isArray(d.ac)) fail('fonte');
  for (const x of d.ac) {
    if (typeof x.lat !== 'number' || typeof x.lon !== 'number' || x.alt_baro === 'ground') { planes.delete(x.hex); continue; }
    got++; hit = x.hex; const r = x.route || {}; planes.set(x.hex, { lon: x.lon, lat: x.lat, alt: N(x.alt_geom ?? x.alt_baro) * .3048, v: N(x.gs) * .514444, trk: N(x.track), vr: N(x.baro_rate) * .00508, t: now - (x.seen_pos || 0) * 1000, name: String(x.flight || x.r || '').trim(), reg: String(x.r || ''), ty: String(x.t || ''), a: String(r.from || ''), b: String(r.to || ''), up: now });
  }
  for (const [k, p] of planes) if (now - p.t > 3e5 || p.up !== now && (box && p.lat > box[0] && p.lat < box[1] && p.lon > box[2] && p.lon < box[3] || circle && dist(circle[0], circle[1], p.lat, p.lon) < circle[2] - 20)) planes.delete(k);
  const S = [...planes.values()], f = k => Float32Array.from(S, s => s[k]), o = { got, hit, n: S.length, lon: f('lon'), lat: f('lat'), alt: f('alt'), v: f('v'), trk: f('trk'), vr: f('vr'), t: Float64Array.from(S, s => s.t), id: [...planes.keys()] };
  for (const k of ['name', 'reg', 'ty', 'a', 'b']) o[k] = S.map(s => s[k]);
  return [o, [o.lon, o.lat, o.alt, o.v, o.trk, o.vr, o.t].map(a => a.buffer)];
}
async function ships({ url }) {
  const d = await get(url), S = (d.features || []).filter(x => { const p = x.properties; return p.sog > .5 && p.sog < 80 && Date.now() - p.timestampExternal < 9e5; });
  const o = { n: S.length, lon: Float32Array.from(S, x => x.geometry.coordinates[0]), lat: Float32Array.from(S, x => x.geometry.coordinates[1]), v: Float32Array.from(S, x => x.properties.sog * .514444), trk: Float32Array.from(S, x => x.properties.cog < 360 ? x.properties.cog : NaN), t: Float64Array.from(S, x => x.properties.timestampExternal), id: S.map(x => String(x.properties.mmsi)), name: S.map(() => ''), from: S.map(() => '') };
  return [o, []];
}
const jobs = { transit, air, ships };
onmessage = async ({ data: m }) => {
  try { const [v, move] = await jobs[m.job](m); postMessage({ n: m.n, v }, move); }
  catch (e) { if (!e?.kind) console.error(e); postMessage({ n: m.n, err: e?.kind || 'fonte' }); }
};
