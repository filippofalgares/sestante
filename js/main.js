import { S, MINI, dead, save, isX, isStock, cleanId, label, h, price, day } from './store.js';
import { loadLang, t, t as tr, TABW } from './i18n.js';
import { api, bus, quotes, conn, stream, reconnect, refreshQuotes, persistQuotes, loadDemo, dropDemo, ready as official, warm } from './api.js';
import { demo, DAY, DEMO } from './demo.js';
import { loadCharts } from './charts.js';
import { views, FUNCS, TAB_WORDS, TAPE, paint, cell, href, openNews, setTheme, resolveId, known, nameOf, learn } from './views.js';

// La lingua prima di tutto il resto, così lo schermo nasce già tradotto. Se il file manca si resta in italiano.
await loadLang().catch(e => console.warn(e));
document.querySelectorAll('[data-prima]').forEach(e => e.removeAttribute('translate')); // schermata di prima.js: era già tradotta
FUNCS.forEach(f => { const k = t(f.k); if (k !== f.k) f.k += ' ' + k; }); Object.assign(TAB_WORDS, TABW);
const $ = s => document.querySelector(s), view = $('#view');
const toast = m => { const d = document.createElement('div'); d.textContent = m; $('#toast').append(d); setTimeout(() => d.remove(), 5000); };

