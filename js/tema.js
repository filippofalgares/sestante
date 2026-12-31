// Prima del primo disegno, così l'aspetto chiaro non parte con un lampo nero.
try { if (JSON.parse(localStorage.getItem('sestante.v1')).theme === 'chiaro') document.documentElement.dataset.theme = 'chiaro'; } catch {}
