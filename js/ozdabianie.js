/* Ozdabianie prosto w otwartym albumie: obie strony rozkładówki naraz, bez osobnego okna i bez zmiany
   wielkości kartek. Tylko na komputerze z kluczem. Zapisana strona zostaje taka u wszystkich (album.js, zapis.mjs).

   Rejestr dla nowych narzędzi (wbudowane „Napis”, „Znaczki” i przyciski przy zaznaczonym też z niego korzystają):

     Narzędzia części D (kadr, kształt, układy, papier, pisak, linie) są w js/narzedzia.js, doczytywanym na komputerze z kluczem.

     Ozdabianie.dodatek({
       id: 'pisak',
       pasek: { nazwa, ikona, klik(api, przycisk) },          // przycisk w pasku pod książką
       maly: { el: [p…], n: [p…], t: [p…], d: [p…] },          // mały pasek przy zaznaczonej rzeczy danego rodzaju
         // p = { nazwa, ikona?, html?(wyb), klasa?, podpis?, klik(api, wyb, przycisk), widac?(wyb), wcisniety?(wyb) }
       wcisniecie(e, api, punkt),   // pointerdown na stronie, gdy api.narzedzie() === id; true = obsłużone
       koniec(api),                 // narzędzie przestaje być wybrane
       poRysowaniu(s, api)          // po każdym przerysowaniu strony s
       kolejnosc,                   // mniejsza = wcześniej w małym pasku
       dwuklikZdjecia(api),         // dwa kliknięcia w zdjęcie
       linie: { start(dane), ruch(dx, dy, alt) -> [dx, dy], rozmiar(c, z) -> z, pokaz(), koniec() }  // przy przeciąganiu
     })

   Tryb (api.tryb(obiekt)) przejmuje mysz i klawisze, dopóki się nie skończy: { wcisniecie(z) -> true = obsłużone,
   klawisze(z) -> true = obsłużone, koniec(), przedHistoria(), odswiez(), rozmiar() }.

   api:
     strony()        -> [{ el, a, P, m, strona: 'l'|'p'|'' }]  m to model strony (el, n, t, d, pap), R = api.ramka(s)
     wybrane()       -> { s, co: 'el'|'n'|'t'|'d', i, e, wezel } albo null;  wybierz(s, co, i), odznacz()
     zmien(fn)       fn(wybrane) zmienia modele; historia i przerysowanie robią się same
     przed(), koniecZmiany(przed)  dla zmian robionych na żywo (kadr, gumka): jeden krok historii
     album.papier    papier całego albumu (w historii; zapisuje się dopiero przy „Zapisz”)
     rysuj()         przerysowuje strony i ramkę;  historia.cofnij(), historia.ponow()
     narzedzie(id?)  wybrane narzędzie (null wyłącza);  punkt(x, y) -> { s, x, y } w ułamkach ramki strony albo null
     ramka(s), miejsce(s, w, h, cel) (wolne miejsce w pikselach strony), panel(wezel|null, przycisk),
     lista(przycisk, pozycje), powiedz(tekst) */
