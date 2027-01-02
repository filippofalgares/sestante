// Stesso profilo su più dispositivi. I dati sono cifrati qui, con la password, e tenuti in un "gist" segreto
// dell'account GitHub dell'utente: GitHub conserva solo un file illeggibile. In questo dispositivo restano,
// in `sestante.sync`, la chiave GitHub, l'indirizzo del file e la chiave di cifratura; in `S.sy` l'ultima
// versione uguale ovunque (base), che serve a unire le modifiche fatte su dispositivi diversi.
import { S, save, hooks, exportAll, importAll, dead } from './store.js';
import { bus } from './api.js';

// ---- Cifratura ----
const b64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const ROUNDS = 600000, rnd = n => crypto.getRandomValues(new Uint8Array(n)), enc = new TextEncoder(), okRounds = n => n >= 1e5 && n <= 5e6;
async function derive(pw, sale, giri) { return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(sale), iterations: giri }, await crypto.subtle.importKey('raw', enc.encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveBits']), 256)); }
const aes = (k, use) => crypto.subtle.importKey('raw', un64(k), 'AES-GCM', false, [use]);
async function seal(k, text) { const iv = rnd(12); return { iv: b64(iv), dati: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(k, 'encrypt'), enc.encode(text))) }; }
const open = async (k, f) => new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(f.iv) }, await aes(k, 'decrypt'), un64(f.dati)));
// Copia di sicurezza su file.
export async function lock(text, pw) { const sale = b64(rnd(16)); return JSON.stringify({ app: 'sestante', tipo: 'copia', v: 1, giri: ROUNDS, sale, ...await seal(await derive(pw, sale, ROUNDS), text) }); }
export async function unlock(file, pw) { const f = JSON.parse(file); if (f.app !== 'sestante' || f.v !== 1 || !okRounds(f.giri)) throw Error('formato'); return open(await derive(pw, f.sale, f.giri), f); }

// ---- GitHub ----
const FILE = 'sestante-profilo.json', CFG = 'sestante.sync', CODE = 'SES1.', fail = (kind, message) => Object.assign(Error(message), { kind });
let cfg = null; try { cfg = JSON.parse(localStorage.getItem(CFG)); } catch {}
const keep = c => { cfg = c; c ? localStorage.setItem(CFG, JSON.stringify(c)) : localStorage.removeItem(CFG); };
export const active = () => !!cfg;
async function git(token, method, path, body, etag) {
  let r; try { r = await fetch('https://api.github.com/gists' + path, { method, cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, ...(etag && { 'If-None-Match': etag }) }, ...(body && { body: JSON.stringify(body) }) }); } catch { throw fail('rete', 'GitHub non risponde. Controlla la connessione.'); }
  if (r.status === 304 || r.status === 204) return { status: r.status };
  if (r.status === 401) throw fail('chiave', 'GitHub non accetta la chiave. Creane una nuova.');
  if (r.status === 429 || r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') throw fail('limite', 'Troppe richieste a GitHub, riprovo tra poco.');
  if (r.status === 403) throw fail('permesso', 'La chiave non ha il permesso "Gists". Creane una nuova dal pulsante qui sopra.');
  if (r.status === 404) throw fail('sparita', 'La copia online non c\'è più.');
  if (!r.ok) throw fail('rete', 'GitHub ha un problema in questo momento. Riprovo tra poco.');
  return { status: r.status, etag: r.headers.get('etag'), d: await r.json() };
}
function read(d) { const x = d.files?.[FILE]; let f; try { f = JSON.parse(x.content); } catch {} if (!f || f.app !== 'sestante' || f.tipo !== 'sync' || !okRounds(f.giri) || !(f.n > 0)) throw fail('formato', 'La copia online è rovinata.'); return { f, ver: d.history?.[0]?.version }; }
async function wrap(c, n, state) { const s = JSON.stringify({ app: 'sestante', tipo: 'sync', v: 1, n, giri: c.giri, sale: c.sale, ...await seal(c.k, JSON.stringify(state)) }); if (s.length > 9e5) throw fail('grande', 'I dati sono troppi per la copia online.'); return { files: { [FILE]: { content: s } } }; }

