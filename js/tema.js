// Prima del primo disegno, così l'aspetto chiaro non parte con un lampo nero.
if (/^#mini\//.test(location.hash)) document.documentElement.classList.add('mini');
try { if (JSON.parse(localStorage.getItem('sestante.v1')).theme === 'chiaro') document.documentElement.dataset.theme = 'chiaro'; } catch {}
// Chrome, Edge e Samsung Internet propongono l'installazione una volta sola, a volte prima che l'app sia pronta: la si tiene da parte per i pulsanti "Installa".
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.installEvent = e; dispatchEvent(new Event('installabile')); });
