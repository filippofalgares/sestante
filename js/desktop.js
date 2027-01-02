// Versione per computer: menu completo a sinistra, lista e notizie sempre a destra, scorciatoie da tastiera, installazione.
// Su iPhone questo file non viene caricato; su iPad e tablet sì, in orizzontale.
import { S, save, hooks, label, isFx, h } from './store.js';
import { api, bus, refreshQuotes } from './api.js';
import { demo, conDati } from './demo.js';
import { DEV, chiedi, installed } from './installa.js';
import { GROUPS, cell, href, nameOf, paint, loadFx, cleanNews, newsRows, setTheme } from './views.js';

const $ = s => document.querySelector(s), body = document.body, KEY = 'sestante.desk';
let pref = {}; try { pref = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch {} };
const MAIN = ['mercati', 'dashboard', 'lista', 'notizie', 'mappamondo', 'portafoglio'], plain = x => { try { return decodeURIComponent(x); } catch { return x; } }, hash = () => plain(location.hash || '#mercati');
const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
export const wide = matchMedia('(min-width:1000px) and (min-height:500px)');

let app, sig = '', newsAt = 0;

function mark() {
  const now = hash(); document.querySelectorAll('#side a').forEach(a => plain(a.hash) === now ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  // La voce aperta resta in vista anche se sta in fondo al menu.
  if (wide.matches) document.querySelector('#side a[aria-current]')?.scrollIntoView({ block: 'nearest' });
  document.querySelectorAll('#wl a').forEach(a => a.classList.toggle('now', now === plain(a.hash) || now.startsWith(plain(a.hash) + '/')));
}
// La lista si ridisegna solo se cambiano i titoli; i prezzi li aggiorna già l'app.
function list() {
  const L = S.lists[S.list] || S.lists[0]; if (!L || !wide.matches) return; const s = JSON.stringify([S.list, S.lists, demo()]), ids = L.ids.filter(conDati); if (s === sig) return; sig = s;
  $('#wl').innerHTML = h`<label class="vh" for="wsel">Lista</label><select class="sel" id="wsel" translate="no">${S.lists.map((l, i) => h`<option value="${i}" ${i === S.list ? 'selected' : ''}>${l.name}</option>`)}</select>
    <div class="wrows">${ids.length ? ids.map(id => h`<a href="${href(id)}"><span translate="no"><b>${label(id)}</b><small>${nameOf(id)}</small></span><span class="r">${cell(id, 'p')}${cell(id, 'pct')}</span></a>`) : h`<p class="note">${L.ids.length ? 'I titoli di questa lista compaiono con le chiavi.' : 'Lista vuota.'}</p>`}</div>`;
  if (L.ids.some(isFx)) loadFx().then(() => L.ids.filter(isFx).forEach(i => paint(i)), () => {});
  mark();
}
async function news() {
  const box = $('#wn'); if (!wide.matches || pref.nolist || document.hidden || Date.now() - newsAt < 55000) return; newsAt = Date.now();
  if (!S.keys.fh) return void (box.hidden = true); box.hidden = false;
  try { const r = cleanNews(await api.news('general', 6)).slice(0, 12); $('#wnl').innerHTML = r.length ? newsRows(r) : h`<p class="note">Nessuna notizia recente.</p>`; } catch { if (!$('#wnl').children.length) $('#wnl').innerHTML = h`<p class="note">Notizie non disponibili ora.</p>`; }
}
const toggle = () => { pref.nolist = !pref.nolist; keep(); shape(); if (!pref.nolist) news(); };
function shape() { body.classList.toggle('nolist', !!pref.nolist); $('#wtog').setAttribute('aria-pressed', !pref.nolist); $('#inst').hidden = !!installed(); }

function dialog(title, html) {
  const d = $('#sheet'); d.innerHTML = h`<div class="in-d"><h2>${title}</h2>${html}<div class="acts"><button class="btn" data-close>Chiudi</button></div></div>`; if (!d.open) d.showModal();
}
const CMD = /mac|ipad/.test(DEV) ? '⌘ K' : 'Ctrl K', KEYS = [[CMD, 'Cerca un titolo o una funzione'], ['1 – 6', 'Apri Mercati, Dashboard, Lista, Notizie, Mappamondo, Portafoglio'], ['J / K', 'Titolo seguente o precedente della lista'], ['L', 'Mostra o nascondi la lista a destra'], ['T', 'Passa da Scuro a Chiaro'], ['?', 'Mostra le scorciatoie']];
const help = () => dialog('Scorciatoie da tastiera', h`<table class="keys"><tbody>${KEYS.map(([k, d]) => h`<tr><td translate="no"><kbd>${k}</kbd></td><td>${d}</td></tr>`)}</tbody></table>`);

const install = () => window.installEvent ? chiedi().then(shape) : void (location.hash = '#installa');

function step(n) {
  const ids = (S.lists[S.list] || S.lists[0]).ids.filter(conDati); if (!ids.length) return; const m = hash().match(/^#titolo\/([^/]+)(\/.+)?/), at = m ? ids.indexOf(m[1]) : -1;
  location.hash = href(ids[at < 0 ? (n > 0 ? 0 : ids.length - 1) : (at + n + ids.length) % ids.length]);
}
function key(e) {
  if (!wide.matches) return; const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && !e.altKey && k === 'k') { e.preventDefault(); if ($('#sheet').open) $('#sheet').close(); return void ($('#q').focus(), $('#q').select()); }
  if (e.metaKey || e.ctrlKey || e.altKey || typing() || $('#sheet').open) return;
  if (MAIN[e.key - 1]) location.hash = '#' + MAIN[e.key - 1]; else if (k === 'j') step(1); else if (k === 'k') step(-1); else if (k === 'l') toggle();
  else if (k === 't') { S.theme = S.theme === 'chiaro' ? 'scuro' : 'chiaro'; save(); setTheme(); app.reload(); } else if (e.key === '?') help(); else return;
  e.preventDefault();
}

export function start(a) {
  if (app) return; app = a;
  $('#side').innerHTML = h`${GROUPS.map(([g, L]) => h`<h2>${g}</h2>${L.filter(f => !MAIN.includes(f.go.slice(1))).map(f => h`<a href="${f.go}" title="${f.d}">${f.n}</a>`)}`)}`;
  $('#foot').innerHTML = h`<button id="inst">Installa l'app</button><button id="khelp">Scorciatoie da tastiera</button>`;
  $('#watch').innerHTML = h`<div id="wl"></div><div id="wn" hidden><h2>Ultime notizie</h2><div id="wnl"></div></div>`;
  $('#cmdk').textContent = CMD; document.documentElement.classList.toggle('ctrl', CMD[0] === 'C'); $('#inst').onclick = install; $('#khelp').onclick = help; $('#wtog').onclick = toggle;
  $('#watch').addEventListener('change', e => { if (e.target.id !== 'wsel') return; S.list = +e.target.value; save(); app.sync(); refreshQuotes(S.lists[S.list].ids, 20000, 1); if (/^#lista/.test(location.hash)) app.reload(); });
  hooks.desk = () => queueMicrotask(list); bus.addEventListener('synced', () => { sig = ''; list(); });
  addEventListener('keydown', key); addEventListener('hashchange', mark); addEventListener('appinstalled', shape);
  wide.addEventListener('change', () => { sig = ''; list(); news(); }); setInterval(news, 60000); document.addEventListener('visibilitychange', news);
  shape(); list(); mark(); news();
}
