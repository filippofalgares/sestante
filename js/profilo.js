// Profilo: dati personali, lingua, copia di sicurezza cifrata e collegamento tra dispositivi (sync.js).
import { S, save, LANG, setLang, h, raw, day, ymd, hm, exportAll, importAll, wipe } from './store.js';
import { $, panel, put, kv, parse, meCard, langButtons } from './views.js';
import { msg } from './dash.js';
import * as sync from './sync.js';
import { lock, unlock } from './sync.js';

const opt = (L, v) => L.map(([k, n]) => h`<option value="${k}" ${k === v ? raw('selected') : ''}>${n}</option>`), RISK = [['', 'Da scegliere'], ['3/5', 'Prudente'], ['5/10', 'Bilanciato'], ['7/15', 'Azionario']], CCY = ['EUR', 'USD', 'GBP', 'CHF'];

// Chiave GitHub con il solo permesso di scrivere "gist", già compilata: basta confermare in fondo alla pagina.
const TOKEN = 'https://github.com/settings/personal-access-tokens/new?name=Blackglass&description=Profilo%20di%20Blackglass%20su%20pi%C3%B9%20dispositivi&expires_in=none&gists=write';
const syncPanel = () => panel('Più dispositivi', sync.active() ? h`<p class="note" id="y-st" role="status"></p><form class="f" id="y-new" hidden><label class="l full">Nuova chiave GitHub<input class="in" id="y-tk" type="password" autocomplete="off"></label><button class="btn full">Salva la chiave</button></form>
      <div class="acts pad" style="margin:0;padding-top:0"><button class="btn main" id="y-code">Copia il codice per un altro dispositivo</button><button class="btn" id="y-now">Sincronizza ora</button><button class="btn" id="y-off">Scollega questo dispositivo</button><button class="btn" id="y-del">Elimina la copia online</button></div>
      ${msg('Sull\'altro dispositivo apri Blackglass, vai in Profilo e lingua, incolla il codice in "Più dispositivi" e scrivi la stessa password. Se usi Safari, aggiungi prima Blackglass alla schermata Home e fallo da lì.')}`
  : h`${msg('Liste, portafoglio, avvisi, impostazioni e chiavi uguali su telefono, tablet e computer. Una copia cifrata con la tua password sta nel tuo account GitHub, che la conserva senza poterla leggere.')}
      <p class="note"><b>Primo dispositivo.</b> Tocca il pulsante, accedi a GitHub, scendi in fondo e conferma con "Generate token". Copia la chiave e incollala qui sotto con una password nuova.</p><div class="acts pad" style="margin:0;padding-top:0"><a class="btn" href="${TOKEN}" target="_blank" rel="noopener">Crea la chiave su GitHub</a></div>
      <p class="note"><b>Dispositivi successivi.</b> Incolla il codice preso dal primo e scrivi la stessa password.</p>
      <form class="f" id="y-form"><label class="l full">Chiave GitHub o codice<input class="in" id="y-key" type="password" autocomplete="off"></label><label class="l full">Password del profilo<input class="in" id="y-p1" type="password" autocomplete="current-password"></label><label class="l full">Ripeti la password (solo la prima volta)<input class="in" id="y-p2" type="password" autocomplete="off"></label><button class="btn main full" id="y-go">Collega</button></form><p class="note" id="y-st" role="status"></p>`);

