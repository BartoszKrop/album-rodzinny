/* Mechanizm albumu: stan, podział na widoki, nawigacja, gest palcem,
   doczytywanie miniatur, wyszukiwarka i odtwarzacz YouTube.
   Dane (window.DANE) podaje brama.js po odszyfrowaniu. Wygląd i ruch kartek są w album.js, który przekazuje:

   uklad()            -> { tryb: 'stol' | 'telefon', naWidok: 2 | 1, ... }
   rozdzialy(uklad)   -> [{ rodzaj: 'spis' | 'album', album?, strony: [{ el, filmy: [] }] }]
   pusta(rozdzial)    -> { el, filmy: [] }  strona wyrównująca do pełnej rozkładówki
   ustaw(widok)       -> pokazuje widok w spoczynku
   przejscie(a, b)    -> { postep(t), koniec() }  a zawsze leży przed b; t = 0 to a, t = 1 to b
   tZPalca(droga, x0, wPrzod, a) -> t dla chwytu w x0 i przesunięcia o tyle pikseli
   czas(a, b), lagodz -> długość i krzywa ruchu
   filtruj(co)        -> co pokazuje spis: wszystko, filmy albo zdjecia */
(() => {
  const D = window.DANE;
  const bezRuchu = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (s, k = document) => k.querySelector(s);
  const $$ = (s, k = document) => [...k.querySelectorAll(s)];
  const wezel = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const miedzy = (a, x, b) => Math.max(a, Math.min(b, x));

  // ---------- dane ----------
  // Tytuły pochodzą z YouTube, a strony powstają z HTML, więc znaki specjalne zamieniamy raz, na wejściu.
  const esc = (t) => String(t).replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);
  const RZYMSKIE = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const MIESIACE = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
  D.albumy.forEach((a, i) => {
    a.id = `album${i + 1}`;
    a.surowaNazwa = a.nazwa; a.nazwa = esc(a.nazwa); a.rok = esc(a.rok);
    // miesiąc cyfrą rzymską, jak w papierowym albumie: „II 2006”; czytnikom ekranu i wyszukiwarce podajemy słowo
    a.data = a.miesiac ? `${RZYMSKIE[a.miesiac - 1]} ${a.rok}` : a.rok; a.dataSlownie = a.miesiac ? `${MIESIACE[a.miesiac - 1]} ${a.rok}` : a.rok;
    a.zdjecia = /^https:\/\//.test(a.zdjecia || '') ? esc(a.zdjecia) : null;
    a.filmy.forEach((f) => { f.surowy = f.tytul; f.tytul = esc(f.tytul); f.czas = esc(f.czas || ''); });
  });
  const FILMY = new Map();
  for (const a of D.albumy) a.filmy.forEach((f, i) => { f.id = `${a.id}-${i + 1}`; f.album = a; f.nr = i; FILMY.set(f.id, f); });

  function odmien(n, jeden, kilka, wiele) {
    if (n === 1) return `${n} ${jeden}`;
    const d = n % 10, s = n % 100;
    return `${n} ${d >= 2 && d <= 4 && !(s >= 12 && s <= 14) ? kilka : wiele}`;
  }
  const ileFilmow = (n) => odmien(n, 'film', 'filmy', 'filmów');
  const uprosc = (t) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

  // ---------- ikony ----------
  const ik = (d, x = '') => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}${x}</svg>`;
  const IKONY = {
    lewo: ik('<path d="M15 4l-8 8 8 8"/>'), prawo: ik('<path d="M9 4l8 8-8 8"/>'),
    spis: ik('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'),
    lupa: ik('<circle cx="10.5" cy="10.5" r="6.500"/><path d="M15.500 15.500L21 21"/>'),
    zamknij: ik('<path d="M5 5l14 14M19 5L5 19"/>'),
    graj: ik('<path d="M7 4.500v15l12.500-7.500z" fill="currentColor"/>'),
    pauza: ik('<path d="M8 5v14M16 5v14" stroke-width="4"/>'),
    zdjecia: ik('<rect x="3" y="6" width="14" height="13" rx="1.500"/><path d="M7 3h14v13M3 16l4.500-4.500 4 4 2-2 3.500 3.500"/>')
  };

  // ---------- miniatury doczytywane stopniowo ----------
  const doczytane = new Set();
  // dopisek zmienia się razem z miniaturą (m) albo po ukrytym odświeżeniu, żeby pamięć przeglądarki nie oddała starej
  let swieze = ''; try { swieze = localStorage.getItem('album-mini') || ''; } catch { /* tryb prywatny */ }
  const adresMini = (f) => f.miniatura || `https://i.ytimg.com/vi/${encodeURIComponent(f.yt)}/hqdefault.jpg?n=${f.m || ''}${swieze}`;
  const mini = (f) => doczytane.has(f.id)
    ? `<span class="mini gotowa" data-mini="${f.id}"><img src="${adresMini(f)}" alt="" draggable="false"></span>`
    : `<span class="mini" data-mini="${f.id}"></span>`;
  function doczytaj(korzen) {
    $$('.mini:not(.gotowa):not(.wdrodze)', korzen).forEach(async (m) => {
      const f = FILMY.get(m.dataset.mini);
      m.classList.add('wdrodze');
      const o = new Image(); o.alt = ''; o.draggable = false; o.src = adresMini(f);
      try { await o.decode(); } catch { m.classList.remove('wdrodze'); return; } // zostaje pusta odbitka, następne otwarcie strony spróbuje znowu
      m.append(o);
      void m.offsetWidth;
      m.classList.add('gotowa'); doczytane.add(f.id);
    });
  }

  // ---------- okna dialogowe ----------
  const okna = [];
  function otworzOkno(el, poZamknieciu) {
    const tlo = $('#album');
    tlo.inert = true;
    document.body.append(el);
    okna.push({ el, poZamknieciu });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zamknijOkno(); }
      if (e.key !== 'Tab') return;
      const f = $$('button, input, a[href], [tabindex="0"]', el).filter((x) => !x.disabled && x.offsetParent !== null);
      const p = f[0], o = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === p || !el.contains(document.activeElement))) { e.preventDefault(); o.focus(); }
      else if (!e.shiftKey && (document.activeElement === o || !el.contains(document.activeElement))) { e.preventDefault(); p.focus(); }
    });
  }
  async function zamknijOkno() {
    const o = okna.pop(); if (!o) return;
    $('#album').inert = false;
    await o.poZamknieciu();
    o.el.remove();
  }

  // ---------- start ----------
  function uruchom(K) {
    const scena = $('#scena'), strefa = $('#strefa'), glos = $('#glos');
    let uklad, widoki = [], akt = 0, ruch = null, gest = null, tlumKlik = false;
    let kotwica = { rodzaj: 'okladka' };

    function zbuduj() {
      uklad = K.uklad();
      document.body.dataset.tryb = uklad.tryb;
      document.body.dataset.poziomo = uklad.poziomo ? 'tak' : 'nie';
      widoki = [{ nr: 0, rodzaj: 'okladka', strony: [] }];
      let nrStrony = 0;
      for (const r of K.rozdzialy(uklad)) {
        const s = r.strony.slice();
        while (s.length % uklad.naWidok) s.push(K.pusta(r, uklad));
        for (let i = 0; i < s.length; i += uklad.naWidok) {
          const strony = s.slice(i, i + uklad.naWidok);
          strony.forEach((x) => { x.nr = ++nrStrony; });
          widoki.push({ nr: widoki.length, rodzaj: r.rodzaj, album: r.album, czesc: i / uklad.naWidok, strony, filmy: strony.flatMap((x) => x.filmy) });
        }
      }
      widoki.ileStron = nrStrony;
    }
    function szukajWidoku(k) {
      if (k.rodzaj === 'okladka') return 0;
      if (k.film) { const n = widoki.findIndex((w) => w.filmy && w.filmy.includes(k.film)); if (n > 0) return n; }
      const n = widoki.findIndex((w) => w.rodzaj === k.rodzaj && (!k.album || w.album.id === k.album));
      if (n > 0 && k.czesc) return n + Math.floor(k.czesc * widoki.filter((w) => w.rodzaj === 'spis').length + .01); // obrót ekranu w środku długiego spisu
      return n < 0 ? 1 : n;
    }
    let rozmiar = '';
    const zmierz = () => `${document.documentElement.clientWidth}x${document.documentElement.clientHeight}`;
    function przebuduj() {
      if (film) return; // pełny ekran filmu nie zmienia albumu pod spodem
      if (zmierz() === rozmiar) return; // np. klawiatura telefonu: strona ma nadal ten sam rozmiar
      if (ruch || gest) { zegarRozmiaru = setTimeout(przebuduj, 120); return; }
      rozmiar = zmierz();
      zbuduj();
      akt = szukajWidoku(kotwica);
      K.ustaw(widoki[akt], widoki);
      poZmianie({ cicho: true });
      scena.animate([{ opacity: .2 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); // obrót telefonu bez mrugnięcia
    }

    function poZmianie({ fokus, film, cicho } = {}) {
      const w = widoki[akt];
      if (!cicho) kotwica = { rodzaj: w.rodzaj, czesc: w.rodzaj === 'spis' ? w.czesc / widoki.filter((x) => x.rodzaj === 'spis').length : 0, album: w.album && w.album.id, film: film || (w.filmy && w.filmy[0]) };
      document.body.dataset.widok = w.rodzaj;
      const wl = (akcja, tak) => $$(`[data-akcja="${akcja}"]`).forEach((b) => b.tagName === 'BUTTON' && b.setAttribute('aria-disabled', String(!tak)));
      wl('poprzednia', akt > 0); wl('nastepna', akt < widoki.length - 1); wl('spis', w.rodzaj !== 'spis');
      if (K.poZmianie) K.poZmianie(w, widoki);
      w.strony.forEach((s) => doczytaj(s.el));
      const nast = widoki[akt + 1]; if (nast) setTimeout(() => nast.strony.forEach((s) => doczytaj(s.el)), akt ? 700 : 0);
      if (cicho) return;
      const nazwa = w.rodzaj === 'okladka' ? 'Okładka albumu' : w.rodzaj === 'spis' ? 'Spis treści' : `${w.album.surowaNazwa} ${w.album.dataSlownie}, ${w.album.filmy.length ? ileFilmow(w.album.filmy.length) : 'zdjęcia'}`;
      glos.textContent = w.rodzaj === 'okladka' ? nazwa : `${nazwa}. Strona ${w.strony[0].nr} z ${widoki.ileStron}`;
      if (film) {
        const b = $(`[data-film="${film}"]`, scena);
        if (b) { b.focus({ preventScroll: true }); b.classList.add('znaleziony'); setTimeout(() => b.classList.remove('znaleziony'), 2600); }
      } else if (fokus) { const n = $('[data-naglowek]', scena); if (n) n.focus({ preventScroll: true }); }
    }

    // ---------- ruch ----------
    function biegnij(ob, doT, czas, krzywa, poWszystkim) {
      const od = ob.t; let t0 = null;
      ob.tempo = 1; ob.zyje = true;
      let przeszlo = 0; const klatki = [];
      const krok = (teraz) => {
        if (!ob.zyje) return;
        if (t0 === null) t0 = teraz; else klatki.push(teraz - t0);
        przeszlo += Math.min(teraz - t0, 34) * ob.tempo; /* po zacięciu ruch idzie dalej od tego samego miejsca, bez przeskoku */ t0 = teraz;
        const p = Math.min(1, przeszlo / czas);
        ob.t = od + (doT - od) * krzywa(p);
        ob.tr.postep(ob.t);
        if (p < 1) requestAnimationFrame(krok); else { poWszystkim(); ocen(klatki); }
      };
      ob.dokoncz = () => { if (!ob.zyje) return; ob.zyje = false; ob.tr.postep(doT); poWszystkim(); };
      requestAnimationFrame(krok);
    }
    // Jeśli pełna animacja gubi klatki (mniej więcej poniżej 40 na sekundę), to urządzenie jest za słabe: odtąd lekka.
    function ocen(klatki) {
      if (document.body.classList.contains('lekki') || klatki.length < 8 || document.hidden) return;
      const s = klatki.slice().sort((x, y) => x - y);
      if (s[s.length >> 1] > 25 || s[Math.floor(s.length * .8)] > 45) lekko();
    }
    function lekko() {
      document.body.classList.add('lekki');
      try { localStorage.setItem('album-lekki', '1'); } catch { /* tryb prywatny */ }
    }
    try { if (localStorage.getItem('album-lekki') === '1') lekko(); } catch { /* tryb prywatny */ }
    function zakoncz(ob, n, opcje) {
      ob.zyje = false;
      const dalej = ob.kolejka;
      ruch = null; akt = n; scena.inert = false;
      K.ustaw(widoki[n], widoki); ob.tr.koniec();
      document.body.classList.remove('w-ruchu');
      poZmianie(opcje);
      if (dalej !== undefined && dalej.n !== n) idz(dalej.n, dalej.opcje);
    }
    function idz(n, opcje = {}) {
      n = miedzy(0, n, widoki.length - 1);
      if (opcje.fokus === undefined) opcje.fokus = scena.contains(document.activeElement);
      if (ruch) { ruch.kolejka = { n, opcje }; ruch.tempo = 2.6; return; }
      if (n === akt) { if (opcje.film) poZmianie(opcje); return; }
      if (bezRuchu.matches) {
        akt = n; K.ustaw(widoki[n], widoki); poZmianie(opcje);
        scena.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' });
        return;
      }
      const wPrzod = n > akt, a = widoki[Math.min(n, akt)], b = widoki[Math.max(n, akt)];
      const ob = { n, t: wPrzod ? 0 : 1, tr: K.przejscie(a, b, widoki) };
      ruch = ob; document.body.classList.add('w-ruchu');
      ob.tr.postep(ob.t); scena.inert = true;
      biegnij(ob, wPrzod ? 1 : 0, K.czas(a, b) * (document.body.classList.contains('lekki') ? .6 : 1), K.lagodz, () => zakoncz(ob, n, opcje));
    }
    const cel = () => (ruch ? (ruch.kolejka ? ruch.kolejka.n : ruch.n) : akt);

    // ---------- gest palcem ----------
    const zwolnij = (p) => 1 - Math.pow(1 - p, 3);
    strefa.addEventListener('pointerdown', (e) => {
      if (okna.length || !e.isPrimary || e.button) return;
      if (ruch && ruch.dokoncz) ruch.dokoncz();
      gest = { x: e.clientX, y: e.clientY, id: e.pointerId, czas: e.timeStamp, dx: 0, v: 0, ost: e.clientX, ostT: e.timeStamp };
      tlumKlik = false;
    });
    strefa.addEventListener('pointermove', (e) => {
      if (!gest || e.pointerId !== gest.id) return;
      const dx = e.clientX - gest.x, dy = e.clientY - gest.y;
      if (!gest.trwa) {
        if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
        if (Math.abs(dy) > Math.abs(dx) * (akt === 0 ? 2 : 1)) { gest = null; return; } // na okładce wybaczamy ruch po skosie
        gest.trwa = true; gest.wPrzod = dx < 0; tlumKlik = true; gest.x = e.clientX;
        try { strefa.setPointerCapture(e.pointerId); } catch { /* wskaźnik mógł już zniknąć */ }
        const n = akt + (gest.wPrzod ? 1 : -1);
        gest.n = n >= 0 && n < widoki.length ? n : null;
        if (gest.n !== null && !bezRuchu.matches) {
          const a = widoki[Math.min(n, akt)], b = widoki[Math.max(n, akt)];
          ruch = { n, t: gest.wPrzod ? 0 : 1, tr: K.przejscie(a, b, widoki) };
          gest.a = a; gest.b = b; document.body.classList.add('trzyma');
          ruch.tr.postep(ruch.t); document.body.classList.add('w-ruchu');
        }
        return;
      }
      const dt = e.timeStamp - gest.ostT;
      if (dt > 0) { gest.v = .6 * gest.v + .4 * (e.clientX - gest.ost) / dt; gest.ost = e.clientX; gest.ostT = e.timeStamp; }
      gest.dx = dx;
      const droga = Math.max(0, gest.wPrzod ? -dx : dx);
      gest.u = droga / uklad.W;
      if (ruch) {
        ruch.t = K.tZPalca(droga, gest.x, gest.wPrzod, gest.a); gest.u = gest.wPrzod ? ruch.t : 1 - ruch.t;
        const ob = ruch; if (!ob.czeka) { ob.czeka = true; requestAnimationFrame(() => { ob.czeka = false; if (ruch === ob && !ob.zyje) ob.tr.postep(ob.t); }); } // najwyżej raz na klatkę
      }
      else if (gest.n === null && !bezRuchu.matches) scena.style.transform = `translateX(${dx * .12}px)`;
    });
    function koniecGestu(e, przerwany) {
      if (!gest || e.pointerId !== gest.id) return;
      const g = gest; gest = null; document.body.classList.remove('trzyma');
      if (!g.trwa) return;
      setTimeout(() => { tlumKlik = false; }, 60); // tłumimy tylko klik z tego gestu, nie następne dotknięcie paska
      if (g.n === null) {
        const z = scena.style.transform; scena.style.transform = '';
        if (z) scena.animate([{ transform: z }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
        return;
      }
      const v = g.wPrzod ? -g.v : g.v;
      // Zamkniętą okładkę otwiera każde przesunięcie w lewo, także krótkie i powolne albo przerwane przez przeglądarkę.
      const zOkladki = akt === 0 && g.wPrzod && g.dx < -24;
      const dalej = zOkladki || (!przerwany && (v > .35 || (g.u > (uklad.tryb === 'stol' ? .4 : .28) && v > -.2)));
      if (!ruch) { if (dalej) idz(g.n); return; }
      const ob = ruch, doT = dalej === g.wPrzod ? 1 : 0;
      const zostalo = Math.abs(doT - ob.t);
      biegnij(ob, doT, miedzy(170, K.czas(g.a, g.b) * zostalo * .85, 700), zwolnij, () => zakoncz(ob, dalej ? g.n : akt, dalej ? {} : { cicho: true }));
    }
    strefa.addEventListener('pointerup', (e) => koniecGestu(e));
    strefa.addEventListener('pointercancel', (e) => koniecGestu(e, true));
    if (!window.PointerEvent) { // bardzo stare tablety znają tylko zdarzenia dotyku
      let start = null;
      strefa.addEventListener('touchstart', (e) => { start = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
      strefa.addEventListener('touchend', (e) => {
        const t = e.changedTouches[0], dx = start ? t.clientX - start.clientX : 0;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(t.clientY - start.clientY)) { e.preventDefault(); idz(cel() + (dx < 0 ? 1 : -1)); }
        start = null;
      });
    }

    // ---------- klik i klawisze ----------
    function wykonaj(akcja) {
      if (akcja === 'nastepna') idz(cel() + 1);
      if (akcja === 'poprzednia') idz(cel() - 1);
      if (akcja === 'otworz') idz(1, { fokus: true });
      if (akcja === 'spis') idz(szukajWidoku({ rodzaj: 'spis' }));
      if (akcja === 'szukaj') szukaj();
      if (akcja.startsWith('filtr-') && !ruch) { // Wszystko / Filmy / Zdjęcia w spisie
        K.filtruj(akcja.slice(6)); zbuduj(); akt = szukajWidoku({ rodzaj: 'spis' }); K.ustaw(widoki[akt], widoki); poZmianie({ cicho: true });
        const g = $(`[data-akcja="${akcja}"]`, scena); if (g) g.focus({ preventScroll: true });
      }
    }
    document.addEventListener('click', (e) => {
      if (tlumKlik) { tlumKlik = false; e.preventDefault(); return; }
      const c = e.target.closest('[data-nic], [data-film], [data-idz], [data-akcja]');
      if (!c || !$('#album').contains(c) || c.hasAttribute('data-nic')) return;
      if (c.dataset.film) return odtworz(FILMY.get(c.dataset.film));
      if (c.dataset.idz) return idz(szukajWidoku({ rodzaj: 'album', album: c.dataset.idz }));
      if (c.getAttribute('aria-disabled') !== 'true') wykonaj(c.dataset.akcja);
    });
    function klawisz(k) {
      if (okna.length) return false;
      if (k === 'ArrowRight' || k === 'PageDown') wykonaj('nastepna');
      else if (k === 'ArrowLeft' || k === 'PageUp') wykonaj('poprzednia');
      else if (k === 'Home') wykonaj('spis');
      else return false;
      return true;
    }
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.target.matches('input')) return;
      if (klawisz(e.key)) e.preventDefault();
    });

    // ---------- wyszukiwarka ----------
    const indeks = [...FILMY.values()].map((f) => ({ f, t: uprosc(`${f.surowy} ${f.album.surowaNazwa} ${f.album.dataSlownie}`) }));
    function szukaj() {
      if (okna.length) return;
      const wroc = document.activeElement;
      const el = wezel(`<div class="okno szukaj" role="dialog" aria-modal="true" aria-label="Szukaj filmu">
        <div class="tlo" data-zamknij></div>
        <div class="karta-szukaj">
          <div class="szukaj-gora"><h2>Szukaj filmu</h2><button type="button" class="guzik" data-zamknij>${IKONY.zamknij}<span>Zamknij</span></button></div>
          <label for="fraza">Rok, miejsce albo okazja</label>
          <div class="pole">${IKONY.lupa}<input id="fraza" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="np. zakopane albo 2009"></div>
          <p class="szukaj-stan" role="status"></p>
          <ul class="wyniki"></ul>
        </div></div>`);
      const pole = $('input', el), lista = $('.wyniki', el), stan = $('.szukaj-stan', el);
      let wybrany = null;
      const odswiez = () => {
        const slowa = uprosc(pole.value).split(' ').filter(Boolean);
        lista.replaceChildren();
        if (!slowa.length) { stan.textContent = 'Wielkość liter i polskie znaki nie mają znaczenia.'; return; }
        const w = indeks.filter((x) => slowa.every((s) => x.t.includes(s))).map((x) => x.f);
        stan.textContent = w.length ? `Znaleziono ${ileFilmow(w.length)}` : `Żaden tytuł nie zawiera „${pole.value.trim()}”. Spróbuj samego roku, np. 2009.`;
        for (const f of w) {
          const li = wezel(`<li><button type="button">${mini(f)}<span class="w-tytul">${f.tytul}</span><span class="w-czas">${f.czas}</span></button></li>`);
          li.firstElementChild.addEventListener('click', () => { wybrany = f; zamknijOkno(); });
          lista.append(li);
        }
        doczytaj(lista);
      };
      pole.addEventListener('input', odswiez);
      pole.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = $('button', lista); if (b) b.click(); } if (e.key === 'ArrowDown') { const b = $('button', lista); if (b) { e.preventDefault(); b.focus(); } } });
      lista.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const b = $$('button', lista), i = b.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
        (i < 0 ? pole : b[Math.min(i, b.length - 1)]).focus();
      });
      $$('[data-zamknij]', el).forEach((b) => b.addEventListener('click', zamknijOkno));
      odswiez();
      otworzOkno(el, async () => {
        if (wybrany) idz(szukajWidoku({ rodzaj: 'album', album: wybrany.album.id, film: wybrany.id }), { film: wybrany.id });
        else if (wroc && wroc.isConnected) wroc.focus({ preventScroll: true });
        await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: bezRuchu.matches ? 80 : 160, fill: 'forwards' }).finished;
      });
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      if (!bezRuchu.matches) $('.karta-szukaj', el).animate([{ transform: 'translateY(-18px)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
      pole.focus();
    }

    // ---------- odtwarzacz YouTube: na pełnym ekranie, poza iPhonem i iPadem ----------
    let film = false;
    const apple = /iP(hone|od|ad)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1); // tam strona nie może sama włączyć filmu ani pełnego ekranu
    const naPelny = !apple && (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
    const wPelnym = () => document.fullscreenElement || document.webkitFullscreenElement;
    function odtworz(f) {
      if (okna.length || ruch) return;
      const el = wezel(`<div class="okno odtwarzacz${naPelny ? '' : ' zwykly'}" role="dialog" aria-modal="true" aria-label="Film ${f.tytul}">
        <div class="od-ekran"></div>${naPelny ? '' : `<div class="od-dol"><p>${f.tytul}</p><a href="https://youtu.be/${encodeURIComponent(f.yt)}" target="_blank" rel="noopener">Otwórz w YouTube</a></div>`}<button type="button" class="guzik od-zamknij" aria-label="Wróć do albumu">${IKONY.zamknij}<span>Wróć do albumu</span></button></div>`);
      const miniatura = () => $(`[data-film="${f.id}"]`, scena);
      $('.od-zamknij', el).addEventListener('click', zamknijOkno);
      film = true;
      const zmiana = () => { if (!wPelnym() && okna.length && okna[okna.length - 1].el === el) zamknijOkno(); }; // Esc albo gest „wstecz” wraca do albumu
      otworzOkno(el, async () => {
        for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.removeEventListener(n, zmiana);
        const ramka = $('iframe', el); if (ramka) ramka.remove(); // od razu ucisza film
        if (wPelnym()) try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch { /* już zamknięty */ }
        film = false; przebuduj();
        const m = miniatura(); if (m) m.focus({ preventScroll: true });
        await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: bezRuchu.matches ? 120 : 260, fill: 'forwards' }).finished;
      });
      if (naPelny) { // musi ruszyć od razu w dotknięciu, inaczej przeglądarka odmówi
        for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, zmiana);
        Promise.resolve(naPelny.call(el)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => { /* zostaje na całej stronie */ });
      }
      // Ramka powstaje dopiero po dotknięciu filmu, dzięki temu album otwiera się szybko.
      const r = document.createElement('iframe');
      // Na iPhonie bez autoplay: film rusza po dotknięciu „play” w odtwarzaczu, tam też jest jego pełny ekran.
      r.src = `https://www.youtube.com/embed/${encodeURIComponent(f.yt)}?rel=0&hl=pl&playsinline=1${naPelny ? '&autoplay=1&fs=0' : ''}`;
      r.title = `Film ${f.surowy}`; r.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; r.allowFullscreen = true;
      r.referrerPolicy = 'strict-origin-when-cross-origin'; // YouTube odmawia odtwarzania bez adresu strony
      $('.od-ekran', el).append(r);
      $('.od-zamknij', el).focus({ preventScroll: true });
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: bezRuchu.matches ? 120 : 260 });
    }

    let zegarRozmiaru;
    addEventListener('resize', () => { clearTimeout(zegarRozmiaru); zegarRozmiaru = setTimeout(przebuduj, 90); });
    addEventListener('orientationchange', () => setTimeout(przebuduj, 450)); // iPhone podaje nowy rozmiar z opóźnieniem
    rozmiar = zmierz(); zbuduj(); K.ustaw(widoki[0], widoki); poZmianie({ cicho: true });
    document.body.focus();

    window.__album = { idz, stan: () => ({ akt, ile: widoki.length, widok: widoki[akt].rodzaj, ruch: !!ruch }) };
  }


  window.Silnik = { uruchom, D, FILMY, $, $$, wezel, miedzy, odmien, ileFilmow, mini, IKONY, bezRuchu };
})();
