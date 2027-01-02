// Lingue. I testi nascono in italiano nel codice e vengono tradotti mentre compaiono sullo schermo.
// js/lang/it.json è l'elenco dei testi, gli altri file hanno le traduzioni nello stesso ordine.
// `*` vale per una parte variabile. `~` all'inizio: la parte variabile può essere un testo anche se il resto è corto.
import { LANG } from './store.js';

let D = null, low = null, P = []; const memo = new Map(), WORD = /[A-Za-zÀ-ÿ]{2}/, ATTR = ['placeholder', 'aria-label', 'title', 'alt'];
export const missing = new Set(); // testi senza traduzione, utile nelle prove

export async function loadLang() {
  document.documentElement.lang = LANG; if (LANG === 'it') return;
  // tema.js li ha già chiesti prima ancora che il resto dell'app fosse letto.
  const [k, v] = await Promise.all(['it', LANG].map(async n => await window.testi?.[n] || fetch(`js/lang/${n}.json`).then(r => { if (!r.ok) throw Error(n); return r.json(); }))); delete window.testi;
  D = new Map(); low = new Map(); const rx = s => s.replace(/[.+?^${}()|[\]\\/]/g, '\\$&');
  k.forEach((key, i) => {
    const free = key[0] === '~', s = free ? key.slice(1) : key; if (!s.includes('*')) { D.set(s, v[i]); low.set(s.toLowerCase(), v[i]); const e = /\s*[,:]$/, c = s.replace(e, ''); if (c !== s && !low.has(c.toLowerCase())) low.set(c.toLowerCase(), v[i].replace(e, '')); return; }
    const parts = s.split('*'), size = parts.join('').replace(/[^\p{L}]/gu, '').length, any = free || size > 4;
    P.push({ size, long: parts.reduce((a, b) => b.length > a.length ? b : a), src: () => '^' + parts.map(rx).join(any ? '([^]*?)' : '([-+−]?[\\d.,\\s]*%?)') + '$', to: v[i] });
  });
  P.sort((a, b) => b.size - a.size); walk(document.documentElement);
  new MutationObserver(L => { for (const m of L) m.type === 'childList' ? m.addedNodes.forEach(walk) : m.type === 'characterData' ? text(m.target) : m.target.closest('[translate=no]') || attr(m.target, m.attributeName); })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
}

const lower = s => s[0].toLowerCase() + s.slice(1);
function find(s) {
  let r = D.get(s); if (r != null) return r;
  r = low.get(s.toLowerCase()); if (r != null) return /\p{Ll}/u.test(s[0]) ? lower(r) : r;
  const more = /[.!?:] \p{Lu}/u.test(s); // più frasi: i modelli corti prenderebbero dentro anche le altre
  for (const p of P) {
    if (!s.includes(p.long) || more && p.size < 15) continue; const m = s.match(p.re ??= new RegExp(p.src())); if (!m || p.size < 15 && m.slice(1).some(x => x.length > 48)) continue; let i = 0;
    return /\$\d/.test(p.to) ? p.to.replace(/\$(\d)/g, (_, n) => t(m[n])) : p.to.replace(/\*/g, () => t(m[++i] ?? ''));
  }
  const a = s.match(/^([^\p{L}]+)(\p{L}[^]*)$/u); if (a) { const x = t(a[2]); if (x !== a[2]) return a[1] + x; }
  // Niente di uguale: si traduce a pezzi, prima per frasi, poi per parti separate da punti, virgole e numeri.
  for (const e of [/((?<=[.!?:]) (?=\p{Lu}))/u, /( · )/, /([:,] )/]) {
    const L = s.split(e); if (L.length < 2) continue; const T = L.map((x, i) => i % 2 ? x : t(x)); if (T.some((x, i) => x !== L[i])) return T.join('');
  }
  const z = s.match(/^(.*?[\p{L})])([,:]?\s[^\p{Ll}]*)$/u) || s.match(/^(.*\p{L})(\s*[^\p{L}]+)$/u); if (z) { const x = t(z[1]); if (x !== z[1]) return x + z[2]; }
  return null;
}
export function t(s) {
  if (!D || !WORD.test(s ?? '')) return s; s = String(s); const c = memo.get(s); if (c != null) return c;
  const [, a, b, z] = s.match(/^(\s*)([^]*?)(\s*)$/), k = b.replace(/\s+/g, ' '), r = find(k); if (r == null) missing.add(k);
  const out = r == null ? s : a + r + z; if (memo.size > 6000) memo.clear(); memo.set(s, out); return out;
}

const done = new WeakMap();
function text(n) { const v = n.data; if (done.get(n) === v || /^(SCRIPT|STYLE|TEXTAREA|TITLE)$/.test(n.parentNode?.nodeName)) return; const r = n.parentNode?.closest('[translate=no]') ? v : t(v); done.set(n, r); if (r !== v) n.data = r; }
const seen = new WeakMap();
function attr(e, a) { const v = e.getAttribute(a); if (!v) return; let m = seen.get(e); if (!m) seen.set(e, m = {}); if (m[a] === v) return; const r = t(v); m[a] = r; if (r !== v) e.setAttribute(a, r); }
function walk(n) {
  if (n.nodeType === 3) return text(n); if (n.nodeType !== 1 || n.closest('[translate=no]')) return;
  const w = document.createTreeWalker(n, 5); for (let x = w.currentNode; x; x = w.nextNode()) x.nodeType === 3 ? text(x) : x.attributes.length && ATTR.forEach(a => x.hasAttribute(a) && attr(x, a));
}

