// Installazione su Android, Windows, iPhone, iPad e Mac. Il browser installa l'app dal sito: niente file da scaricare a mano.
import { h, raw } from './store.js';
import { $, panel } from './views.js';

const msg = t => h`<p class="note">${t}</p>`, UA = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
export const DEV = /Android/.test(UA) ? 'android' : /iPhone|iPod|iPad/.test(UA) || (/Macintosh/.test(UA) && touch) ? 'iphone' : /Macintosh/.test(UA) ? 'mac' : /Windows/.test(UA) ? 'windows' : 'altro';
// Le app di messaggi e social aprono i link in un browser interno, che non sa installare nulla.
const INTERNO = /; wv\)|FBAN|FBAV|Instagram|Line\//.test(UA), EDGE = /Edg/.test(UA), CHROME = /Chrome\//.test(UA) && !EDGE && !/SamsungBrowser|OPR\//.test(UA), SAMSUNG = /SamsungBrowser/.test(UA), FIREFOX = /Firefox/.test(UA);
export const installed = () => !!navigator.standalone || matchMedia('(display-mode:standalone),(display-mode:window-controls-overlay)').matches;
// Apre la richiesta del browser. Vale una volta sola: poi serve un nuovo evento. Dice se la persona ha accettato.
export async function chiedi() { const e = window.installEvent; if (!e) return false; window.installEvent = null; try { await e.prompt(); return (await e.userChoice).outcome === 'accepted'; } catch { return false; } }

