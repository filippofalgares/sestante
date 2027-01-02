// Widget: si creano qui, si vedono dal vivo nell'app, in una finestrella sul computer e, con Scriptable, sull'iPhone.
// Conti e disegno stanno in disegno.js, uguali ovunque: l'anteprima è ciò che appare sulla schermata Home.
import { S, MINI, save, h, raw, LOC, isX, isStock, cleanId, ccyOf } from './store.js';
import { candles, quotes, OLD } from './api.js';
import { t as tr } from './i18n.js';
import { $, $$, panel, pool, loadFx, nameOf, resolveId, href } from './views.js';
import { msg } from './dash.js';
import { cambi, costo } from './cambio.js';
import { CODICE, TAGLIE, tema, formati, servono, modello, disegna, pennello, sigla } from './disegno.js';

const TIPI = { portafoglio: 'Portafoglio', dashboard: 'Dashboard', titolo: 'Un titolo', lista: 'Una lista' }, MISURE = { p: 'Piccolo', m: 'Medio', g: 'Grande' }, PERIODI = { '1G': '1 giorno', '1M': '1 mese', '3M': '3 mesi', '6M': '6 mesi', '1A': '1 anno' };
const BASE = ['SPY', 'QQQ', 'GLD', 'X:BTCUSDT', 'X:ETHUSDT', 'EWI', 'TLT', 'X:SOLUSDT'];
const TESTI = { guadagno: 'Guadagno totale', senzaCambio: 'Guadagno senza cambio', senzaPosizioni: 'Nessuna posizione. Aggiungila in Blackglass, nel Portafoglio.', senzaTitoli: 'Nessun titolo da mostrare.', min: 'Min', max: 'Max', senza: 'senza prezzo' };
const TESTI_IOS = { ricevuti: 'Dati ricevuti. Ora aggiungi il widget di Scriptable alla schermata Home e scegli lo script Blackglass.', vecchio: 'Dati ricevuti, ma questo codice è vecchio. In Blackglass tocca di nuovo "Copia il codice" e incollalo qui al posto di quello che c\'è.', rotti: 'I dati non sono arrivati interi. Torna in Blackglass e tocca di nuovo "Invia i dati".', niente: 'Mancano i dati. Apri Blackglass, vai in Widget e tocca "Copia i dati". Poi torna qui e avvia di nuovo lo script.', errore: 'Qualcosa non va:', appunti: 'Leggi i dati copiati', anteprima: 'Anteprima', fine: 'Fine', elimina: 'Elimina i dati da questo dispositivo' };
const nome = i => i.startsWith('FX:') ? sigla(i) : tr(nameOf(i) || sigla(i));
const traduci = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, tr(v)]));

// ---- Elenco salvato ----
const pulisci = w => w && Object.hasOwn(TIPI, w.t) && w.k ? { k: String(w.k).replace(/[^a-z0-9]/g, '').slice(0, 12), t: w.t, n: String(w.n || tr(TIPI[w.t])).slice(0, 24), s: MISURE[w.s] ? w.s : 'm', tf: PERIODI[w.tf] && (w.tf !== '1G' || w.t === 'titolo') ? w.tf : '1M', ...(w.t === 'dashboard' ? { ids: (Array.isArray(w.ids) ? w.ids : []).filter(i => cleanId(i) === i && i).slice(0, 8) } : w.t === 'titolo' ? { id: cleanId(w.id) } : w.t === 'lista' ? { l: String(w.l ?? '') } : {}) } : null;
const elenco = () => (Array.isArray(S.widgets) ? S.widgets : [{ k: 'port', t: 'portafoglio', n: tr('Portafoglio'), s: 'g' }, { k: 'dash', t: 'dashboard', n: 'Dashboard', s: 'g', ids: BASE }]).map(pulisci).filter(Boolean);
const lista = w => S.lists.find(l => l.name === w.l) || S.lists[0];
const pieno = w => w.t === 'lista' ? { ...w, ids: lista(w)?.ids || [] } : w;
let F = null; const acquisti = poi => cambi().then(r => { F = r; poi(); });
const dati = () => ({ loc: LOC, ccy: S.ccy, pos: S.positions.map(p => { const r = costo(p, F, () => NaN), x = ccyOf(p.id) !== S.ccy && F && r.ok ? r.c / (p.cost * p.qty) || 1 : 0; return [p.id, p.qty, p.cost, ...(x ? [+x.toPrecision(7)] : [])]; }), tx: traduci(TESTI), nomi: Object.fromEntries([...new Set(elenco().flatMap(w => servono(pieno(w), { pos: S.positions.map(p => [p.id]) })))].map(i => [i, nome(i)])) });