// Parole con cui si fanno domande e si danno comandi, riportate a quelle italiane che l'app riconosce.
const ASK = {
  en: { 'inflation|gdp|unemployment|public debt': 'inflazione', 'beat the market|benchmark|beating the market': 'batto il mercato', 'rebalance|optimize|optimise': 'ottimizz', 'strongest currency|strong currency|currency strength|weakest currency': 'valuta forte', 'overvalued|undervalued|fair value|worth': 'sopravvalut', 'seasonality|best month|worst month': 'stagionalit', 'realized gains|realised gains|journal|my trades': 'diario', 'what is|what are|what does|meaning|explain|define': 'cos\'e', 'portfolio|my stocks|my money': 'portafoglio', 'savings plan|dca': 'pac', 'risk|how much can i lose': 'rischi', 'rate|rates|ecb|bond yield': 'tassi', best: 'miglior', worst: 'peggior', 'market|markets|stock market': 'mercati', 'crypto|cryptos|cryptocurrency': 'crypto', ' or | and |compare|versus|better': ' vs ', news: 'notizie', 'earnings|results|estimates': 'utili', 'analyze|analyse|analysis|expensive|cheap|valuation|dividend|worth buying|analysts|report': 'analizza', today: 'oggi', gold: 'oro', silver: 'argento', oil: 'petrolio' },
  es: { 'inflacion|pib|paro|desempleo|deuda publica': 'inflazione', 'bato al mercado|batir al mercado|mejor que el mercado': 'batto il mercato', 'reequilibrar|optimizar|optimiza': 'ottimizz', 'divisa fuerte|divisa mas fuerte|moneda mas fuerte|fuerza de las divisas|moneda fuerte': 'valuta forte', 'sobrevalorada|infravalorada|valor justo|sobrevalorado|infravalorado': 'sopravvalut', 'estacionalidad|mejor mes|peor mes': 'stagionalit', 'ganancias realizadas|mis operaciones': 'diario', 'que es|que son|que significa|explica|definicion': 'cos\'e', 'cartera|mis titulos|mi dinero': 'portafoglio', 'plan de aportaciones|aportacion': 'pac', 'riesgo|cuanto puedo perder': 'rischi', 'tipos|tipo de interes|bce': 'tassi', 'mejor|mejores': 'miglior', 'peor|peores': 'peggior', 'mercado|mercados|bolsa': 'mercati', 'cripto|criptos|crypto': 'crypto', ' o | y |compara|frente a': ' vs ', 'noticia|noticias': 'notizie', 'beneficios|resultados|estimaciones': 'utili', 'analiza|analisis|caro|cara|barato|valoracion|dividendo|conviene|analistas|informe': 'analizza', hoy: 'oggi', oro: 'oro', plata: 'argento', petroleo: 'petrolio' },
  fr: { 'inflation|pib|chomage|dette publique': 'inflazione', 'bats le marche|battre le marche|mieux que le marche': 'batto il mercato', 'reequilibrer|optimiser|optimise': 'ottimizz', 'devise forte|devise la plus forte|force des devises|monnaie la plus forte': 'valuta forte', 'surevaluee|sous-evaluee|juste valeur|surevalue|sous-evalue': 'sopravvalut', 'saisonnalite|meilleur mois|pire mois': 'stagionalit', 'gains realises|mes operations|journal': 'diario', 'qu\'est-ce|que signifie|explique|definition|c\'est quoi': 'cos\'e', 'portefeuille|mes titres|mon argent': 'portafoglio', 'plan d\'epargne|versement': 'pac', 'risque|combien puis-je perdre': 'rischi', 'taux|bce': 'tassi', 'meilleur|meilleurs|meilleures': 'miglior', 'pire|pires': 'peggior', 'marche|marches|bourse': 'mercati', 'crypto|cryptos': 'crypto', ' ou | et |compare|contre': ' vs ', 'actualite|actualites|nouvelles': 'notizie', 'benefices|resultats|estimations': 'utili', 'analyse|cher|chere|valorisation|dividende|analystes|rapport': 'analizza', 'aujourd\'hui': 'oggi', 'l\'or|de l\'or': 'oro', argent: 'argento', petrole: 'petrolio' },
};
const flat = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, '\'');
export const ask = s => { if (!ASK[LANG]) return s; const n = ' ' + flat(s).replace(/[?!.,;:¿¡"«»]/g, ' ') + ' ', add = Object.entries(ASK[LANG]).filter(([k]) => k.split('|').some(w => n.includes(w[0] === ' ' ? w : ` ${w} `))).map(x => x[1]); return add.length ? `${s} ${add.join(' ')} ` : s; };
export const TABW = {
  en: { report: 'rapporto', earnings: 'utili', estimates: 'utili', analysis: 'analisi', seasonality: 'analisi', risk: 'analisi', competitors: 'concorrenti', chart: 'grafico', news: 'notizie', data: 'dati', profile: 'profilo', analysts: 'analisti', financials: 'bilancio', filings: 'documenti', trades: 'scambi' },
  es: { informe: 'rapporto', beneficios: 'utili', estimaciones: 'utili', 'análisis': 'analisi', riesgo: 'analisi', competidores: 'concorrenti', 'gráfico': 'grafico', noticias: 'notizie', datos: 'dati', perfil: 'profilo', analistas: 'analisti', cuentas: 'bilancio', documentos: 'documenti', operaciones: 'scambi', libro: 'book' },
  fr: { rapport: 'rapporto', 'bénéfices': 'utili', estimations: 'utili', analyse: 'analisi', risque: 'analisi', concurrents: 'concorrenti', graphique: 'grafico', 'actualités': 'notizie', 'données': 'dati', profil: 'profilo', analystes: 'analisti', comptes: 'bilancio', documents: 'documenti', 'échanges': 'scambi', carnet: 'book' },
}[LANG] || {};
