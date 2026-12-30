/* „Ozdabiaj”: przesuwanie, powiększanie i obracanie zdjęć, napisy i znaczki na stronie ze zdjęciami.
   Tylko na urządzeniu z kluczem. Zapisana strona zostaje taka u wszystkich (patrz album.js i zapis.mjs). */
(() => {
  const { D, $, $$, wezel, otworzOkno, zamknijOkno } = Silnik;
  const KOLORY = [['#1f642a', 'zielony'], ['#0a657b', 'morski'], ['#c9364d', 'czerwony'], ['#44307c', 'fioletowy'], ['#263a33', 'czarny']];
  const miedzy = (a, x, b) => Math.max(a, Math.min(b, x));
  // Ozdabia się tylko na komputerze (mysz albo gładzik) i tylko na urządzeniu z kluczem.
  const komputer = matchMedia('(hover: hover) and (pointer: fine)');
  const mozna = () => komputer.matches && !!window.ALBUM && window.ALBUM.mozeZmieniac();
  const stronyWidoku = () => (window.__album.widok().strony || []).filter((s) => s.el && s.el.model && s.el.model.el.length);

  const guzik = wezel('<button type="button" class="ozdabiaj" hidden>✎ Ozdabiaj</button>');
  $('#album').append(guzik);
  const pokazGuzik = () => { const w = window.__album && window.__album.widok(); guzik.hidden = !(mozna() && w && w.rodzaj === 'album' && stronyWidoku().length); };
  document.addEventListener('album-widok', () => setTimeout(pokazGuzik, 0));
  guzik.addEventListener('click', () => {
    const s = stronyWidoku();
    if (s.length === 1) return otworz(s[0].el);
    const okno = wezel('<div class="okno pytanie" role="dialog" aria-modal="true" aria-label="Którą stronę ozdobić?"><div class="tlo"></div><div class="karta-szukaj"><h2>Którą stronę?</h2><div class="przyciski"><button type="button" class="guzik tak2">Lewą</button><button type="button" class="guzik tak2">Prawą</button></div></div></div>');
    $('.tlo', okno).addEventListener('click', () => zamknijOkno());
    $$('.tak2', okno).forEach((b, i) => b.addEventListener('click', () => { zamknijOkno(); setTimeout(() => otworz(s[i].el), 120); }));
    otworzOkno(okno, () => {});
  });

  window.Ozdabianie = { mozna, otworz: (el) => { if (!$('.okno')) otworz(el); } };

  function otworz(zrodlo) {
    const a = D.albumy.find((x) => x.id === zrodlo.albumId), P = zrodlo.pole;
    const W = P.w + 2 * P.x, H = P.h + 2 * P.y; // rozmiar strony z marginesami
    const naglowek = [...zrodlo.querySelectorAll('.t-album')];
    const pierwotny = JSON.stringify(zrodlo.model);
    let m = JSON.parse(pierwotny), wybrane = null, historia = [], porzuc = false, przywroc = false;
    const okno = wezel(`<div class="okno warsztat" role="dialog" aria-modal="true" aria-label="Ozdabianie strony">
      <div class="wa-gora"><button type="button" class="guzik" data-a="anuluj">Anuluj</button><button type="button" class="guzik" data-a="cofnij">↶ Cofnij</button><button type="button" class="guzik zapisz" data-a="zapisz">Zapisz</button></div>
      <div class="wa-stol"><div class="wa-kartka"><section class="strona"></section></div></div>
      <div class="wa-dol"></div></div>`);
    const stol = $('.wa-stol', okno), kartka = $('.wa-kartka', okno), strona = $('.strona', okno), dol = $('.wa-dol', okno);
    let skala = 1, ramka = null, ruch = null;
    const dopasuj = () => {
      if (ruch) return; // nie zmieniaj skali w trakcie ciągnięcia
      skala = Math.min((stol.clientWidth - 12) / W, (stol.clientHeight - 12) / H, 1.4);
      Object.assign(kartka.style, { width: `${W}px`, height: `${H}px`, transform: `translate(-50%, -50%) scale(${skala})` });
      if (ramka) uchwyty();
    };
    const element = () => (wybrane ? m[wybrane[0]][wybrane[1]] : null);
    const zapamietaj = () => { historia.push(JSON.stringify(m)); if (historia.length > 60) historia.shift(); };
    function rysuj() {
      strona.innerHTML = Album.recznie(a, m, P);
      strona.prepend(...naglowek.map((x) => x.cloneNode(true)));
      $$('.mini:not(.gotowa)', strona).forEach((el) => { const f = Silnik.FILMY.get(el.dataset.mini), o = new Image(); o.alt = ''; o.referrerPolicy = 'no-referrer'; o.draggable = false; o.src = f.miniatura; el.append(o); el.classList.add('gotowa'); });
      if (wybrane && !$(`[data-r="${wybrane[0]}:${wybrane[1]}"]`, strona)) wybrane = null;
      uchwyty();
      menu();
    }
    const biezacy = () => (wybrane ? $(`[data-r="${wybrane[0]}:${wybrane[1]}"]`, strona) : null);
    // ramka z uchwytami jak w zwykłych programach: róg skaluje, bok zmienia samą szerokość albo wysokość
    ramka = wezel('<div class="wa-ramka" hidden></div>');
    kartka.append(ramka);
    const RYSUNKOWE = ['obwodka', 'obwodka-zielona', 'obwodka-niebieska', 'zakreslacz', 'zakreslacz-owal', 'fala', 'fala-czerwona', 'zygzak', 'kreska', 'galazka', 'paski', 'kolka'];
    const KURSORY = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
    const ROGI = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    function uchwyty() {
      const cel = biezacy(); ramka.hidden = !cel; ramka.replaceChildren(); if (!cel) return;
      const e = element(), co = wybrane[0], w = cel.offsetWidth, h = cel.offsetHeight;
      const lewo = co === 't' ? cel.offsetLeft - w / 2 : cel.offsetLeft, gora = co === 't' ? cel.offsetTop - h / 2 : cel.offsetTop;
      Object.assign(ramka.style, { left: `${lewo}px`, top: `${gora}px`, width: `${w}px`, height: `${h}px`, transform: `rotate(${+e.r || 0}deg)` });
      ramka.style.setProperty('--k', 1 / skala);
      const boki = co === 'el' || (co === 'n' && RYSUNKOWE.includes(e.n)) ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : co === 't' && !e.l ? [[1, 0], [-1, 0]] : [];
      for (const [hx, hy] of [...boki, ...ROGI]) {
        const u = wezel(`<i class="uchwyt" data-h="${hx},${hy}"></i>`), kat = Math.atan2(hy, hx) * 180 / Math.PI + (+e.r || 0);
        Object.assign(u.style, { left: `${50 + hx * 50}%`, top: `${50 + hy * 50}%`, cursor: KURSORY[((Math.round(kat / 45) % 4) + 4) % 4] });
        ramka.append(u);
      }
    }
    // odświeża tylko zmieniany element (wczytane już zdjęcie zostaje, więc nic nie mruga)
    function przerysuj() {
      const cel = biezacy(), t = document.createElement('div');
      t.innerHTML = Album.recznie(a, m, P);
      const nowy = $(`[data-r="${wybrane[0]}:${wybrane[1]}"]`, t), obraz = $('.mini', cel);
      if (obraz) $('.mini', nowy).replaceWith(obraz);
      cel.replaceWith(nowy); uchwyty();
    }
    function ciagnij(z) {
      const { R, e, hx, hy, w, h, cx, cy, font, pocz } = ruch, kat = (+e.r || 0) * Math.PI / 180, c = Math.cos(kat), s = Math.sin(kat);
      const dx = (z.clientX - ruch.x) / skala, dy = (z.clientY - ruch.y) / skala, lx = dx * c + dy * s, ly = dy * c - dx * s; // ruch w osiach elementu
      let nw = w, nh = h;
      if (hx && hy) {
        let k = 1 + (lx * hx * w + ly * hy * h) / (w * w + h * h);
        if (wybrane[0] === 't') { e.s = miedzy(.025, font * k / R.w, .2); k = Math.max(16, e.s * R.w) / Math.max(16, pocz.s * R.w); if (pocz.w) e.w = pocz.w * k; }
        else k = miedzy(Math.min(1, 24 / Math.min(w, h)), k, Math.max(1, Math.min(1.05 * R.w / w, 1.05 * R.h / h)));
        nw = w * k; nh = h * k;
      } else if (hx) nw = miedzy(Math.min(w, wybrane[0] === 't' ? 60 : 24), w + hx * lx, Math.max(w, 1.05 * R.w));
      else nh = miedzy(Math.min(h, 14), h + hy * ly, Math.max(h, 1.05 * R.h));
      const px = hx * (nw - w) / 2, py = hy * (nh - h) / 2, X = cx + px * c - py * s, Y = cy + px * s + py * c; // przeciwny róg albo bok stoi
      if (wybrane[0] === 't') { if (!hy) e.w = nw / R.w; e.x = (X - R.x) / R.w; e.y = (Y - R.y) / R.h; }
      else { e.w = nw / R.w; e.h = nh / R.h; e.x = (X - nw / 2 - R.x) / R.w; e.y = (Y - nh / 2 - R.y) / R.h; }
      przerysuj();
    }
    const przycisk = (napis, klik, klasa = '') => { const b = wezel(`<button type="button" class="guzik ${klasa}">${napis}</button>`); b.addEventListener('click', klik); return b; };
    const zmien = (f) => { zapamietaj(); f(element()); rysuj(); };
    const rozmiar = (k) => zmien((e) => {
      if (wybrane[0] === 't') { const s = miedzy(.025, e.s * k, .2); if (e.w) e.w *= s / e.s; e.s = s; return; }
      const w = miedzy(.05, e.w * k, 1.05), h = e.h * (w / e.w); e.x -= (w - e.w) / 2; e.y -= (h - e.h) / 2; e.w = w; e.h = h;
    });
    function napisz(e) { // pole na tekst zamiast paska z przyciskami
      dol.replaceChildren();
      const f = wezel('<form class="wa-napis"><input type="text" maxlength="80" aria-label="Treść napisu" placeholder="Wpisz napis"><button type="submit" class="guzik zapisz">Gotowe</button></form>');
      const pole = $('input', f); pole.value = e ? e.t : '';
      f.addEventListener('submit', (z) => {
        z.preventDefault(); const t = pole.value.trim();
        if (t) { zapamietaj(); if (e) e.t = t; else { m.t = m.t || []; m.t.push({ t, x: .5, y: .5, s: .05, c: KOLORY[0][0], r: -2, u: 1, l: 0 }); wybrane = ['t', m.t.length - 1]; } }
        rysuj();
      });
      dol.append(f); pole.focus();
    }
    function znaczki() {
      dol.replaceChildren(przycisk('← Wróć', menu));
      const lista = wezel('<div class="wa-znaczki"></div>');
      for (const n of Album.ZNACZKI) {
        const [w0, h0] = Album.wymiar(n), k = 46 / Math.max(w0, h0);
        const b = wezel(`<button type="button" aria-label="${Album.nazwaZnaczka(n)}" title="${Album.nazwaZnaczka(n)}"><i class="naklejka" style="width:${Math.max(14, w0 * k)}px;height:${Math.max(14, h0 * k)}px">${Album.znak(n, Math.max(14, w0 * k), Math.max(14, h0 * k))}</i></button>`);
        b.addEventListener('click', () => {
          zapamietaj();
          const R = Album.ramkaReczna(m, P), s = R.w * .14, w = s * w0, h = s * h0;
          m.n = m.n || []; m.n.push({ n, x: .5 - w / R.w / 2, y: .5 - h / R.h / 2, w: w / R.w, h: h / R.h, r: 0 }); wybrane = ['n', m.n.length - 1]; rysuj();
        });
        lista.append(b);
      }
      dol.append(lista);
    }
    function menu() {
      dol.replaceChildren();
      const e = element();
      if (!e) {
        dol.append(przycisk('Napis', () => napisz()), przycisk('Znaczki', znaczki), przycisk('Przywróć układ strony', () => { przywroc = true; porzuc = true; zamknijOkno(); }, 'cichy'));
        return;
      }
      dol.append(przycisk('− Mniejsze', () => rozmiar(.88)), przycisk('+ Większe', () => rozmiar(1.14)), przycisk('⟲', () => zmien((x) => { x.r = miedzy(-30, (x.r || 0) - 3, 30); })), przycisk('⟳', () => zmien((x) => { x.r = miedzy(-30, (x.r || 0) + 3, 30); })));
      if (wybrane[0] === 't') {
        dol.append(przycisk('Popraw napis', () => napisz(e)), przycisk(e.u ? 'małe litery' : 'WIELKIE', () => zmien((x) => { x.u = x.u ? 0 : 1; })), przycisk(e.l > 0 ? 'Łuk w dół' : e.l < 0 ? 'Prosto' : 'Łuk w górę', () => zmien((x) => { x.l = x.l > 0 ? -1 : x.l < 0 ? 0 : 1; })));
        for (const [c, nazwa] of KOLORY) { const b = przycisk('', () => zmien((x) => { x.c = c; }), 'barwa'); b.style.background = c; b.setAttribute('aria-label', `Kolor ${nazwa}`); dol.append(b); }
      }
      if (wybrane[0] !== 'el') dol.append(przycisk('Usuń', () => { zapamietaj(); m[wybrane[0]].splice(wybrane[1], 1); wybrane = null; rysuj(); }, 'czerwony'));
      dol.append(przycisk('Gotowe', () => { wybrane = null; rysuj(); }, 'zapisz'));
    }
    // przeciąganie
    kartka.addEventListener('pointerdown', (z) => {
      if (z.button) return;
      const u = z.target.closest('.uchwyt'), cel = u ? biezacy() : z.target.closest('[data-r]');
      if (!cel) { if (wybrane) { wybrane = null; rysuj(); } return; }
      z.preventDefault();
      if (!u) { const [co, i] = cel.dataset.r.split(':'); wybrane = [co, +i]; uchwyty(); menu(); }
      const R = Album.ramkaReczna(m, P), e = element();
      ruch = { R, e, x: z.clientX, y: z.clientY, ex: e.x, ey: e.y, dalej: false };
      if (u) {
        const [hx, hy] = u.dataset.h.split(',').map(Number), w = cel.offsetWidth, h = cel.offsetHeight, t = wybrane[0] === 't';
        Object.assign(ruch, { hx, hy, w, h, cx: cel.offsetLeft + (t ? 0 : w / 2), cy: cel.offsetTop + (t ? 0 : h / 2), font: t ? Math.max(16, e.s * R.w) : 0, pocz: { ...e } });
      }
      try { kartka.setPointerCapture(z.pointerId); } catch { /* wskaźnik zniknął */ }
    });
    kartka.addEventListener('pointermove', (z) => {
      if (!ruch) return;
      const dx = (z.clientX - ruch.x) / skala, dy = (z.clientY - ruch.y) / skala;
      if (!ruch.dalej) { if (Math.hypot(dx, dy) < (ruch.hx === undefined ? 5 : 2)) return; ruch.dalej = true; zapamietaj(); }
      if (ruch.hx !== undefined) return ciagnij(z);
      const { R, e } = ruch, sx = wybrane[0] === 't' ? 0 : e.w / 2, sy = wybrane[0] === 't' ? 0 : e.h / 2; // środek zostaje na stronie
      e.x = miedzy(-sx, ruch.ex + dx / R.w, 1 - sx); e.y = miedzy(-sy, ruch.ey + dy / R.h, 1 - sy);
      przerysuj();
    });
    const pusc = () => { ruch = null; dopasuj(); };
    kartka.addEventListener('pointerup', pusc); kartka.addEventListener('pointercancel', pusc);
    kartka.addEventListener('contextmenu', (z) => z.preventDefault());

    $('[data-a="anuluj"]', okno).addEventListener('click', () => { porzuc = true; zamknijOkno(); });
    $('[data-a="zapisz"]', okno).addEventListener('click', () => zamknijOkno());
    $('[data-a="cofnij"]', okno).addEventListener('click', () => { if (historia.length) { m = JSON.parse(historia.pop()); rysuj(); } });
    // pasek na dole zmienia wysokość (przyciski, znaczki), więc kartka dopasowuje się do tego, co zostało
    const miejsce = new ResizeObserver(() => dopasuj()); miejsce.observe(stol);
    // zapis także po „wstecz” w telefonie, żeby praca nie przepadła; tylko „Anuluj” ją porzuca
    otworzOkno(okno, () => {
      miejsce.disconnect();
      const zdjecia = m.el.map((e) => e.k);
      let op = null;
      if (przywroc) { op = { co: 'przywroc', album: a.adres, z: zdjecia }; a.strony = (a.strony || []).filter((s) => !s.z.some((k) => zdjecia.includes(k))); }
      else if (!porzuc && JSON.stringify(m) !== pierwotny) {
        const s = { ...m, z: zdjecia };
        op = { co: 'strona', album: a.adres, strona: s }; a.strony = (a.strony || []).filter((x) => !x.z.some((k) => zdjecia.includes(k))).concat(s);
      }
      if (!op) return;
      window.__album.zmienionyAlbum(`${a.id}-z-${zdjecia[0]}`);
      window.ALBUM.zmien(op, window.__album.powiedz);
      window.__album.powiedz(przywroc ? 'Strona wróciła do zwykłego układu.' : 'Strona zapisana.');
    });
    dopasuj(); rysuj();
  }
})();
