// Prima del primo disegno, così l'aspetto chiaro non parte con un lampo nero.
if (/^#mini\//.test(location.hash)) document.documentElement.classList.add('mini');
try { if (JSON.parse(localStorage.getItem('sestante.v1')).theme === 'chiaro') document.documentElement.dataset.theme = 'chiaro'; } catch {}
// Chrome ed Edge propongono l'installazione una volta sola, a volte prima che l'app sia pronta: sul computer la si tiene da parte per il pulsante nel menu.
addEventListener('beforeinstallprompt', e => { if (innerWidth >= 1000) { e.preventDefault(); window.installEvent = e; } });
