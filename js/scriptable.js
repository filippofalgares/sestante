// Parte del widget che gira in Scriptable. Sopra queste righe l'app incolla disegno.js, raccolta.js e i testi (BASE) nella lingua scelta.
// Qui non ci sono chiavi: arrivano dall'app con "Invia i dati" e restano nel portachiavi dell'iPhone.
const CASSA = 'blackglass.dati', fm = FileManager.local(), FILE = fm.joinPath(fm.cacheDirectory(), 'blackglass.json'), ORA = Date.now();

const memoria = { leggi: () => fm.fileExists(FILE) ? fm.readString(FILE) : '', scrivi: t => fm.writeString(FILE, t) };

// Un errore non deve lasciare il widget vuoto: si mostra che cosa non va.
const daComando = !config.runsInWidget && !config.runsInAccessoryWidget && (args.shortcutParameter != null || !!config.runsWithSiri);
try { await avvia(); } catch (e) {
  const t = `${BASE.errore} ${e && e.message || e}${e && e.line ? ' (' + e.line + ')' : ''}`;
  if (daComando) Script.setShortcutOutput(t); else if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(avviso(t)); else await chiedi(t, []);
}
Script.complete();

async function avvia() {
  const par = args.queryParameters || {}, nelWidget = config.runsInWidget || config.runsInAccessoryWidget;
  if (par.dati) return ricevi(par.dati);
  const D = Keychain.contains(CASSA) ? buono(leggi(() => Keychain.get(CASSA))) : null, chiesto = String(args.widgetParameter || par.apri || args.shortcutParameter || '').trim().toLowerCase(), trova = n => D && D.w.find(x => x.n.toLowerCase() === n);
  // "Portafoglio mac": stessi dati, disegnati per la scrivania del Mac.
  const mac = !trova(chiesto) && /(^|\s)mac$/.test(chiesto), w = trova(mac ? chiesto.replace(/\s*mac$/, '') : chiesto) || (D && D.w[0]);
  // Da un comando rapido, anche sull'Apple Watch: nessuna finestra, solo un testo da leggere o da ascoltare.
  if (daComando) return Script.setShortcutOutput(D ? await testo(D, w) : BASE.niente);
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

async function testo(D, w) {
  const r = await raccogli(D, w, json, memoria, { soloPrezzi: true }), M = modello(w, D, r.Q, {}, r.fx), due = s => s.trim().replace(/\s{2,}/g, ', ');
  if (M.vuoto) return M.vuoto;
  return [M.titolo, ...(M.grande ? [M.grande, due(M.cambio)] : []), ...(M.lato ? [`${M.lato[0]}: ${M.lato[1]}, ${M.lato[2]}`] : []), ...(M.righe || []).slice(0, M.grande ? 5 : 10).map(x => `${x.n}: ${x.p}, ${x.pt}`)].join('\n');
}

// ---- Widget ----
async function costruisci(D, w, fam, mac) {
  const r = await raccogli(D, w, json, memoria), M = modello(w, D, r.Q, r.H, r.fx), c = tema(D.th), l = new ListWidget(); l.refreshAfterDate = new Date(ORA + 10 * MIN);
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
