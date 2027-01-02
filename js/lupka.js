/* Przybliżanie strony albumu: szczypanie palcami, Ctrl+kółko albo gest na gładziku i przyciski +/−.
   Przybliżony widok przesuwa się przeciąganiem i nie przewraca kartek. Skalujemy całą scenę jednym
   przekształceniem, więc jest tanio także na starym komputerze. */
(() => {
  const strefa = document.getElementById('strefa'), scena = document.getElementById('scena'), MAX = 3.5;
  let z = 1, x = 0, y = 0, palce = new Map(), start = null, przesuniete = false, zegar = 0;

  const panel = document.createElement('div');
  panel.className = 'lupka';
  panel.innerHTML = '<button type="button" data-z="1.4" aria-label="Przybliż">+</button><button type="button" data-z="0.714" aria-label="Oddal">−</button><button type="button" data-z="0" hidden>Cała strona</button>';
  document.getElementById('album').append(panel);
  const cala = panel.lastElementChild;

  // większe miniatury dopiero, gdy ktoś naprawdę przybliży
  function ostrzej() {
    for (const o of scena.querySelectorAll('img[src*="=w640"]')) o.src = o.src.replace('=w640', '=w1600');
    for (const o of scena.querySelectorAll('img[data-plik$="=w640"]')) window.Pliki.ustaw(o, o.dataset.plik.replace('=w640', '=w2048'));
  }
  function ustaw() {
    const w = strefa.clientWidth, h = strefa.clientHeight;
    z = Math.max(1, Math.min(MAX, z));
    x = Math.max(w * (1 - z), Math.min(0, x)); y = Math.max(h * (1 - z), Math.min(0, y));
    if (z < 1.02) { z = 1; x = 0; y = 0; }
    scena.style.transformOrigin = '0 0';
    scena.style.transform = z === 1 ? '' : `translate(${x}px, ${y}px) scale(${z})`;
    cala.hidden = z === 1;
    document.body.classList.toggle('przyblizone', z > 1);
    if (z > 1.5) ostrzej();
  }
  // przybliża wokół punktu (cx, cy), który zostaje pod palcem albo kursorem
  function skaluj(nowe, cx, cy) {
    nowe = Math.max(1, Math.min(MAX, nowe));
    x = cx - (cx - x) * nowe / z; y = cy - (cy - y) * nowe / z; z = nowe; ustaw();
  }
  const zeruj = () => { if (z !== 1) { z = 1; ustaw(); } };
  const mozna = () => document.body.dataset.widok === 'album' && !document.querySelector('.okno') && !document.body.classList.contains('w-ruchu') && !document.body.classList.contains('ozdabia');

  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const k = Number(b.dataset.z);
    // płynny dojazd tylko po przyciskach; palce, kółko i przeciąganie reagują od razu
    scena.classList.add('plynnie'); clearTimeout(zegar); zegar = setTimeout(() => scena.classList.remove('plynnie'), 260);
    if (!k) zeruj(); else skaluj(z * k, strefa.clientWidth / 2, strefa.clientHeight / 2);
  });
  addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !(z > 1)) return;
    if (!mozna() || !document.getElementById('album').contains(e.target)) return;
    e.preventDefault();
    if (e.ctrlKey) skaluj(z * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 120), e.clientX, e.clientY);
    else { x -= e.deltaX; y -= e.deltaY; ustaw(); }
  }, { passive: false });
  // Safari na Macu i iPhonie ma własne gesty szczypania, które powiększałyby całą stronę
  for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, (e) => { if (strefa.contains(e.target)) e.preventDefault(); }, { passive: false });

  // Nasłuchujemy przed mechanizmem kartek (faza przechwytywania) i zabieramy mu gest, gdy chodzi o przybliżanie.
  const odleglosc = () => { const [a, b] = [...palce.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  document.addEventListener('pointerdown', (e) => {
    if (!strefa.contains(e.target) || !mozna()) return;
    if (e.isPrimary) { palce.clear(); przesuniete = false; }
    palce.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (palce.size === 2) {
      e.stopPropagation();
      // pierwszy palec mógł już zacząć przewracać kartkę albo przytrzymywać zdjęcie
      strefa.dispatchEvent(new PointerEvent('pointercancel', { pointerId: [...palce.keys()][0], bubbles: false }));
      const o = odleglosc(); start = { d: o.d || 1, z, px: (o.x - x) / z, py: (o.y - y) / z }; przesuniete = true;
    } else if (z > 1) { e.stopPropagation(); start = { x: e.clientX - x, y: e.clientY - y, x0: e.clientX, y0: e.clientY }; }
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!palce.has(e.pointerId)) return;
    palce.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (palce.size === 2) {
      e.stopPropagation();
      const o = odleglosc(); z = Math.max(1, Math.min(MAX, start.z * o.d / start.d)); x = o.x - start.px * z; y = o.y - start.py * z; ustaw();
    } else if (z > 1 && start && 'x0' in start) {
      e.stopPropagation();
      if (!przesuniete && Math.hypot(e.clientX - start.x0, e.clientY - start.y0) < 8) return;
      przesuniete = true; x = e.clientX - start.x; y = e.clientY - start.y; ustaw();
    }
  }, true);
  const koniec = (e) => {
    if (!e.isTrusted || !palce.delete(e.pointerId)) return;
    if (palce.size === 1 && z > 1) { const [p] = palce.values(); start = { x: p.x - x, y: p.y - y, x0: p.x, y0: p.y }; }
  };
  document.addEventListener('pointerup', koniec, true);
  document.addEventListener('pointercancel', koniec, true);
  // po przesunięciu albo szczypnięciu puszczenie palca nie może otworzyć zdjęcia
  document.addEventListener('click', (e) => { if (przesuniete && strefa.contains(e.target)) { przesuniete = false; e.stopPropagation(); e.preventDefault(); } }, true);

  window.Lupka = { zeruj, skala: () => z };
})();
