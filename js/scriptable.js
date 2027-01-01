// Parte del widget che gira in Scriptable. Sopra queste righe l'app incolla disegno.js e i testi (BASE) nella lingua scelta.
// Qui non ci sono chiavi: arrivano dall'app con "Invia i dati" e restano nel portachiavi dell'iPhone.
const CASSA = 'blackglass.dati', fm = FileManager.local(), FILE = fm.joinPath(fm.cacheDirectory(), 'blackglass.json'), ORA = Date.now(), MIN = 6e4;
const leggi = f => { try { return JSON.parse(f()); } catch (e) { return null; } };
const buono = d => d && Array.isArray(d.w) && d.w.length && Array.isArray(d.pos) && d.k && d.tx ? { ...d, nomi: d.nomi || {} } : null;

// Un errore non deve lasciare il widget vuoto: si mostra che cosa non va.
try { await avvia(); } catch (e) {
  const t = `${BASE.errore} ${e && e.message || e}${e && e.line ? ' (' + e.line + ')' : ''}`;
  if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(avviso(t)); else await chiedi(t, []);
}
Script.complete();

async function avvia() {
  const par = args.queryParameters || {}, nelWidget = config.runsInWidget || config.runsInAccessoryWidget;
  if (par.dati) return ricevi(par.dati);
  const D = Keychain.contains(CASSA) ? buono(leggi(() => Keychain.get(CASSA))) : null, chiesto = String(args.widgetParameter || par.apri || '').trim().toLowerCase(), trova = n => D && D.w.find(x => x.n.toLowerCase() === n);
  // "Portafoglio mac": stessi dati, disegnati per la scrivania del Mac.
  const mac = !trova(chiesto) && /(^|\s)mac$/.test(chiesto), w = trova(mac ? chiesto.replace(/\s*mac$/, '') : chiesto) || (D && D.w[0]);
  if (nelWidget) return Script.setWidget(D ? await costruisci(D, w, config.widgetFamily, mac) : avviso(BASE.niente));
  if (!D) return ricevi(Pasteboard.pasteString(), true);
  if (par.apri) return mostra(D, w, 'g');
  const n = D.w.length, i = await chiedi('', [...D.w.map(x => x.n), BASE.appunti], BASE.elimina);
  if (i >= 0 && i < n) return mostra(D, D.w[i], 'g');
  if (i === n) return ricevi(Pasteboard.pasteString(), true);
  if (i === n + 1) { Keychain.remove(CASSA); if (fm.fileExists(FILE)) fm.remove(FILE); }
}
// Dati arrivati dal collegamento oppure copiati con "Copia i dati". Dopo la lettura gli appunti si svuotano: contengono le chiavi.
async function ricevi(testo, appunti) {
  const d = buono(leggi(() => testo)); if (!d) return chiedi(appunti ? BASE.niente : BASE.rotti, []);
  Keychain.set(CASSA, JSON.stringify(d)); if (appunti) Pasteboard.copyString('');
  if (await chiedi(d.v > CODICE ? BASE.vecchio : BASE.ricevuti, [BASE.anteprima]) === 0) await mostra(d, d.w[0], 'g');
}
async function chiedi(testo, voci, rossa) { const a = new Alert(); a.title = 'Blackglass'; if (testo) a.message = testo; voci.forEach(v => a.addAction(v)); if (rossa) a.addDestructiveAction(rossa); a.addCancelAction(BASE.fine); return rossa ? a.presentSheet() : a.presentAlert(); }
function avviso(t) { const l = new ListWidget(), x = l.addText(t); x.textColor = doppio('ink'); x.font = Font.systemFont(12); x.minimumScaleFactor = .6; return l; }
async function mostra(D, w, tg) { const l = await costruisci(D, w, { p: 'small', m: 'medium', g: 'large' }[tg]); await l[{ p: 'presentSmall', m: 'presentMedium', g: 'presentLarge' }[tg]](); }