// ---- Dati dal vivo dentro l'app ----
const H = {}; let fx = null;
const chiave = (id, tf) => (tf === '1G' ? 'g ' : 'a ') + id;
async function storici(ctx, W, poi) {
  const D = dati(), J = new Map(); for (const w of W) { let ids = servono(pieno(w), D); if (w.t === 'portafoglio') ids = ids.sort((a, b) => (quotes.get(b)?.p || 0) * S.positions.filter(p => p.id === b).reduce((s, p) => s + p.qty, 0) - (quotes.get(a)?.p || 0) * S.positions.filter(p => p.id === a).reduce((s, p) => s + p.qty, 0)).slice(0, 12); ids.forEach(id => J.set(chiave(id, w.tf), [id, w.tf === '1G' ? '1G' : '1A'])); }
  await pool([...J].filter(([k]) => !H[k]), ctx.alive, async ([k, [id, tf]]) => { try { const c = await candles(id, tf, ctx.alive, OLD); if (c?.bars?.length > 1) { H[k] = c.bars.map(b => [b.time * 1000, b.close]); poi(); } } catch {} });
}
function dipingi(cv, w, tg, largo) {
  const p = pieno(w), D = dati(), ids = servono(p, D), Q = {}, C = {}; let at = 0; ids.forEach(i => { const q = quotes.get(i); if (q?.p != null) { Q[i] = q; at = Math.max(at, q.at || q.t || 0); } if (H[chiave(i, w.tf)]) C[i] = H[chiave(i, w.tf)]; });
  if (w.t === 'dashboard' || w.t === 'titolo') ids.forEach(i => { D.nomi[i] ??= nome(i); });
  const M = modello(p, D, Q, C, fx), [W, A] = TAGLIE[tg], r = Math.min(3, devicePixelRatio || 1) * (largo || W) / W, g = cv.getContext('2d');
  if (cv.width !== Math.round(W * r)) { cv.width = Math.round(W * r); cv.height = Math.round(A * r); } g.setTransform(r, 0, 0, r, 0, 0); const c = tema(S.theme); g.fillStyle = c.bg; g.fillRect(0, 0, W, A);
  disegna(pennello(g), tg, M, c, at ? formati(LOC).ora(at) : '');
  cv.setAttribute('aria-label', M.vuoto || [M.titolo, M.grande, M.cambio?.replace(/\s+/g, ' '), ...(M.grande ? [] : (M.righe || []).map(x => `${x.n} ${x.pt}`))].filter(Boolean).join(', '));
}
const tela = (w, tg = w.s, x = '') => h`<div class="wc" style="width:${TAGLIE[tg][0]}px" translate="no"><canvas data-w="${w.k}" data-s="${tg}" role="img" ${raw(x)}></canvas></div>`;

// ---- Scrivania del Mac: quali widget, di che misura e dove. Vale solo lì: iPhone e finestrelle non cambiano. ----
const ANGOLI = { 'top left': 'In alto a sinistra', 'top right': 'In alto a destra', 'bottom left': 'In basso a sinistra', 'bottom right': 'In basso a destra' }, INGRANDISCI = { 75: 'Ridotto', 100: 'Normale', 125: 'Ingrandito', 150: 'Molto ingrandito' };
const scriv = () => { const s = S.scrivania || {}; return { dove: ANGOLI[s.dove] ? s.dove : 'top left', z: INGRANDISCI[s.z] ? +s.z : 100, no: Array.isArray(s.no) ? s.no : [], s: s.s && typeof s.s === 'object' ? s.s : {} }; };
const misura = (w, s) => MISURE[s.s[w.k]] ? s.s[w.k] : w.s;
const sulMac = () => { const s = scriv(); return elenco().filter(w => !s.no.includes(w.k)).map(w => ({ ...w, s: misura(w, s) })); };

