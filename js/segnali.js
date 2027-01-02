// Avvisi: prezzo, variazione del giorno, notizie, utili, RSI e medie. Funzionano mentre l'app è aperta.
import { S, save, uid, cleanId, isX, isFx, isStock, label, h, raw, num, price, pct, day, ago, daysAgo, ymd, LANG } from './store.js';
import { api, bus, quotes, candles, spare } from './api.js';
import { $, panel, put, cell, href, nameOf, parse, resolveId, cleanNews } from './views.js';
import { msg } from './dash.js';
import { sel } from './pro.js';
import { rsi, sma } from './conti.js';

export const KIND = { prezzo: 'Prezzo', var: 'Variazione del giorno', news: 'Notizie', utili: 'Utili in arrivo', rsi: 'RSI', media: 'Incrocio con la media' };
// Cosa è già stato visto su questo dispositivo: non fa parte del profilo, così ogni dispositivo avvisa per conto suo.
const SEEN = 'sestante.visti'; let seen = {}; try { seen = JSON.parse(localStorage.getItem(SEEN)) || {}; } catch {}
const keep = () => { const K = new Set((S.signals || []).map(a => a.k)); for (const k in seen) if (!K.has(k)) delete seen[k]; try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch {} };
const L = () => S.signals || [], now = new Map(), bars = new Map(), last = new Map(); let ring = null; // finché non c'è chi mostra l'avviso non si controlla niente
const fire = (a, m) => { a.hit = Date.now(); save(); ring(m, a.k); bus.dispatchEvent(new CustomEvent('alert')); };
const D = 864e5, utc = t => new Date(t).toISOString().slice(0, 10);

