/* „Ozdabiaj”: przesuwanie, powiększanie i obracanie zdjęć, napisy i znaczki na stronie ze zdjęciami.
   Tylko na urządzeniu z kluczem. Zapisana strona zostaje taka u wszystkich (patrz album.js i zapis.mjs). */
(() => {
  const { D, $, $$, wezel, otworzOkno, zamknijOkno } = Silnik;
  const KOLORY = [['#1f642a', 'zielony'], ['#0a657b', 'morski'], ['#c9364d', 'czerwony'], ['#44307c', 'fioletowy'], ['#263a33', 'czarny']];
  const miedzy = (a, x, b) => Math.max(a, Math.min(b, x));
  const stronyWidoku = () => (window.__album.widok().strony || []).filter((s) => s.el && s.el.model && s.el.model.el.length);

  const guzik = wezel('<button type="button" class="ozdabiaj" hidden>✎ Ozdabiaj</button>');
  $('#album').append(guzik);
  const pokazGuzik = () => { const w = window.__album && window.__album.widok(); guzik.hidden = !(window.ALBUM && window.ALBUM.mozeZmieniac() && w && w.rodzaj === 'album' && stronyWidoku().length); };
  document.addEventListener('album-widok', () => setTimeout(pokazGuzik, 0));
  guzik.addEventListener('click', () => {
    const s = stronyWidoku();
    if (s.length === 1) return otworz(s[0].el);
    const okno = wezel('<div class="okno pytanie" role="dialog" aria-modal="true" aria-label="Którą stronę ozdobić?"><div class="tlo"></div><div class="karta-szukaj"><h2>Którą stronę?</h2><div class="przyciski"><button type="button" class="guzik tak2">Lewą</button><button type="button" class="guzik tak2">Prawą</button></div></div></div>');
    $('.tlo', okno).addEventListener('click', () => zamknijOkno());
    $$('.tak2', okno).forEach((b, i) => b.addEventListener('click', () => { zamknijOkno(); setTimeout(() => otworz(s[i].el), 120); }));
    otworzOkno(okno, () => {});
  });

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
    let skala = 1;
    const dopasuj = () => {
      skala = Math.min((stol.clientWidth - 12) / W, (stol.clientHeight - 12) / H, 1.4);
      Object.assign(kartka.style, { width: `${W}px`, height: `${H}px`, transform: `translate(-50%, -50%) scale(${skala})` });
    };
    const element = () => (wybrane ? m[wybrane[0]][wybrane[1]] : null);
    const zapamietaj = () => { historia.push(JSON.stringify(m)); if (historia.length > 60) historia.shift(); };
    function rysuj() {
      strona.innerHTML = Album.recznie(a, m, P);
      strona.prepend(...naglowek.map((x) => x.cloneNode(true)));
      $$('.mini:not(.gotowa)', strona).forEach((el) => { const f = Silnik.FILMY.get(el.dataset.mini), o = new Image(); o.alt = ''; o.referrerPolicy = 'no-referrer'; o.draggable = false; o.src = f.miniatura; el.append(o); el.classList.add('gotowa'); });
      if (wybrane) { const e = $(`[data-r="${wybrane[0]}:${wybrane[1]}"]`, strona); if (e) e.classList.add('wybrane'); else wybrane = null; }
      menu();
    }
    const przycisk = (napis, klik, klasa = '') => { const b = wezel(`<button type="button" class="guzik ${klasa}">${napis}</button>`); b.addEventListener('click', klik); return b; };
    const zmien = (f) => { zapamietaj(); f(element()); rysuj(); };
    const rozmiar = (k) => zmien((e) => {
      if (wybrane[0] === 't') { e.s = miedzy(.025, e.s * k, .2); return; }
      const w = miedzy(.05, e.w * k, 1.05), h = e.h * (w / e.w); e.x -= (w - e.w) / 2; e.y -= (h - e.h) / 2; e.w = w; e.h = h;
    });
    function napisz(e) { // pole na tekst zamiast paska z przyciskami
      dol.replaceChildren();
      const f = wezel('<form class="wa-napis"><input type="text" maxlength="80" aria-label="Treść napisu" placeholder="Wpisz napis"><button type="submit" class="guzik zapisz">Gotowe</button></form>');
      const pole = $('input', f); pole.value = e ? e.t : '';
      f.addEventListener('submit', (z) => {
        z.preventDefault(); const t = pole.value.trim();
        if (t) { zapamietaj(); if (e) e.t = t; else { m.t = m.t || []; m.t.push({ t, x: .5, y: .5, s: .06, c: KOLORY[0][0], r: -2 }); wybrane = ['t', m.t.length - 1]; } }
        rysuj();
      });
      dol.append(f); pole.focus();
    }
    function znaczki() {
      dol.replaceChildren(przycisk('← Wróć', menu));
      const lista = wezel('<div class="wa-znaczki"></div>');
      for (const n of Album.ZNACZKI) {
        const b = wezel(`<button type="button" aria-label="Wstaw znaczek"><i class="naklejka">${Album.znak(n, 44, n === 'kolka' ? 52 : 44)}</i></button>`);
        b.addEventListener('click', () => {
          zapamietaj();
          const R = Album.ramkaReczna(m, P), s = R.w * .14, w = n === 'kolka' ? s * .35 : n === 'prosiaki' || n === 'pociag' ? s * 2.6 : n === 'obwodka' || n === 'zakreslacz' ? s * 2.4 : s, h = n === 'kolka' ? s * 2.2 : n === 'prosiaki' || n === 'pociag' ? s * .9 : n === 'obwodka' ? s * 1.9 : n === 'zakreslacz' ? s * .6 : s;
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
        dol.append(przycisk('Popraw napis', () => napisz(e)));
        for (const [c, nazwa] of KOLORY) { const b = przycisk('', () => zmien((x) => { x.c = c; }), 'barwa'); b.style.background = c; b.setAttribute('aria-label', `Kolor ${nazwa}`); dol.append(b); }
      }
      if (wybrane[0] !== 'el') dol.append(przycisk('Usuń', () => { zapamietaj(); m[wybrane[0]].splice(wybrane[1], 1); wybrane = null; rysuj(); }, 'czerwony'));
      dol.append(przycisk('Gotowe', () => { wybrane = null; rysuj(); }, 'zapisz'));
    }
    // przeciąganie
    let ruch = null;
    strona.addEventListener('pointerdown', (z) => {
      const cel = z.target.closest('[data-r]');
      if (!cel) { if (wybrane) { wybrane = null; rysuj(); } return; }
      z.preventDefault();
      const [co, i] = cel.dataset.r.split(':'); wybrane = [co, +i];
      $$('.wybrane', strona).forEach((x) => x.classList.remove('wybrane')); cel.classList.add('wybrane'); menu();
      const R = Album.ramkaReczna(m, P), e = element();
      ruch = { cel, R, e, x: z.clientX, y: z.clientY, ex: e.x, ey: e.y, lewo: parseFloat(cel.style.left), gora: parseFloat(cel.style.top), dalej: false };
      try { strona.setPointerCapture(z.pointerId); } catch { /* wskaźnik zniknął */ }
    });
    strona.addEventListener('pointermove', (z) => {
      if (!ruch) return;
      const dx = (z.clientX - ruch.x) / skala, dy = (z.clientY - ruch.y) / skala;
      if (!ruch.dalej) { if (Math.hypot(dx, dy) < 5) return; ruch.dalej = true; zapamietaj(); }
      const { R, e } = ruch, sx = wybrane[0] === 't' ? 0 : e.w / 2, sy = wybrane[0] === 't' ? 0 : e.h / 2; // środek zostaje na stronie
      e.x = miedzy(-sx, ruch.ex + dx / R.w, 1 - sx); e.y = miedzy(-sy, ruch.ey + dy / R.h, 1 - sy);
      ruch.cel.style.left = `${ruch.lewo + (e.x - ruch.ex) * R.w}px`; ruch.cel.style.top = `${ruch.gora + (e.y - ruch.ey) * R.h}px`;
    });
    const pusc = () => { ruch = null; };
    strona.addEventListener('pointerup', pusc); strona.addEventListener('pointercancel', pusc);
    strona.addEventListener('contextmenu', (z) => z.preventDefault());

    $('[data-a="anuluj"]', okno).addEventListener('click', () => { porzuc = true; zamknijOkno(); });
    $('[data-a="zapisz"]', okno).addEventListener('click', () => zamknijOkno());
    $('[data-a="cofnij"]', okno).addEventListener('click', () => { if (historia.length) { m = JSON.parse(historia.pop()); rysuj(); } });
    addEventListener('resize', dopasuj);
    // zapis także po „wstecz” w telefonie, żeby praca nie przepadła; tylko „Anuluj” ją porzuca
    otworzOkno(okno, () => {
      removeEventListener('resize', dopasuj);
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
