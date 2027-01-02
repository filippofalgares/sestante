// Prepara una pubblicazione: numero di versione in sw.js e js/store.js, impronta di ogni file in sw.js.
//   node strumenti/versione.mjs            passa alla versione seguente
//   node strumenti/versione.mjs impronte   rifà solo le impronte, stessa versione
//   node strumenti/versione.mjs controlla  non cambia niente: errore se qualcosa non torna
import { readFileSync as leggi, writeFileSync as scrivi, readdirSync as elenco } from 'node:fs';
import { createHash } from 'node:crypto';

process.chdir(new URL('..', import.meta.url).pathname);
const modo = process.argv[2] || 'nuova'; if (!['nuova', 'impronte', 'controlla'].includes(modo)) throw Error('Usa: nuova, impronte o controlla');
let sw = leggi('sw.js', 'utf8'), store = leggi('js/store.js', 'utf8');
const V = +sw.match(/^const V = 'sestante-(\d+)';$/m)[1], VER = +store.match(/^export const VER = (\d+);$/m)[1]; if (V !== VER) throw Error(`Versioni diverse: sw.js ${V}, store.js ${VER}`);
const n = modo === 'nuova' ? V + 1 : V;
if (modo === 'nuova') { store = store.replace(/^export const VER = \d+;$/m, `export const VER = ${n};`); sw = sw.replace(/^const V = .*$/m, `const V = 'sestante-${n}';`); }
const riga = sw.match(/^const F = \{.*\};$/m)[0], nomi = [...riga.matchAll(/'([^']+)': '/g)].map(m => m[1]);
// Un file dell'app non elencato non funzionerebbe senza rete.
const mancano = [...elenco('js').filter(f => f.endsWith('.js')).map(f => 'js/' + f), ...elenco('js/lang').map(f => 'js/lang/' + f)].filter(f => !nomi.includes(f)); if (mancano.length) throw Error('Da aggiungere a F in sw.js: ' + mancano.join(', '));
if (modo === 'nuova') scrivi('js/store.js', store);
const nuova = `const F = { ${nomi.map(f => `'${f}': '${createHash('sha256').update(leggi(f)).digest('hex').slice(0, 10)}'`).join(', ')} };`;
if (modo === 'controlla') { if (nuova !== riga) throw Error('Impronte non aggiornate: esegui node strumenti/versione.mjs impronte'); console.log(`Versione ${n}: tutto in ordine, ${nomi.length} file.`); }
else { scrivi('sw.js', sw.replace(riga, () => nuova)); console.log(`Versione ${n}, ${nomi.length} file.`); }