// Chiusure giornaliere con il prezzo di adesso al posto dell'ultima, o in più se la giornata è nuova.
async function closes(id) { const b = bars.get(id), t = Date.now(); if (b && t - b.at < (b.C ? 6 * 36e5 : 6e5)) return b; const n = { at: t }; bars.set(id, n); try { const r = (await candles(id, '1A')).bars; n.C = r.map(x => x.close); n.day = utc(r.at(-1).time * 1000); } catch (e) { n.e = e; if (b?.C) { n.C = b.C; n.day = b.day; } } bus.dispatchEvent(new CustomEvent('alert')); return n; }
const live = id => { const b = bars.get(id), q = quotes.get(id); if (!b?.C || !q?.p || q.stale || q.demo) return null; return utc(q.t || Date.now()) > b.day ? [...b.C, q.p] : [...b.C.slice(0, -1), q.p]; };
function level(a) {
  const C = live(a.id), p = quotes.get(a.id)?.p; if (!C) return;
  if (a.t === 'rsi') { const v = rsi(C); if (v == null) return; now.set(a.k, `ora ${num(v, 0)}`); if (!a.hit && (a.op === '>' ? v >= a.v : v <= a.v)) fire(a, `${label(a.id)}: RSI ${a.op === '>' ? 'sopra' : 'sotto'} ${num(a.v, 0)}, ora ${num(v, 0)}`); return; }
  const m = sma(C, a.n); if (m == null) return void now.set(a.k, 'storico troppo breve'); now.set(a.k, `media ${price(m)}`); const s = p > m ? '>' : '<', x = seen[a.k] ??= { s }; if (x.s === s) return; x.s = s; keep(); if (!a.hit && s === a.op) fire(a, `${label(a.id)} ${s === '>' ? 'sale sopra' : 'scende sotto'} la media a ${a.n} giorni: ora ${price(p)}`);
}
// A ogni prezzo nuovo.
export function quote(id) {
  const q = quotes.get(id); if (!ring || !q || q.stale || q.demo) return;
  for (const a of L()) { if (a.id !== id) continue; if (a.t === 'rsi' || a.t === 'media') { if (!a.hit && Date.now() - (last.get(a.k) || 0) > 5000) { last.set(a.k, Date.now()); level(a); } }
    else if (a.t === 'var' && q.pct != null && (a.op === '>' ? q.pct >= a.v : q.pct <= -a.v)) { const d = utc(q.t || Date.now()); if (a.day !== d) { a.day = d; fire(a, `${label(id)} ${a.op === '>' ? 'sale' : 'scende'} del ${num(Math.abs(q.pct), 1)}% ${isX(id) ? 'in 24 ore' : 'oggi'}: ora ${price(q.p)}`); } } }
}
async function news(a) {
  const x = seen[a.k] ??= { n: Date.now() }, r = isX(a.id) ? await api.news('crypto', 5) : await api.companyNews(a.id, daysAgo(2), ymd(new Date()), 5), w = (a.w || '').toLowerCase(), coin = isX(a.id) ? [nameOf(a.id), label(a.id).split('/')[0]].filter(Boolean).map(s => new RegExp(`(^|[^a-z0-9])${s.replace(/[^\p{L}\p{N} ]/gu, '.')}($|[^a-z0-9])`, 'i')) : null;
  const N = cleanNews(r).filter(n => n.datetime * 1000 > x.n && (!coin || coin.some(c => c.test(n.headline))) && (!w || `${n.headline} ${n.summary || ''}`.toLowerCase().includes(w))).sort((p, q) => q.datetime - p.datetime);
  // Al massimo un avviso ogni mezz'ora per titolo: le altre notizie aspettano il turno dopo.
  if (!N.length || Date.now() - (x.at || 0) < 18e5 || !L().includes(a)) return; x.n = N[0].datetime * 1000; x.at = Date.now(); keep(); fire(a, `${label(a.id)}, ${N.length > 1 ? `${N.length} notizie nuove` : 'notizia nuova'}: ${N[0].headline}`);
}
async function earn(a) {
  const r = (await api.nextEarnings(a.id, ymd(new Date(Date.now() - D)), ymd(new Date(Date.now() + 100 * D)))).earningsCalendar || [], t = ymd(new Date()), e = r.filter(x => x.date >= t).sort((p, q) => p.date < q.date ? -1 : 1)[0]; now.set(a.k, e ? `prossimi utili ${day(e.date)}` : 'data non ancora nota'); if (!e) return;
  const n = Math.round((Date.parse(e.date) - Date.parse(t)) / D); if (n <= a.n && a.done !== e.date && L().includes(a)) { a.done = e.date; fire(a, `${label(a.id)} pubblica gli utili ${n === 0 ? 'oggi' : n === 1 ? 'domani' : `tra ${n} giorni`}${{ bmo: ', prima dell\'apertura', amc: ', dopo la chiusura' }[e.hour] || ''}`); }
}
// Le richieste in più partono solo se resta margine nella quota gratuita.
let busy = false, again = false;
export async function check() {
  if (busy) { again = true; return; } if (!ring || !navigator.onLine) return; busy = true; again = false;
  try { for (const a of [...L()]) { const t = Date.now(), due = { news: 6e5, utili: 6 * 36e5, rsi: 3e5, media: 3e5 }[a.t]; if (!due || t - (last.get('c' + a.k) || 0) < due || a.hit && (a.t === 'rsi' || a.t === 'media')) continue; if ((a.t === 'news' || a.t === 'utili') && (!S.keys.fh || spare() < 12)) continue; last.set('c' + a.k, t); try { if (a.t === 'news') await news(a); else if (a.t === 'utili') await earn(a); else { await closes(a.id); level(a); } } catch { last.set('c' + a.k, t - due + 12e4); } } } finally { busy = false; bus.dispatchEvent(new CustomEvent('segnali')); if (again) check(); }
}
export function start(f) { ring = f; for (const id of new Set(L().map(a => a.id))) quote(id); setTimeout(check, 4000); setInterval(check, 6e4); }

