// Profilo: dati personali, lingua e copia di sicurezza cifrata. Tutto resta sul dispositivo.
import { S, save, LANG, setLang, h, raw, day, ymd, exportAll, importAll, wipe } from './store.js';
import { $, panel, put, kv, parse, meCard, langButtons } from './views.js';
import { msg } from './dash.js';

const opt = (L, v) => L.map(([k, n]) => h`<option value="${k}" ${k === v ? raw('selected') : ''}>${n}</option>`), RISK = [['', 'Da scegliere'], ['3/5', 'Prudente'], ['5/10', 'Bilanciato'], ['7/15', 'Azionario']], CCY = ['EUR', 'USD', 'GBP', 'CHF'];

// ---- Cifratura con la password ----
const b64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), ROUNDS = 600000;
const keyOf = async (pw, salt, it, use) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, [use]);
export async function lock(text, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(pw, salt, ROUNDS, 'encrypt'), new TextEncoder().encode(text));
  return JSON.stringify({ app: 'sestante', tipo: 'copia', v: 1, giri: ROUNDS, sale: b64(salt), iv: b64(iv), dati: b64(data) });
}
export async function unlock(file, pw) {
  const f = JSON.parse(file); if (f.app !== 'sestante' || f.v !== 1 || !(f.giri >= 1e5 && f.giri <= 5e6)) throw Error('formato');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(f.iv) }, await keyOf(pw, un64(f.sale), f.giri, 'decrypt'), un64(f.dati)));
}

