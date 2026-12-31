/* Narzędzia ozdabiania: kadr, kształt i wklejenie, gotowe układy, papier, pisak i linie pomocnicze.
   Doczytywane przez js/ozdabianie.js tylko na komputerze z kluczem; wygląd stron rysuje album.js. */
(() => {
  const { $, $$, wezel, miedzy, FILMY } = Silnik;
  const dodatek = window.Ozdabianie.dodatek;
  const okragle = (v) => +v.toFixed(4);
  const ik = (d) => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IK = {
    kadr: ik('<path d="M7 2v15h15M2 7h15v15"/>'),
    ksztalt: ik('<path d="M12 20C4 14 2 11 3 7.500 4.500 3 10 4 12 8c2-4 7.500-5 9-.500C22 11 20 14 12 20z"/>'),
    wklejenie: ik('<rect x="4" y="6" width="16" height="14"/><path d="M2 8l6-6M16 2l6 6"/>'),
    pisak: ik('<path d="M4 20l1-4L16.500 4.500a2.100 2.100 0 013 3L8 19z"/><path d="M14 7l3 3"/>'),
    uklad: ik('<rect x="3" y="4" width="8" height="16" rx="1"/><rect x="14" y="4" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="6" rx="1"/>'),
    papier: ik('<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/>')
  };
  // obrót punktu o kąt w stopniach
  const obrot = (x, y, kat) => { const c = Math.cos(kat * Math.PI / 180), s = Math.sin(kat * Math.PI / 180); return [x * c - y * s, x * s + y * c]; };
  const skalaStrony = (el) => { const r = el.getBoundingClientRect(); return { r, k: r.width / el.offsetWidth || 1 }; };
  const rzeczZdjecia = (w) => FILMY.get(w.wezel.dataset.film) || {};

  // ---------- kadr: przesuwanie i przybliżanie zdjęcia w ramce ----------
  const KADR = { kx: .5, ky: .36, kz: 1 };
  function kadruj(api) {
    const w = api.wybrane(); if (!w || w.co !== 'el') return;
    const { s, i } = w, e = () => s.m.el[i];
    const wezly = () => { const foto = $(`[data-r="el:${i}"]`, s.el), odb = $('.odbitka', foto), mini = $('.mini', odb); return { foto, odb, mini, img: $('img', mini) }; };
    const pocz = wezly();
    if (!pocz.img) return api.powiedz('Poczekaj, aż zdjęcie się wczyta.');
    api.panel(null);
    const przed = api.przed();
    const duch = wezel('<div class="oz-duch-kadr"><img alt="" draggable="false" referrerpolicy="no-referrer"></div>'), rama = wezel('<div class="oz-kadr-rama"></div>');
    const pasek = wezel('<div class="oz-kadr" role="toolbar" aria-label="Kadrowanie"><span>Przesuń zdjęcie w ramce</span><label><b aria-hidden="true">−</b><input type="range" min="1" max="4" step="0.01" aria-label="Przybliżenie zdjęcia"><b aria-hidden="true">+</b></label><button type="button" class="oz-guzik oz-od-nowa">Od nowa</button><button type="button" class="oz-guzik oz-gotowe">Gotowe</button></div>');
    const suwak = $('input', pasek), obraz = $('img', duch);
    obraz.src = pocz.img.getAttribute('src');
    api.warstwa.append(duch, rama, pasek);
    const teraz = () => { const q = e(); return { kx: q.kx === undefined ? KADR.kx : +q.kx, ky: q.ky === undefined ? KADR.ky : +q.ky, kz: +q.kz || 1 }; };
    // wielkość i miejsce okienka zdjęcia na ekranie oraz całego zdjęcia w tym okienku
    function geometria() {
      const { foto, odb, mini, img } = wezly();
      let x = 0, y = 0; for (let q = mini; q && q !== odb; q = q.offsetParent) { x += q.offsetLeft; y += q.offsetTop; }
      const W = mini.offsetWidth, H = mini.offsetHeight, f = rzeczZdjecia({ wezel: foto }), iw = img.naturalWidth || f.w || 4, ih = img.naturalHeight || f.h || 3;
      const skala = Math.max(W / iw, H / ih), { r, k } = skalaStrony(s.el), kat = +e().r || 0;
      const sx = r.left + (foto.offsetLeft + odb.offsetWidth / 2) * k, sy = r.top + (foto.offsetTop + odb.offsetHeight / 2) * k;
      // punkt odbitki (w jej pikselach) -> ekran
      const naEkran = (u, v) => { const [a, b] = obrot(u - odb.offsetWidth / 2, v - odb.offsetHeight / 2, kat); return [sx + a * k, sy + b * k]; };
      return { W, H, IW: iw * skala, IH: ih * skala, x, y, k, kat, naEkran };
    }
    const postaw = (el, g, l, t, w_, h) => {
      const [cx, cy] = g.naEkran(l + w_ / 2, t + h / 2);
      Object.assign(el.style, { left: `${cx - w_ * g.k / 2}px`, top: `${cy - h * g.k / 2}px`, width: `${w_ * g.k}px`, height: `${h * g.k}px`, transform: `rotate(${g.kat}deg)` });
    };
    function rysuj() {
      const g = geometria(), { kx, ky, kz } = teraz();
      // object-position i przybliżenie z tym samym punktem: lewy brzeg to kx · (szerokość okienka − szerokość zdjęcia)
      postaw(duch, g, g.x + kx * (g.W - kz * g.IW), g.y + ky * (g.H - kz * g.IH), kz * g.IW, kz * g.IH);
      postaw(rama, g, g.x, g.y, g.W, g.H);
      suwak.value = kz;
    }
    function ustaw(v) {
      const q = e(), n = { ...teraz(), ...v };
      q.kx = okragle(miedzy(0, n.kx, 1)); q.ky = okragle(miedzy(0, n.ky, 1)); q.kz = okragle(miedzy(1, n.kz, 4));
      const { odb } = wezly();
      for (const [a, b] of Object.entries(Album.kadr(q))) odb.style.setProperty(a, b);
      rysuj();
    }
    // przesunięcie o piksele ekranu: zdjęcie idzie za kursorem jeden do jednego, także obrócone
    function przesun(dx, dy, od = teraz()) {
      const g = geometria(), [lx, ly] = obrot(dx / g.k, dy / g.k, -g.kat), zx = g.W - od.kz * g.IW, zy = g.H - od.kz * g.IH;
      ustaw({ kx: zx < -.5 ? miedzy(0, (od.kx * zx + lx) / zx, 1) : od.kx, ky: zy < -.5 ? miedzy(0, (od.ky * zy + ly) / zy, 1) : od.ky, kz: od.kz });
    }
    // przybliżenie tak, żeby punkt pod kursorem (albo środek ramki) został na miejscu
    function przybliz(kz, punkt) {
      const g = geometria(), t = teraz(); kz = miedzy(1, kz, 4);
      let px = g.W / 2, py = g.H / 2;
      if (punkt) {
        const [ax, ay] = g.naEkran(g.x, g.y), [lx, ly] = obrot((punkt.x - ax) / g.k, (punkt.y - ay) / g.k, -g.kat);
        px = miedzy(0, lx, g.W); py = miedzy(0, ly, g.H);
      }
      const os = (p, o, k0, rozmiar) => { const lewo = k0 * (o - t.kz * rozmiar), u = (p - lewo) / (t.kz * rozmiar), n = p - u * kz * rozmiar, z = o - kz * rozmiar; return z < -.5 ? n / z : k0; };
      ustaw({ kx: os(px, g.W, t.kx, g.IW), ky: os(py, g.H, t.ky, g.IH), kz });
    }
    let ciagnie = null;
    const ruch = (z) => { if (ciagnie && z.pointerId === ciagnie.id) przesun(z.clientX - ciagnie.x, z.clientY - ciagnie.y, ciagnie.od); };
    const pusc = () => { ciagnie = null; duch.classList.remove('ciagnie'); };
    const kolko = (z) => { z.preventDefault(); if (pasek.contains(z.target)) return; przybliz(teraz().kz * Math.exp(-miedzy(-80, z.deltaY, 80) / 400), { x: z.clientX, y: z.clientY }); };
    addEventListener('pointermove', ruch); addEventListener('pointerup', pusc); addEventListener('pointercancel', pusc); addEventListener('wheel', kolko, { passive: false });
    suwak.addEventListener('input', () => przybliz(+suwak.value));
    $('.oz-od-nowa', pasek).addEventListener('click', () => { const q = e(); delete q.kx; delete q.ky; delete q.kz; const { odb } = wezly(); for (const n of ['--kx', '--ky', '--kz']) odb.style.removeProperty(n); rysuj(); });
    $('.oz-gotowe', pasek).addEventListener('click', () => api.zakonczTryb());
    // karteczka nad zdjęciem, a gdy tam brak miejsca, pod nim
    function ustawPasek() {
      const r = wezly().odb.getBoundingClientRect(), W = pasek.offsetWidth, H = pasek.offsetHeight;
      let y = r.top - H - 10; if (y < 4) y = r.bottom + 10; if (y + H > innerHeight - 4) y = 4;
      Object.assign(pasek.style, { left: `${Math.round(miedzy(4, r.left + r.width / 2 - W / 2, innerWidth - W - 4))}px`, top: `${Math.round(y)}px` });
    }
    api.tryb({
      wcisniecie(z) {
        if (pasek.contains(z.target)) return true;
        // chwyt za zdjęcie, także za tę część, która wystaje poza ramkę
        if (duch.contains(z.target) || wezly().foto.contains(z.target)) {
          z.preventDefault(); ciagnie = { id: z.pointerId, x: z.clientX, y: z.clientY, od: teraz() }; duch.classList.add('ciagnie'); return true;
        }
        if (api.warstwa.contains(z.target)) return false;
        z.preventDefault(); api.zakonczTryb(); return true; // klik obok tylko kończy (strona rysuje się od nowa)
      },
      klawisze(z) {
        const k = z.key;
        if (z.ctrlKey || z.metaKey) return false; // cofanie i ponawianie
        if (k === 'Tab') return true;
        const naPasku = pasek.contains(z.target);
        if (k === 'Escape' || (k === 'Enter' && !(naPasku && z.target.closest('button')))) { z.preventDefault(); z.stopPropagation(); api.zakonczTryb(); return true; }
        if (naPasku && (z.target.closest('button') || /^Arrow/.test(k))) { z.stopPropagation(); return true; }
        z.preventDefault(); z.stopPropagation();
        const n = z.shiftKey ? 10 : 2, str = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[k];
        if (str) przesun(...str);
        else if (k === '+' || k === '=') przybliz(teraz().kz * 1.1);
        else if (k === '-') przybliz(teraz().kz / 1.1);
        return true;
      },
      przedHistoria() { api.zakonczTryb(); },
      rozmiar() { api.zakonczTryb(); },
      koniec() {
        removeEventListener('pointermove', ruch); removeEventListener('pointerup', pusc); removeEventListener('pointercancel', pusc); removeEventListener('wheel', kolko);
        duch.remove(); rama.remove(); pasek.remove();
        const q = e(), t = teraz(); // wrócone do zwykłego kadru nie zostaje w danych
        if (t.kx === KADR.kx && t.ky === KADR.ky && t.kz === KADR.kz) { delete q.kx; delete q.ky; delete q.kz; }
        api.koniecZmiany(przed);
        const f = $(`[data-r="el:${i}"]`, s.el); if (f) f.focus({ preventScroll: true });
      }
    });
    rysuj(); ustawPasek();
    $('.oz-gotowe', pasek).focus({ preventScroll: true });
  }

  // ---------- kształt i sposób wklejenia ----------
  const NAZWY_K = Album.KSZTALTY_NAZWY, SERCE = NAZWY_K.Serce, NOZ = NAZWY_K['Nożyczki'];
  const obrazek = (d) => `<svg class="oz-obrazek" viewBox="0 0 44 34" aria-hidden="true">${d}</svg>`;
  const NIEB = 'fill="#8fc0d6"';
  const R_KSZT = {
    [-1]: `<rect x="5" y="5" width="34" height="24" ${NIEB}/>`, 0: `<ellipse cx="22" cy="17" rx="18" ry="13" ${NIEB}/>`,
    [NOZ]: `<path d="M5 7L21 4 39 6 37 18 40 29 22 30 4 28 6 17z" ${NIEB}/>`, [SERCE]: `<path d="M22 31C9 22 5 16 6 11 8 2 19 2 22 10c3-8 14-8 16 1 1 5-3 11-16 20z" ${NIEB}/>`
  };
  const ZDJ = `<rect x="8" y="7" width="28" height="20" ${NIEB}/>`, BIALE = '<rect x="6" y="5" width="32" height="24" fill="#fff" stroke="#b9b3a3"/>';
  const WKLEJENIA = [['', 'Zwykła ramka', `${BIALE}${ZDJ}`], ['bez', 'Bez ramki', `<rect x="6" y="5" width="32" height="24" ${NIEB}/>`],
    ['polaroid', 'Polaroid', `<rect x="8" y="2" width="28" height="30" fill="#fff" stroke="#b9b3a3"/><rect x="11" y="5" width="22" height="19" ${NIEB}/>`],
    ['tasma', 'Taśma', `${ZDJ}<path d="M3 11l10-9 4 4-10 9zM41 11L31 2l-4 4 10 9z" fill="#e9ca5c" opacity=".9"/>`],
    ['rozki', 'Rożki', `${ZDJ}<path d="M6 5h11L6 16zM38 5H27l11 11zM6 29h11L6 18zM38 29H27l11-11z" fill="#3f342b"/>`]];
  const grupaKsztaltu = (s) => (s === NOZ || s === SERCE ? s : s >= 0 ? 0 : -1);
  const nazwaKsztaltu = (s) => Object.keys(NAZWY_K).find((n) => NAZWY_K[n] === grupaKsztaltu(s === undefined ? -1 : s));
  // ramka o nowych proporcjach: ten sam środek i mniej więcej to samo pole, więc nic się nie rozciąga
  function proporcje(api, s, e, asp) {
    const R = api.ramka(s), w0 = e.w * R.w, h0 = e.h * R.h, cx = e.x * R.w + w0 / 2, cy = e.y * R.h + h0 / 2;
    let w = Math.sqrt(w0 * h0 * asp), h = w / asp; const k = Math.min(1, R.w / w, R.h / h); w *= k; h *= k;
    Object.assign(e, { x: okragle((cx - w / 2) / R.w), y: okragle((cy - h / 2) / R.h), w: okragle(w / R.w), h: okragle(h / R.h) });
  }
  const ASP_SERCA = 1.1;
  // polaroid: zdjęcie w środku prawie w swoich proporcjach, pod nim szerszy biały pas
  const aspPolaroidu = (f) => 1 / (.9 / miedzy(.8, f.foto ? f.w / f.h : 4 / 3, 1.25) + .25);
  function ksztalt(api, w, nowy) {
    api.zmien(() => {
      const e = w.e;
      e.s = nowy;
      if (nowy !== -1 && (e.o === 'polaroid' || e.o === 'rozki')) delete e.o;
      if (nowy === SERCE) proporcje(api, w.s, e, ASP_SERCA);
    });
  }
  function wklej(api, w, o) {
    const f = rzeczZdjecia(w);
    api.zmien(() => {
      const e = w.e;
      if (o) e.o = o; else delete e.o;
      if (o === 'polaroid') proporcje(api, w.s, e, aspPolaroidu(f));
    });
  }

  // ---------- gotowe układy ----------
  // nagłówek i koperta liczone od pola, w którym strona leży teraz (przy filmach na innym ekranie jest przesunięte)
  function poleStrony(s) {
    const P = s.P, p0 = s.el.pole;
    if (!p0.nag || (P.y === p0.y && P.h === p0.h)) return P;
    return { ...P, nag: p0.nag.map((o) => ({ x: o.x, y: (p0.y + o.y * p0.h - P.y) / P.h, w: o.w, h: o.h * p0.h / P.h })) };
  }
  // serce i polaroid zachowują swoje proporcje w polu układu
  function dopasowane(api, s, uklad) {
    return uklad.map((u, i) => {
      const e = s.m.el[i], f = FILMY.get(($(`[data-r="el:${i}"]`, s.el) || { dataset: {} }).dataset.film) || {};
      const asp = e.s === SERCE ? ASP_SERCA : e.o === 'polaroid' && !(e.s >= 0) ? aspPolaroidu(f) : 0;
      if (!asp) return u;
      const R = api.ramka(s), W = u.w * R.w, H = u.h * R.h, w = Math.min(W, H * asp), h = w / asp;
      return { ...u, x: okragle(u.x + (W - w) / 2 / R.w), y: okragle(u.y + (H - h) / 2 / R.h), w: okragle(w / R.w), h: okragle(h / R.h) };
    });
  }
  const takiSam = (s, u) => u.every((o, i) => ['x', 'y', 'w', 'h'].every((n) => Math.abs(o[n] - s.m.el[i][n]) < .002));
  function miniatura(api, s, u) {
    const W = s.el.offsetWidth, H = s.el.offsetHeight, R = api.ramka(s);
    const stale = s.stale.map((x) => `<rect x="${x.offsetLeft}" y="${x.offsetTop}" width="${x.offsetWidth}" height="${x.offsetHeight}" rx="8" fill="#d9d5c8"/>`).join('');
    const zdjecia = u.map((o, i) => {
      const x = R.x + o.x * R.w, y = R.y + o.y * R.h, w = o.w * R.w, h = o.h * R.h, k = Math.min(w, h) * .16;
      const film = String(s.m.el[i].k).startsWith('f:') ? `<path d="M${x + w / 2 - k} ${y + h / 2 - k}l${2 * k} ${k}-${2 * k} ${k}z" fill="#fff"/>` : '';
      return `<g transform="rotate(${o.r} ${x + w / 2} ${y + h / 2})"><rect x="${x}" y="${y}" width="${w}" height="${h}" ${NIEB} stroke="#fff" stroke-width="${W / 90}"/>${film}</g>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" style="aspect-ratio:${W}/${H};width:${Math.round(78 * W / H)}px" aria-hidden="true">${stale}${zdjecia}</svg>`;
  }
  // wybór strony w panelu, gdy otwarte są dwie
  function wyborStrony(api, ile, wybrana, klik) {
    if (ile < 2) return null;
    const g = wezel('<div class="oz-wybor" role="group" aria-label="Która strona"></div>');
    api.strony().forEach((s, i) => {
      const b = wezel(`<button type="button" aria-pressed="${i === wybrana}">${s.strona === 'l' ? 'Lewa' : 'Prawa'}</button>`);
      b.addEventListener('click', () => klik(i));
      g.append(b);
    });
    return g;
  }
  const przelacz = (api, b, buduj) => {
    if (api.otwartyPanel() === b) return api.panel(null);
    api.odznacz(); api.panel(buduj(api), b);
    const p = $('.oz-panel [aria-pressed="true"]', api.warstwa) || $('.oz-panel button', api.warstwa);
    if (p) p.focus({ preventScroll: true });
  };
  function panelUkladow(api) {
    const panel = wezel('<div class="oz-panel oz-uklady" role="dialog" aria-label="Układ strony" data-w="720"></div>');
    let nr = Math.min(api.aktywna(), api.strony().length - 1), lista = [], klucz = '';
    function buduj() {
      const s = api.strony()[nr];
      klucz = s.m.el.map((e) => `${e.k}|${e.s}|${e.o || ''}`).join();
      panel.replaceChildren();
      const g = wyborStrony(api, api.strony().length, nr, (i) => { nr = i; buduj(); const b = $('[aria-pressed="true"]', panel); if (b) b.focus(); });
      if (g) panel.append(g);
      if (!s.m.el.length) return panel.append(wezel('<p>Na tej stronie nie ma zdjęć.</p>'));
      lista = Album.uklady(s.m, poleStrony(s), s.a).map((u) => dopasowane(api, s, u));
      const rzad = wezel('<div class="oz-rzad"></div>');
      const zastosuj = (u) => api.zmien(() => { s.m.el.forEach((e, i) => { const { x, y, w, h, r } = u[i]; Object.assign(e, { x, y, w, h, r }); }); });
      lista.forEach((u, i) => {
        const b = wezel(`<button type="button" class="oz-mini" data-u="${i}" aria-label="Układ ${i + 1} z ${lista.length}">${miniatura(api, s, u)}</button>`);
        b.addEventListener('click', () => zastosuj(u));
        rzad.append(b);
      });
      const los = wezel('<button type="button" class="oz-los">Wylosuj inny</button>');
      los.addEventListener('click', () => zastosuj(dopasowane(api, s, Album.wylosujUklad(s.m, poleStrony(s), s.a))));
      rzad.append(los); panel.append(rzad);
    }
    panel.odswiez = () => {
      const s = api.strony()[nr];
      if (klucz !== s.m.el.map((e) => `${e.k}|${e.s}|${e.o || ''}`).join()) return buduj();
      $$('.oz-mini', panel).forEach((b) => b.setAttribute('aria-pressed', String(takiSam(s, lista[+b.dataset.u]))));
    };
    buduj();
    return panel;
  }

  // ---------- papier ----------
  function panelPapieru(api) {
    const panel = wezel('<div class="oz-panel oz-papiery" role="dialog" aria-label="Papier" data-w="660"></div>');
    let calosc = false, nr = Math.min(api.aktywna(), api.strony().length - 1);
    function buduj() {
      panel.replaceChildren();
      const gora = wezel('<div class="oz-gora"></div>'), zakres = wezel('<div class="oz-wybor" role="group" aria-label="Gdzie położyć papier"></div>');
      [['Ta strona', false], ['Cały album', true]].forEach(([n, c]) => {
        const b = wezel(`<button type="button" aria-pressed="${c === calosc}">${n}</button>`);
        b.addEventListener('click', () => { calosc = c; buduj(); $('.oz-wybor [aria-pressed="true"]', panel).focus(); });
        zakres.append(b);
      });
      gora.append(zakres);
      const g = !calosc && wyborStrony(api, api.strony().length, nr, (i) => { nr = i; buduj(); $('.oz-wybor:last-child [aria-pressed="true"]', panel).focus(); });
      if (g) gora.append(g);
      const rzad = wezel('<div class="oz-rzad"></div>');
      for (const [k, n] of [['', calosc ? 'Zwykły' : 'Jak album'], ...Object.entries(Album.PAPIERY)]) {
        const wzor = k || (calosc ? '' : api.album.papier);
        const b = wezel(`<button type="button" class="oz-papier" data-p="${k}"><i class="pr-${wzor || 'zwykly'}"></i>${n}</button>`);
        b.addEventListener('click', () => api.zmien(() => {
          if (calosc) { api.album.papier = k; api.strony().forEach((s) => delete s.m.pap); } // cały album: strony na ekranie też
          else { const m = api.strony()[nr].m; if (k) m.pap = k; else delete m.pap; }
        }));
        rzad.append(b);
      }
      panel.append(gora, rzad);
      panel.odswiez();
    }
    panel.odswiez = () => {
      const teraz = calosc ? api.album.papier : api.strony()[nr].m.pap || '';
      $$('.oz-papier', panel).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === teraz)));
      // „Jak album” pokazuje, jaki to teraz papier
      const jak = !calosc && $('.oz-papier[data-p=""] i', panel); if (jak) jak.className = `pr-${api.album.papier || 'zwykly'}`;
    };
    buduj();
    return panel;
  }

  // ---------- pisak, zakreślacz, gumka ----------
  const BARWY = [['#c9364d', 'czerwony'], ['#0a657b', 'morski'], ['#1f642a', 'zielony'], ['#f2b81e', 'żółty'], ['#44307c', 'fioletowy'], ['#263a33', 'czarny']];
  const BIALA = ['#ffffff', 'biały'];
  const GRUBOSCI = { pisak: [.004, .008, .015], zakreslacz: [.022, .036, .056], gumka: [.012, .025, .05] };
  const NAZWY_G = ['Cienko', 'Średnio', 'Grubo'];
  const LIMIT_STRONY = 60000; // znaki zapisu rysunków jednej strony
  const wybor = { rodzaj: 'pisak', c: BARWY[0][0], g: 1 }; // pamiętany do następnego razu

  // upraszczanie linii (Ramer–Douglas–Peucker)
  function uprosc(p, eps) {
    if (p.length < 3) return p;
    const zostaje = new Uint8Array(p.length), stos = [[0, p.length - 1]];
    zostaje[0] = zostaje[p.length - 1] = 1;
    while (stos.length) {
      const [a, b] = stos.pop(), [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, l = dx * dx + dy * dy;
      let naj = 0, kt = 0;
      for (let i = a + 1; i < b; i++) {
        const t = l ? miedzy(0, ((p[i][0] - ax) * dx + (p[i][1] - ay) * dy) / l, 1) : 0, d = Math.hypot(p[i][0] - ax - t * dx, p[i][1] - ay - t * dy);
        if (d > naj) { naj = d; kt = i; }
      }
      if (naj > eps) { zostaje[kt] = 1; stos.push([a, kt], [kt, b]); }
    }
    return p.filter((x, i) => zostaje[i]);
  }
  // ostre rogi podwajamy, żeby wygładzanie ich nie zaokrągliło
  function rogi(p) {
    const w = [];
    p.forEach((q, i) => {
      w.push(q);
      const a = p[i - 1], b = p[i + 1]; if (!a || !b) return;
      const x = [q[0] - a[0], q[1] - a[1]], y = [b[0] - q[0], b[1] - q[1]], l = Math.hypot(...x) * Math.hypot(...y);
      if (l && (x[0] * y[0] + x[1] * y[1]) / l < .45) w.push(q);
    });
    return w;
  }
  // (tylko gęste punkty: przy rzadkich wygładzanie ścinałoby rogi)
  const blisko = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 7;
  const gladko = (p) => p.map((q, i) => (i && i < p.length - 1 && blisko(q, p[i - 1]) && blisko(q, p[i + 1]) ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q));
  // gęste punkty wzdłuż linii tak, jak ją rysuje album.js (krzywe przez środki odcinków)
  function probki(p, krok) {
    if (p.length < 2) return p.slice();
    const w = [p[0]], srodek = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const odcinek = (a, c, b) => {
      const n = Math.max(1, Math.ceil((Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1])) / krok));
      for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; w.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
    };
    const prosto = (a, b) => odcinek(a, srodek(a, b), b);
    if (p.length === 2) { prosto(p[0], p[1]); return w; }
    let od = srodek(p[0], p[1]); prosto(p[0], od);
    for (let i = 1; i < p.length - 1; i++) { const dot = srodek(p[i], p[i + 1]); odcinek(od, p[i], dot); od = dot; }
    prosto(od, p[p.length - 1]);
    return w;
  }
  // rysunek z danych -> linie w pikselach strony
  function naStronie(d, R) {
    const W = d.w * R.w, H = d.h * R.h, cx = R.x + d.x * R.w + W / 2, cy = R.y + d.y * R.h + H / 2;
    return d.l.map((l) => {
      const p = []; for (let i = 0; i + 1 < l.p.length; i += 2) { const [x, y] = obrot(l.p[i] / 1000 * W - W / 2, l.p[i + 1] / 1000 * H - H / 2, +d.r || 0); p.push([cx + x, cy + y]); }
      return { ...l, p };
    });
  }
  // linie w pikselach strony -> rysunek z ciasnym prostokątem (obrócony zostaje obrócony)
  function zLinii(linie, kat, R) {
    const lok = linie.map((l) => ({ ...l, p: l.p.map(([x, y]) => obrot(x, y, -kat)) }));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of lok) { const m = Math.max(2, l.g * R.w / 2); for (const [x, y] of l.p) { x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m); y0 = Math.min(y0, y - m); y1 = Math.max(y1, y + m); } }
    const W = x1 - x0, H = y1 - y0, [cx, cy] = obrot((x0 + x1) / 2, (y0 + y1) / 2, kat);
    return {
      x: okragle((cx - W / 2 - R.x) / R.w), y: okragle((cy - H / 2 - R.y) / R.h), w: okragle(W / R.w), h: okragle(H / R.h), r: kat,
      l: lok.map((l) => ({ c: l.c, g: l.g, ...(l.z ? { z: 1 } : {}), p: l.p.flatMap(([x, y]) => [Math.round((x - x0) / W * 1000), Math.round((y - y0) / H * 1000)]) }))
    };
  }
  // odległość punktu od odcinka
  const odOdcinka = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? miedzy(0, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l, 1) : 0; return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
  // gumka przeszła od a do b: kreski dzielą się na kawałki, puste rysunki znikają
  function wymaz(s, R, a, b, promien) {
    let zmiana = false;
    const nowe = [];
    for (const d of s.m.d || []) {
      let ten = false;
      const linie = [];
      for (const l of naStronie(d, R)) {
        const p = probki(l.p, 2.5), zasieg = promien + l.g * R.w / 2, trafione = p.map((q) => odOdcinka(q, a, b) <= zasieg);
        if (!trafione.includes(true)) { linie.push(l); continue; }
        ten = zmiana = true;
        for (let i = 0, kawalek = []; i <= p.length; i++) {
          if (i < p.length && !trafione[i]) { kawalek.push(p[i]); continue; }
          if (kawalek.length > 1) linie.push({ ...l, p: rogi(uprosc(kawalek, .7)) });
          kawalek = [];
        }
      }
      if (!ten) nowe.push(d); else if (linie.length) nowe.push(zLinii(linie, +d.r || 0, R));
    }
    if (zmiana) s.m.d = nowe;
    return zmiana;
  }

  function rysowanie(api) {
    api.odznacz(); api.panel(null);
    const sesja = new Set(); // rysunki z tej tury z pisakiem; do nich dochodzą następne kreski
    const pasek = wezel('<div class="oz-pisak" role="toolbar" aria-label="Pisak"><div class="oz-czesc"></div><div class="oz-czesc"></div></div>');
    const kolko = wezel('<div class="oz-kolko" hidden></div>');
    const [lewa, prawa] = $$('.oz-czesc', pasek);
    let kreska = null;
    const guzik = (gdzie, html, klasa, nazwa, klik) => {
      const b = wezel(`<button type="button" class="oz-guzik ${klasa}">${html}</button>`);
      if (nazwa) { b.setAttribute('aria-label', nazwa); b.title = nazwa; }
      b.addEventListener('click', klik); gdzie.append(b); return b;
    };
    const rodzaje = [['pisak', 'Pisak'], ['zakreslacz', 'Zakreślacz'], ['gumka', 'Gumka']].map(([k, n]) => { const b = guzik(lewa, n, 'oz-rodzaj', '', () => { wybor.rodzaj = k; zaznacz(); }); b.dataset.k = k; return b; });
    const grube = [0, 1, 2].map((i) => guzik(lewa, `<i class="oz-kropka" style="width:${[6, 12, 20][i]}px;height:${[6, 12, 20][i]}px"></i>`, 'oz-grubosc', NAZWY_G[i], () => { wybor.g = i; zaznacz(); }));
    const czarnyPapier = () => api.strony().some((s) => (s.m.pap || api.album.papier) === 'czarny');
    const barwy = wezel('<div class="oz-barwy" role="group" aria-label="Kolor"></div>'); prawa.append(barwy);
    const kolory = (czarnyPapier() ? [...BARWY, BIALA] : BARWY).map(([c, n]) => { const b = guzik(barwy, `<i class="oz-barwa" style="background:${c}"></i>`, 'oz-kolor', n, () => { wybor.c = c; if (wybor.rodzaj === 'gumka') wybor.rodzaj = 'pisak'; zaznacz(); }); b.dataset.c = c; return b; });
    if (!kolory.some((b) => b.dataset.c === wybor.c)) wybor.c = BARWY[0][0];
    const bCofnij = guzik(prawa, 'Cofnij', '', '', () => api.historia.cofnij()), bPonow = guzik(prawa, 'Ponów', '', '', () => api.historia.ponow());
    guzik(prawa, 'Gotowe', 'oz-gotowe', '', () => api.zakonczTryb());
    function zaznacz() {
      rodzaje.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === wybor.rodzaj)));
      grube.forEach((b, i) => b.setAttribute('aria-pressed', String(i === wybor.g)));
      kolory.forEach((b) => b.setAttribute('aria-pressed', String(wybor.rodzaj !== 'gumka' && b.dataset.c === wybor.c)));
    }
    function ustawPasek() {
      pasek.classList.toggle('bokiem', api.poziomo);
      if (!api.poziomo) pasek.style.top = `${Math.round(Math.min(parseFloat(api.pasek.style.top) || 0, innerHeight - pasek.offsetHeight - 3))}px`;
    }
    const grubosc = () => GRUBOSCI[wybor.rodzaj][wybor.g];
    function kursor(x, y) {
      const p = api.punkt(x, y);
      kolko.hidden = !p || !!document.elementFromPoint(x, y).closest('.oz-pisak');
      if (kolko.hidden) return;
      const d = Math.max(6, grubosc() * api.ramka(p.s).w * skalaStrony(p.s.el).k * (wybor.rodzaj === 'gumka' ? 2 : 1));
      Object.assign(kolko.style, { width: `${d}px`, height: `${d}px`, transform: `translate(${x - d / 2}px, ${y - d / 2}px)`, borderColor: wybor.rodzaj === 'gumka' ? '#555' : wybor.c, background: wybor.rodzaj === 'gumka' ? 'rgba(255,255,255,.6)' : 'transparent' });
    }
    // punkt wskaźnika w pikselach strony, przycięty do kartki
    const naKartce = (s, r, k, z) => [miedzy(0, (z.clientX - r.left) / k, s.el.offsetWidth), miedzy(0, (z.clientY - r.top) / k, s.el.offsetHeight)];
    function podglad() {
      kreska.klatka = 0;
      const { s, W, H, p, linia, R, warstwa } = kreska;
      const d = { l: [{ ...linia, p: p.flatMap(([x, y]) => [Math.round(x / W * 1000), Math.round(y / H * 1000)]) }] };
      warstwa.firstChild.innerHTML = Album.rysunek(d, W, H, R.w);
      warstwa.classList.toggle('pap-czarny', (s.m.pap || api.album.papier) === 'czarny');
    }
    function zacznij(z, s) {
      const { r, k } = skalaStrony(s.el), R = api.ramka(s), W = s.el.offsetWidth, H = s.el.offsetHeight, pierwszy = naKartce(s, r, k, z);
      kreska = { id: z.pointerId, s, r, k, R, W, H, p: [pierwszy], gumka: wybor.rodzaj === 'gumka', klatka: 0 };
      if (kreska.gumka) { kreska.przed = api.przed(); kreska.ost = pierwszy; kreska.kolejka = []; zetrzyj(pierwszy); return; }
      kreska.linia = { c: wybor.c, g: grubosc(), ...(wybor.rodzaj === 'zakreslacz' ? { z: 1 } : {}) };
      kreska.warstwa = wezel(`<div class="oz-kreska" style="left:${r.left}px;top:${r.top}px;width:${W}px;height:${H}px;transform:scale(${k})"><i class="rysunek" style="left:0;top:0;width:100%;height:100%"></i></div>`);
      api.warstwa.append(kreska.warstwa);
      podglad();
    }
    function zetrzyj(q) {
      const c = kreska;
      if (wymaz(c.s, c.R, c.ost, q, GRUBOSCI.gumka[wybor.g] * c.R.w)) { c.zmiana = true; api.rysujStrone(c.s); }
      c.ost = q;
    }
    function ruch(z) {
      kursor(z.clientX, z.clientY);
      if (!kreska || z.pointerId !== kreska.id) return;
      const c = kreska, wszystkie = z.getCoalescedEvents ? z.getCoalescedEvents() : [];
      for (const q of wszystkie.length ? wszystkie : [z]) {
        const n = naKartce(c.s, c.r, c.k, q), o = c.p[c.p.length - 1];
        if (Math.hypot(n[0] - o[0], n[1] - o[1]) < 1.2) continue;
        c.p.push(n);
        if (c.gumka) c.kolejka.push(n);
      }
      if (!c.klatka) c.klatka = requestAnimationFrame(c.gumka ? () => { c.klatka = 0; c.kolejka.splice(0).forEach(zetrzyj); } : podglad);
    }
    function skoncz() {
      const c = kreska; if (!c) return;
      kreska = null;
      if (c.klatka) cancelAnimationFrame(c.klatka);
      if (c.gumka) {
        kreska = c; c.kolejka.splice(0).forEach(zetrzyj); kreska = null;
        if (c.zmiana) api.koniecZmiany(c.przed);
        return;
      }
      c.warstwa.remove();
      let p = rogi(uprosc(gladko(gladko(c.p)), .8));
      if (p.length === 2 && Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) < 2) p = [p[0]];
      const lista = c.s.m.d || [], i = lista.findIndex((d) => sesja.has(JSON.stringify(d)));
      const d = zLinii([...(i < 0 ? [] : naStronie(lista[i], c.R)), { ...c.linia, p }], 0, c.R);
      const nowe = i < 0 ? [...lista, d] : lista.map((x, j) => (j === i ? d : x));
      if (JSON.stringify(nowe).length > LIMIT_STRONY) return api.powiedz('Na tej stronie jest już bardzo dużo rysunków. Wymaż coś gumką.');
      sesja.add(JSON.stringify(d));
      api.zmien(() => { c.s.m.d = nowe; });
    }
    const puszczenie = (z) => { if (kreska && z.pointerId === kreska.id) skoncz(); };
    addEventListener('pointermove', ruch); addEventListener('pointerup', puszczenie); addEventListener('pointercancel', puszczenie);
    api.warstwa.append(pasek, kolko);
    api.warstwa.classList.add('oz-z-pisakiem'); document.body.classList.add('oz-rysuje');
    api.tryb({
      wcisniecie(z) {
        if (api.warstwa.contains(z.target) || z.target.closest('.dymek')) return true;
        z.preventDefault();
        const p = api.punkt(z.clientX, z.clientY);
        if (p && !kreska) zacznij(z, p.s);
        return true;
      },
      klawisze(z) {
        if (z.ctrlKey || z.metaKey) return false;
        if (z.key === 'Tab') return true;
        if ((z.key === 'Enter' || z.key === ' ') && pasek.contains(z.target)) { z.stopPropagation(); return true; }
        z.preventDefault(); z.stopPropagation();
        if (z.key === 'Escape') api.zakonczTryb();
        return true;
      },
      przedHistoria: skoncz,
      odswiez() {
        const [c, p] = api.historiaPusta();
        bCofnij.setAttribute('aria-disabled', String(c)); bPonow.setAttribute('aria-disabled', String(p));
      },
      rozmiar() { ustawPasek(); },
      koniec() {
        skoncz();
        removeEventListener('pointermove', ruch); removeEventListener('pointerup', puszczenie); removeEventListener('pointercancel', puszczenie);
        pasek.remove(); kolko.remove();
        api.warstwa.classList.remove('oz-z-pisakiem'); document.body.classList.remove('oz-rysuje');
        const b = $('.oz-pasek [data-id="pisak"]', api.warstwa); if (b) b.focus({ preventScroll: true });
      }
    });
    zaznacz(); ustawPasek();
    rodzaje.find((b) => b.dataset.k === wybor.rodzaj).focus({ preventScroll: true });
  }
  // cienką kreskę trudno trafić, więc w ozdabianiu chwyta się ją z zapasem (puste tło prostokąta nie łapie)
  function chwyty(s) {
    for (const svg of $$('.rysunek[data-r] svg', s.el)) {
      if ($('.oz-chwyt', svg)) continue;
      for (const p of [...svg.children]) {
        const c = p.cloneNode(false);
        c.removeAttribute('style'); c.removeAttribute('stroke-opacity');
        c.setAttribute('class', 'oz-chwyt'); c.setAttribute('stroke', 'transparent'); c.setAttribute('stroke-width', Math.max(18, +p.getAttribute('stroke-width') + 8));
        svg.append(c);
      }
    }
  }

  // ---------- linie pomocnicze ----------
  const BLISKO = 6; // pikseli ekranu
  const obrys = (w) => (w.matches('.foto') ? $('.odbitka', w) || w : w).getBoundingClientRect();
  const trzy = (b, os) => (os === 'x' ? [b.left, b.left + b.width / 2, b.right] : [b.top, b.top + b.height / 2, b.bottom]);
  const linie = (() => {
    let cele = [], c = null, warstwa = null, b0 = null, rysy = [];
    const czysc = () => { rysy.forEach((x) => x.remove()); rysy = []; };
    const kreska = (x, y, w, h, klasa = '') => { const i = wezel(`<i class="oz-linia ${klasa}"></i>`); Object.assign(i.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); warstwa.append(i); rysy.push(i); };
    // strona, na której teraz leży środek elementu
    const strona = (b) => {
      const x = b.left + b.width / 2, y = b.top + b.height / 2, od = (r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      return cele.reduce((n, q) => (od(q.r) < od(n.r) ? q : n));
    };
    const przesuniety = (b, dx, dy) => ({ left: b.left + dx, right: b.right + dx, top: b.top + dy, bottom: b.bottom + dy, width: b.width, height: b.height });
    // równe odstępy między sąsiadami w tym samym pasie
    function odstepy(q, b, os) {
      const [p0, p1, poprz0, poprz1] = os === 'x' ? ['left', 'right', 'top', 'bottom'] : ['top', 'bottom', 'left', 'right'];
      const wPasie = q.boxy.filter((o) => o[poprz0] < b[poprz1] && o[poprz1] > b[poprz0]).sort((x, y) => x[p0] - y[p0]), dl = b[p1] - b[p0], wynik = [];
      for (let i = 0; i + 1 < wPasie.length; i++) {
        const A = wPasie[i], B = wPasie[i + 1], g = B[p0] - A[p1]; if (g < 2) continue;
        wynik.push({ v: B[p1] + g, przerwy: [[A[p1], B[p0]], [B[p1], B[p1] + g]] }, { v: A[p0] - g - dl, przerwy: [[A[p1], B[p0]], [A[p0] - g, A[p0]]] });
        if (g > dl + 4) { const m = (g - dl) / 2; wynik.push({ v: A[p1] + m, przerwy: [[A[p1], A[p1] + m], [B[p0] - m, B[p0]]] }); }
      }
      return wynik;
    }
    function przyciagnij(q, b, os) {
      let naj = null;
      for (const v of trzy(b, os)) for (const t of q[os]) if (Math.abs(t - v) <= BLISKO && (naj === null || Math.abs(t - v) < Math.abs(naj))) naj = t - v;
      for (const o of odstepy(q, b, os)) { const d = o.v - (os === 'x' ? b.left : b.top); if (Math.abs(d) <= BLISKO && (naj === null || Math.abs(d) < Math.abs(naj))) naj = d; }
      return naj || 0;
    }
    function pokazDla(b) {
      czysc();
      const q = strona(b), { r } = q;
      for (const os of ['x', 'y']) {
        const trafione = new Set();
        for (const v of trzy(b, os)) for (const t of q[os]) if (Math.abs(t - v) < .8) trafione.add(Math.round(t * 2) / 2);
        for (const t of trafione) if (os === 'x') kreska(t - .5, r.top, 1, r.height); else kreska(r.left, t - .5, r.width, 1);
        for (const o of odstepy(q, b, os)) if (Math.abs(o.v - (os === 'x' ? b.left : b.top)) < .8) for (const [od, dok] of o.przerwy) {
          if (os === 'x') kreska(od, b.top + b.height / 2, dok - od, 1, 'odstep'); else kreska(b.left + b.width / 2, od, 1, dok - od, 'odstep pion');
        }
      }
    }
    return {
      start(d) {
        c = d.c; warstwa = d.warstwa; b0 = obrys(d.wezel);
        cele = d.strony.map((s) => {
          const { r, k } = skalaStrony(s.el), R = d.ramka(s);
          const boxy = $$('[data-r], .t-album, .bilet', s.el).filter((w) => w !== d.wezel).map(obrys);
          const pole = { left: r.left + R.x * k, width: R.w * k, top: r.top + R.y * k, height: R.h * k };
          pole.right = pole.left + pole.width; pole.bottom = pole.top + pole.height;
          return {
            r, boxy,
            x: [r.left + r.width / 2, ...trzy(pole, 'x'), ...boxy.flatMap((o) => trzy(o, 'x'))],
            y: [r.top + r.height / 2, ...trzy(pole, 'y'), ...boxy.flatMap((o) => trzy(o, 'y'))]
          };
        });
      },
      ruch(dx, dy, alt) {
        czysc();
        if (alt) return [dx, dy];
        const b = przesuniety(b0, dx, dy), q = strona(b);
        const x = dx + przyciagnij(q, b, 'x'), y = dy + przyciagnij(q, b, 'y');
        pokazDla(przesuniety(b0, x, y));
        return [x, y];
      },
      // przy zmianie wielkości: poprawia położenie wskaźnika tak, żeby ruchomy brzeg trafił w cel
      rozmiar(z, proba) {
        if (z.altKey) return z;
        const w = proba(z), b = obrys(w), q = strona(b), kat = +c.e.r || 0, [vx, vy] = obrot(c.hx, c.hy, kat);
        const brzegi = [];
        for (const [os, v, mniej, wiecej] of [['x', vx, 'left', 'right'], ['y', vy, 'top', 'bottom']]) {
          if (Math.abs(v) < .3) continue;
          const teraz = v > 0 ? b[wiecej] : b[mniej];
          for (const t of q[os]) if (Math.abs(t - teraz) <= BLISKO) brzegi.push({ os, v, d: t - teraz, teraz });
        }
        brzegi.sort((x, y) => Math.abs(x.d) - Math.abs(y.d));
        const n = brzegi[0]; if (!n) return z;
        let ux, uy;
        if (c.hx && c.hy) { // róg: skala względem przeciwnego rogu
          const k = w.offsetWidth / c.w, srodek = (n.os === 'x' ? b.left + b.width / 2 : b.top + b.height / 2);
          const [ax, ay] = obrot(-c.hx * w.offsetWidth * c.k / 2, -c.hy * w.offsetHeight * c.k / 2, kat), od = n.teraz - (srodek + (n.os === 'x' ? ax : ay));
          if (Math.abs(od) < 8) return z;
          const dk = k * n.d / od;
          [ux, uy] = obrot(c.hx * c.w * dk * c.k, c.hy * c.h * dk * c.k, kat);
        } else { const t = n.d / n.v; [ux, uy] = obrot(c.hx * t, c.hy * t, kat); }
        return { clientX: z.clientX + ux, clientY: z.clientY + uy, altKey: z.altKey };
      },
      pokaz(w, alt) { if (alt) czysc(); else pokazDla(obrys(w)); },
      koniec: czysc
    };
  })();

  // ---------- zgłoszenie narzędzi ----------
  dodatek({
    id: 'zdjecie', kolejnosc: -1, linie,
    dwuklikZdjecia: kadruj,
    maly: { el: [
      { nazwa: 'Kadr', ikona: IK.kadr, klik: (api) => kadruj(api) },
      { nazwa: 'Kształt', ikona: IK.ksztalt, podpis: 'Kształt', klik(api, w, b) {
        api.lista(b, Object.entries(NAZWY_K).map(([n, s]) => ({ html: `${obrazek(R_KSZT[s])}<span>${n}</span>`, zaznaczony: grupaKsztaltu(w.e.s === undefined ? -1 : w.e.s) === s, klik: () => { if (nazwaKsztaltu(w.e.s) !== n) ksztalt(api, w, s); } })), 'oz-kafle oz-cztery');
      } },
      { nazwa: 'Wklejenie', ikona: IK.wklejenie, klik(api, w, b) {
        api.lista(b, WKLEJENIA.map(([o, n, d]) => ({ html: `${obrazek(d)}<span>${n}</span>`, zaznaczony: (w.e.o || '') === o, wylaczony: w.e.s >= 0 && (o === 'polaroid' || o === 'rozki'), klik: () => { if ((w.e.o || '') !== o) wklej(api, w, o); } })), 'oz-kafle');
      } }
    ] }
  });
  dodatek({
    id: 'pisak',
    pasek: { nazwa: 'Pisak', ikona: IK.pisak, klik(api) { api.skonczPisac(); api.narzedzie(null); rysowanie(api); } },
    poRysowaniu: (s) => chwyty(s)
  });
  dodatek({ id: 'uklad', pasek: { nazwa: 'Układ', ikona: IK.uklad, klik(api, b) { api.skonczPisac(); api.narzedzie(null); przelacz(api, b, panelUkladow); } } });
  dodatek({ id: 'papier', pasek: { nazwa: 'Papier', ikona: IK.papier, klik(api, b) { api.skonczPisac(); api.narzedzie(null); przelacz(api, b, panelPapieru); } } });
})();