// ---- Navigazione ----
let token = 0, leave = [], want = [], deep = null, touch = false;
const lives = new Set();
addEventListener('pointerdown', () => { touch = true; }, true); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => setTimeout(() => { touch = false; }, 60), true);
const background = () => [...S.positions.map(p => p.id), ...S.alerts.filter(a => !a.hit).map(a => a.id), ...(S.signals || []).filter(a => a.t === 'var' || !a.hit && (a.t === 'rsi' || a.t === 'media')).map(a => a.id), ...(S.lists[S.list]?.ids || [])];
// Prima i titoli della schermata aperta, con gli avvisi di prezzo e la lista a destra del computer, poi gli altri dell'utente.
const split = () => {
  const few = want.filter(isStock).length <= 25, n = few ? want.length : 4, side = innerWidth >= 1000 && !document.body.classList.contains('nolist') ? S.lists[S.list]?.ids || [] : [];
  return [[...new Set([...want.slice(0, n), ...TAPE])], [...S.alerts.filter(a => !a.hit).slice(0, 6).map(a => a.id), ...want.slice(n), ...side], background()];
};
function sync(force) {
  if (MINI) { stream(want, null); return refreshQuotes(want, force === true ? 0 : 20000, 2); }
  const all = [...new Set([...want, ...background(), ...TAPE])];
  stream(all, deep); split().forEach((ids, i) => refreshQuotes(ids, force === true ? 0 : 20000, [2, 4, 5][i]));
}
function route() {
  const [name, ...args] = location.hash.slice(1).split('/').map(x => { try { return decodeURIComponent(x); } catch { return ''; } });
  const v = MINI ? 'mini' : views[name] ? name : 'mercati', my = ++token;
  leave.forEach(f => f()); leave = []; want = []; deep = null; view.onclick = null; view.scrollTop = 0; if ($('#sheet').open) $('#sheet').close();
  document.querySelectorAll('nav>a').forEach(a => { const on = a.hash === '#' + (v === 'mie' ? 'dashboard' : v) || (a.hash === '#funzioni' && !['mie', 'mercati', 'dashboard', 'lista', 'notizie', 'mappamondo', 'portafoglio', 'titolo'].includes(v)); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  const alive = () => my === token;
  const ctx = {
    el: view, alive, toast, sync, title: s => { document.title = t(s) + ', Blackglass'; },
    want(ids, d) { want = ids; if (d) deep = d; sync(); },
    every(ms, fn) { const t = setInterval(() => { if (!document.hidden) fn(); }, ms); leave.push(() => clearInterval(t)); },
    // Riquadri che dipendono dai prezzi: si ridisegnano appena arriva un dato nuovo, al massimo ogni `ms` e mai sotto il dito.
    live(fn, ms = 1000) {
      const o = { t: 0, last: 0 }, run = () => { if (touch || document.hidden) { o.t = setTimeout(run, 300); return; } o.t = 0; o.last = Date.now(); fn(); };
      o.poke = () => { if (alive()) o.t ||= setTimeout(run, Math.max(80, o.last + ms - Date.now())); }; lives.add(o); leave.push(() => { lives.delete(o); clearTimeout(o.t); }); return o.poke;
    },
    on(t, fn) { bus.addEventListener(t, fn); leave.push(() => bus.removeEventListener(t, fn)); },
    leave(fn) { alive() ? leave.push(fn) : fn(); }, click(fn) { view.onclick = e => fn(e.target); },
    reload: route, go(hash, force) { if (location.hash === hash) return route(); location.hash = hash; },
  };
  views[v](ctx, args.filter(Boolean)).catch(e => { console.error(e); if (alive()) view.innerHTML = h`<section><p class="err">Questa schermata non si è aperta. Torna ai <a href="#mercati" style="text-decoration:underline">mercati</a>.</p></section>`; });
  if (!want.length) sync();
}
addEventListener('hashchange', route);
// Le schede si aprono quando il dito scende, senza aspettare che si alzi. Dove un tocco può essere l'inizio di uno scorrimento vale solo per il mouse.
addEventListener('pointerdown', e => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; const a = e.target.closest?.(e.pointerType === 'mouse' ? 'nav a,#watch a[href^="#"]' : 'nav>a');
  if (a?.hash && !(e.pointerType !== 'mouse' && innerWidth >= 1000) && a.hash !== location.hash) location.hash = a.hash;
});
document.addEventListener('click', e => {
  const n = e.target.closest('[data-news]'); if (n) return openNews(n.dataset.news);
  if (e.target.closest('[data-close]') || e.target.id === 'sheet' || e.target.closest('#sheet a[href^="#"]')) return $('#sheet').close();
  const r = e.target.closest('[data-go]'); if (r && !e.target.closest('a,button')) location.hash = r.dataset.go;
});

// ---- Prezzi: il primo subito, poi al massimo cinque ridisegni al secondo per tutti insieme ----
// Mentre si scorre aspettano un attimo, così lo scorrimento resta fluido. Sul computer, con un'altra app in primo piano, basta uno al secondo.
let moved = 0; view.addEventListener('scroll', () => { moved = Date.now(); }, { passive: true });
const pace = () => innerWidth >= 1000 && !MINI && !document.hasFocus() ? 1000 : 200;
const dirty = new Set(); let due = 0, last = 0;
const flush = () => requestAnimationFrame(() => { due = 0; last = Date.now(); paint(dirty); if (lives.size && want.some(i => dirty.has(i))) lives.forEach(o => o.poke()); dirty.clear(); });
const tick = () => { const now = Date.now(); if (now - moved < 120 && now - last < 1000) { due = setTimeout(tick, 120); return; } flush(); };
bus.addEventListener('quote', e => {
  dirty.add(e.detail); checkAlerts(e.detail); sig?.quote(e.detail);
  due ||= setTimeout(tick, Math.max(0, last + pace() - Date.now()));
});
let sig = null; // avvisi più ricchi (segnali.js), caricati dopo l'avvio
function ring(m, tag, title = 'Avviso') {
  toast(m); beep(); if ('Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification(t(title), { body: t(m), icon: 'icons/192.png', tag }));
}
function checkAlerts(id) {
  if (MINI) return; const q = quotes.get(id); if (!q || q.stale || q.demo) return;
  for (const a of S.alerts) if (!a.hit && a.id === id && (a.op === '>' ? q.p >= a.price : q.p <= a.price)) {
    a.hit = Date.now(); save(); const m = `${label(id)} ${a.op === '>' ? 'sopra' : 'sotto'} ${price(a.price)}: ora ${price(q.p)}`; ring(m, a.k, 'Avviso di prezzo');
    bus.dispatchEvent(new CustomEvent('alert'));
  }
}
let audio; addEventListener('pointerdown', () => { try { audio ??= new AudioContext(); audio.resume(); } catch {} }, { once: true });
function beep() { if (audio?.state !== 'running') return; [0, .18].forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.12, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + t + .15); o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .16); }); }