export async function profilo(ctx) {
  ctx.title('Profilo e lingua'); const m = S.me || {}, has = !!m.name, f = (id, n, type, v, x = '') => h`<label class="l">${n}<input class="in" id="u-${id}" type="${type}" value="${v || ''}" ${raw(x)}></label>`, pw = (id, n, ac) => h`<label class="l full">${n}<input class="in" id="u-${id}" type="password" autocomplete="${ac}" autocapitalize="off"></label>`;
  const stamp = t => day(ymd(new Date(t))), followed = new Set(S.lists.flatMap(l => l.ids)).size, keys = Object.values(S.keys).filter(Boolean).length;
  ctx.el.innerHTML = h`<div class="grid">${panel('Il tuo profilo', h`${meCard(false)}<form class="f" id="u-form" novalidate>${f('name', 'Nome', 'text', m.name, 'autocomplete="given-name" maxlength="40" autocorrect="off"')}${f('sur', 'Cognome', 'text', m.sur, 'autocomplete="family-name" maxlength="40" autocorrect="off"')}
      <label class="l full">Email (facoltativa)<input class="in" id="u-mail" type="email" value="${m.mail || ''}" autocomplete="email" autocapitalize="off" maxlength="120"></label><label class="l full">Data di nascita (facoltativa)<input class="in" id="u-born" type="date" value="${m.born || ''}" autocomplete="bday" max="${ymd(new Date())}"></label>
      <label class="l">Quanto investi al mese<input class="in" id="u-rate" inputmode="decimal" value="${m.rate || ''}"></label><label class="l">Rischio preferito<select class="in" id="u-risk">${opt(RISK, m.risk || '')}</select></label><label class="l full">Valuta principale<select class="in" id="u-ccy">${opt(CCY.includes(S.ccy) ? CCY.map(c => [c, c]) : [...CCY, S.ccy].map(c => [c, c]), S.ccy)}</select></label>
      <label class="l full">Note personali<textarea class="in" id="u-note" rows="3" maxlength="2000">${m.note || ''}</textarea></label><button class="btn main full">${has ? 'Salva le modifiche' : 'Crea il profilo'}</button></form><p class="note" id="u-st" role="status"></p><p class="note">Importo al mese e rischio compilano da soli il simulatore di PAC.</p>`, m.at ? `Creato il ${stamp(m.at)}` : '')}
    ${syncPanel()}
    ${panel('Lingua', h`${langButtons()}${msg('L\'app si riapre subito nella lingua scelta. Le notizie restano nella lingua della fonte.')}`)}
    ${panel('Salvato nel profilo', h`<div class="kv">${kv([['Liste', String(S.lists.length)], ['Titoli seguiti', String(followed)], ['Posizioni', String(S.positions.length)], ['Avvisi', String(S.alerts.length + (S.signals || []).length)], ['Operazioni nel diario', String((S.ops || []).length)], ['Chiavi inserite', `${keys}/4`], ['Percorsi completati', String(Object.keys(S.school || {}).length)]])}</div>${msg(sync.active() ? 'Il profilo è su questo dispositivo e, cifrato, nel tuo account GitHub.' : 'Il profilo è salvato solo su questo dispositivo. Per non perderlo collega i tuoi dispositivi qui sopra, oppure usa la copia di sicurezza qui sotto.')}`)}
    ${panel('Copia di sicurezza', h`${msg('Un file cifrato con tutto: profilo, liste, portafoglio, avvisi, impostazioni e chiavi. Senza la password non si può aprire, e se la dimentichi non si può recuperare.')}<form class="f" id="u-bk">${pw('p1', 'Scegli una password', 'new-password')}${pw('p2', 'Ripeti la password', 'new-password')}<button class="btn full" id="u-make">Prepara la copia</button><button type="button" class="btn main full" id="u-send" hidden>Salva o invia il file</button></form><p class="note" id="u-bs" role="status"></p>`, S.backup ? `ultima: ${stamp(S.backup)}` : 'nessuna copia finora')}
    ${panel('Ripristina una copia', h`<form class="f" id="u-re"><label class="l full">File della copia<input class="in" id="u-file" type="file"></label>${pw('p3', 'Password della copia', 'off')}<button class="btn full" id="u-go">Ripristina</button></form><p class="note" id="u-rs" role="status"></p>`)}
    ${panel('Elimina i dati', h`${msg('Cancella da questo dispositivo profilo, liste, portafoglio, avvisi e chiavi. Senza una copia non si possono recuperare.')}${sync.active() ? msg('La copia online resta: per toglierla usa "Elimina la copia online".') : ''}<div class="acts pad" style="margin:0;padding-top:0"><button class="btn" id="u-del">Elimina tutti i dati</button></div>`)}</div>`;
  // ---- Più dispositivi ----
  const yo = x => put($('#y-st'), x); let link = '', found = false;
  if (sync.active()) {
    const draw = () => { if (!sync.active()) return ctx.reload(); const { s, at, msg: m } = sync.state; yo(s === 'errore' ? m : s === 'lavoro' && !at ? 'Sincronizzo…' : at ? `Collegato. Ultima sincronizzazione alle ${hm(at)}.` : 'Collegato.'); $('#y-new').hidden = !(s === 'errore' && /non accetta/.test(m)); };
    ctx.on('sync', draw); draw(); sync.code().then(c => { link = c; }); // pronto prima del tocco: Safari copia solo durante il gesto
    $('#y-new').onsubmit = async e => { e.preventDefault(); try { await sync.renew($('#y-tk').value); if (ctx.alive()) { $('#y-tk').value = ''; draw(); } } catch (x) { if (ctx.alive()) yo(x.message); } };
  } else {
    if (sync.state.s === 'spento') yo(sync.state.msg);
    $('#y-form').oninput = () => { found = false; $('#y-go').textContent = 'Collega'; yo(''); };
    $('#y-form').onsubmit = async e => {
      e.preventDefault(); const b = $('#y-go'), k = $('#y-key').value, p = $('#y-p1').value; if (b.disabled) return; if (!k || !p) return yo('Incolla la chiave o il codice e scrivi la password.'); b.disabled = true; yo('Collego…');
      try {
        const r = await sync.connect(k, p, $('#y-p2').value, found); if (r.reload) return location.reload();
        if (r.found) { if (!ctx.alive()) return; found = true; b.textContent = 'Conferma: usa il profilo online'; yo('Ho trovato il tuo profilo online. Sostituisce i dati di questo dispositivo.'); } else { ctx.toast(r.created ? 'Profilo online creato' : 'Dispositivo collegato'); if (ctx.alive()) ctx.reload(); }
      } catch (x) { if (!x.kind) console.warn(x); if (ctx.alive()) yo(x.kind ? x.message : 'Collegamento non riuscito. Riprova.'); } finally { b.disabled = false; }
    };
  }
  let ask = null; const twice = (b, text) => { if (ask === b) { ask = null; return true; } ask = b; const old = b.textContent; b.textContent = text; setTimeout(() => { if (ask === b) ask = null; if (b.isConnected) b.textContent = old; }, 6000); };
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
    try { const x = await lock(exportAll(), p); if (!ctx.alive() || p !== $('#u-p1').value) return; file = new File([x], `blackglass-copia-${ymd(new Date())}.json`, { type: 'application/json' }); b.hidden = true; $('#u-send').hidden = false; out('Copia pronta. Tocca il pulsante e scegli "Salva su File" per metterla in iCloud Drive.'); }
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
    if (b.id === 'y-now') return void sync.run();
    if (b.id === 'y-code') { try { await navigator.clipboard.writeText(link); ctx.toast('Codice copiato. Non serve a nulla senza la password.'); } catch { ctx.toast('Non riesco a copiare. Riprova.'); } }
    if (b.id === 'y-off' && twice(b, 'Conferma: scollega')) { sync.stop(); ctx.toast('Dispositivo scollegato. I dati restano qui.'); ctx.reload(); }
    if (b.id === 'y-del' && twice(b, 'Conferma eliminazione')) { try { await sync.erase(); ctx.toast('Copia online eliminata. I dati restano sui dispositivi.'); if (ctx.alive()) ctx.reload(); } catch (e) { ctx.toast(e.message); } }
    if (b.id === 'u-del') { if (!del) { del = 1; b.textContent = 'Conferma eliminazione'; setTimeout(() => { if (del && b.isConnected) { del = 0; b.textContent = 'Elimina tutti i dati'; } }, 6000); return; } wipe(); location.hash = '#mercati'; location.reload(); }
  });
}