export async function profilo(ctx) {
  ctx.title('Profilo e lingua'); const m = S.me || {}, has = !!m.name, f = (id, n, type, v, x = '') => h`<label class="l">${n}<input class="in" id="u-${id}" type="${type}" value="${v || ''}" ${raw(x)}></label>`, pw = (id, n, ac) => h`<label class="l full">${n}<input class="in" id="u-${id}" type="password" autocomplete="${ac}" autocapitalize="off"></label>`;
  const stamp = t => day(ymd(new Date(t))), followed = new Set(S.lists.flatMap(l => l.ids)).size, keys = Object.values(S.keys).filter(Boolean).length;
  ctx.el.innerHTML = h`<div class="grid">${panel('Il tuo profilo', h`${meCard(false)}<form class="f" id="u-form" novalidate>${f('name', 'Nome', 'text', m.name, 'autocomplete="given-name" maxlength="40" autocorrect="off"')}${f('sur', 'Cognome', 'text', m.sur, 'autocomplete="family-name" maxlength="40" autocorrect="off"')}
      <label class="l full">Email (facoltativa)<input class="in" id="u-mail" type="email" value="${m.mail || ''}" autocomplete="email" autocapitalize="off" maxlength="120"></label><label class="l full">Data di nascita (facoltativa)<input class="in" id="u-born" type="date" value="${m.born || ''}" autocomplete="bday" max="${ymd(new Date())}"></label>
      <label class="l">Quanto investi al mese<input class="in" id="u-rate" inputmode="decimal" value="${m.rate || ''}"></label><label class="l">Rischio preferito<select class="in" id="u-risk">${opt(RISK, m.risk || '')}</select></label><label class="l full">Valuta principale<select class="in" id="u-ccy">${opt(CCY.includes(S.ccy) ? CCY.map(c => [c, c]) : [...CCY, S.ccy].map(c => [c, c]), S.ccy)}</select></label>
      <label class="l full">Note personali<textarea class="in" id="u-note" rows="3" maxlength="2000">${m.note || ''}</textarea></label><button class="btn main full">${has ? 'Salva le modifiche' : 'Crea il profilo'}</button></form><p class="note" id="u-st" role="status"></p><p class="note">Importo al mese e rischio compilano da soli il simulatore di PAC.</p>`, m.at ? `Creato il ${stamp(m.at)}` : '')}
    ${panel('Lingua', h`${langButtons()}${msg('L\'app si riapre subito nella lingua scelta. Le notizie restano nella lingua della fonte.')}`)}
    ${panel('Salvato nel profilo', h`<div class="kv">${kv([['Liste', String(S.lists.length)], ['Titoli seguiti', String(followed)], ['Posizioni', String(S.positions.length)], ['Avvisi', String(S.alerts.length)], ['Chiavi inserite', `${keys}/4`], ['Percorsi completati', String(Object.keys(S.school || {}).length)]])}</div>${msg('Il profilo è salvato solo su questo iPhone: non c\'è un account online. Per non perderlo, o per portarlo su un altro telefono, usa la copia di sicurezza qui sotto.')}`)}
    ${panel('Copia di sicurezza', h`${msg('Un file cifrato con tutto: profilo, liste, portafoglio, avvisi, impostazioni e chiavi. Senza la password non si può aprire, e se la dimentichi non si può recuperare.')}<form class="f" id="u-bk">${pw('p1', 'Scegli una password', 'new-password')}${pw('p2', 'Ripeti la password', 'new-password')}<button class="btn full" id="u-make">Prepara la copia</button><button type="button" class="btn main full" id="u-send" hidden>Salva o invia il file</button></form><p class="note" id="u-bs" role="status"></p>`, S.backup ? `ultima: ${stamp(S.backup)}` : 'nessuna copia finora')}
    ${panel('Ripristina una copia', h`<form class="f" id="u-re"><label class="l full">File della copia<input class="in" id="u-file" type="file"></label>${pw('p3', 'Password della copia', 'off')}<button class="btn full" id="u-go">Ripristina</button></form><p class="note" id="u-rs" role="status"></p>`)}
    ${panel('Elimina i dati', h`${msg('Cancella da questo iPhone profilo, liste, portafoglio, avvisi e chiavi. Senza una copia non si possono recuperare.')}<div class="acts pad" style="margin:0;padding-top:0"><button class="btn" id="u-del">Elimina tutti i dati</button></div>`)}</div>`;
  let file = null;
  $('#u-form').onsubmit = e => {
    e.preventDefault(); const v = k => $('#u-' + k).value.trim(), out = s => put($('#u-st'), s), rate = v('rate'), mail = v('mail'); if (!v('name')) { out('Scrivi almeno il nome.'); return $('#u-name').focus(); }
    if (mail && !/^\S+@\S+\.\S+$/.test(mail)) return out('L\'indirizzo email non è completo.'); if (rate && !(parse(rate) >= 0)) return out('L\'importo al mese deve essere un numero.');
    S.me = { name: v('name'), sur: v('sur'), mail, born: v('born'), rate, risk: v('risk'), note: v('note'), at: m.at || Date.now() }; S.ccy = v('ccy');
    if (S.pac) { if (rate && rate !== m.rate) S.pac.rate = rate; if (S.me.risk && S.me.risk !== m.risk) [S.pac.ret, S.pac.vol] = S.me.risk.split('/'); }
    save(); navigator.storage?.persist?.().catch(() => {}); ctx.toast(has ? 'Profilo salvato' : 'Profilo creato'); $(':focus')?.blur(); ctx.reload();
  };
  $('#u-bk').oninput = () => { file = null; $('#u-send').hidden = true; $('#u-make').hidden = false; put($('#u-bs'), ''); };
  $('#u-bk').onsubmit = async e => {
    e.preventDefault(); const p = $('#u-p1').value, out = s => put($('#u-bs'), s), b = $('#u-make'); if (b.disabled || file) return; if (p.length < 8) return out('La password deve avere almeno 8 caratteri.'); if (p !== $('#u-p2').value) return out('Le due password sono diverse.');
    b.disabled = true; out('Cifro i dati…');
    try { const x = await lock(exportAll(), p); if (!ctx.alive() || p !== $('#u-p1').value) return; file = new File([x], `sestante-copia-${ymd(new Date())}.json`, { type: 'application/json' }); b.hidden = true; $('#u-send').hidden = false; out('Copia pronta. Tocca il pulsante e scegli "Salva su File" per metterla in iCloud Drive.'); }
    catch (err) { console.warn(err); if (ctx.alive()) out('Non riesco a creare la copia su questo dispositivo.'); } finally { b.disabled = false; }
  };
  let sure = 0; const re = $('#u-go'), calm = () => { sure = 0; re.textContent = 'Ripristina'; }; $('#u-re').oninput = () => { calm(); put($('#u-rs'), ''); };
  $('#u-re').onsubmit = async e => {
    e.preventDefault(); const F = $('#u-file').files[0], p = $('#u-p3').value, out = s => put($('#u-rs'), s); if (re.disabled) return; if (!F || !p) return out('Scegli il file e scrivi la password.');
    if (!sure) { sure = 1; re.textContent = 'Conferma: sostituisce i dati attuali'; return; } re.disabled = true; out('Apro la copia…');
    try { if (F.size > 2e7) throw Error('grande'); importAll(await unlock(await F.text(), p)); location.hash = '#profilo'; location.reload(); } catch { if (ctx.alive()) { out('Password sbagliata, oppure file non valido.'); calm(); } } finally { re.disabled = false; }
  };
  let del = 0;
  ctx.click(async x => {
    const b = x.closest('button'); if (!b) return; if (b.dataset.lang && b.dataset.lang !== LANG) { setLang(b.dataset.lang); location.reload(); }
    if (b.id === 'u-send' && file) { const { send } = await import('./aiuto.js'); if (await send(ctx, { files: [file] }, file)) { S.backup = Date.now(); save(); if (ctx.alive()) put($('#u-bs'), 'Copia creata. Controlla di averla salvata.'); } }
    if (b.id === 'u-del') { if (!del) { del = 1; b.textContent = 'Conferma eliminazione'; setTimeout(() => { if (del && b.isConnected) { del = 0; b.textContent = 'Elimina tutti i dati'; } }, 6000); return; } wipe(); location.hash = '#mercati'; location.reload(); }
  });
}