// ---- Ultima schermata, per l'avvio successivo (la mostra prima.js) ----
// Solo Mercati dall'inizio e solo ciò che entra nello schermo: poche decine di kB.
function keepView() {
  if (MINI || dead || !/^(#mercati)?$/.test(location.hash) || view.scrollTop > 4 || !view.querySelector('#nw')) return;
  const copy = (e, cut) => { const c = e.cloneNode(true); if (cut) { const L = [...e.querySelectorAll('.grid section')], C = [...c.querySelectorAll('.grid section')]; L.forEach((x, i) => { if (x.offsetTop > innerHeight) C[i].remove(); }); } c.querySelectorAll('.f1,.f2').forEach(x => x.classList.remove('f1', 'f2')); return c.innerHTML; };
  const r = document.documentElement, h = { view: copy(view, true), tape: copy($('#tape')) }; for (const i of ['side', 'foot', 'watch', 'demo']) if ($('#' + i)?.children.length) h[i] = copy($('#' + i));
  try { localStorage.setItem('sestante.prima', JSON.stringify({ k: [S.theme, S.lang, innerWidth, innerHeight, +demo()].join(), r: [...r.classList].filter(c => c === 'app' || c === 'sotto'), vh: r.style.getPropertyValue('--vh'), b: document.body.className, h })); } catch {}
}
addEventListener('pagehide', keepView); document.addEventListener('visibilitychange', () => { if (document.hidden) keepView(); }); setTimeout(keepView, 6000);

// ---- Stato della connessione ----
function showConn() {
  const el = $('#link'), a = [conn.fh, conn.bn].filter(x => x !== 'spento'), live = a.length && a.every(x => x === 'attivo');
  el.className = !navigator.onLine ? '' : live ? 'on' : 'wait';
  el.textContent = !navigator.onLine ? 'Offline' : live ? (S.keys.fh ? 'Dal vivo' : 'Solo crypto') : a.includes('attivo') ? 'Parziale' : 'Collego…';
}
bus.addEventListener('conn', showConn); addEventListener('offline', showConn); addEventListener('online', () => { showConn(); reconnect(); sync(true); });
let shown = {}; bus.addEventListener('source', e => { const { src, err } = e.detail, k = src + err.kind; if (Date.now() - (shown[k] || 0) > 120000) { shown[k] = Date.now(); toast(err.message); } });
let hid = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hid = Date.now(); persistQuotes(); return; }
  if (Date.now() - hid > 15000) { reconnect(); sync(true); }
  if (Date.now() - hid > 90000) bus.dispatchEvent(new CustomEvent('resume'));
});
addEventListener('pagehide', persistQuotes);
setInterval(() => { if (!document.hidden) { const n = want.filter(isStock).length; const all = MINI ? want : [...new Set([...want, ...background(), ...TAPE])]; refreshQuotes(all.filter(isStock), n > 25 ? 110000 : 45000, 7); } }, 15000);
setInterval(persistQuotes, 30000);

