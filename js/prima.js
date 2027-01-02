// Mostra subito l'ultima schermata Mercati, com'era alla chiusura, mentre il resto dell'app si carica. La scrive main.js, che poi la sostituisce.
try {
  const p = JSON.parse(localStorage.getItem('sestante.prima')), s = JSON.parse(localStorage.getItem('sestante.v1')), r = document.documentElement;
  if (p && s && /^(#mercati)?$/.test(location.hash) && p.k === [s.theme === 'chiaro' ? 'chiaro' : 'scuro', s.lang || 'it', innerWidth, innerHeight, +!(s.keys?.fh || s.keys?.td)].join()) {
    r.classList.add(...p.r); if (p.vh) r.style.setProperty('--vh', p.vh); document.body.className = p.b;
    document.querySelector('nav>a[href="#mercati"]')?.setAttribute('aria-current', 'page');
    for (const i in p.h) { const e = document.getElementById(i); if (e) { e.innerHTML = p.h[i]; e.setAttribute('translate', 'no'); e.dataset.prima = ''; } }
  }
} catch {}