// ---- Unione delle modifiche ----
// Restano su ogni dispositivo: contatore delle richieste, titoli recenti, schede aperte.
const LOCAL = ['td', 'recent', 'backup', 'sy', 'list', 'dtab', 'board', 'find', 'filter'];
const plain = v => v && typeof v === 'object' && !Array.isArray(v), sorted = v => Array.isArray(v) ? v.map(sorted) : plain(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v, eq = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const snap = () => { const { dati, nomi } = JSON.parse(exportAll()); LOCAL.forEach(k => delete dati[k]); return { dati, nomi }; };
// b = base comune, l = questo dispositivo, r = l'altro. Se hanno cambiato la stessa cosa resta quella di qui.
export function merge(b, l, r, at = '') {
  if (eq(l, r) || eq(r, b)) return l; if (eq(l, b)) return r;
  if (plain(l) && plain(r)) { const o = {}; for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) { const v = merge(plain(b) ? b[k] : undefined, l[k], r[k], at ? at + '.' + k : k); if (v !== undefined) o[k] = v; } return o; }
  if (Array.isArray(l) && Array.isArray(r)) {
    const B = Array.isArray(b) ? b : [], id = x => x?.k ?? x?.name, by = L => new Map(L.map(x => [id(x), x]));
    if (/ids$/.test(at)) return [...l.filter(x => r.includes(x) || !B.includes(x)), ...r.filter(x => !l.includes(x) && !B.includes(x))];
    if ([...l, ...r].length && [...l, ...r].every(x => id(x))) { const mb = by(B), ml = by(l), mr = by(r); return [...new Set([...ml.keys(), ...mr.keys()])].map(k => merge(mb.get(k), ml.get(k), mr.get(k), at)).filter(x => x !== undefined); }
  }
  return l;
}
function apply(m) {
  const now = snap(); if (eq(now, m)) return; if (!m.dati.lists?.length) m.dati.lists = now.dati.lists;
  const mine = Object.fromEntries(LOCAL.filter(k => k in S).map(k => [k, S[k]])), reload = !eq(now.dati.keys, m.dati.keys) || now.dati.lang !== m.dati.lang;
  quiet = true; try { importAll(JSON.stringify(m)); Object.assign(S, mine); if (!(S.list < S.lists.length)) S.list = 0; save(); } finally { quiet = false; }
  return reload ? 'riapri' : 'ridisegna';
}
const mark = (n, ver, base) => { quiet = true; S.sy = { n, ver, base }; save(); quiet = false; };
// Mentre si scrive in un campo non si tocca lo schermo.
const busy = () => { const a = document.activeElement; return !!document.querySelector('#sheet[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(a?.tagName) || [...document.querySelectorAll('#view input:not([type=checkbox],[type=file]),#view textarea')].some(e => e.value !== e.defaultValue); };

// ---- Sincronizzazione ----
export const state = { s: 'attesa', at: 0, msg: '' }; let quiet = false, running = null, again = false, timer = 0, etag = null, started = false;
const tell = (s, msg = '') => { Object.assign(state, { s, msg }, s === 'ok' && { at: Date.now() }); bus.dispatchEvent(new CustomEvent('sync')); };
const later = ms => { clearTimeout(timer); timer = setTimeout(run, ms); };
async function cycle() {
  let redraw = ''; const show = x => { if (x) redraw = redraw === 'riapri' ? redraw : x; };
  try {
    for (let i = 0; i < 5; i++) {
      const c = cfg, sy = S.sy; if (!c || !sy || dead) return; const g = await git(c.token, 'GET', '/' + c.id, null, etag); if (cfg !== c) return;
      if (g.status !== 304) {
        const { f, ver } = read(g.d); if (f.n < sy.n) { later(10000); break; } // risposta non ancora aggiornata
        if (ver !== sy.ver) {
          const r = JSON.parse(await open(c.k, f)); if (cfg !== c) return; const m = merge(sy.base, snap(), r); if (!eq(m, snap()) && busy()) { later(5000); return tell('ok'); }
          show(apply(m)); mark(f.n, ver, r);
        }
        etag = g.etag;
      }
      const out = snap(); if (eq(out, S.sy.base)) break;
      const n = S.sy.n + 1, seen = S.sy.ver, old = S.sy.base, p = await git(c.token, 'PATCH', '/' + c.id, await wrap(c, n, out)); if (cfg !== c) return; etag = null;
      const [a, before] = p.d.history || []; mark(n, a?.version, out); if (!before || before.version === seen) { if (eq(snap(), out)) break; continue; }
      // Nello stesso istante ha scritto anche un altro dispositivo: si recupera la sua versione e si uniscono.
      const o = read((await git(c.token, 'GET', `/${c.id}/${before.version}`)).d).f; show(apply(merge(old, snap(), JSON.parse(await open(c.k, o)))));
    }
    tell('ok');
  } catch (e) { if (!e.kind) console.warn(e); if (e.kind === 'sparita') { stop(); tell('spento', e.message + ' I dati di questo dispositivo restano.'); } else tell('errore', e.kind ? e.message : 'Sincronizzazione non riuscita. Riprovo tra poco.'); }
  finally { if (redraw) bus.dispatchEvent(new CustomEvent('synced', { detail: redraw })); }
}
export function run() {
  if (!cfg || dead) return Promise.resolve(); if (running) { again = true; return running; } clearTimeout(timer); if (!navigator.onLine) { tell('errore', 'Senza rete. Le modifiche partono appena torna la connessione.'); return Promise.resolve(); }
  tell('lavoro'); return running = cycle().finally(() => { running = null; if (again) { again = false; later(500); } });
}
export function start() {
  if (!cfg) return; run(); if (started) return; started = true;
  hooks.save = () => { if (!cfg || quiet || running) { again ||= !!running && !quiet; return; } clearTimeout(timer); timer = setTimeout(() => { if (S.sy && !eq(snap(), S.sy.base)) run(); }, 2500); };
  document.addEventListener('visibilitychange', () => { if (!cfg) return; if (!document.hidden) run(); else if (S.sy && !eq(snap(), S.sy.base)) run(); });
  addEventListener('online', run); setInterval(() => { if (!document.hidden) run(); }, 60000);
}

// ---- Collegare e scollegare ----
// `key` è una chiave GitHub oppure il codice preso da un dispositivo già collegato. Senza una copia online ne crea una.
export async function connect(key, pw, again2, sure) {
  key = key.replace(/\s/g, ''); let token = key, id = null, sale, k;
  if (key.startsWith(CODE)) {
    try { const c = JSON.parse(atob(key.slice(CODE.length))); if (!okRounds(c.giri)) throw 0; sale = c.sale; k = await derive(pw, sale, c.giri); try { [token, id] = JSON.parse(await open(k, c)); } catch { throw fail('password', 'Password sbagliata.'); } } catch (e) { throw e.kind ? e : fail('codice', 'Codice incompleto: copialo di nuovo tutto.'); }
  } else if (!/^(gh[a-z]_|github_pat_)\w{20,}$/.test(key)) throw fail('codice', 'Non sembra una chiave GitHub: inizia con github_pat_. Oppure incolla il codice dell\'altro dispositivo.');
  id ??= (await git(token, 'GET', '?per_page=100')).d.find(g => g.files?.[FILE])?.id;
  if (id) {
    const g = await git(token, 'GET', '/' + id), { f, ver } = read(g.d); if (f.sale !== sale) k = await derive(pw, sale = f.sale, f.giri); let r; try { r = JSON.parse(await open(k, f)); } catch { throw fail('password', 'Password sbagliata.'); }
    if (!sure) return { found: g.d.updated_at }; keep({ token, id, k, sale, giri: f.giri }); const m = structuredClone(r); delete S.sy; const x = apply(m); mark(f.n, ver, r); etag = g.etag; tell('ok'); start(); return { joined: true, reload: x === 'riapri' };
  }
  if (pw.length < 8) throw fail('password', 'La password deve avere almeno 8 caratteri.'); if (pw !== again2) throw fail('password', 'Le due password sono diverse.');
  sale = b64(rnd(16)); const c = { token, giri: ROUNDS, sale, k: await derive(pw, sale, ROUNDS) }, out = snap(), p = await git(token, 'POST', '', { description: 'Blackglass: profilo cifrato, non modificare', public: false, ...await wrap(c, 1, out) });
  keep({ ...c, id: p.d.id }); mark(1, p.d.history?.[0]?.version, out); etag = null; tell('ok'); start(); return { created: true };
}
export async function code() { return CODE + btoa(JSON.stringify({ giri: cfg.giri, sale: cfg.sale, ...await seal(cfg.k, JSON.stringify([cfg.token, cfg.id])) })); }
export async function renew(token) { token = token.trim(); await git(token, 'GET', '/' + cfg.id); keep({ ...cfg, token }); return run(); }
export function stop() { clearTimeout(timer); keep(null); etag = null; delete S.sy; save(); }
export async function erase() { await git(cfg.token, 'DELETE', '/' + cfg.id); stop(); tell('spento'); }