// ---- Dati ----
async function json(url) { const r = new Request(url); r.timeoutInterval = 10; const d = await r.loadJSON(); if (r.response && r.response.statusCode >= 400) throw Error('HTTP ' + r.response.statusCode); return d; }
async function raccogli(D, w) {
  const C = (fm.fileExists(FILE) && leggi(() => fm.readString(FILE))) || {}, Q = C.Q || {}, H = C.H || {}, ids = servono(w, D), X = ids.filter(i => i.startsWith('X:')), FX = ids.filter(i => i.startsWith('FX:')), A = ids.filter(i => !i.includes(':'));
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
  const oggi = w.tf === '1G', chiave = id => (oggi ? 'g ' : 'a ') + id, vecchio = id => { const h = H[chiave(id)]; return !h || ORA - h.t > (oggi ? 15 : 720) * MIN; }; let n = 0;
  await Promise.all(ids.filter(vecchio).filter(i => i.includes(':') || (D.k.td && n++ < 6)).map(async id => {
    try {
      let v; if (id.startsWith('X:')) v = (await json(`https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(id.slice(2))}&interval=${oggi ? '5m&limit=288' : '1d&limit=366'}`)).map(k => [k[0], +k[4]]);
      else if (id.startsWith('FX:')) { const r = await json(`https://api.frankfurter.dev/v1/${new Date(ORA - 370 * 864e5).toISOString().slice(0, 10)}..?base=${id.slice(3, 6)}&symbols=${id.slice(6)}`); v = Object.keys(r.rates).sort().map(d => [Date.parse(d), r.rates[d][id.slice(6)]]); }
      else { const r = await json(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(id)}&interval=${oggi ? '5min&outputsize=78' : '1day&outputsize=253'}&timezone=UTC&apikey=${encodeURIComponent(D.k.td)}`); v = (r.values || []).map(x => [Date.parse(x.datetime.length > 10 ? x.datetime.replace(' ', 'T') + 'Z' : x.datetime), +x.close]).reverse(); }
      if (v.length > 1) H[chiave(id)] = { t: ORA, v };
    } catch (e) {}
  }));
  // Fuori ciò che non si usa da un mese: il file resta piccolo.
  for (const k in H) if (ORA - H[k].t > 30 * 864e5) delete H[k]; for (const k in Q) if (ORA - Q[k].t > 30 * 864e5) delete Q[k];
  try { fm.writeString(FILE, JSON.stringify({ Q, H, fx })); } catch (e) {}
  const S = {}; for (const id of ids) if (H[chiave(id)]) S[id] = H[chiave(id)].v; const tt = ids.filter(i => Q[i]).map(i => Q[i].t);
  return { Q, H: S, fx: fx && fx.now, t: tt.length ? Math.min(...tt) : 0 };
}

// ---- Widget ----
async function costruisci(D, w, fam, mac) {
  const r = await raccogli(D, w), M = modello(w, D, r.Q, r.H, r.fx), c = tema(D.th), l = new ListWidget(); l.refreshAfterDate = new Date(ORA + 10 * MIN);
  if (/^accessory/.test(fam || '')) return blocco(l, M, fam);
  if (mac) return scrivania(l, M, fam, r.t ? formati(D.loc).ora(r.t) : '');
  const tg = fam === 'small' ? 'p' : fam === 'medium' ? 'm' : 'g', [W, H] = TAGLIE[tg], x = new DrawContext(); x.size = new Size(W, H); x.opaque = false; x.respectScreenScale = true;
  const via = (P, chiudi) => { const p = new Path(); P.forEach(([a, b], i) => i ? p.addLine(new Point(a, b)) : p.move(new Point(a, b))); if (chiudi) p.closeSubpath(); x.addPath(p); };
  disegna({
    testo(s, a, b, q, lato, z, g, k) { x.setFont(g ? Font.semiboldSystemFont(z) : Font.systemFont(z)); x.setTextColor(new Color(k)); lato === 'd' ? x.setTextAlignedRight() : lato === 'c' ? x.setTextAlignedCenter() : x.setTextAlignedLeft(); x.drawTextInRect(s, new Rect(a, b, q + (lato === 's' ? 8 : 0), z * 1.4)); },
    linea(P, k, s) { via(P); x.setStrokeColor(new Color(k)); x.setLineWidth(s); x.strokePath(); },
    area(P, base, k, o) { via([...P, [P[P.length - 1][0], base], [P[0][0], base]], true); x.setFillColor(new Color(k, o)); x.fillPath(); },
    box(a, b, q, h, g, k) { const p = new Path(); p.addRoundedRect(new Rect(a, b, q, h), g, g); x.addPath(p); x.setFillColor(new Color(k)); x.fillPath(); },
  }, tg, M, c, r.t ? formati(D.loc).ora(r.t) : '');
  l.backgroundColor = new Color(c.bg); l.setPadding(0, 0, 0, 0); const i = l.addImage(x.getImage()); i.resizable = true; i.applyFittingContentMode(); i.centerAlignImage();
  l.url = 'scriptable:///run/' + encodeURIComponent(Script.name()) + '?apri=' + encodeURIComponent(w.n); return l;
}
// Scrivania del Mac: macOS può togliere i colori e rendere bianco tutto ciò che è pieno. Quindi niente sfondo, scritte vere e solo le linee come immagini.
function doppio(n) { return Color.dynamic(new Color(tema('chiaro')[n]), new Color(tema('scuro')[n])); }
function linea(L, w, h) {
  const x = new DrawContext(), P = punti(L, 0, 0, w, h), c = '#2f7de6'; x.size = new Size(w, h); x.opaque = false; x.respectScreenScale = true;
  for (const pieno of [true, false]) { const p = new Path(); P.forEach(([a, b], i) => i ? p.addLine(new Point(a, b)) : p.move(new Point(a, b))); if (pieno) { p.addLine(new Point(w, h)); p.addLine(new Point(0, h)); p.closeSubpath(); } x.addPath(p); if (pieno) { x.setFillColor(new Color(c, .2)); x.fillPath(); } else { x.setStrokeColor(new Color(c)); x.setLineWidth(2); x.strokePath(); } }
  return x.getImage();
}
function scrivania(l, M, fam, at) {
  const p = fam === 'small', g = fam !== 'small' && fam !== 'medium'; l.setPadding(12, 14, 12, 14);
  const t = (s, v, z, b, k = 'ink') => { const x = s.addText(String(v ?? '–')); x.font = b ? Font.semiboldSystemFont(z) : Font.systemFont(z); x.textColor = doppio(k); x.lineLimit = 1; x.minimumScaleFactor = .6; return x; };
  const riga = () => { const s = l.addStack(); s.layoutHorizontally(); s.centerAlignContent(); return s; }, segno = v => v > 0 ? 'up' : v < 0 ? 'down' : 'dim';
  const cella = (s, w, destra, fai) => { const c = s.addStack(); c.layoutHorizontally(); c.size = new Size(w, 0); if (destra) c.addSpacer(); fai(c); if (!destra) c.addSpacer(); };
  const img = (s, L, w, h) => { const i = s.addImage(linea(L, w, h)); i.imageSize = new Size(w, h); };
  const testa = riga(); t(testa, M.titolo, 13, true); testa.addSpacer(); t(testa, p ? at : `${M.tf}   ${at}`.trim(), 11, false, 'dim');
  if (M.vuoto) { l.addSpacer(8); const x = t(l, M.vuoto, 12, false, 'dim'); x.lineLimit = 0; l.addSpacer(); return l; }
  const righe = (n, h) => M.righe.slice(0, n).forEach(r => {
    l.addSpacer(h); const s = riga(); cella(s, p ? 62 : 84, false, c => t(c, r.n, 13, true)); s.addSpacer();
    if (!p) { if (r.linea) img(s, r.linea, 60, 18); s.addSpacer(); cella(s, 84, true, c => t(c, r.p, 13)); }
    cella(s, p ? 62 : 62, true, c => t(c, r.pt, 13, true, segno(r.pct)));
  });
  if (M.grande == null) { righe(g ? 9 : 4, g ? 12 : 7); l.addSpacer(); return l; }
  l.addSpacer(2); const a = riga(); t(a, M.grande, p ? 21 : 25, true); if (!p && M.lato) { a.addSpacer(); t(a, M.lato[1], 14, true, segno(M.lato[3])); }
  const b = riga(); t(b, M.cambio, 12, true, segno(M.segno)); if (!p && M.lato) { b.addSpacer(); t(b, `${M.lato[0]} ${M.lato[2]}`, 11, false, 'dim'); }
  l.addSpacer(); const n = g && M.righe ? Math.min(4, M.righe.length) : 0;
  if (M.linea) img(l, M.linea, p ? 126 : 300, p ? 44 : g ? 200 - n * 29 : 50);
  if (n) righe(n, 9); return l;
}
// Schermata di blocco: solo testo, ai colori pensa iOS.
function blocco(l, M, fam) {
  const una = M.grande ? M : M.righe && M.righe[0] ? { titolo: M.righe[0].n, grande: M.righe[0].p, cambio: M.righe[0].pt } : { titolo: M.titolo, grande: '–', cambio: '' }, pc = una.cambio.split('   ')[0];
  const t = (s, f) => { const x = l.addText(s); x.font = f; x.lineLimit = 1; x.minimumScaleFactor = .5; return x; };
  if (fam === 'accessoryInline') t(`${una.titolo} ${una.grande} ${pc}`, Font.systemFont(12));
  else if (fam === 'accessoryCircular') { l.addAccessoryWidgetBackground = true; t(una.titolo.slice(0, 6), Font.systemFont(10)).centerAlignText(); t(pc, Font.semiboldSystemFont(13)).centerAlignText(); }
  else if (M.righe && !M.grande) M.righe.slice(0, 3).forEach(r => t(`${r.n}  ${r.p}  ${r.pt}`, Font.semiboldSystemFont(12)));
  else { t(una.titolo, Font.systemFont(12)); t(una.grande, Font.semiboldSystemFont(17)); t(una.cambio, Font.systemFont(12)); }
  return l;
}