// ---- Riga di comando ----
const q = $('#q'), sug = $('#sug'); let items = [], sel = -1, timer, ask = 0;
const byName = t => { t = t.trim().toLowerCase(); const k = known(); return t.length > 2 ? k.find(([, n]) => n.toLowerCase() === t) || k.find(([, n]) => n.toLowerCase().startsWith(t + ' ')) : null; };
function interpret(text) {
  const w = text.trim().toLowerCase().split(/[\s,]+/).filter(Boolean); if (!w.length) return null;
  const f = FUNCS.find(f => f.k.split(' ').includes(w[0]) || [f.n, t(f.n)].some(n => n.toLowerCase() === w.join(' ') || n.toLowerCase() === w[0]));
  if (/\?\s*$/.test(text) || (w.length > 2 && !f && text !== text.toUpperCase())) return '#assistente/' + encodeURIComponent(text.trim());
  if (f) return ['#avvisi', '#portafoglio', '#opzioni', '#strategie', '#laboratorio', '#condividi', '#pac', '#widget', '#valutazione', '#stagionalita', '#diario', '#prezzi', '#multipli'].includes(f.go) && w[1] ? f.go + '/' + encodeURIComponent(resolveId(w[1])) : ['#confronto', '#coppia'].includes(f.go) && w[1] ? f.go + '/' + w.slice(1, 5).map(x => encodeURIComponent(resolveId(x))).join('/') : f.go;
  if (TAB_WORDS[w[1]]) return href(resolveId(w[0]), TAB_WORDS[w[1]]);
  const g = w.length === 2 && FUNCS.find(f => ['#prezzi', '#valutazione', '#stagionalita', '#multipli'].includes(f.go) && f.k.split(' ').includes(w[1])); if (g) return g.go + '/' + encodeURIComponent(resolveId(w[0]));
  if (w.length === 1 && TAB_WORDS[w[0]] && S.recent.some(isStock)) return href(w[0] === 'book' ? S.recent.find(isX) || 'X:BTCUSDT' : S.recent.find(isStock), TAB_WORDS[w[0]]);
  if (w.length > 1 && w.length < 5 && w.every(x => x.length < 13) && text === text.toUpperCase()) return '#confronto/' + w.map(x => encodeURIComponent(resolveId(x))).join('/');
  return w.length === 1 && resolveId(w[0]) ? href(resolveId(w[0])) : null;
}
function suggest() {
  const t = q.value.trim(), l = t.toLowerCase(); $('#qx').hidden = !t; const out = [], add = (go, a, b) => { if (out.length < 9 && !out.some(x => x.go === go)) out.push({ go, a, b }); };
  if (!t) S.recent.forEach(id => add(href(id), label(id), nameOf(id)));
  else {
    const go = interpret(t), names = known();
    const exact = byName(t);
    if (exact) add(href(exact[0]), label(exact[0]), exact[1]); else if (go && !/^#titolo/.test(go)) add(go, t, /^#assistente\/./.test(go) ? 'chiedi all\'assistente' : 'esegui comando');
    names.filter(([id]) => label(id).toLowerCase().startsWith(l)).sort((a, b) => a[0].length - b[0].length).slice(0, 4).forEach(([id, n]) => add(href(id), label(id), n));
    if (l.length > 1) { names.filter(([, n]) => n.toLowerCase().includes(l)).slice(0, 5).forEach(([id, n]) => add(href(id), label(id), n)); FUNCS.filter(f => (f.n + ' ' + tr(f.n) + ' ' + f.k).toLowerCase().split(' ').some(x => x.startsWith(l))).forEach(f => add(f.go, f.n, f.d)); }
    if (go) add(go, /^#assistente\/./.test(go) ? t : t.toUpperCase(), 'apri');
  }
  items = out; draw();
  clearTimeout(timer); if (S.keys.fh && l.length > 1 && !l.includes(' ')) timer = setTimeout(async () => {
    const my = ++ask; try { const r = await api.search(l); if (my !== ask || q.value.trim().toLowerCase() !== l) return; for (const x of r.result || []) if (!x.symbol.includes('.') || /\.[AB]$/.test(x.symbol)) { const id = cleanId(x.symbol); if (items.length < 12 && !items.some(i => i.go === href(id))) { items.push({ go: href(id), a: id, b: x.description, name: x.description }); } } draw(); } catch {}
  }, 300);
}
function draw() {
  sel = Math.min(sel, items.length - 1); const open = document.activeElement === q && items.length > 0; sug.hidden = !open; q.setAttribute('aria-expanded', open);
  sug.innerHTML = h`${items.map((x, i) => h`<a href="${x.go}" role="option" id="s${i}" aria-selected="${i === sel}"><b>${x.a}</b><span>${x.b}</span></a>`)}`; sel >= 0 ? q.setAttribute('aria-activedescendant', 's' + sel) : q.removeAttribute('aria-activedescendant');
}
function run(go) { const x = items.find(i => i.go === go); if (x?.name && isStock(cleanId(x.a))) learn(x.a, x.name); q.value = ''; sel = -1; items = []; q.blur(); sug.hidden = true; $('#qx').hidden = true; location.hash === go ? route() : location.hash = go; }
q.oninput = () => { sel = -1; suggest(); }; q.onfocus = suggest; q.onblur = () => setTimeout(() => { sug.hidden = true; }, 180);
q.onkeydown = e => { if (/^Arrow(Up|Down)$/.test(e.key) && items.length) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; draw(); } if (e.key === 'Escape') { q.value = ''; q.blur(); } };
sug.onpointerdown = e => e.preventDefault(); sug.onclick = e => { const a = e.target.closest('a'); if (a) { e.preventDefault(); run(a.getAttribute('href')); } };
$('#cmd').onsubmit = e => {
  e.preventDefault(); if (sel >= 0) return run(items[sel].go); const t = q.value.trim(); if (!t) return;
  const exact = byName(t), go = exact ? href(exact[0]) : interpret(t) || items[0]?.go; go ? run(go) : toast('Comando non riconosciuto. Prova con un simbolo, per esempio AAPL.');
};
$('#qx').onclick = () => { q.value = ''; q.focus(); suggest(); };
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } });

