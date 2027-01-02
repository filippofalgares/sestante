// Prezzi e storici per i widget fuori dall'app: li usano Scriptable (iPhone), scrivania.js (Mac) e orologio.js (Apple Watch).
// Come disegno.js viene incollato dentro il codice da copiare, senza la riga che richiama disegno.js.
// json(url) legge una fonte; memoria.leggi() e memoria.scrivi(testo) tengono gli ultimi dati buoni; conto limita gli storici delle azioni per giro.
import { servono } from './disegno.js';
export const MIN = 6e4, leggi = f => { try { return JSON.parse(f()); } catch (e) { return null; } };
export const buono = d => d && Array.isArray(d.w) && d.w.length && Array.isArray(d.pos) && d.k && d.tx ? { ...d, nomi: d.nomi || {} } : null;
export async function raccogli(D, w, json, memoria, conto = { n: 0 }) {
  const ORA = Date.now(), C = leggi(() => memoria.leggi()) || {}, Q = C.Q || {}, H = C.H || {}, ids = servono(w, D), X = ids.filter(i => i.startsWith('X:')), FX = ids.filter(i => i.startsWith('FX:')), A = ids.filter(i => !i.includes(':'));
  let fx = C.fx; const segna = (id, p, pc) => { if (p > 0) { Q[id] = { p, chg: p - pc, pct: pc ? (p / pc - 1) * 100 : null, t: ORA }; } };
  const jobs = [];
  // Un simbolo sconosciuto fa fallire il gruppo: in quel caso li chiede uno a uno.
  const cry = L => json('https://data-api.binance.vision/api/v3/ticker/24hr?type=MINI&symbols=' + encodeURIComponent(JSON.stringify(L.map(i => i.slice(2))))).then(r => r.forEach(t => segna('X:' + t.symbol, +t.lastPrice, +t.openPrice)));
  if (X.length) jobs.push(cry(X).catch(() => X.length > 1 ? Promise.all(X.map(i => cry([i]).catch(() => {}))) : null));
  if (D.k.fh) for (const id of A) jobs.push(json(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(id)}&token=${encodeURIComponent(D.k.fh)}`).then(r => segna(id, r.c, r.pc)));
  if (FX.length || (w.t === 'portafoglio' && (!fx || ORA - fx.t > 180 * MIN))) jobs.push(json(`https://api.frankfurter.dev/v1/${new Date(ORA - 10 * 864e5).toISOString().slice(0, 10)}..?base=EUR`).then(r => {
    const g = Object.keys(r.rates).sort(), a = { EUR: 1, ...r.rates[g[g.length - 1]] }, b = { EUR: 1, ...r.rates[g[g.length - 2] || g[g.length - 1]] }; fx = { t: ORA, now: a };
    for (const id of FX) segna(id, a[id.slice(6)] / a[id.slice(3, 6)], b[id.slice(6)] / b[id.slice(3, 6)]);
  }));
  await Promise.all(jobs.map(p => p.catch(() => {})));
  // Storici: una volta ogni 12 ore, quelli della giornata ogni 15 minuti. La fonte gratuita delle azioni ne dà pochi al minuto: il resto arriva al giro dopo.
  const oggi = w.tf === '1G', chiave = id => (oggi ? 'g ' : 'a ') + id, vecchio = id => { const h = H[chiave(id)]; return !h || ORA - h.t > (oggi ? 15 : 720) * MIN; };
  if (!conto.soloPrezzi) await Promise.all(ids.filter(vecchio).filter(i => i.includes(':') || (D.k.td && conto.n++ < 6)).map(async id => {
    try {
      let v; if (id.startsWith('X:')) v = (await json(`https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(id.slice(2))}&interval=${oggi ? '5m&limit=288' : '1d&limit=366'}`)).map(k => [k[0], +k[4]]);
      else if (id.startsWith('FX:')) { const r = await json(`https://api.frankfurter.dev/v1/${new Date(ORA - 370 * 864e5).toISOString().slice(0, 10)}..?base=${id.slice(3, 6)}&symbols=${id.slice(6)}`); v = Object.keys(r.rates).sort().map(d => [Date.parse(d), r.rates[d][id.slice(6)]]); }
      else { const r = await json(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(id)}&interval=${oggi ? '5min&outputsize=78' : '1day&outputsize=253'}&timezone=UTC&apikey=${encodeURIComponent(D.k.td)}`); v = (r.values || []).map(x => [Date.parse(x.datetime.length > 10 ? x.datetime.replace(' ', 'T') + 'Z' : x.datetime), +x.close]).reverse(); }
      if (v.length > 1) H[chiave(id)] = { t: ORA, v };
    } catch (e) {}
  }));
  // Fuori ciò che non si usa da un mese: il file resta piccolo.
  for (const k in H) if (ORA - H[k].t > 30 * 864e5) delete H[k]; for (const k in Q) if (ORA - Q[k].t > 30 * 864e5) delete Q[k];
  try { memoria.scrivi(JSON.stringify({ Q, H, fx })); } catch (e) {}
  const S = {}; for (const id of ids) if (H[chiave(id)]) S[id] = H[chiave(id)].v; const tt = ids.filter(i => Q[i]).map(i => Q[i].t);
  return { Q, H: S, fx: fx && fx.now, t: tt.length ? Math.min(...tt) : 0 };
}