// ---- Apple Watch: quali widget mostra la pagina orologio.html ----
const sulPolso = () => { const no = Array.isArray(S.orologio) ? S.orologio : []; return elenco().filter(w => !no.includes(w.k)); };

// ---- Verso Scriptable ----
const pezzi = async (...f) => (await Promise.all(f.map(n => fetch(`js/${n}.js`).then(r => { if (!r.ok) throw Error(n); return r.text(); })))).map(t => t.replace(/^import .*\n|^export /gm, ''));
const codice = async () => { const [a, b, c] = await pezzi('disegno', 'raccolta', 'scriptable'); return `// Variables used by Scriptable.\n// These must be at the very top of the file. Do not edit.\n// icon-color: gray; icon-glyph: chart-line;\n${a}\n${b}\nconst BASE = ${JSON.stringify(traduci(TESTI_IOS))};\n${c}`; };
// Indirizzi per Plash e per l'Apple Watch. I dati stanno dopo il #, parte che il browser non manda a nessun sito: restano sul dispositivo.
const b64 = L => btoa(invio(L)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), indirizzoPolso = () => new URL('orologio.html', location.href).href + '#' + b64(sulPolso());
const indirizzo = () => { const s = scriv(); return new URL('scrivania.html', location.href).href + '#' + s.dove.replace(' ', '-') + '-' + s.z + '.' + b64(sulMac()); };
const invio = (L = elenco()) => { const D = dati(), W = L.map(({ k, l, ...w }) => pieno({ ...w, l })).map(({ l, ...w }) => w), usati = new Set(W.flatMap(w => servono(w, D))); return JSON.stringify({ v: CODICE, th: S.theme, ...D, nomi: Object.fromEntries(Object.entries(D.nomi).filter(([i, n]) => usati.has(i) && n !== sigla(i))), k: { fh: S.keys.fh, td: S.keys.td }, w: W }).replace(/[^\x20-\x7e]|[&%+#?]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); };

const NEGOZIO = 'https://apps.apple.com/app/scriptable/id1405459188', iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(navigator.userAgent), MAC = /Macintosh/.test(navigator.userAgent) && !iOS, PLASH = 'https://sindresorhus.com/plash', PLASH_V = 'https://sindresorhus.com/apps/older-versions';
const opz = (o, v) => Object.entries(o).map(([k, n]) => h`<option value="${k}" ${k === v ? raw('selected') : ''}>${n}</option>`);
const scritto = i => isX(i) ? (resolveId(sigla(i)) === i ? sigla(i) : i.slice(2)) : isStock(i) ? i : i.slice(3);

export async function widget(ctx, [pre]) {
  ctx.title('Widget'); pre = pre ? resolveId(pre) : '';
  const nuova = t => ({ k: '', t, n: '', s: 'm', tf: '1M', ids: BASE, id: pre || S.recent[0] || 'X:BTCUSDT', l: S.lists[S.list]?.name }); let B = nuova(pre ? 'titolo' : 'dashboard'), testo = null;
  const iphone = !iOS ? panel('Sulla schermata Home di iPhone e iPad', h`${msg('Questi widget si preparano dall\'iPhone o dall\'iPad, non da qui. Apri Blackglass su quel dispositivo, vai in Funzioni, poi Widget, e segui i passaggi che trovi lì.')}${msg('Se hai collegato i dispositivi nel Profilo ci trovi gli stessi widget.')}`) : panel('Sulla schermata Home di iPhone e iPad', h`${msg('Apple non permette alle web app di aggiungere widget da sole. Serve Scriptable, un\'app gratuita: riceve i tuoi widget e li disegna. Si prepara una volta sola.')}
    <ol class="steps"><li>Installa Scriptable dall'App Store.<br><a class="btn" href="${NEGOZIO}" target="_blank" rel="noopener">Apri l'App Store</a></li><li>Copia il codice. Non contiene chiavi né dati tuoi.<br><button class="btn" id="w-cod">Copia il codice</button></li><li>Apri Scriptable, tocca + in alto a destra e incolla. Tocca il titolo in alto, scrivi <b translate="no">Blackglass</b> e conferma.</li><li>Torna qui e invia i dati: posizioni, titoli e chiavi passano a Scriptable e restano nel portachiavi di questo dispositivo.<br><a class="btn main" id="w-inv" href="#widget">Invia i dati</a><br>Scriptable non si apre, o dice che lo script non c'è? Tocca "Copia i dati", poi apri Scriptable e avvia lo script con il triangolo. Se chiede di incollare, consenti.<br><button class="btn" id="w-dat">Copia i dati</button></li><li>Nella schermata Home tieni premuto, scegli Modifica, Aggiungi widget, Scriptable e la misura.</li><li>Tieni premuto il widget appena messo e scegli Modifica widget. In Script scegli Blackglass, in Parameter scrivi il nome del widget: <span id="w-nomi" translate="no"></span></li></ol>
    ${msg('Quando cambi posizioni, widget o tema tocca di nuovo "Invia i dati". È iOS a decidere quando aggiornare i widget, di solito ogni 15 minuti o più: per i prezzi al secondo apri l\'app.')}${msg('Funziona anche sulla schermata di blocco. Toccando il widget si apre la versione grande in Scriptable, perché iOS non sa aprire una web app da lì.')}`);
  const android = !ANDROID ? '' : panel('Sulla schermata Home di Android', h`${msg('Android non permette alle app installate dal browser di mettere widget nella Home. Qui i tuoi widget restano sempre pronti.')}${msg('Scorciatoia: tieni premuta l\'icona di Blackglass nella Home per aprire subito Mercati, Portafoglio, Dashboard o Notizie.')}`);
  const mac = panel(iOS ? 'Sul Mac' : 'Sul computer', h`${ANDROID ? msg('Finestrella: apri Blackglass sul computer e premi "Apri in una finestra" sotto un widget. Si aggiorna dal vivo e la puoi tenere accanto alle altre finestre.') : iOS ? msg('Finestrella: apri Blackglass sul Mac e premi "Apri in una finestra" sotto un widget. Si aggiorna dal vivo e la puoi tenere accanto alle altre finestre.') : raw('<ol class="steps"><li>Compila "Crea un widget" e premi "Crea il widget": compare in alto in questa pagina.</li><li>Sotto il widget premi "Apri in una finestra". Si aggiorna dal vivo e la puoi tenere accanto alle altre finestre.</li><li>Se è vuoto, in questa app mancano le posizioni o le chiavi: quelle degli altri dispositivi non passano da sole.<br><a class="btn" href="#profilo">Collega i dispositivi nel Profilo</a></li></ol>')}${iOS ? msg('Fisso sulla scrivania: apri questa pagina dal Mac e segui i passi per Plash.') : ''}`);
  const fisso = !MAC ? '' : panel('Fisso sulla scrivania del Mac', h`${msg('Plash è un\'app gratuita che mostra una pagina sulla scrivania, dietro le finestre. I widget girano sul Mac, senza iPhone.')}
    <ol class="steps"><li>Installa Plash e aprilo.<br><a class="btn" href="${PLASH}" target="_blank" rel="noopener">Vai al sito di Plash</a><br>Se il Mac dice che serve un macOS più recente, scarica la versione adatta al tuo.<br><a class="btn" href="${PLASH_V}" target="_blank" rel="noopener">Versioni per Mac meno recenti</a></li><li>Scegli quali widget mostrare e di che misura.<div id="w-sel" class="w-scelte"></div></li><li>Scegli la posizione e quanto ingrandirli, poi aggiungili.<br><select class="in" id="w-dove" aria-label="Angolo dello schermo" style="margin-top:6px">${opz(ANGOLI, scriv().dove)}</select><select class="in" id="w-zoom" aria-label="Ingrandimento" style="margin-top:6px">${opz(INGRANDISCI, String(scriv().z))}</select><button class="btn main" id="w-mac">Aggiungi a Plash</button></li><li>Se non succede niente, premi il pulsante qui sotto. Poi fai clic sull'icona di Plash nella barra dei menu in alto, scegli <b translate="no">Add Website…</b> e incolla il link.<br><button class="btn" id="w-link">Copia il link</button></li></ol>
    ${msg('Quando cambi qualcosa premi di nuovo "Aggiungi a Plash" e togli da Plash il sito vecchio.')}${msg('Il link contiene le tue chiavi e posizioni: non mandarlo a nessuno.')}`);
  ctx.el.innerHTML = h`<div id="w-el"></div><div class="grid">${panel('Crea un widget', raw('<div id="w-f"></div>'))}${iOS ? [iphone, mac] : ANDROID ? [android, mac] : [fisso, mac, iphone]}</div>`;
  const tutti = () => [...elenco(), { ...B, k: 'bozza' }];
  const disegnaTutti = () => { if (!ctx.alive()) return; const m = new Map(tutti().map(w => [w.k, w])); $$('canvas[data-w]', ctx.el).forEach(c => { const w = m.get(c.dataset.w); if (w) dipingi(c, w, c.dataset.s); }); };
  const carica = () => { const D = dati(); ctx.want([...new Set(tutti().flatMap(w => servono(pieno(w), D)))].filter(Boolean)); disegnaTutti(); storici(ctx, tutti(), poke); };
  const mostra = () => {
    const L = elenco(), finestra = !iOS && innerWidth > 700, sopra = finestra && 'documentPictureInPicture' in window;
    $('#w-el').innerHTML = L.length ? h`<div class="wg">${L.map(w => h`<section><h2><span translate="no">${w.n}</span><small>${w.n === tr(TIPI[w.t]) ? '' : TIPI[w.t]}</small></h2>${tela(w, w.s, 'data-apri style="cursor:pointer"')}<div class="acts">${finestra ? h`<button class="btn main" data-fin="${w.k}">Apri in una finestra</button>` : ''}${sopra ? h`<button class="btn" data-pip="${w.k}">Sempre in primo piano</button>` : ''}<button class="btn" data-mod="${w.k}">Modifica</button><button class="btn x" data-via="${w.k}">Togli</button></div></section>`)}</div>` : String(h`<section>${msg('Nessun widget. Creane uno qui sotto.')}</section>`);
    if (MAC) { const s = scriv(); $('#w-sel').innerHTML = L.length ? L.map(w => h`<div><label><input type="checkbox" data-si="${w.k}" ${s.no.includes(w.k) ? '' : raw('checked')}><span translate="no">${w.n}</span></label><select class="in" data-mis="${w.k}" aria-label="${tr('Misura')}: ${w.n}">${opz(MISURE, misura(w, s))}</select></div>`).join('') : String(msg('Nessun widget. Creane uno qui sotto.')); }
    if (iOS) $('#w-nomi').textContent = L.map(w => w.n).join(', ') || '–';
  };
  const modulo = () => {
    const t = B.t; $('#w-f').innerHTML = h`<form class="f" id="w-form"><label class="l">Cosa mostra<select class="in" id="w-t">${opz(TIPI, t)}</select></label><label class="l">Misura<select class="in" id="w-s">${opz(MISURE, B.s)}</select></label>
      ${t === 'dashboard' ? h`<label class="l full">Titoli, separati da virgola (massimo 8)<input class="in" id="w-ids" value="${B.ids.map(scritto).join(', ')}" autocapitalize="characters" autocorrect="off" spellcheck="false"></label>` : t === 'titolo' ? h`<label class="l full">Titolo<input class="in" id="w-id" value="${scritto(B.id)}" placeholder="es. AAPL o BTC" autocapitalize="characters" autocorrect="off" spellcheck="false"></label>` : t === 'lista' ? h`<label class="l full">Lista<select class="in" id="w-l">${S.lists.map(l => h`<option ${l.name === lista(B)?.name ? raw('selected') : ''}>${l.name}</option>`)}</select></label>` : ''}
      <label class="l">Periodo del grafico<select class="in" id="w-tf">${opz(Object.fromEntries(Object.entries(PERIODI).filter(([k]) => k !== '1G' || t === 'titolo')), B.tf)}</select></label><label class="l">Nome<input class="in" id="w-n" value="${B.n}" placeholder="${B.t === 'titolo' ? scritto(B.id) : B.t === 'lista' ? lista(B)?.name : tr(TIPI[B.t])}" maxlength="24" autocorrect="off"></label>
      <button class="btn main full">${B.k ? 'Salva le modifiche' : 'Crea il widget'}</button>${B.k ? raw('<button type="button" class="btn full" id="w-ann">Annulla</button>') : ''}</form><p class="note">Anteprima</p><div id="w-ant">${tela({ ...B, k: 'bozza' }, B.s)}</div>`;
  };
  const leggi = () => { const v = i => $('#' + i)?.value; B = { ...B, s: v('w-s'), tf: v('w-tf'), n: v('w-n').trim() }; if (v('w-ids') != null) B.ids = [...new Set(v('w-ids').split(/[,;\s]+/).filter(Boolean).map(resolveId).filter(Boolean))].slice(0, 8); if (v('w-id') != null) B.id = resolveId(v('w-id')); if (v('w-l') != null) B.l = v('w-l'); };
  const poke = ctx.live(disegnaTutti, 1000);
  acquisti(() => poke()); mostra(); modulo(); carica(); loadFx(OLD).then(r => { fx = r.now; poke(); }, () => {}); codice().then(c => { testo = c; }, () => {}); // pronto prima del tocco: Safari copia solo durante il gesto
  ctx.every(30 * 6e4, () => { for (const k in H) delete H[k]; storici(ctx, tutti(), poke); });
  $('#w-f').onchange = e => { const t = e.target.id === 'w-t'; if (t) { const k = B.k, n = $('#w-n').value.trim(); B = { ...nuova(e.target.value), k, n, s: $('#w-s').value }; modulo(); } else { leggi(); $('#w-ant').innerHTML = tela({ ...B, k: 'bozza' }, B.s); } carica(); };
  $('#w-f').onsubmit = e => {
    e.preventDefault(); leggi(); if (B.t === 'dashboard' && !B.ids.length || B.t === 'titolo' && !B.id) return ctx.toast('Scrivi almeno un titolo.');
    const L = elenco(), base = (B.n || (B.t === 'titolo' ? scritto(B.id) : B.t === 'lista' ? lista(B)?.name : tr(TIPI[B.t]))).slice(0, 20); let n = base, i = 2; while (L.some(w => w.k !== B.k && w.n.toLowerCase() === n.toLowerCase())) n = `${base} ${i++}`;
    const w = pulisci({ ...B, n, k: B.k || 'w' + Date.now().toString(36) }), p = L.findIndex(x => x.k === B.k); p >= 0 ? L[p] = w : L.push(w); S.widgets = L; save(); ctx.toast(p >= 0 ? 'Widget modificato.' : 'Widget creato.'); B = nuova('dashboard'); mostra(); modulo(); carica(); ctx.el.scrollTop = 0;
  };
  if (MAC) $('#w-sel').closest('section').addEventListener('change', () => {
    const L = elenco(), s = {}; $$('[data-mis]', $('#w-sel')).forEach(x => { if (L.find(w => w.k === x.dataset.mis)?.s !== x.value) s[x.dataset.mis] = x.value; });
    S.scrivania = { dove: $('#w-dove').value, z: +$('#w-zoom').value, no: $$('[data-si]', $('#w-sel')).filter(x => !x.checked).map(x => x.dataset.si), s }; save();
  });
  $('#w-inv')?.addEventListener('click', e => { e.currentTarget.href = 'scriptable:///run/Blackglass?dati=' + encodeURIComponent(invio()); });
  ctx.click(async t => {
    const b = t.closest('button,canvas'); if (!b) return; const di = k => elenco().find(w => w.k === k);
    if (b.id === 'w-cod') { try { testo ??= await codice(); await navigator.clipboard.writeText(testo); ctx.toast('Codice copiato. Ora incollalo in Scriptable.'); } catch { ctx.toast('Non riesco a copiare. Riprova.'); } return; }
    if (b.id === 'w-dat') { try { await navigator.clipboard.writeText(invio()); ctx.toast('Dati copiati. Ora apri Scriptable e avvia lo script.'); } catch { ctx.toast('Non riesco a copiare. Riprova.'); } return; }
    if (b.id === 'w-mac' || b.id === 'w-link') {
      if (!sulMac().length) return ctx.toast(elenco().length ? 'Scegli almeno un widget.' : 'Nessun widget. Creane uno qui sotto.');
      const u = indirizzo(); if (b.id === 'w-mac') return void (location.href = `plash:add?url=${encodeURIComponent(u)}&title=Blackglass`);
      try { await navigator.clipboard.writeText(u); ctx.toast('Link copiato. Ora incollalo in Plash.'); } catch { ctx.toast('Non riesco a copiare il link. Riprova.'); } return;
    }
    if (b.id === 'w-ann') { B = nuova('dashboard'); modulo(); return carica(); }
    if ('apri' in b.dataset) { const w = di(b.dataset.w); return ctx.go(w.t === 'titolo' ? href(w.id) : w.t === 'lista' ? '#lista' : '#' + w.t); }
    if (b.dataset.fin) { const w = di(b.dataset.fin), [W, A] = TAGLIE[w.s]; if (!open(location.pathname + '#mini/' + w.k, 'bg-' + w.k, `popup,width=${W + 20},height=${A + 20}`)) ctx.toast('Il browser ha bloccato la finestra. Consenti le finestre a comparsa e riprova.'); return; }
    if (b.dataset.pip) { const w = di(b.dataset.pip), [W, A] = TAGLIE[w.s]; try { const p = await documentPictureInPicture.requestWindow({ width: W, height: A }), f = p.document.createElement('iframe'); f.title = w.n; f.src = location.href.split('#')[0] + '#mini/' + w.k; f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; p.document.body.append(f); } catch { ctx.toast('Non riesco ad aprire la finestra. Riprova.'); } return; }
    if (b.dataset.mod) { B = { ...nuova('dashboard'), ...di(b.dataset.mod) }; modulo(); carica(); return $('#w-form').scrollIntoView({ block: 'center' }); }
    if (b.dataset.via) { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Conferma'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.textContent = 'Togli'; } }, 4000); return; } S.widgets = elenco().filter(w => w.k !== b.dataset.via); save(); if (B.k === b.dataset.via) { B = nuova('dashboard'); modulo(); } mostra(); carica(); }
  });
}

// Apple Watch. Apple non permette di installare web app sull'orologio: un comando rapido apre la pagina fatta per il polso, oppure legge il testo preparato da Scriptable.
export async function orologio(ctx) {
  ctx.title('Apple Watch'); const no = () => Array.isArray(S.orologio) ? S.orologio : [], L = elenco(); let testo = null;
  ctx.el.innerHTML = h`<div class="grid">${panel('Sull\'Apple Watch', h`<div class="polso"><iframe id="o-ant" title="${tr('Anteprima')}" tabindex="-1"></iframe></div>${msg('Portafoglio, titoli e grafici sul polso. Si aggiornano da soli finché la pagina resta aperta.')}<p class="note" style="padding-bottom:0">Cosa mostrare</p><div id="o-sel" class="w-scelte" style="padding:0 12px 8px">${L.map(w => h`<div><label><input type="checkbox" data-o="${w.k}" ${no().includes(w.k) ? '' : raw('checked')}><span translate="no">${w.n}</span></label></div>`)}</div><div class="acts" style="margin:0 12px 12px"><a class="btn" href="#widget">Crea o modifica i widget</a></div>`)}
    ${panel('Come si prepara', h`${iOS ? '' : msg('Fallo dall\'iPhone abbinato all\'orologio: apri Blackglass lì e torna in questa pagina.')}<ol class="steps"><li>Copia il link.<br><button class="btn main" id="o-link">Copia il link</button></li><li>Apri l'app <b>Comandi Rapidi</b> sull'iPhone e tocca + in alto a destra.</li><li>Cerca "pagina web" e scegli l'azione <b>Mostra pagina web</b>. Non usare "Apri URL": sull'orologio spesso non funziona.</li><li>Tocca il campo <b>URL</b> e incolla il link.</li><li>Tocca il nome in alto, scegli Rinomina e scrivi <b translate="no">Blackglass</b>.</li><li>Apri i dettagli del comando, con la <b>i</b>, e attiva <b>Mostra su Apple Watch</b>.</li><li>Sull'orologio apri l'app <b>Comandi Rapidi</b> e tocca Blackglass.</li></ol>
    ${msg('Per averlo nel quadrante: tieni premuto il quadrante, tocca Modifica, scorri fino alle complicazioni, scegli Comandi Rapidi e poi Blackglass.')}${msg('La pagina non si apre? Incolla il link in un messaggio a te stesso, poi toccalo nell\'app Messaggi dell\'orologio.')}${msg('Quando cambi posizioni, widget o chiavi copia di nuovo il link e incollalo nel comando al posto di quello vecchio.')}${msg('Il link contiene le tue chiavi e posizioni: non mandarlo a nessun altro.')}`)}
    ${panel('A voce, con Siri', h`${msg('Dici "Ehi Siri, Borsa" e l\'orologio mostra o legge i tuoi numeri. Serve Scriptable sull\'iPhone, che deve essere acceso e vicino.')}<ol class="steps"><li>Se non hai ancora Scriptable, preparalo dalla pagina <a href="#widget">Widget</a>. Se ce l'hai già, copia il codice nuovo e incollalo nello script Blackglass al posto di quello che c'è.<br><button class="btn" id="o-cod">Copia il codice</button></li><li>In Comandi Rapidi crea un comando con l'azione <b translate="no">Run Script</b> di Scriptable e scegli lo script Blackglass.</li><li>Apri le opzioni dell'azione: spegni <b translate="no">Run In App</b> e in <b translate="no">Parameter</b> scrivi il nome del widget, per esempio <b translate="no">${L[0]?.n || 'Portafoglio'}</b>.</li><li>Aggiungi sotto l'azione <b>Mostra risultato</b>.</li><li>Chiama il comando <b translate="no">Borsa</b> e attiva <b>Mostra su Apple Watch</b>.</li></ol>`)}</div>`;
  const anteprima = () => { const f = $('#o-ant'), n = document.createElement('iframe'); n.id = f.id; n.title = f.title; n.tabIndex = -1; if (sulPolso().length) n.src = indirizzoPolso(); f.replaceWith(n); }; anteprima(); // si rifà: cambiare solo il # non ricarica la pagina
  codice().then(c => { testo = c; }, () => {});
  $('#o-sel').onchange = () => { S.orologio = $$('[data-o]', $('#o-sel')).filter(x => !x.checked).map(x => x.dataset.o); save(); anteprima(); };
  ctx.click(async t => {
    const b = t.closest('button'); if (!b) return;
    if (b.id === 'o-link') { if (!sulPolso().length) return ctx.toast('Scegli almeno un widget.'); try { await navigator.clipboard.writeText(indirizzoPolso()); ctx.toast('Link copiato. Ora incollalo in Comandi Rapidi.'); } catch { ctx.toast('Non riesco a copiare il link. Riprova.'); } }
    if (b.id === 'o-cod') { try { testo ??= await codice(); await navigator.clipboard.writeText(testo); ctx.toast('Codice copiato. Ora incollalo in Scriptable.'); } catch { ctx.toast('Non riesco a copiare. Riprova.'); } }
  });
}

// Finestrella: un solo widget, a tutta finestra. Segue da sola le modifiche fatte nell'app.
export async function mini(ctx, [k]) {
  const di = () => elenco().find(w => w.k === k), w = di(); if (!w) { ctx.el.innerHTML = panel('Widget', msg('Questo widget non c\'è più. Chiudi la finestra.')); return; }
  document.title = w.n; ctx.el.innerHTML = '<div id="mn" translate="no"><canvas role="img"></canvas></div>'; const cv = $('canvas', ctx.el);
  const draw = () => { if (!ctx.alive()) return; const W = innerWidth, A = innerHeight, tg = W / A > 1.5 ? 'm' : Math.min(W, A) < 260 ? 'p' : 'g', [a, b] = TAGLIE[tg], z = Math.min(W / a, A / b); cv.style.width = a * z + 'px'; dipingi(cv, w, tg, a * z); };
  const poke = ctx.live(draw, 1000); ctx.want(servono(pieno(w), dati())); draw(); acquisti(() => poke()); loadFx(OLD).then(r => { fx = r.now; poke(); }, () => {}); storici(ctx, [w], poke);
  addEventListener('resize', draw); ctx.leave(() => removeEventListener('resize', draw)); ctx.every(30 * 6e4, () => { for (const x in H) delete H[x]; storici(ctx, [w], poke); });
  if (MINI) { const firma = o => JSON.stringify([o.widgets, o.positions, o.lists, o.ccy, o.theme, o.keys]); let f = firma(S); const st = e => { if (e.key !== 'sestante.v1' || !e.newValue) return; try { if (firma(JSON.parse(e.newValue)) !== f) location.reload(); } catch {} }; addEventListener('storage', st); ctx.leave(() => removeEventListener('storage', st)); }
}
