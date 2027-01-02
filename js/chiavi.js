// "Attiva tutta l'app": dove prendere le due chiavi gratuite, dove incollarle e cosa si accende con ciascuna.
import { S, save, h } from './store.js';
import { testKeys, clearCache, bus } from './api.js';
import { $, $$, put, panel } from './views.js';

const PASSI = [
  { k: 'fh', n: 'Finnhub', url: 'https://finnhub.io/register', dove: 'Crea l\'account gratuito con la tua email. La chiave compare nella prima pagina, sotto "API Key".', cosa: ['Prezzi di azioni ed ETF dal vivo', 'Notizie', 'Bilanci, P/E nel tempo e Valutazione', 'Calendario degli utili'] },
  { k: 'td', n: 'Twelve Data', url: 'https://twelvedata.com/register', dove: 'Crea l\'account gratuito con la tua email. Nel menu apri "API Keys" e copia la chiave.', cosa: ['Grafici di azioni, ETF e cambi', 'Risk management', 'Stagionalità, confronti e prove sul passato'] },
];

export async function chiavi(ctx) {
  ctx.title('Attiva tutta l\'app');
  const ok = k => !!S.keys[k], n = () => PASSI.filter(p => ok(p.k)).length;
  ctx.el.innerHTML = h`<section class="banner"><h2>Attiva tutta l'app<small id="k-n"></small></h2><div class="pad"><p id="k-t"></p><div class="due" aria-hidden="true"><i></i><i></i></div></div></section>
    <div class="grid">${PASSI.map((p, i) => panel(`Passo ${i + 1} di 2: ${p.n}`, h`<div id="p-${p.k}"></div>`, h`<span id="s-${p.k}"></span>`))}</div>
    <section class="after"><p class="note">Il piano gratuito basta. Le chiavi restano su questo dispositivo e vanno solo al sito che le ha date: non mandarle a nessuno. Le chiavi facoltative, per gli aerei e per l'assistente, sono nelle Impostazioni.</p></section>`;
  const head = () => {
    const c = n(); $('#k-n').textContent = `${c} su 2`;
    $$('.due i', ctx.el).forEach((e, i) => e.classList.toggle('on', i < c));
    put($('#k-t'), c === 2 ? h`<b>Tutto attivo.</b> <span>L'app ora usa dati veri e aggiornati.</span><br><a class="btn main" href="#mercati">Apri i mercati</a>` : h`${c ? 'Ne manca una: completa il passo rimasto.' : 'Ora vedi dati di esempio. Servono due chiavi gratuite, una per i prezzi e una per i grafici: bastano pochi minuti.'}`);
  };
  const step = p => {
    $('#s-' + p.k).textContent = ok(p.k) ? '✓ attiva' : 'da fare';
    $('#p-' + p.k).innerHTML = h`<ol class="steps"><li><span>${p.dove}</span><br><a class="btn" href="${p.url}" target="_blank" rel="noopener">Apri ${p.n} ↗</a></li>
      <li><span>Torna qui, incolla la chiave e tocca Salva.</span><form class="kf" data-key="${p.k}"><label class="vh" for="k-${p.k}">Chiave ${p.n}</label><input class="in" id="k-${p.k}" type="password" value="${S.keys[p.k]}" placeholder="Incolla qui la chiave" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn main">Salva</button></form><p class="note" id="r-${p.k}" role="status"></p></li></ol>
      <h3 class="hd">Cosa si attiva</h3><ul class="cosa">${p.cosa.map(c => h`<li>${c}</li>`)}</ul>`;
  };
  PASSI.forEach(step); head();
  ctx.el.onsubmit = async e => {
    e.preventDefault();
    const k = e.target.dataset.key, out = $('#r-' + k), v = $('#k-' + k).value.trim().replace(/\s/g, '');
    if (!v) { out.textContent = 'Incolla prima la chiave.'; return; }
    const was = S.keys[k]; S.keys[k] = v; out.textContent = 'Provo la chiave…';
    const r = (await testKeys())[k] || '';
    // Una chiave sbagliata non spegne i dati di esempio: resta quella di prima.
    if (/non valida|vuota/.test(r)) { if (S.keys[k] === v) S.keys[k] = was; if (ctx.alive()) out.textContent = 'Questa chiave non è valida. Controlla di averla copiata tutta.'; return; }
    save(); clearCache(); bus.dispatchEvent(new CustomEvent('chiavi'));
    if (!ctx.alive()) return;
    step(PASSI.find(p => p.k === k)); head(); $('#r-' + k).textContent = r === 'Funziona' ? 'Funziona' : `Chiave salvata. ${r}`;
    if (n() === 1) $('#k-' + PASSI.find(p => !ok(p.k)).k).scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  ctx.leave(() => { ctx.el.onsubmit = null; });
}