const LINK = location.href.split(/[?#]/)[0].replace(/index\.html$/, ''), QR = 'https://filippofalgares.github.io/sestante/';
const PASSI = {
  android: ['Android', 'telefono e tablet', [['Apri il link di Blackglass in Chrome.'], ['Tocca il menu con i tre puntini, in alto a destra.'], ['Scegli "Installa app" o "Aggiungi a schermata Home", poi conferma con Installa.'], ['Apri Blackglass dalla nuova icona, come le altre app.']]],
  windows: ['Windows', 'PC con Windows 10 o 11', [['Apri il link di Blackglass in Microsoft Edge, che è già nel PC, oppure in Chrome.'], ['Premi l\'icona di installazione a destra nella barra dell\'indirizzo.'], ['Se non la vedi: in Edge apri il menu con i tre puntini, Altri strumenti, App, "Installa questo sito come app". In Chrome: tre puntini, "Trasmetti, salva e condividi", "Installa pagina come app".'], ['Conferma. Blackglass compare nel menu Start: da lì puoi aggiungerla alla barra delle applicazioni o al desktop.']]],
  iphone: ['iPhone e iPad', '', [['Apri il link di Blackglass in Safari.'], ['Tocca Condividi, poi "Aggiungi alla schermata Home".'], ['Apri Blackglass dalla nuova icona e inserisci lì le chiavi.']]],
  mac: ['Mac', '', [['In Safari (macOS Sonoma 14 o più recente) apri File nella barra dei menu e scegli "Aggiungi al Dock".'], ['Con un Mac meno recente usa Chrome: premi l\'icona di installazione a destra nella barra dell\'indirizzo.'], ['Apri Blackglass dal Dock o dalle applicazioni.']]],
};
const qui = () => {
  const testa = (t, s) => h`<div class="qui"><img src="icons/192.png" alt="" width="52" height="52"><p><b>${t}</b><br><small>${s}</small></p></div>`;
  if (installed()) return h`${testa('Blackglass è installata', 'La stai usando come app. Gli aggiornamenti arrivano da soli.')}`;
  if (window.installEvent) return h`${testa('Pronta da installare', 'Gratis, pesa pochi MB e si aggiorna da sola.')}<div class="acts pad" style="margin:0;padding-top:0"><button class="btn main" id="i-go">Installa Blackglass</button></div>`;
  if (INTERNO) return h`${testa('Apri il link nel browser', 'Questa pagina è dentro un\'altra app, che non può installare nulla.')}${msg('Copia il link qui sotto e aprilo in Chrome, oppure usa il menu di questa finestra e scegli "Apri nel browser".')}`;
  const t = DEV === 'android' && SAMSUNG ? 'Tocca l\'icona di installazione nella barra dell\'indirizzo. Se non la vedi, apri il link in Chrome.'
    : DEV === 'android' && FIREFOX ? 'In Firefox apri il menu con i tre puntini e cerca Installa o "Aggiungi a schermata Home". Se non lo trovi, apri il link in Chrome.'
      : DEV === 'windows' && !EDGE && !CHROME ? 'Con questo browser l\'installazione può non esserci: apri il link in Microsoft Edge o in Chrome.'
        : 'Segui i passi qui sotto. Se l\'hai già installata, aprila dalla sua icona.';
  return h`${testa('Installa Blackglass', 'Gratis, pesa pochi MB e si aggiorna da sola.')}${msg(t)}`;
};

export async function installa(ctx) {
  ctx.title('Installa l\'app'); const ordine = Object.keys(PASSI).sort((a, b) => (b === DEV) - (a === DEV));
  ctx.el.innerHTML = h`<div class="grid">${panel('Su questo dispositivo', raw('<div id="i-q"></div>'))}
    ${ordine.map(k => { const [n, d, L] = PASSI[k]; return panel(n, h`<ol class="steps">${L.map(([s]) => h`<li>${s}</li>`)}</ol>`, k === DEV ? 'questo dispositivo' : d); })}
    ${panel('Su un altro dispositivo', h`${LINK === QR ? h`${msg('Inquadra il codice con la fotocamera del telefono, oppure manda il link.')}<img class="qr" src="icons/qr.svg" alt="Codice QR con il link di Blackglass">` : msg('Apri questo link sull\'altro dispositivo.')}<p class="note" translate="no" style="user-select:all;overflow-wrap:anywhere">${LINK}</p><div class="acts pad" style="margin:0;padding-top:0"><button class="btn" id="i-c">Copia il link</button>${navigator.share ? h`<button class="btn" id="i-s">Condividi</button>` : ''}</div>${msg('Il link non contiene chiavi né dati tuoi.')}`)}
    ${panel('I tuoi dati', h`${msg('Liste, portafoglio e chiavi non passano da soli da un dispositivo all\'altro. Nell\'app nuova apri Profilo e collega i dispositivi, oppure ripristina una copia.')}<div class="acts pad" style="margin:0;padding-top:0"><a class="btn" href="#profilo">Apri il profilo</a></div>`)}</div>
    <section><p class="note">Blackglass non è nel Play Store né nel Microsoft Store: la installa il browser direttamente dal sito. Per toglierla si disinstalla come le altre app.</p></section>`;
  const box = $('#i-q', ctx.el), draw = () => { if (ctx.alive()) box.innerHTML = qui(); }; draw();
  const on = (e, f) => { addEventListener(e, f); ctx.leave(() => removeEventListener(e, f)); }; on('installabile', draw);
  const fatto = () => { if (ctx.alive()) box.innerHTML = h`<div class="qui"><img src="icons/192.png" alt="" width="52" height="52"><p><b>Installazione avviata</b><br><small>Tra poco trovi Blackglass tra le app. Aprila dalla sua icona.</small></p></div>`; }; on('appinstalled', fatto);
  ctx.click(async t => {
    if (t.id === 'i-go') await chiedi() ? fatto() : draw();
    if (t.id === 'i-c') try { await navigator.clipboard.writeText(LINK); ctx.toast('Copiato'); } catch { ctx.toast('Tieni premuto il link per copiarlo.'); }
    if (t.id === 'i-s') navigator.share({ title: 'Blackglass', url: LINK }).catch(() => {});
  });
}

// Invito in basso, solo quando il browser può installare davvero. Chi lo chiude non lo vede più.
const NO = 'sestante.noinst', zitto = () => { try { localStorage.setItem(NO, '1'); } catch {} };
export function invita() {
  try { if (localStorage.getItem(NO)) return; } catch {} if (installed() || !window.installEvent || document.getElementById('ibar')) return;
  const b = document.createElement('div'); b.id = 'ibar'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Installa l\'app');
  b.innerHTML = h`<img src="icons/192.png" alt="" width="36" height="36"><span><b translate="no">Blackglass</b><small>${DEV === 'android' ? 'Installala sul telefono' : 'Installala sul computer'}</small></span><button class="btn main">Installa</button><button class="btn no" aria-label="Chiudi">×</button>`;
  document.querySelector('nav').before(b); const via = () => b.remove(); addEventListener('appinstalled', via, { once: true });
  const [si, no] = b.querySelectorAll('button'); si.onclick = () => { via(); chiedi().then(ok => { if (!ok) zitto(); }); }; no.onclick = () => { zitto(); via(); };
}