const DO = (o, v) => sel('a-op', [['>', o], ['<', v]], '>');
const FIELDS = {
  prezzo: () => h`<label class="l">Quando il prezzo${DO('sale sopra', 'scende sotto')}</label><label class="l">Prezzo<input class="in" id="a-p" inputmode="decimal" required></label>`,
  var: () => h`<label class="l">Quando in un giorno${DO('sale più di', 'scende più di')}</label><label class="l">Percentuale<input class="in" id="a-v" inputmode="decimal" value="5" required></label>`,
  news: () => h`<label class="l full">Solo se contiene la parola (facoltativo)<input class="in" id="a-w" maxlength="40" placeholder="es. dividend, lawsuit" autocapitalize="off" autocorrect="off"></label>`,
  utili: () => h`<label class="l full">Quanto prima${sel('a-n', [[0, 'Il giorno stesso'], [1, 'Un giorno prima'], [3, 'Tre giorni prima'], [7, 'Una settimana prima']], 1)}</label>`,
  rsi: () => h`<label class="l">Quando l'RSI${DO('sale sopra', 'scende sotto')}</label><label class="l">Livello<input class="in" id="a-v" inputmode="numeric" value="70" required></label>`,
  media: () => h`<label class="l">Quando il prezzo${DO('sale sopra', 'scende sotto')}</label><label class="l">Media${sel('a-n', [[50, '50 giorni'], [200, '200 giorni'], [20, '20 giorni']], 50)}</label>`,
};
const HINT = { prezzo: 'Scatta una volta sola, poi puoi riattivarlo.', var: 'Scatta al massimo una volta al giorno e resta attivo. Per le crypto conta le ultime 24 ore.', news: 'Controlla ogni 10 minuti e avvisa al massimo ogni mezz\'ora per titolo. Le notizie sono in inglese, quindi anche la parola va scritta in inglese.', utili: 'Resta attivo anche per i trimestri successivi.', rsi: 'L\'RSI misura la forza del movimento su 14 giorni, da 0 a 100: sopra 70 il titolo è salito molto in fretta, sotto 30 è sceso molto in fretta.', media: 'Scatta quando il prezzo passa da una parte all\'altra della media dei giorni scelti.' };
const says = a => ({ prezzo: () => `Prezzo ${a.op === '>' ? 'sopra' : 'sotto'} ${price(a.price)}`, var: () => `${a.op === '>' ? 'Sale' : 'Scende'} più del ${num(a.v, a.v % 1 ? 1 : 0)}% in un giorno`, news: () => a.w ? h`Notizie con "<span translate="no">${a.w}</span>"` : 'Notizie nuove', utili: () => a.n ? a.n === 1 ? 'Utili, un giorno prima' : `Utili, ${a.n} giorni prima` : 'Utili, il giorno stesso', rsi: () => `RSI ${a.op === '>' ? 'sopra' : 'sotto'} ${num(a.v, 0)}`, media: () => `${a.op === '>' ? 'Sale sopra' : 'Scende sotto'} la media a ${a.n} giorni` })[a.t || 'prezzo']();
export async function avvisi(ctx, [pre, k0]) {
  ctx.title('Avvisi'); S.signals ??= []; pre = pre ? cleanId(pre) : ''; let k = KIND[k0] ? k0 : 'prezzo';
  ctx.el.innerHTML = h`<div class="grid">${panel('Nuovo avviso', h`<form class="f" id="af"><label class="l">Titolo<input class="in" id="a-id" value="${pre ? (isStock(pre) ? pre : label(pre)) : ''}" placeholder="es. TSLA o BTC" autocapitalize="characters" autocorrect="off" spellcheck="false" required></label><label class="l">Tipo di avviso${sel('a-k', Object.entries(KIND), k)}</label><div class="f full sub" id="a-x"></div><button class="btn main full">Crea avviso</button></form><p class="note" id="a-h"></p>`)}
    ${panel('I tuoi avvisi', raw('<div id="al"></div>'), raw('<span id="a-c"></span>'))}</div><section class="after"><p class="note">Gli avvisi scattano mentre Blackglass è aperta. iOS ferma le web app chiuse, quindi per ordini importanti usa anche gli avvisi del tuo broker.</p>${'Notification' in window && Notification.permission === 'default' ? raw('<div class="pad" style="padding-top:0"><button class="btn" id="np">Mostra anche le notifiche di sistema</button></div>') : ''}</section>`;
  const form = () => { $('#a-x').innerHTML = FIELDS[k](); $('#a-h').textContent = HINT[k]; if (k === 'prezzo') { const i = $('#a-id').value.trim() && resolveId($('#a-id').value), p = i && quotes.get(i)?.p; if (p) $('#a-p').value = LANG === 'en' ? price(p).replace(/,/g, '') : price(p).replace(/[.\s]/g, ''); } if (k === 'rsi') $('#a-op').onchange = e => { if (/^(70|30)$/.test($('#a-v').value)) $('#a-v').value = e.target.value === '>' ? '70' : '30'; }; };
  const draw = () => {
    const A = [...S.alerts.map(a => ({ ...a, old: 1 })), ...L()]; $('#a-c').textContent = A.length ? String(A.length) : '';
    put($('#al'), A.length ? h`<table class="lines"><tbody>${A.map(a => { const one = !a.t || a.t === 'rsi' || a.t === 'media', s = now.get(a.k); return h`<tr><td><a href="${href(a.id)}"><b>${label(a.id)}</b><small>${says(a)}</small>${s ? h`<small>${s}</small>` : ''}</a></td><td class="r">${a.t === 'var' ? cell(a.id, 'pct') : a.t === 'news' || a.t === 'utili' ? '' : cell(a.id, 'p')}<small>${a.hit ? one ? 'scattato ' + ago(a.hit) : 'ultimo ' + ago(a.hit) : 'attivo'}</small></td><td class="r">${a.hit && one ? h`<button class="btn" data-re="${a.k}">Riattiva</button> ` : ''}<button class="btn x" data-rm="${a.k}" aria-label="Togli avviso ${label(a.id)}">Togli</button></td></tr>`; })}</tbody></table>${L().some(a => a.t === 'news' || a.t === 'utili') && !S.keys.fh ? msg('Notizie e utili hanno bisogno della chiave gratuita Finnhub.') : ''}${L().some(a => (a.t === 'rsi' || a.t === 'media') && isStock(a.id)) && !S.keys.td ? msg('RSI e medie delle azioni hanno bisogno della chiave gratuita Twelve Data.') : ''}` : h`<p class="err">Nessun avviso attivo.</p>`);
  };
  const want = () => ctx.want([...new Set([...S.alerts, ...L()].map(a => a.id).concat(pre && !isFx(pre) ? [pre] : []))]); form(); draw(); want(); ctx.on('alert', draw); ctx.on('segnali', draw); check();
  $('#a-k').onchange = e => { k = e.target.value; form(); }; $('#a-id').onchange = () => { const i = resolveId($('#a-id').value); if (i && !isFx(i)) { pre = i; want(); if (k === 'prezzo') form(); } };
  if (k === 'prezzo' && pre && !quotes.get(pre)?.p) { const w = e => { if (e.detail === pre && k === 'prezzo' && !$('#a-p').value) form(); }; ctx.on('quote', w); }
  $('#af').onsubmit = e => {
    e.preventDefault(); const id = resolveId($('#a-id').value), v = i => parse($('#' + i)?.value), op = $('#a-op')?.value; if (!id) return ctx.toast('Controlla titolo e prezzo.'); if (isFx(id)) return ctx.toast('Gli avvisi non coprono i cambi: la BCE li aggiorna una volta al giorno.'); if (k === 'utili' && !isStock(id)) return ctx.toast('Gli utili esistono solo per le azioni.');
    if (k === 'prezzo') { const p = v('a-p'); if (!(p > 0)) return ctx.toast('Controlla titolo e prezzo.'); S.alerts.unshift({ k: uid(), id, op, price: p, hit: 0 }); }
    else { const a = { k: uid(), id, t: k, hit: 0 }; if (k === 'var' || k === 'rsi') { a.op = op; a.v = Math.abs(v('a-v')); if (!(a.v > 0) || k === 'rsi' && a.v >= 100) return ctx.toast(k === 'rsi' ? 'Il livello va da 1 a 99.' : 'Scrivi una percentuale maggiore di zero.'); } if (k === 'media') { a.op = op; a.n = +$('#a-n').value; } if (k === 'utili') a.n = +$('#a-n').value; if (k === 'news') { a.w = $('#a-w').value.trim(); seen[a.k] = { n: Date.now() }; } S.signals.unshift(a); keep(); }
    save(); want(); draw(); ctx.toast('Avviso creato'); if (k !== 'prezzo') { quote(id); check(); }
  };
  ctx.click(async t => {
    if (t.id === 'np') { const r = await Notification.requestPermission(); ctx.toast(r === 'granted' ? 'Notifiche attive' : 'Notifiche non consentite'); t.remove(); }
    if (t.dataset.rm) { S.alerts = S.alerts.filter(a => a.k !== t.dataset.rm); S.signals = L().filter(a => a.k !== t.dataset.rm); keep(); save(); draw(); }
    if (t.dataset.re) { const a = [...S.alerts, ...L()].find(a => a.k === t.dataset.re); a.hit = 0; delete seen[a.k]; save(); draw(); last.delete('c' + a.k); check(); }
  });
}