(() => {
  const { D, $, $$, wezel, miedzy, FILMY } = Silnik;
  const KOLORY = [['#1f642a', 'zielony'], ['#0a657b', 'morski'], ['#c9364d', 'czerwony'], ['#44307c', 'fioletowy'], ['#263a33', 'czarny']];
  // Ozdabia się tylko na komputerze (mysz albo gładzik) i tylko na urządzeniu z kluczem.
  const komputer = matchMedia('(hover: hover) and (pointer: fine)');
  const mozna = () => komputer.matches && !!window.ALBUM && window.ALBUM.mozeZmieniac();
  const CZCIONKI = [['', 'Pisak'], ['druk', 'Równe'], ['caveat', 'Szybkie'], ['dancing', 'Ozdobne'], ['amatic', 'Wysokie'], ['patrick', 'Szkolne']];
  const LUKI = [[0, 'Prosto'], [1, 'Łuk w górę'], [-1, 'Łuk w dół']];
  const LIMIT_JEDEN = 40000, LIMIT_RAZEM = 400000; // znaki zapisu; album ma się dalej szybko otwierać
  const LIMIT_NAPISU = 300;
  const RYSUNKOWE = ['obwodka', 'obwodka-zielona', 'obwodka-niebieska', 'zakreslacz', 'zakreslacz-owal', 'fala', 'fala-czerwona', 'zygzak', 'kreska', 'galazka', 'paski', 'kolka'];
  const zestaw = () => (D.znaczki || []).filter((z) => !z.ukryty);
  const KSZTALTY = [['prostokat', 'Prostokąt'], ['kolko', 'Kółko'], ['owal', 'Owal'], ['serce', 'Serce']];
  function obrys(x, co, l, g, w, h) {
    x.beginPath();
    if (co === 'kolko' || co === 'owal') x.ellipse(l + w / 2, g + h / 2, w / 2, h / 2, 0, 0, 7);
    else if (co === 'serce') {
      const X = (v) => l + v * w, Y = (v) => g + v * h;
      x.moveTo(X(.5), Y(.98)); x.bezierCurveTo(X(.1), Y(.7), X(0), Y(.5), X(0), Y(.3));
      x.bezierCurveTo(X(0), Y(-.03), X(.4), Y(-.07), X(.5), Y(.22)); x.bezierCurveTo(X(.6), Y(-.07), X(1), Y(-.03), X(1), Y(.3));
      x.bezierCurveTo(X(1), Y(.5), X(.9), Y(.7), X(.5), Y(.98));
    } else x.rect(l, g, w, h);
    x.closePath();
  }
  // obrazek z komputera jako mały znaczek; ksztalt '' zostawia go bez wycinania (przezroczyste PNG)
  function wytnijZnaczek(obraz, ksztalt, bok = 256, jakosc = .85) {
    const iw = obraz.naturalWidth, ih = obraz.naturalHeight;
    const a = ksztalt === 'kolko' || ksztalt === 'serce' ? 1 : ksztalt === 'owal' ? (iw >= ih ? 4 / 3 : 3 / 4) : miedzy(ksztalt ? .66 : .2, iw / ih, ksztalt ? 1.6 : 5);
    const w = Math.max(1, Math.round(a >= 1 ? bok : bok * a)), h = Math.max(1, Math.round(a >= 1 ? bok / a : bok));
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h;
    const b = ksztalt ? Math.max(3, Math.round(bok * .035)) : 0;
    if (ksztalt) { obrys(x, ksztalt, 0, 0, w, h); x.fillStyle = '#fff'; x.fill(); obrys(x, ksztalt, b, b, w - 2 * b, h - 2 * b); x.save(); x.clip(); }
    const s = Math.max((w - 2 * b) / iw, (h - 2 * b) / ih);
    x.drawImage(obraz, (w - iw * s) / 2, (h - ih * s) * .4, iw * s, ih * s);
    let d = c.toDataURL('image/webp', jakosc);
    if (!d.startsWith('data:image/webp')) d = ksztalt === 'prostokat' ? c.toDataURL('image/jpeg', jakosc) : c.toDataURL('image/png'); // starsze Safari
    if (d.length > LIMIT_JEDEN && bok > 64) return wytnijZnaczek(obraz, ksztalt, Math.round(bok * .82), Math.max(.6, jakosc - .08));
    return { d, w, h };
  }
  function przezroczysty(obraz) {
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 64;
    x.drawImage(obraz, 0, 0, 64, 64);
    const p = x.getImageData(0, 0, 64, 64).data;
    let ile = 0; for (let i = 3; i < p.length; i += 4) if (p[i] < 200) ile++;
    return ile > 40;
  }

  const ik = (d) => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const IK = {
    cofnij: ik('<path d="M8 5L4 9l4 4"/><path d="M4 9h10a6 6 0 010 12h-3"/>'), ponow: ik('<path d="M16 5l4 4-4 4"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
    napis: ik('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>'), znaczki: ik('<path d="M12 3l2.700 5.800 6.300.700-4.700 4.300 1.300 6.200L12 16.900 6.400 20l1.300-6.200L3 9.500l6.300-.700z"/>'),
    podwoj: ik('<rect x="8" y="8" width="12" height="12" rx="1.500"/><path d="M16 4H5.500A1.500 1.500 0 004 5.500V16"/>'),
    usun: ik('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    wierzch: ik('<path d="M12 20V5M6 11l6-6 6 6"/>'), spod: ik('<path d="M12 4v15M6 13l6 6 6-6"/>'),
    obrot: ik('<path d="M20 11a8 8 0 10-2.300 6"/><path d="M20 5v6h-6"/>')
  };

  // ---------- rejestr narzędzi ----------
  const dodatki = [];
  const dodatek = (d) => { dodatki.push(d); };
  let E = null; // trwające ozdabianie

  // ---------- pomocnicze ----------
  const okragle = (v) => +v.toFixed(4);
  const jestFilm = (k) => String(k).startsWith('f:');
  // wielkość i miejsce elementu w pikselach strony; napis jest zaczepiony środkiem
  function pudlo(wz) {
    const w = wz.offsetWidth, h = wz.offsetHeight, t = wz.classList.contains('dopisek');
    return { x: wz.offsetLeft - (t ? w / 2 : 0), y: wz.offsetTop - (t ? h / 2 : 0), w, h };
  }
  const skalaStrony = (el) => { const r = el.getBoundingClientRect(); return { r, k: r.width / el.offsetWidth || 1 }; };
  // wolne miejsce na stronie (w jej pikselach): najbliżej celu, a gdy go nie ma, tam, gdzie najmniej się nakłada
  function miejsce(el, w, h, obszar, cel, bez) {
    const { r, k } = skalaStrony(el);
    const zajete = [...el.querySelectorAll('.foto, .t-album, .bilet, .naklejka, .kolka, .dopisek, .rysunek')].filter((x) => x !== bez).map((x) => {
      const q = x.getBoundingClientRect(); return { x: (q.left - r.left) / k, y: (q.top - r.top) / k, w: q.width / k, h: q.height / k };
    });
    const { x: ox, y: oy, w: ow, h: oh } = obszar, c = cel || { x: ox + ow / 2, y: oy + oh / 2 };
    let naj = null;
    const maxX = Math.max(ox, ox + ow - w), maxY = Math.max(oy, oy + oh - h);
    for (let y = oy; y <= maxY; y += 10) for (let x = ox; x <= maxX; x += 10) {
      let nakl = 0;
      for (const z of zajete) nakl += Math.max(0, Math.min(x + w, z.x + z.w + 4) - Math.max(x, z.x - 4)) * Math.max(0, Math.min(y + h, z.y + z.h + 4) - Math.max(y, z.y - 4));
      const o = nakl * 1000 + Math.hypot(x + w / 2 - c.x, y + h / 2 - c.y);
      if (!naj || o < naj.o) naj = { x, y, nakl, o };
    }
    return naj || { x: ox, y: oy, nakl: 1 };
  }
  // nowy obrazek bierze się tylko wtedy, gdy jest większy (mocno przybliżony kadr)
  const szerokoscMini = (x) => { const o = x.querySelector('img'), m = o && /=w(\d+)/.exec(o.getAttribute('src')); return m ? +m[1] : 0; };
  const ostrzejsza = (nowa, stara) => szerokoscMini(nowa) > Math.max(640, szerokoscMini(stara));
  // stronę da się ozdobić, gdy ma swój model i coś, co ją trzyma w albumie
  const doOzdoby = (el) => !!(el && el.model && el.isConnected && (el.model.el.length || el.model.kot));

  // ---------- jednorazowa karteczka ----------
  const PODPOWIEDZ = 'album-ozdabianie-podpowiedz';
  const widziana = () => { try { return !!localStorage.getItem(PODPOWIEDZ); } catch { return true; } };
  const zapamietajPodpowiedz = () => { try { localStorage.setItem(PODPOWIEDZ, '1'); } catch { /* tryb prywatny */ } const k = $('.oz-kartka'); if (k) k.remove(); };
  function podpowiedz() {
    const stara = $('.oz-kartka'); if (stara) stara.remove();
    const w = window.__album && window.__album.widok();
    if (E || !mozna() || widziana() || !w || w.rodzaj !== 'album') return;
    const strony = w.strony.map((s) => s.el).filter(doOzdoby);
    if (!strony.length) return;
    const k = wezel('<div class="oz-kartka" role="note"><p>Chcesz coś tu zmienić? Kliknij dwa razy w puste miejsce na kartce.</p><button type="button">Rozumiem</button></div>');
    $('button', k).addEventListener('click', zapamietajPodpowiedz);
    document.body.append(k);
    let naj = null;
    for (const el of strony) {
      const { r, k: sk } = skalaStrony(el), W = k.offsetWidth / sk, H = k.offsetHeight / sk;
      const m = miejsce(el, W, H, { x: 16, y: 16, w: el.offsetWidth - 32, h: el.offsetHeight - 32 }, { x: el.offsetWidth / 2, y: el.offsetHeight * .8 });
      if (!naj || m.o < naj.o) naj = { o: m.o, x: r.left + m.x * sk, y: r.top + m.y * sk };
    }
    Object.assign(k.style, { left: `${Math.round(naj.x)}px`, top: `${Math.round(naj.y)}px` });
  }
  // Narzędzia (js/narzedzia.js) przydają się tylko przy ozdabianiu: doczytują się w spokojnej chwili na komputerze
  // z kluczem, a gdyby ktoś był szybszy, przy wejściu w ozdabianie. Bez nich zostaje napis i znaczki.
  let narzedzia = null, sa = false;
  const wczytajNarzedzia = () => narzedzia || (narzedzia = new Promise((ok) => {
    const s = document.createElement('script');
    s.src = 'js/narzedzia.js?v=56';
    s.onload = () => { sa = true; ok(); };
    s.onerror = () => { s.remove(); narzedzia = null; ok(); };
    document.body.append(s);
  }));
  document.addEventListener('album-widok', () => { if (mozna() && !narzedzia) setTimeout(wczytajNarzedzia, 400); });
  document.addEventListener('album-widok', podpowiedz);
  addEventListener('resize', () => { if ($('.oz-kartka')) setTimeout(podpowiedz, 400); });

  const wejdz = (el) => { if (!E && !$('.okno') && doOzdoby(el)) otworz(el); };
  window.Ozdabianie = { mozna, dodatek, otworz: (el) => (sa ? wejdz(el) : wczytajNarzedzia().then(() => wejdz(el))) };

  // ---------- tryb ozdabiania ----------
  function otworz(kliknieta) {
    const widok = window.__album.widok();
    const elementy = widok.strony.map((s) => s.el).filter(doOzdoby);
    if (!elementy.includes(kliknieta)) return;
    const porownaj = (m) => JSON.stringify([m.p, m.el, m.n, m.t, m.d || [], m.pap || '']); // kadr, kształt i wklejenie siedzą w el
    const strony = elementy.map((el) => {
      const a = D.albumy.find((x) => x.id === el.albumId), m = JSON.parse(JSON.stringify(el.model));
      const z0 = m.z || m.el.map((e) => e.k);
      // kotwica: miejsce strony w albumie, także gdy to zdjęcie przeniesie się na inną stronę
      const rzeczy = [...a.filmy.map((f) => `f:${f.yt}`), ...a.wszystkie.map((f) => f.klucz)];
      const kolejnosc = (k) => { const i = rzeczy.indexOf(k); return i < 0 ? 1e9 : i; };
      // strona z filmami, układana na innym ekranie, mieści się pod nagłówkiem (tak samo jak w album.js)
      let P = el.pole;
      if (m.g === 'f' && P.nag && Album.ramkaReczna(m, P) !== P) { const od = P.y + (P.nag[0].y + P.nag[0].h) * P.h + 8; P = { ...P, y: od, h: P.y + P.h - od }; }
      const kot = m.kot || z0.slice().sort((x, y) => kolejnosc(x) - kolejnosc(y))[0];
      delete m.z; delete m.kot; m.n = m.n || []; m.t = m.t || [];
      return {
        el, a, P, m, z0, kot, org: porownaj(m), orgEl: JSON.parse(JSON.stringify(m.el)),
        strona: el.classList.contains('lewa') ? 'l' : el.classList.contains('prawa') ? 'p' : '',
        dzieci: [...el.childNodes], klasa: el.className, stale: [...el.children].filter((x) => x.matches('.t-album, .bilet'))
      };
    });
    // papier całego albumu; obie strony należą do jednego albumu
    const album = { papier: strony[0].a.papier || '' }, papier0 = album.papier;
    const inne = widok.strony.map((s) => s.el).filter((el) => el && !elementy.includes(el)).map((el) => ({ el, klasa: el.className }));
    let tryb = null;
    const poziomo = document.body.dataset.poziomo === 'tak';
    const ksiega = $('.ksiega');
    const okno0 = `${innerWidth}x${innerHeight}`;
    let wybor = null, narzedzie = null, pisanie = null, ciagniecie = null, aktywna = elementy.indexOf(kliknieta), ostatniDol = null, przesun = null;
    let cofnij = [], ponow = [], klatka = 0;

    const warstwa = wezel('<div class="oz-warstwa"></div>');
    const ramka = wezel('<div class="oz-ramka" hidden></div>');
    const maly = wezel('<div class="oz-maly" role="toolbar" aria-label="Zaznaczona rzecz" hidden></div>');
    const pasek = wezel(`<div class="oz-pasek${poziomo ? ' bokiem' : ''}" role="toolbar" aria-label="Ozdabianie"><div class="oz-grupa oz-narz"></div><div class="oz-prawa"><div class="oz-grupa oz-hist"></div><div class="oz-grupa oz-koniec"></div></div></div>`);
    let panel = null, panelOd = null, menu = null, pytanie = null;
    warstwa.append(ramka, maly, pasek);

    const przycisk = (nazwa, ikona, klik, klasa = '') => {
      const b = wezel(`<button type="button" class="oz-guzik ${klasa}">${ikona || ''}<span>${nazwa}</span></button>`);
      if (klik) b.addEventListener('click', (e) => klik(b, e));
      return b;
    };
    const bCofnij = przycisk('Cofnij', IK.cofnij, () => historia.cofnij()), bPonow = przycisk('Ponów', IK.ponow, () => historia.ponow());
    $('.oz-hist', pasek).append(bCofnij, bPonow);
    for (const d of dodatki) if (d.pasek) {
      const b = przycisk(d.pasek.nazwa, d.pasek.ikona, (x) => { zamknijMenu(); zakonczTryb(); d.pasek.klik(api, x); });
      b.dataset.id = d.id; $('.oz-narz', pasek).append(b);
    }
    $('.oz-koniec', pasek).append(
      przycisk('Anuluj', '', () => anuluj()),
      przycisk('Zapisz', '', () => zapisz(), 'oz-zapisz'),
      przycisk('Przywróć układ strony', '', () => przywracanie(), 'oz-przywroc'));

    // ---------- modele, historia, rysowanie ----------
    const ramkaS = (s) => Album.ramkaReczna(s.m, s.P);
    const migawka = () => JSON.stringify([album.papier, ...strony.map((s) => s.m)]);
    const wczytaj = (t) => { const [p, ...m] = JSON.parse(t); album.papier = p; m.forEach((x, i) => { strony[i].m = x; }); };
    // koniec kadrowania albo rysowania (zmiany zostają)
    function zakonczTryb() { const t = tryb; if (!t) return; tryb = null; t.koniec(); odswiez(); }
    const przedHistoria = () => { skonczPisac(); if (tryb && tryb.przedHistoria) tryb.przedHistoria(); };
    function zapamietaj(przed) { if (przed === migawka()) return false; cofnij.push(przed); if (cofnij.length > 80) cofnij.shift(); ponow = []; return true; }
    const historia = {
      cofnij() { przedHistoria(); if (!cofnij.length) return; przesun = null; ponow.push(migawka()); wczytaj(cofnij.pop()); rysuj(); },
      ponow() { przedHistoria(); if (!ponow.length) return; przesun = null; cofnij.push(migawka()); wczytaj(ponow.pop()); rysuj(); }
    };
    function zmien(fn) {
      skonczPisac(); przesun = null;
      const przed = migawka(); fn(wybrane()); zapamietaj(przed); rysuj();
    }
    const brudne = () => album.papier !== papier0 || strony.some((s) => porownaj(s.m) !== s.org);

    function miniatury(el) {
      $$('.mini:not(.gotowa)', el).forEach((x) => {
        const f = FILMY.get(x.dataset.mini), o = new Image();
        if (x.querySelector('img') || x.classList.contains('wdrodze')) return;
        o.alt = ''; o.referrerPolicy = 'no-referrer'; o.draggable = false; window.Pliki.ustaw(o, x.dataset.duza || f.miniatura || `https://i.ytimg.com/vi/${encodeURIComponent(f.yt)}/hqdefault.jpg`); x.append(o); x.classList.add('gotowa');
      });
    }
    function opiszElementy(el) {
      $$('[data-r]', el).forEach((x) => {
        x.tabIndex = 0;
        const [co, i] = x.dataset.r.split(':'), s = strony.find((q) => q.el === el);
        if (co === 'd') { x.removeAttribute('aria-hidden'); x.setAttribute('role', 'button'); x.setAttribute('aria-label', 'Rysunek'); }
        if (co === 't') { x.setAttribute('role', 'button'); x.setAttribute('aria-label', `Napis: ${s.m.t[i].t}`); }
        if (co === 'n') { x.removeAttribute('aria-hidden'); x.setAttribute('role', 'button'); x.setAttribute('aria-label', `Znaczek: ${Album.nazwaZnaczka(String(s.m.n[i].n))}`); }
      });
    }
    function rysujStrone(s) {
      const t = document.createElement('div');
      t.innerHTML = Album.recznie({ ...s.a, papier: album.papier }, s.m, s.P);
      // wczytane już zdjęcia zostają w tych samych węzłach, więc nic nie mruga
      const minie = new Map($$('.mini', s.el).map((x) => [x.dataset.mini, x]));
      $$('.mini', t).forEach((x) => { const stara = minie.get(x.dataset.mini); if (stara && !ostrzejsza(x, stara)) x.replaceWith(stara); });
      s.el.replaceChildren(...s.stale, ...t.childNodes);
      miniatury(s.el); opiszElementy(s.el);
      Album.papier(s.el, s.m.pap || album.papier); // papier strony, także po cofnięciu
      for (const d of dodatki) if (d.poRysowaniu) d.poRysowaniu(s, api);
    }
    function rysuj() {
      const fokus = document.activeElement && document.activeElement.closest && document.activeElement.closest('.strona [data-r]');
      strony.forEach(rysujStrone);
      inne.forEach((x) => Album.papier(x.el, album.papier));
      if (wybor && !wezelWybrany()) wybor = null;
      if (fokus && wybor) wezelWybrany().focus({ preventScroll: true });
      odswiez();
    }
    const wezelWybrany = () => (wybor ? $(`[data-r="${wybor.co}:${wybor.i}"]`, wybor.s.el) : null);
    function wybrane() {
      const w = wezelWybrany();
      return w ? { s: wybor.s, co: wybor.co, i: wybor.i, e: wybor.s.m[wybor.co][wybor.i], wezel: w } : null;
    }
    function wybierz(s, co, i) {
      zamknijMenu();
      wybor = s ? { s, co, i: +i } : null;
      if (s) aktywna = strony.indexOf(s);
      odswiez();
    }
    const odznacz = () => wybierz(null);
    // ramka, mały pasek i stan przycisków
    function odswiez() {
      bCofnij.setAttribute('aria-disabled', String(!cofnij.length)); bPonow.setAttribute('aria-disabled', String(!ponow.length));
      $$('.oz-narz .oz-guzik', pasek).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === narzedzie || b === panelOd)));
      rysujRamke(); rysujMaly();
      if (panel && panel.odswiez) panel.odswiez();
      if (tryb && tryb.odswiez) tryb.odswiez();
    }

    // ---------- ramka z uchwytami ----------
    const KURSORY = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
    const ROGI = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    // prostokąt elementu na ekranie: środek, wielkość i kąt
    function naEkranie(w) {
      const { r, k } = skalaStrony(w.s.el), p = pudlo(w.wezel);
      return { cx: r.left + (p.x + p.w / 2) * k, cy: r.top + (p.y + p.h / 2) * k, w: p.w * k, h: p.h * k, kat: +w.e.r || 0, strona: r, k };
    }
    function rysujRamke() {
      const w = wybrane();
      ramka.hidden = !w || !!tryb || !!ciagniecie && ciagniecie.rodzaj === 'ruch' && ciagniecie.dalej;
      if (ramka.hidden) return;
      const o = naEkranie(w);
      Object.assign(ramka.style, { left: `${o.cx - o.w / 2}px`, top: `${o.cy - o.h / 2}px`, width: `${o.w}px`, height: `${o.h}px`, transform: `rotate(${o.kat}deg)` });
      ramka.replaceChildren();
      if (pisanie) return;
      const { co, e } = w;
      const boki = co === 'el' || co === 'd' || (co === 'n' && RYSUNKOWE.includes(e.n)) ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : co === 't' && !e.l ? [[1, 0], [-1, 0]] : [];
      for (const [hx, hy] of [...boki, ...ROGI]) {
        const u = wezel(`<i class="uchwyt" data-h="${hx},${hy}"></i>`), kat = Math.atan2(hy, hx) * 180 / Math.PI + o.kat;
        Object.assign(u.style, { left: `${50 + hx * 50}%`, top: `${50 + hy * 50}%`, cursor: KURSORY[((Math.round(kat / 45) % 4) + 4) % 4] });
        ramka.append(u);
      }
      // uchwyt obrotu pod ramką (tam, gdzie na ekranie jest dół); gdy brakuje miejsca, po drugiej stronie
      const d = o.h / 2 + 30, c = Math.cos(o.kat * Math.PI / 180), s = Math.sin(o.kat * Math.PI / 180);
      const dol = c >= 0 ? 1 : -1, granica = Math.min(o.strona.bottom + 16, innerHeight - 16, poziomo ? innerHeight : pasek.getBoundingClientRect().top - 14);
      const y = o.cy + dol * d * c, strona_ = y > granica ? -dol : dol;
      const obrot = wezel(`<i class="uchwyt-obrot" title="Obróć">${IK.obrot}</i>`);
      obrot.style.top = strona_ > 0 ? 'calc(100% + 30px)' : '-30px';
      obrot.dataset.x = o.cx - strona_ * d * s; obrot.dataset.y = o.cy + strona_ * d * c;
      ramka.append(obrot);
    }

    // ---------- mały pasek przy zaznaczonym ----------
    function rysujMaly() {
      const w = wybrane();
      maly.hidden = !w || !!tryb || !!pisanie || !!ciagniecie && ciagniecie.dalej;
      if (maly.hidden) return;
      maly.replaceChildren();
      for (const d of [...dodatki].sort((x, y) => (x.kolejnosc || 0) - (y.kolejnosc || 0))) for (const p of (d.maly && d.maly[w.co]) || []) {
        if (p.widac && !p.widac(w)) continue;
        const b = przycisk(p.html ? p.html(w) : p.nazwa, p.ikona, (x) => { const teraz = wybrane(); if (teraz) p.klik(api, teraz, x); }, p.klasa);
        b.setAttribute('aria-label', p.podpis || p.nazwa); b.title = p.podpis || p.nazwa;
        if (p.wcisniety) b.setAttribute('aria-pressed', String(p.wcisniety(w)));
        maly.append(b);
      }
      if (!maly.firstChild) { maly.hidden = true; return; }
      // nad elementem i uchwytami, a gdy się nie mieści, pod nimi albo obok
      const o = naEkranie(w), c = Math.cos(o.kat * Math.PI / 180), s = Math.sin(o.kat * Math.PI / 180);
      const punkty = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [o.cx + x * o.w / 2 * c - y * o.h / 2 * s, o.cy + x * o.w / 2 * s + y * o.h / 2 * c]);
      const obrot = $('.uchwyt-obrot', ramka); if (obrot) punkty.push([+obrot.dataset.x, +obrot.dataset.y]);
      const x0 = Math.min(...punkty.map((p) => p[0])) - 12, x1 = Math.max(...punkty.map((p) => p[0])) + 12, y0 = Math.min(...punkty.map((p) => p[1])) - 16, y1 = Math.max(...punkty.map((p) => p[1])) + 16;
      const W = maly.offsetWidth, H = maly.offsetHeight, dno = poziomo ? innerHeight - 4 : Math.min(innerHeight - 4, pasek.getBoundingClientRect().top - 2);
      const lewy = poziomo ? 66 : 4, prawy = innerWidth - W - (poziomo ? 66 : 4);
      let x = miedzy(lewy, o.cx - W / 2, prawy), y = y0 - H - 4;
      if (y < 4) y = y1 + 4;
      if (y + H > dno) { // ani nad, ani pod: z boku
        y = miedzy(4, o.cy - H / 2, dno - H);
        x = x1 + 4 + W <= innerWidth - 4 ? x1 + 4 : x0 - 4 - W >= 4 ? x0 - 4 - W : x;
        if (x + W > x0 && x < x1) y = 4;
      }
      Object.assign(maly.style, { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` });
    }

    // ---------- listy (czcionka, kolor, łuk) i panel nad paskiem ----------
    function zamknijMenu() { if (menu) { menu.remove(); menu = null; } }
    function lista(od, pozycje, klasa = '') {
      const byla = menu && menu.od === od; zamknijMenu(); if (byla) return;
      menu = wezel(`<div class="oz-lista ${klasa}" role="menu"></div>`); menu.od = od;
      for (const p of pozycje) {
        const b = wezel(`<button type="button" role="menuitemradio" class="${p.klasa || ''}" aria-checked="${!!p.zaznaczony}">${p.html || p.nazwa}</button>`);
        if (p.wylaczony) b.setAttribute('aria-disabled', 'true');
        b.addEventListener('click', () => { if (p.wylaczony) return; zamknijMenu(); p.klik(); });
        menu.append(b);
      }
      warstwa.append(menu);
      const r = od.getBoundingClientRect(), W = menu.offsetWidth, H = menu.offsetHeight;
      const y = r.bottom + 4 + H <= innerHeight - 4 ? r.bottom + 4 : Math.max(4, r.top - 4 - H);
      Object.assign(menu.style, { left: `${miedzy(4, r.left, innerWidth - W - 4)}px`, top: `${y}px` });
      (menu.querySelector('[aria-checked="true"]') || menu.firstChild).focus({ preventScroll: true });
    }
    function otworzPanel(el, od) {
      if (panel) panel.remove();
      panel = el; panelOd = el ? od : null;
      if (el) { warstwa.append(el); ustawPanel(); }
      odswiez();
    }
    function ustawPanel() {
      if (!panel) return;
      const p = pasek.getBoundingClientRect();
      if (poziomo) {
        const n = $('.oz-narz', pasek).getBoundingClientRect();
        Object.assign(panel.style, { left: `${n.right + 6}px`, top: '8px', bottom: '8px', width: 'min(300px, 40vw)', maxHeight: 'none' });
        return;
      }
      const W = Math.min(+panel.dataset.w || 540, innerWidth - 16), r = panelOd ? panelOd.getBoundingClientRect() : p;
      Object.assign(panel.style, { width: `${W}px`, left: `${miedzy(8, r.left + r.width / 2 - W / 2, innerWidth - W - 8)}px`, bottom: `${innerHeight - p.top + 6}px`, maxHeight: `${Math.max(150, Math.min(380, p.top - 14))}px` });
    }
    function wybierzNarzedzie(id) {
      if (id === undefined) return narzedzie;
      if (narzedzie && narzedzie !== id) for (const d of dodatki) if (d.id === narzedzie && d.koniec) { narzedzie = id; d.koniec(api); }
      narzedzie = id; odswiez();
      return narzedzie;
    }

    // ---------- okno z pytaniem ----------
    function pytaj(tytul, opis, guziki) {
      zamknijMenu(); zamknijPytanie();
      const wroc = document.activeElement;
      pytanie = wezel(`<div class="oz-pytanie" role="alertdialog" aria-modal="true" aria-label="${tytul}"><div class="karta-szukaj"><h2>${tytul}</h2>${opis ? `<p>${opis}</p>` : ''}<div class="przyciski"></div></div></div>`);
      pytanie.wroc = wroc;
      for (const [nazwa, klik, klasa] of guziki) {
        const b = wezel(`<button type="button" class="guzik ${klasa || ''}">${nazwa}</button>`);
        b.addEventListener('click', () => { zamknijPytanie(); if (klik) klik(); });
        $('.przyciski', pytanie).append(b);
      }
      warstwa.append(pytanie);
      $('.przyciski .guzik', pytanie).focus({ preventScroll: true });
    }
    function zamknijPytanie() { if (!pytanie) return; const w = pytanie.wroc; pytanie.remove(); pytanie = null; if (w && w.isConnected && w.focus) w.focus({ preventScroll: true }); }

    // ---------- pisanie prosto na kartce ----------
    // tekst z pola: same znaki i końce linijek, bez formatowania
    function czytaj(w) {
      let t = '';
      const idz = (x) => x.childNodes.forEach((n) => {
        if (n.nodeType === 3) t += n.nodeValue;
        else if (n.nodeName === 'BR') t += '\n';
        else { if (t && !t.endsWith('\n') && /^(DIV|P)$/.test(n.nodeName)) t += '\n'; idz(n); }
      });
      idz(w);
      return t.replace(/\u00a0/g, ' ').replace(/\r/g, '');
    }
    function zacznijPisac(s, i, nowy, przed = migawka()) {
      zamknijMenu(); zakonczTryb(); otworzPanel(null);
      wybor = { s, co: 't', i }; aktywna = strony.indexOf(s);
      rysujStrone(s);
      const w = wezelWybrany(), e = s.m.t[i], R = ramkaS(s);
      pisanie = { s, i, nowy, przed, w, stary: e.t };
      w.textContent = e.t; // łuk poprawia się prosto i wraca po zakończeniu
      w.classList.add('oz-pisze'); w.classList.toggle('lamany', e.w > 0);
      if (e.u) w.style.textTransform = 'uppercase';
      if (e.w > 0) w.style.width = `${Math.round(e.w * R.w)}px`; else w.style.maxWidth = `${Math.round(R.w * .9)}px`;
      w.setAttribute('contenteditable', 'plaintext-only');
      if (w.contentEditable !== 'plaintext-only') w.setAttribute('contenteditable', 'true'); // starszy Firefox
      w.setAttribute('role', 'textbox'); w.setAttribute('aria-multiline', 'true'); w.setAttribute('aria-label', 'Treść napisu'); w.spellcheck = false;
      const dlugosc = () => czytaj(w).length - String(getSelection()).length;
      w.addEventListener('beforeinput', (z) => {
        if (/^format/.test(z.inputType)) z.preventDefault();
        if (/^insert(Text|Paragraph|LineBreak)$/.test(z.inputType) && dlugosc() + (z.data || '\n').length > LIMIT_NAPISU) z.preventDefault();
      });
      const wklej = (t) => { const ile = LIMIT_NAPISU - dlugosc(); if (ile > 0 && t) document.execCommand('insertText', false, t.replace(/\r\n?/g, '\n').slice(0, ile)); };
      w.addEventListener('paste', (z) => { z.preventDefault(); wklej(z.clipboardData.getData('text/plain')); });
      w.addEventListener('drop', (z) => { z.preventDefault(); });
      w.addEventListener('input', () => { if (narzedzie === 'napis' && czytaj(w)) wybierzNarzedzie(null); rysujRamke(); });
      w.focus({ preventScroll: true });
      const r = document.createRange(), z = getSelection(); r.selectNodeContents(w); r.collapse(false); z.removeAllRanges(); z.addRange(r);
      odswiez();
    }
    function skonczPisac() {
      if (!pisanie) return;
      const { s, i, nowy, przed, w, stary } = pisanie, e = s.m.t[i];
      pisanie = null;
      let t = czytaj(w).replace(/[ \t]+\n/g, '\n').trim().slice(0, LIMIT_NAPISU);
      if (!t) { // pusty napis znika
        s.m.t.splice(i, 1); wybor = null;
        if (!nowy) zapamietaj(przed);
      } else {
        // długi tekst, który sam się zawinął, zostaje zawinięty tak samo
        const linia = parseFloat(getComputedStyle(w).fontSize) * 1.1;
        if (!(e.w > 0) && t !== stary && w.offsetHeight > (t.split('\n').length + .5) * linia) e.w = okragle(w.offsetWidth / ramkaS(s).w);
        e.t = t;
        if (t.includes('\n') || e.w > 0) e.l = 0; // łuk tylko dla jednej linijki
        zapamietaj(przed);
      }
      getSelection().removeAllRanges(); w.blur();
      if (narzedzie === 'napis') narzedzie = null;
      rysuj();
    }

    // ---------- wstawianie ----------
    const kolejka = () => [strony[aktywna], ...strony.filter((s, i) => i !== aktywna)].filter(Boolean);
    function nowyNapis(punkt) {
      skonczPisac();
      let s, x, y;
      const domyslny = { t: '', s: .05, c: KOLORY[0][0], r: -2, u: 1, l: 0 };
      if (punkt) ({ s, x, y } = punkt);
      else {
        let naj = null;
        for (const q of kolejka()) {
          const R = ramkaS(q), font = Math.max(16, domyslny.s * R.w), w = R.w * .42, h = font * 1.4, m = miejsce(q.el, w, h, R, { x: R.x + R.w / 2, y: R.y + R.h * .6 });
          if (!m.nakl) { naj = { s: q, x: (m.x + w / 2 - R.x) / R.w, y: (m.y + h / 2 - R.y) / R.h }; break; }
        }
        if (!naj) { const q = kolejka()[0], R = ramkaS(q); naj = { s: q, x: .5, y: 1 - Math.max(16, domyslny.s * R.w) * .8 / R.h }; }
        ({ s, x, y } = naj);
      }
      const przed = migawka();
      s.m.t.push({ ...domyslny, x: okragle(x), y: okragle(y) });
      narzedzie = 'napis';
      zacznijPisac(s, s.m.t.length - 1, true, przed);
    }
    const OSTATNIE = 'album-znaczki-ostatnie';
    const ostatnie = () => { try { return JSON.parse(localStorage.getItem(OSTATNIE)) || []; } catch { return []; } };
    function wstawZnaczek(n, punkt) {
      try { localStorage.setItem(OSTATNIE, JSON.stringify([n, ...ostatnie().filter((x) => x !== n)].slice(0, 8))); } catch { /* tryb prywatny */ }
      const [w0, h0] = Album.wymiar(n);
      const wymiary = (s) => { const R = ramkaS(s), bok = R.w * .14; return { R, w: bok * w0, h: bok * h0 }; };
      let s, cx, cy;
      if (punkt) { s = punkt.s; const R = ramkaS(s); cx = R.x + punkt.x * R.w; cy = R.y + punkt.y * R.h; }
      else {
        let naj = null;
        for (const q of kolejka()) { const { R, w, h } = wymiary(q), m = miejsce(q.el, w, h, R); if (!naj || (naj.nakl && !m.nakl)) naj = { s: q, cx: m.x + w / 2, cy: m.y + h / 2, nakl: m.nakl }; if (!m.nakl) break; }
        ({ s, cx, cy } = naj);
      }
      zmien(() => {
        const { R, w, h } = wymiary(s);
        s.m.n.push({ n, x: okragle((cx - w / 2 - R.x) / R.w), y: okragle((cy - h / 2 - R.y) / R.h), w: okragle(w / R.w), h: okragle(h / R.h), r: 0 });
        wybor = { s, co: 'n', i: s.m.n.length - 1 }; aktywna = strony.indexOf(s);
      });
    }
    // ułamki ramki strony pod punktem ekranu
    function punkt(x, y) {
      for (const s of strony) {
        const { r, k } = skalaStrony(s.el);
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
        const R = ramkaS(s);
        return { s, x: ((x - r.left) / k - R.x) / R.w, y: ((y - r.top) / k - R.y) / R.h };
      }
      return null;
    }

    // ---------- przenoszenie, rozmiar, obrót ----------
    // przesunięcie o (dx, dy) pikseli ekranu; środek elementu decyduje, na której stronie zostanie
    function upusc(co, i, skad, dx, dy) {
      const e = skad.m[co][i], R = ramkaS(skad), t = co === 't', od = skalaStrony(skad.el);
      const cx = od.r.left + (R.x + (e.x + (t ? 0 : e.w / 2)) * R.w) * od.k + dx, cy = od.r.top + (R.y + (e.y + (t ? 0 : e.h / 2)) * R.h) * od.k + dy;
      const odleglosc = (s) => { const q = s.el.getBoundingClientRect(); return Math.hypot(Math.max(q.left - cx, 0, cx - q.right), Math.max(q.top - cy, 0, cy - q.bottom)); };
      let dokad = strony.reduce((n, s) => (odleglosc(s) < odleglosc(n) ? s : n), skad);
      if (dokad !== skad && co === 'el' && $$('[data-r^="el:"]', skad.el).length <= 1) {
        rysuj(); window.__album.powiedz(jestFilm(e.k) ? 'To ostatni film na tej stronie, więc zostaje.' : 'To ostatnie zdjęcie na tej stronie, więc zostaje.'); return;
      }
      const cel = skalaStrony(dokad.el), lx = miedzy(0, (cx - cel.r.left) / cel.k, dokad.el.offsetWidth), ly = miedzy(0, (cy - cel.r.top) / cel.k, dokad.el.offsetHeight);
      zmien(() => {
        const R2 = ramkaS(dokad);
        if (dokad !== skad) { // ta sama wielkość w pikselach na drugiej stronie
          if (t) { e.s = okragle(e.s * R.w / R2.w); if (e.w) e.w = okragle(e.w * R.w / R2.w); } else { e.w = okragle(e.w * R.w / R2.w); e.h = okragle(e.h * R.h / R2.h); }
          skad.m[co].splice(i, 1);
          dokad.m[co] = dokad.m[co] || []; dokad.m[co].push(e);
          wybor = { s: dokad, co, i: dokad.m[co].length - 1 }; aktywna = strony.indexOf(dokad);
        }
        e.x = okragle((lx - R2.x) / R2.w - (t ? 0 : e.w / 2)); e.y = okragle((ly - R2.y) / R2.h - (t ? 0 : e.h / 2));
      });
    }
    // przeciągany element wychodzi ponad obie strony, żeby kartka go nie ucięła
    function podnies(c) {
      const { r, k } = skalaStrony(c.s.el), w = wezelWybrany();
      const lot = wezel('<div class="oz-lot"></div>');
      Object.assign(lot.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${c.s.el.offsetWidth}px`, height: `${c.s.el.offsetHeight}px`, transform: `scale(${k})` });
      lot.k = k; lot.append(w); warstwa.prepend(lot); c.lot = lot;
      // unosi się: rośnie i dostaje większy cień (rusza się treść, więc miejsce i linie pomocnicze liczą się jak dotąd)
      const t = tresc(w), lekki = document.body.classList.contains('lekki');
      if (!spokojnie()) t.animate([{ scale: '1' }, { scale: '1.06' }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
      if (!lekki) t.style.filter = 'drop-shadow(3px 12px 9px rgba(40,34,50,.38))';
      ramka.hidden = maly.hidden = true;
    }
    const tresc = (w) => w.firstElementChild || w, spokojnie = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    // po puszczeniu dociska się do kartki
    function docisnij() {
      const w = wezelWybrany(); if (!w || spokojnie()) return;
      const d = (y, r, k) => `drop-shadow(${r / 4}px ${y}px ${r}px rgba(40,34,50,${k}))`, lekki = document.body.classList.contains('lekki');
      tresc(w).animate([{ scale: '1.06', ...(!lekki && { filter: d(12, 9, .38) }) }, { scale: '.975', ...(!lekki && { filter: d(1, 1, .2) }), offset: .6 }, { scale: '1', ...(!lekki && { filter: d(0, 0, 0) }) }], { duration: 260, easing: 'ease-in-out' });
    }
    function skaluj(c, z) {
      const { e, hx, hy, w, h, cx, cy, font, pocz, R, k: sk, co } = c, kat = (+e.r || 0) * Math.PI / 180, co_ = Math.cos(kat), si = Math.sin(kat);
      const dx = (z.clientX - c.x) / sk, dy = (z.clientY - c.y) / sk, lx = dx * co_ + dy * si, ly = dy * co_ - dx * si; // ruch w osiach elementu
      let nw = w, nh = h;
      if (hx && hy) {
        let k = 1 + (lx * hx * w + ly * hy * h) / (w * w + h * h);
        if (co === 't') { e.s = miedzy(.025, font * k / R.w, .2); k = Math.max(16, e.s * R.w) / Math.max(16, pocz.s * R.w); if (pocz.w) e.w = pocz.w * k; }
        else k = miedzy(Math.min(1, 24 / Math.min(w, h)), k, Math.max(1, Math.min(1.05 * R.w / w, 1.05 * R.h / h)));
        nw = w * k; nh = h * k;
      } else if (hx) nw = miedzy(Math.min(w, co === 't' ? 60 : 24), w + hx * lx, Math.max(w, 1.05 * R.w));
      else nh = miedzy(Math.min(h, 14), h + hy * ly, Math.max(h, 1.05 * R.h));
      const px = hx * (nw - w) / 2, py = hy * (nh - h) / 2, X = cx + px * co_ - py * si, Y = cy + px * si + py * co_; // przeciwny róg albo bok stoi
      if (co === 't') { if (!hy) e.w = nw / R.w; e.x = (X - R.x) / R.w; e.y = (Y - R.y) / R.h; }
      else { e.w = nw / R.w; e.h = nh / R.h; e.x = (X - nw / 2 - R.x) / R.w; e.y = (Y - nh / 2 - R.y) / R.h; }
      for (const n of ['x', 'y', 'w', 'h', 's']) if (typeof e[n] === 'number' && !(n === 's' && co !== 't')) e[n] = okragle(e[n]);
    }
    function obroc(c, z) {
      let r = c.r0 + (Math.atan2(z.clientY - c.cy, z.clientX - c.cx) - c.a0) * 180 / Math.PI;
      r = ((r % 360) + 540) % 360 - 180;
      const prosto = Math.round(r / 90) * 90;
      if (!z.altKey && Math.abs(r - prosto) <= 3) r = prosto; // lekkie przyciąganie do prostych kątów
      c.e.r = r === -180 ? 180 : +r.toFixed(1);
    }
    // odświeża tylko zmieniany element
    function przerysuj(s, co, i) {
      const cel = $(`[data-r="${co}:${i}"]`, s.el), t = document.createElement('div');
      t.innerHTML = Album.recznie(s.a, s.m, s.P);
      const nowy = $(`[data-r="${co}:${i}"]`, t), obraz = $('.mini', cel);
      if (obraz) $('.mini', nowy).replaceWith(obraz);
      cel.replaceWith(nowy); opiszElementy(s.el);
      for (const d of dodatki) if (d.poRysowaniu) d.poRysowaniu(s, api);
      rysujRamke();
    }

    function ruchMyszy(z) {
      const c = ciagniecie; if (!c || z.pointerId !== c.id) return;
      c.ost = { clientX: z.clientX, clientY: z.clientY, altKey: z.altKey };
      if (!c.dalej) {
        if (Math.hypot(z.clientX - c.x, z.clientY - c.y) < (c.rodzaj === 'ruch' ? 5 : 2)) return;
        c.dalej = true; c.przed = migawka(); maly.hidden = true; zamknijMenu();
        // cele linii pomocniczych liczone raz, zanim element wyjdzie ze strony
        const d = c.rodzaj !== 'obrot' && dodatki.find((q) => q.linie);
        if (d) { c.linie = d.linie; c.linie.start({ c, strony, ramka: ramkaS, warstwa, wezel: wezelWybrany() }); }
        if (c.rodzaj === 'ruch') podnies(c);
      }
      if (!klatka) klatka = requestAnimationFrame(krok); // najwyżej raz na klatkę
    }
    function krok() {
      klatka = 0;
      const c = ciagniecie; if (!c || !c.dalej) return;
      if (c.rodzaj === 'ruch') {
        let dx = c.ost.clientX - c.x, dy = c.ost.clientY - c.y;
        if (c.linie) [dx, dy] = c.linie.ruch(dx, dy, c.ost.altKey);
        c.dx = dx; c.dy = dy;
        c.lot.style.transform = `translate(${dx}px, ${dy}px) scale(${c.lot.k})`; return;
      }
      if (c.rodzaj === 'rozmiar') skaluj(c, c.linie ? c.linie.rozmiar(c.ost, (z) => { skaluj(c, z); przerysuj(c.s, c.co, c.i); return wezelWybrany(); }) : c.ost); else obroc(c, c.ost);
      przerysuj(c.s, c.co, c.i);
      if (c.linie) c.linie.pokaz(wezelWybrany(), c.ost.altKey);
    }
    function puszczenie(z) {
      const c = ciagniecie; if (!c || z.pointerId !== c.id) return;
      if (klatka) { cancelAnimationFrame(klatka); krok(); }
      ciagniecie = null;
      if (c.linie) c.linie.koniec();
      if (!c.dalej) return odswiez();
      ostatniDol = null; // po przeciągnięciu następne kliknięcie to nie „dwa razy”
      if (c.rodzaj !== 'ruch') { zapamietaj(c.przed); rysuj(); return; }
      const w = c.lot.firstChild; if (w) { const t = tresc(w); t.style.filter = ''; t.getAnimations().forEach((a) => a.cancel()); c.s.el.append(w); } c.lot.remove(); // węzeł ze zdjęciem wraca na stronę przed przerysowaniem
      if (z.type === 'pointercancel') return rysuj();
      upusc(c.co, c.i, c.s, c.dx, c.dy); docisnij();
    }

    function wcisniecie(z) {
      if (z.button || !z.isPrimary || pytanie) return;
      const t = z.target;
      if (menu && !menu.contains(t) && !menu.od.contains(t)) zamknijMenu();
      if (ciagniecie) return;
      if (tryb && tryb.wcisniecie(z)) return;
      // uchwyty
      if (ramka.contains(t)) {
        const w = wybrane(), u = t.closest('.uchwyt'), o = t.closest('.uchwyt-obrot');
        if (!w || (!u && !o)) return;
        z.preventDefault();
        const R = ramkaS(w.s), e = w.e, baza = { id: z.pointerId, x: z.clientX, y: z.clientY, s: w.s, co: w.co, i: w.i, e, R, dalej: false };
        if (o) { const q = naEkranie(w); ciagniecie = { ...baza, rodzaj: 'obrot', cx: q.cx, cy: q.cy, a0: Math.atan2(z.clientY - q.cy, z.clientX - q.cx), r0: +e.r || 0 }; return; }
        const [hx, hy] = u.dataset.h.split(',').map(Number), p = pudlo(w.wezel);
        ciagniecie = { ...baza, rodzaj: 'rozmiar', hx, hy, w: p.w, h: p.h, cx: p.x + p.w / 2, cy: p.y + p.h / 2, font: w.co === 't' ? Math.max(16, e.s * R.w) : 0, pocz: { ...e }, k: skalaStrony(w.s.el).k };
        return;
      }
      if (warstwa.contains(t) || t.closest('.dymek')) return;
      const s = strony.find((q) => q.el.contains(t));
      if (pisanie) {
        if (s && pisanie.w.contains(t)) return; // klik w pisany tekst stawia kursor
        // świeży, pusty napis idzie tam, gdzie się kliknęło
        if (pisanie.nowy && narzedzie === 'napis' && s && !czytaj(pisanie.w).trim()) {
          const p = punkt(z.clientX, z.clientY); z.preventDefault();
          return nowyNapis(p);
        }
        skonczPisac();
      }
      if (panel && !narzedzie) otworzPanel(null);
      const narz = s && narzedzie && dodatki.find((d) => d.id === narzedzie);
      if (narz && narz.wcisniecie && narz.wcisniecie(z, api, punkt(z.clientX, z.clientY))) { z.preventDefault(); return; }
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      if (s) { z.preventDefault(); aktywna = strony.indexOf(s); }
      const cel = s && t.closest('[data-r]');
      if (!cel) { if (wybor) odznacz(); return; }
      const [co, i] = cel.dataset.r.split(':');
      const dwa = ostatniDol && ostatniDol.co === co && ostatniDol.i === +i && ostatniDol.s === s && z.timeStamp - ostatniDol.t < 450;
      ostatniDol = { s, co, i: +i, t: z.timeStamp };
      if (dwa && co === 't') { ostatniDol = null; return zacznijPisac(s, +i, false); }
      wybierz(s, co, i);
      const kadrujacy = dwa && co === 'el' && dodatki.find((d) => d.dwuklikZdjecia);
      if (kadrujacy) { ostatniDol = null; return kadrujacy.dwuklikZdjecia(api); }
      ciagniecie = { rodzaj: 'ruch', id: z.pointerId, x: z.clientX, y: z.clientY, s, co, i: +i, dalej: false };
    }

    // ---------- działania na zaznaczonym ----------
    function usun() {
      const w = wybrane(); if (!w) return;
      if (w.co === 'el') { window.__album.powiedz('Zdjęcie usuwa się w albumie: przytrzymaj je albo wybierz „Usuń zdjęcie” w powiększeniu.'); return; }
      zmien(() => { w.s.m[w.co].splice(w.i, 1); wybor = null; });
    }
    function podwoj() {
      const w = wybrane(); if (!w || w.co === 'el') return;
      const R = ramkaS(w.s);
      zmien(() => {
        const e = JSON.parse(JSON.stringify(w.e)); e.x = okragle(e.x + 16 / R.w); e.y = okragle(e.y + 16 / R.h);
        w.s.m[w.co].push(e); wybor = { s: w.s, co: w.co, i: w.s.m[w.co].length - 1 };
      });
    }
    // kolejność zdjęć w el to ich kolejność na wierzchu
    function warstwaZdjecia(naWierzch) {
      const w = wybrane(); if (!w) return;
      zmien(() => {
        const [e] = w.s.m.el.splice(w.i, 1);
        if (naWierzch) w.s.m.el.push(e); else w.s.m.el.unshift(e);
        wybor = { s: w.s, co: 'el', i: naWierzch ? w.s.m.el.length - 1 : 0 };
      });
    }
    function strzalki(dx, dy) {
      const w = wybrane(); if (!w) return;
      const R = ramkaS(w.s), teraz = Date.now(), seria = przesun && przesun.w === `${strony.indexOf(w.s)}:${w.co}:${w.i}` && teraz - przesun.t < 1000;
      const przed = migawka(), e = w.e, t = w.co === 't', polx = t ? 0 : e.w / 2, poly = t ? 0 : e.h / 2;
      e.x = okragle(miedzy(-R.x / R.w - polx, e.x + dx / R.w, (w.s.el.offsetWidth - R.x) / R.w - polx));
      e.y = okragle(miedzy(-R.y / R.h - poly, e.y + dy / R.h, (w.s.el.offsetHeight - R.y) / R.h - poly));
      if (!seria) zapamietaj(przed); else ponow = [];
      przesun = { w: `${strony.indexOf(w.s)}:${w.co}:${w.i}`, t: teraz };
      przerysuj(w.s, w.co, w.i); odswiez();
      const nowy = wezelWybrany(); if (nowy) nowy.focus({ preventScroll: true });
    }

    function klawisze(z) {
      const k = z.key, ctrl = z.ctrlKey || z.metaKey;
      if (pytanie) {
        z.stopPropagation();
        if (k === 'Escape') { z.preventDefault(); zamknijPytanie(); }
        if (k === 'Tab') { const b = $$('button', pytanie), i = b.indexOf(document.activeElement); z.preventDefault(); b[(i + (z.shiftKey ? b.length - 1 : 1)) % b.length].focus(); }
        return;
      }
      if (pisanie) { // w trakcie pisania skróty nie działają na elementy
        z.stopPropagation();
        if (k === 'Escape') { z.preventDefault(); skonczPisac(); }
        else if (k === 'Tab') skonczPisac();
        return;
      }
      const zrobione = () => { z.preventDefault(); z.stopPropagation(); };
      if (menu) {
        if (k === 'Escape' || k === 'Tab') { zrobione(); const od = menu.od; zamknijMenu(); od.focus(); }
        else if (/^Arrow/.test(k)) { zrobione(); const b = $$('button', menu), i = b.indexOf(document.activeElement); b[(i + (k === 'ArrowDown' || k === 'ArrowRight' ? 1 : b.length - 1)) % b.length].focus(); }
        return;
      }
      if (tryb && tryb.klawisze(z)) return;
      const l = k.toLowerCase();
      if (ctrl && l === 'z') { zrobione(); if (z.shiftKey) historia.ponow(); else historia.cofnij(); return; }
      if (ctrl && l === 'y') { zrobione(); historia.ponow(); return; }
      if (ctrl && l === 'd') { zrobione(); podwoj(); return; }
      if (k === 'Escape') {
        zrobione();
        if (panel) { const od = panelOd; otworzPanel(null); if (od) od.focus(); } else if (wybor) { odznacz(); if (document.activeElement) document.activeElement.blur(); } else anuluj();
        return;
      }
      if (ctrl || z.altKey || (panel && panel.contains(z.target))) return;
      if (k === 'Delete' || k === 'Backspace') { zrobione(); usun(); return; }
      const strz = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
      if (strz) { zrobione(); const n = z.shiftKey ? 10 : 1; strzalki(strz[0] * n, strz[1] * n); return; }
      const naElemencie = z.target === document.body || (z.target.closest && z.target.closest('.strona [data-r]'));
      if (k === 'Enter' && wybor && wybor.co === 't' && naElemencie) { zrobione(); zacznijPisac(wybor.s, wybor.i, false); }
      else if ((k === 'Enter' || k === ' ') && naElemencie && z.target !== document.body) zrobione();
    }
    function fokus(z) {
      if (ciagniecie || pisanie) return;
      const w = z.target.closest && z.target.closest('.strona [data-r]'), s = w && strony.find((q) => q.el.contains(w));
      if (!s) return;
      const [co, i] = w.dataset.r.split(':');
      if (!wybor || wybor.s !== s || wybor.co !== co || wybor.i !== +i) wybierz(s, co, i);
    }

    // ---------- zapis i wyjście ----------
    // przed zamknięciem przeglądarki zmiany nie mogą przepaść bez pytania
    const przedZamknieciem = (z) => { if (brudne() || (pisanie && czytaj(pisanie.w).trim() !== pisanie.stary)) { z.preventDefault(); z.returnValue = ''; } };
    function wstecz() {
      if (history.state && history.state.ozdabia) return;
      if (pisanie) skonczPisac();
      zakonczTryb();
      if (!brudne()) return wyjdz(true);
      history.pushState({ ozdabia: 1 }, '');
      if (!pytanie) anuluj();
    }
    // nowy rozmiar okna: album pod spodem czeka, a cała książka mieści się w tym, co zostało
    function dopasuj() {
      ksiega.style.transform = 'none'; ksiega.style.transformOrigin = '';
      if (`${innerWidth}x${innerHeight}` !== okno0) {
        const r = ksiega.getBoundingClientRect(), st = getComputedStyle(document.documentElement), ob = parseFloat(st.getPropertyValue('--ob')) || 9, obY = parseFloat(st.getPropertyValue('--obY')) || 7;
        const bok = poziomo ? 68 : 4, dol = poziomo ? 4 : pasek.offsetHeight + 8;
        const W = r.width + 2 * ob, H = r.height + 2 * obY, k = Math.min(1, (innerWidth - 2 * bok) / W, (innerHeight - dol - 4) / H);
        const x = (innerWidth - k * r.width) / 2 - r.left, y = Math.max(4 + obY * k, (innerHeight - dol - H * k) / 2 + obY * k) - r.top;
        ksiega.style.transformOrigin = '0 0'; ksiega.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
      }
      ustawPasek(); ustawPanel(); zamknijMenu(); odswiez();
      if (tryb && tryb.rozmiar) tryb.rozmiar();
    }
    function ustawPasek() {
      if (poziomo) return;
      const r = ksiega.getBoundingClientRect(), obY = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--obY')) || 7;
      pasek.style.top = `${Math.round(Math.min(r.bottom + obY * (r.width / ksiega.offsetWidth) + 3, innerHeight - pasek.offsetHeight - 3))}px`;
    }
    const kolko = (z) => { if (z.ctrlKey) z.preventDefault(); };
    const ZDARZENIA = [[document, 'pointerdown', wcisniecie], [window, 'pointermove', ruchMyszy], [window, 'pointerup', puszczenie], [window, 'pointercancel', puszczenie],
      [window, 'keydown', klawisze, true], [document, 'focusin', fokus], [window, 'beforeunload', przedZamknieciem], [window, 'popstate', wstecz], [window, 'resize', dopasuj], [window, 'wheel', kolko, { passive: false }]];

    function wyjdz(zHistorii) {
      if (!E) return;
      zakonczTryb();
      E = null;
      for (const [cel, co, f, o] of ZDARZENIA) cel.removeEventListener(co, f, o);
      if (klatka) cancelAnimationFrame(klatka);
      warstwa.remove();
      document.body.classList.remove('ozdabia');
      strony.forEach((s) => { s.el.replaceChildren(...s.dzieci); s.el.className = s.klasa; });
      inne.forEach((x) => { x.el.className = x.klasa; });
      ksiega.style.transform = 'none'; ksiega.style.transformOrigin = '';
      window.__album.edycja(false);
      if (!zHistorii && history.state && history.state.ozdabia) history.back();
      if (`${innerWidth}x${innerHeight}` !== okno0) window.__album.zmienionyAlbum();
    }

    // strona gotowa do zapisu; z to dokładnie to, co na niej leży
    function strona(s) {
      const m = { ...s.m, z: s.m.el.map((e) => e.k), kot: s.kot };
      if (m.d && !m.d.length) delete m.d;
      return m;
    }
    // ta sama zmiana co w zapis.mjs, od razu w albumie na ekranie
    function lokalnie(op) {
      const a = D.albumy.find((x) => x.adres === op.album), z = op.co === 'strona' ? op.strona.z : op.z;
      if (op.co === 'papier') { if (op.papier) a.papier = op.papier; else delete a.papier; return; }
      a.strony = (a.strony || []).filter((s) => !s.z.some((k) => z.includes(k))).concat(op.co === 'strona' ? [op.strona] : []);
      if (!a.strony.length) delete a.strony;
    }
    function wyslij(ops, komunikat) {
      const s = strony[0], k = s.m.el.some((e) => e.k === s.kot) ? s.kot : (s.m.el[0] || {}).k || s.kot;
      ops.forEach(lokalnie);
      wyjdz();
      const film = jestFilm(k) ? s.a.filmy.find((f) => `f:${f.yt}` === k) : null;
      window.__album.zmienionyAlbum(film ? film.id : `${s.a.id}-z-${k}`);
      // znaczek usunięty z zestawu przed zapisem strony zostałby skasowany, więc po stronach wraca jako ukryty
      const uzyte = new Set(ops.flatMap((op) => (op.strona ? op.strona.n.map((e) => e.n) : [])));
      const ukryte = (D.znaczki || []).filter((z) => z.ukryty && uzyte.has(`moj:${z.id}`)).map((z) => ({ co: 'znaczek', z }));
      [...ops, ...ukryte].forEach((op) => window.ALBUM.zmien(op, window.__album.powiedz));
      window.__album.powiedz(komunikat);
    }
    // najpierw strony, którym czegoś ubyło: gdyby drugi zapis przepadł, zdjęcie wróci do zwykłego układu zamiast zniknąć
    const operacje = (lista_) => lista_.filter((s) => porownaj(s.m) !== s.org)
      .sort((x, y) => y.z0.filter((k) => !y.m.el.some((e) => e.k === k)).length - x.z0.filter((k) => !x.m.el.some((e) => e.k === k)).length)
      .map((s) => ({ co: 'strona', album: s.a.adres, strona: strona(s) }));
    const opPapieru = () => (album.papier === papier0 ? [] : [{ co: 'papier', album: strony[0].a.adres, papier: album.papier }]);
    const zakoncz = () => { skonczPisac(); zakonczTryb(); };
    function zapisz() {
      zakoncz();
      const ops = operacje(strony), p = opPapieru();
      if (!ops.length && !p.length) return wyjdz();
      wyslij([...p, ...ops], p.length ? 'Zapisane.' : ops.length > 1 ? 'Strony zapisane.' : 'Strona zapisana.');
    }
    function anuluj() {
      zakoncz();
      if (!brudne()) return wyjdz();
      pytaj('Zapisać zmiany?', 'Bez zapisania znikną.', [['Zapisz', zapisz, 'oz-zielony'], ['Wróć do ozdabiania', null], ['Nie zapisuj', () => wyjdz(), 'oz-czerwony']]);
    }
    function przywracanie() {
      zakoncz();
      const nazwa = (s) => (s.strona === 'l' ? 'lewej' : 'prawej');
      const napewno = (s) => pytaj(strony.length > 1 ? `Przywrócić układ ${nazwa(s)} strony?` : 'Przywrócić układ strony?', 'Zdjęcia wrócą na swoje miejsca, a napisy i znaczki z tej strony znikną.', [['Przywróć', () => przywroc(s), 'oz-czerwony'], ['Wróć do ozdabiania', null]]);
      if (strony.length < 2) return napewno(strony[0]);
      pytaj('Której strony układ przywrócić?', '', [...strony.map((s) => [s.strona === 'l' ? 'Lewej' : 'Prawej', () => napewno(s)]), ['Wróć do ozdabiania', null]]);
    }
    function przywroc(s) {
      // zdjęcia przeniesione między stronami wracają tam, skąd były; reszta drugiej strony zostaje
      for (const o of strony) {
        if (o === s) continue;
        o.m.el = o.m.el.filter((e) => !s.z0.includes(e.k)).concat(o.orgEl.filter((e) => !o.m.el.some((x) => x.k === e.k)));
      }
      wyslij([...opPapieru(), { co: 'przywroc', album: s.a.adres, z: s.z0 }, ...operacje(strony.filter((o) => o !== s))], 'Strona wróciła do zwykłego układu.');
    }

    const api = {
      strony: () => strony, wybrane, wybierz, odznacz, zmien, rysuj, historia, punkt, lista, pytaj,
      // dla trybów (kadr, pisak) i paneli (układ, papier)
      album, przed: migawka, koniecZmiany: (przed) => { zapamietaj(przed); rysuj(); }, rysujStrone, zakonczTryb, poziomo, pasek,
      tryb: (t) => { if (t === undefined) return tryb; zakonczTryb(); tryb = t; odswiez(); return t; },
      aktywna: () => aktywna, historiaPusta: () => [!cofnij.length, !ponow.length],
      narzedzie: wybierzNarzedzie, ramka: ramkaS, panel: otworzPanel, otwartyPanel: () => panelOd, powiedz: (t) => window.__album.powiedz(t),
      miejsce: (s, w, h, cel) => miejsce(s.el, w, h, ramkaS(s), cel),
      // dla wbudowanych narzędzi
      nowyNapis, skonczPisac, pisze: () => !!pisanie, wstawZnaczek, ostatnie, podwoj, usun, warstwaZdjecia, przyciskPanelu: (ikona) => przycisk('', ikona), warstwa
    };
    E = { api };

    if (window.Lupka) window.Lupka.zeruj();
    zapamietajPodpowiedz();
    window.__album.edycja(true);
    document.body.classList.add('ozdabia');
    document.body.append(warstwa);
    for (const [cel, co, f, o] of ZDARZENIA) cel.addEventListener(co, f, o);
    try { history.pushState({ ozdabia: 1 }, ''); } catch { /* bez historii zostają przyciski */ }
    ustawPasek();
    rysuj();
    document.fonts.ready.then(() => { if (E) rysujRamke(); });
    document.body.focus();
  }

  // ---------- wbudowane: napis ----------
  const zmienNapis = (api, f) => api.zmien((w) => { f(w.e); });
  dodatek({
    id: 'napis',
    pasek: { nazwa: 'Napis', ikona: IK.napis, klik(api) {
      if (api.narzedzie() === 'napis') { api.narzedzie(null); return api.skonczPisac(); }
      api.panel(null); api.nowyNapis();
    } },
    wcisniecie(e, api, p) { if (!p || e.target.closest('[data-r]')) return false; api.nowyNapis(p); return true; },
    maly: {
      t: [
        { nazwa: 'Czcionka', podpis: 'Czcionka', html: (w) => `<i class="cz-${w.e.f || 'pisak'}">${(CZCIONKI.find(([f]) => f === (w.e.f || '')) || CZCIONKI[0])[1]}</i> ▾`,
          klik: (api, w, b) => api.lista(b, CZCIONKI.map(([f, n]) => ({ nazwa: n, klasa: `czcionka cz-${f || 'pisak'}`, zaznaczony: (w.e.f || '') === f, klik: () => zmienNapis(api, (e) => { if (f) e.f = f; else delete e.f; }) }))) },
        { nazwa: 'Kolor', html: (w) => `<i class="oz-barwa" style="background:${/^#[0-9a-f]{6}$/i.test(w.e.c) ? w.e.c : KOLORY[0][0]}"></i> ▾`,
          klik: (api, w, b) => api.lista(b, KOLORY.map(([c, n]) => ({ html: `<i class="oz-barwa" style="background:${c}"></i>${n}`, zaznaczony: w.e.c === c, klik: () => zmienNapis(api, (e) => { e.c = c; }) }))) },
        { nazwa: 'AA', podpis: 'Wielkie litery', wcisniety: (w) => !!w.e.u, klik: (api) => zmienNapis(api, (e) => { e.u = e.u ? 0 : 1; }) },
        { nazwa: 'Łuk', html: (w) => `${w.e.l > 0 ? '⌒' : w.e.l < 0 ? '‿' : 'Łuk'} ▾`, podpis: 'Łuk',
          klik(api, w, b) {
            api.lista(b, LUKI.map(([l, n]) => ({ nazwa: n, zaznaczony: Math.sign(w.e.l || 0) === l, klik: () => {
              if (l && (String(w.e.t).includes('\n') || [...String(w.e.t)].length < 4)) return api.powiedz('Łuk pasuje do jednej linijki, co najmniej czterech znaków.');
              zmienNapis(api, (e) => { e.l = l; if (l) delete e.w; });
            } })));
          } },
        { nazwa: 'Podwój', ikona: IK.podwoj, klik: (api) => api.podwoj() },
        { nazwa: 'Usuń', ikona: IK.usun, klasa: 'oz-czerwony', klik: (api) => api.usun() }
      ]
    }
  });

  // ---------- wbudowane: znaczki ----------
  function panelZnaczkow(api) {
    const panel = wezel('<div class="oz-panel" role="dialog" aria-label="Znaczki"></div>');
    let przeciagniety = false;
    const obrazek = (n) => {
      const [w0, h0] = Album.wymiar(n), k = 44 / Math.max(w0, h0), w = Math.max(14, w0 * k), h = Math.max(14, h0 * k);
      return `<i class="naklejka" style="width:${w}px;height:${h}px">${Album.znak(n, w, h)}</i>`;
    };
    // klik wstawia w wolne miejsce, przeciągnięcie upuszcza tam, gdzie się puściło
    function chwyc(z, n) {
      if (z.button) return;
      z.preventDefault();
      let duch = null;
      const ruch = (q) => {
        if (!duch) {
          if (Math.hypot(q.clientX - z.clientX, q.clientY - z.clientY) < 6) return;
          duch = wezel(`<div class="oz-duch">${obrazek(n)}</div>`); api.warstwa.append(duch); panel.style.visibility = 'hidden';
        }
        duch.style.transform = `translate(${q.clientX}px, ${q.clientY}px)`;
      };
      const koniec = (q) => {
        removeEventListener('pointermove', ruch); removeEventListener('pointerup', koniec); removeEventListener('pointercancel', koniec);
        if (!duch) return;
        duch.remove(); panel.style.visibility = ''; przeciagniety = true; setTimeout(() => { przeciagniety = false; }, 0);
        const p = q.type === 'pointerup' && api.punkt(q.clientX, q.clientY);
        if (p) { api.panel(null); api.wstawZnaczek(n, p); }
      };
      addEventListener('pointermove', ruch); addEventListener('pointerup', koniec); addEventListener('pointercancel', koniec);
    }
    function znaczek(n) {
      const b = wezel(`<button type="button" class="oz-znaczek" aria-label="${Album.nazwaZnaczka(n)}" title="${Album.nazwaZnaczka(n)}">${obrazek(n)}</button>`);
      b.addEventListener('pointerdown', (z) => chwyc(z, n));
      b.addEventListener('click', () => { if (przeciagniety) return; api.panel(null); api.wstawZnaczek(n); });
      return b;
    }
    const grupa = (nazwa, rzeczy) => {
      const g = wezel(`<section><h3>${nazwa}</h3><div class="oz-siatka"></div></section>`);
      $('.oz-siatka', g).append(...rzeczy); panel.append(g);
    };
    const guzik = (nazwa, klik, klasa = '') => { const b = wezel(`<button type="button" class="oz-guzik ${klasa}">${nazwa}</button>`); b.addEventListener('click', klik); return b; };
    function dodajZnaczek(z) {
      if ((D.znaczki || []).reduce((s, x) => s + x.d.length, 0) + z.d.length > LIMIT_RAZEM) { api.powiedz('Zestaw własnych znaczków jest pełny. Usuń któryś.'); return glowny(); }
      const nowy = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...z };
      D.znaczki = (D.znaczki || []).concat(nowy);
      window.ALBUM.zmien({ co: 'znaczek', z: nowy }, window.__album.powiedz);
      api.panel(null); api.wstawZnaczek(`moj:${nowy.id}`);
    }
    function zPliku(plik) {
      const adres = URL.createObjectURL(plik), obraz = new Image();
      obraz.onerror = () => { URL.revokeObjectURL(adres); api.powiedz('Nie udało się odczytać tego pliku. Wybierz JPG albo PNG.'); };
      obraz.onload = () => {
        URL.revokeObjectURL(adres);
        if (!panel.isConnected) return;
        if (przezroczysty(obraz)) return dodajZnaczek(wytnijZnaczek(obraz, ''));
        const lista = wezel('<div class="oz-ksztalty"></div>');
        for (const [k, nazwa] of KSZTALTY) {
          const z = wytnijZnaczek(obraz, k), b = wezel(`<button type="button"><img alt="" src="${z.d}">${nazwa}</button>`);
          b.addEventListener('click', () => dodajZnaczek(z)); lista.append(b);
        }
        panel.replaceChildren(guzik('← Wróć', glowny), wezel('<h3>Jaki kształt?</h3>'), lista);
        $('button', lista).focus();
      };
      obraz.src = adres;
    }
    function usunZeZestawu(z) {
      panel.replaceChildren(wezel('<p>Usunąć ten znaczek z zestawu? Na stronach, gdzie już jest, zostanie.</p>'),
        guzik('Usuń z zestawu', () => { z.ukryty = true; window.ALBUM.zmien({ co: 'usun-znaczek', id: z.id }, window.__album.powiedz); glowny(); }, 'oz-czerwony'), guzik('Zostaw', glowny));
      $$('button', panel)[1].focus();
    }
    function glowny() {
      panel.replaceChildren();
      const moje = zestaw().map((z) => `moj:${z.id}`), wszystkie = new Set([...moje, ...Album.ZNACZKI]);
      const ost = api.ostatnie().filter((n) => wszystkie.has(n));
      if (ost.length) grupa('Ostatnio używane', ost.map(znaczek));
      const plik = wezel('<input type="file" accept="image/png,image/jpeg,image/webp" hidden>');
      const dodaj = wezel('<button type="button" class="oz-dodaj">+ Dodaj swój</button>');
      plik.addEventListener('change', () => { if (plik.files[0]) zPliku(plik.files[0]); });
      dodaj.addEventListener('click', () => plik.click());
      grupa('Moje', [dodaj, plik, ...zestaw().map((z) => {
        const obok = wezel('<span class="oz-moj"></span>'), x = wezel('<button type="button" class="oz-x" aria-label="Usuń znaczek z zestawu">×</button>');
        x.addEventListener('click', () => usunZeZestawu(z)); obok.append(znaczek(`moj:${z.id}`), x); return obok;
      })]);
      grupa('Naklejki', Album.ZNACZKI.filter((n) => !RYSUNKOWE.includes(n)).map(znaczek));
      grupa('Kreski i obwódki', Album.ZNACZKI.filter((n) => RYSUNKOWE.includes(n)).map(znaczek));
    }
    glowny();
    return panel;
  }
  dodatek({
    id: 'znaczki',
    pasek: { nazwa: 'Znaczki', ikona: IK.znaczki, klik(api, b) {
      api.skonczPisac(); api.narzedzie(null);
      if (api.otwartyPanel() === b) return api.panel(null);
      api.odznacz(); api.panel(panelZnaczkow(api), b);
    } },
    maly: {
      n: [{ nazwa: 'Podwój', ikona: IK.podwoj, klik: (api) => api.podwoj() }, { nazwa: 'Usuń', ikona: IK.usun, klasa: 'oz-czerwony', klik: (api) => api.usun() }],
      d: [{ nazwa: 'Podwój', ikona: IK.podwoj, klik: (api) => api.podwoj() }, { nazwa: 'Usuń', ikona: IK.usun, klasa: 'oz-czerwony', klik: (api) => api.usun() }],
      el: [{ nazwa: 'Na wierzch', ikona: IK.wierzch, klik: (api) => api.warstwaZdjecia(true) }, { nazwa: 'Pod spód', ikona: IK.spod, klik: (api) => api.warstwaZdjecia(false) }]
      // tu dojdą przyciski zdjęć z części D (kadr, kształt, wklejenie): Ozdabianie.dodatek({ maly: { el: [...] } })
    }
  });
})();