// Senza chiavi la barra "Dati di esempio" resta in alto in ogni schermata, con la data e il tasto per inserirle.
function showDemo() {
  const on = demo(), L = on ? [...DEMO, 'X:BTCUSDT', 'X:ETHUSDT'] : TAPE; document.body.classList.toggle('demo', on);
  $('#demo').innerHTML = on ? h`<p><b>Dati di esempio</b> <span class="d">${day(DAY)}</span> <span class="w">Crypto e cambi sono aggiornati</span></p><a href="#chiavi">Inserisci le chiavi</a>` : '';
  $('#link').hash = S.keys.fh && S.keys.td ? '#impostazioni' : '#chiavi'; if (on) loadDemo(); else dropDemo();
  drawTape(L); paint(new Set(L));
}
bus.addEventListener('chiavi', () => { showDemo(); showConn(); sync(true); });
const drawTape = L => { $('#tape').innerHTML = h`${L.map(id => h`<a href="${href(id)}" tabindex="-1"><b>${nameOf(id)}</b>${cell(id, 'p')}${cell(id, 'pct')}</a>`)}`; };
showDemo(); document.body.classList.toggle('dense', !!S.dense); setTheme();
// Nelle installazioni vecchie l'app disegna anche dietro l'orologio e iOS può dichiarare un'altezza più corta:
// lì il margine di sicurezza in alto è maggiore di zero. In quelle nuove l'app comincia sotto l'orologio e l'altezza dichiarata è giusta.
function fitScreen() {
  if (!navigator.standalone) return;
  const r = document.documentElement, full = matchMedia('(orientation: portrait)').matches ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height), gap = full - innerHeight;
  const under = parseFloat(getComputedStyle($('header')).scrollMarginTop) > 0, below = !under && gap >= 20;
  r.classList.add('app'); r.classList.toggle('sotto', below); r.style.setProperty('--vh', (under && gap > 0 && gap <= 90 && screen.width < 700 ? full : innerHeight) + 'px');
}
fitScreen(); addEventListener('resize', fitScreen); addEventListener('orientationchange', () => setTimeout(fitScreen, 300)); addEventListener('pageshow', fitScreen);
showConn(); route();
// Sul computer si aggiungono menu completo, lista laterale e scorciatoie.
const wide = matchMedia('(min-width:1000px) and (min-height:500px)'), desk = () => { if (wide.matches && !MINI) import('./desktop.js').then(m => m.start({ sync, reload: route })).catch(e => console.warn(e)); };
desk(); wide.addEventListener('change', desk);
// Dati arrivati da un altro dispositivo. Con chiavi o lingua diverse conviene ripartire da capo.
bus.addEventListener('synced', e => {
  if (e.detail === 'riapri') return location.reload(); document.body.classList.toggle('dense', !!S.dense); setTheme(); route(); toast('Aggiornato da un altro dispositivo');
});
if (!MINI && localStorage.getItem('sestante.sync')) import('./sync.js').then(m => m.start()).catch(e => console.warn(e));
// A schermo pronto prepara in disparte grafici e schermate, così si aprono all'istante.
if (!MINI) setTimeout(async () => { for (const f of [loadCharts, () => import('./dash.js'), () => import('./globe.js'), () => import('./pro.js'), () => import('./pac.js'), () => import('./rischio.js'), () => import('./aiuto.js'), () => import('./profilo.js'), () => import('./analisi.js'), () => import('./diario.js'), () => import('./tecnica.js'), () => import('./mercato.js'), () => import('./mie.js')]) { await f().catch(() => {}); await new Promise(r => setTimeout(r, 250)); } }, 1200);

// Più tardi, sempre in disparte: dati ufficiali che le fonti danno lentamente e un anno di storico dei titoli dell'utente.
if (!MINI) { setTimeout(official, 9000); setTimeout(() => warm([...new Set([...S.positions.map(p => p.id), ...(S.lists[S.list]?.ids || [])])].filter(isStock).slice(0, 20)), 20000); }

// Avvisi su notizie, utili e indicatori: partono a schermo pronto.
if (!MINI) setTimeout(() => import('./segnali.js').then(m => { sig = m; m.start(ring); }).catch(e => console.warn(e)), 2500);

// Su telefoni Android e finestre strette del computer un invito discreto a installare, finché non lo si chiude.
if (!MINI) { const f = () => import('./installa.js').then(m => m.invita()).catch(() => {}); window.installEvent || /iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? f() : addEventListener('installabile', f, { once: true }); }

// ---- Versione nuova dell'app ----
// Si scarica in disparte e si attiva da sola. All'avvio l'app si ricarica subito; se la stai usando compare un avviso.
if ('serviceWorker' in navigator && isSecureContext) {
  const sw = navigator.serviceWorker, start = Date.now(); let had = !!sw.controller, asked = false, ready = false, touched = false, seen = Date.now(), away = 0;
  addEventListener('pointerdown', () => { touched = true; }, { once: true, capture: true });
  sw.addEventListener('controllerchange', () => {
    if (!had) { had = true; return; } if (asked || (!touched && Date.now() - start < 20000)) return location.reload(); if (ready) return; ready = true;
    const d = document.createElement('div'), b = document.createElement('button'); d.append('Nuova versione pronta', b); b.className = 'btn'; b.textContent = 'Aggiorna'; b.onclick = () => location.reload(); $('#toast').append(d); setTimeout(() => d.remove(), 90000);
  });
  // Alla prima visita la copia per l'uso senza rete aspetta: prima viene ciò che si sta guardando.
  (sw.controller ? Promise.resolve() : new Promise(r => setTimeout(r, 3000))).then(() => sw.register('sw.js', { updateViaCache: 'none' })).then(reg => {
    if (!reg) return; const look = () => { seen = Date.now(); return reg.update(); }; reg.waiting?.postMessage('aggiorna');
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { away = Date.now(); return; } if (ready && Date.now() - away > 30000) return location.reload();
      if (Date.now() - seen > 6e4) look().catch(() => {});
    });
    // Pulsante "Cerca aggiornamenti" nelle Impostazioni.
    bus.addEventListener('aggiorna', async () => {
      if (ready) return location.reload(); try { await look(); } catch { return toast('Non riesco a controllare. Verifica la connessione.'); }
      if (ready) return location.reload(); if (!reg.installing && !reg.waiting) return toast('Hai già la versione più recente.');
      asked = true; toast('Scarico la versione nuova: l\'app si riaprirà da sola.'); reg.waiting?.postMessage('aggiorna');
    });
  }, () => {});
}
