/* Mechanizm albumu: stan, podział na widoki, nawigacja, gest palcem,
   doczytywanie miniatur, wyszukiwarka i odtwarzacz YouTube.
   Dane (window.DANE) podaje brama.js po odszyfrowaniu. Wygląd i ruch kartek są w album.js, który przekazuje:

   uklad()            -> { tryb: 'stol' | 'telefon', naWidok: 2 | 1, ... }
   rozdzialy(uklad)   -> [{ rodzaj: 'spis' | 'album', album?, strony: [{ el, filmy: [] }] }]
   pusta(rozdzial)    -> { el, filmy: [] }  strona wyrównująca do pełnej rozkładówki
   ustaw(widok)       -> pokazuje widok w spoczynku
   przejscie(a, b, widoki) -> { postep(t), koniec() }  a zawsze leży przed b; t = 0 to a, t = 1 to b
                         przy kartkowaniu przez wiele stron także własne { czas, lagodz, ocen(klatki) }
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
  const TYLKO = !!(window.ALBUM && window.ALBUM.link); // wejście z linku do jednego albumu: bez spisu, zakładki i zmian

  // ---------- dane ----------
  // Tytuły pochodzą z YouTube, a strony powstają z HTML, więc znaki specjalne zamieniamy raz, na wejściu.
  const esc = (t) => String(t).replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);
  const RZYMSKIE = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const MIESIACE = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
  D.albumy.forEach((a, i) => {
    a.id = `album${i + 1}`;
    if (/^\d{4}$/.test(a.rok) && /^\d{4}$/.test(a.rokDo || '') && a.rokDo > a.rok) a.rok = `${a.rok}\u2013${a.rokDo.slice(2)}`; // album z kilku lat
    a.surowaNazwa = a.nazwa; a.nazwa = esc(a.nazwa); a.rok = esc(a.rok);
    // miesiąc cyfrą rzymską, jak w papierowym albumie: „II 2006”; czytnikom ekranu i wyszukiwarce podajemy słowo
    const zMies = a.miesiac && a.rok.length === 4; // przy zakresie lat miesiąc się nie mieści
    a.data = zMies ? `${RZYMSKIE[a.miesiac - 1]} ${a.rok}` : a.rok; a.dataSlownie = zMies ? `${MIESIACE[a.miesiac - 1]} ${a.rok}` : a.rok;
    a.adres = a.zdjecia || a.lista; // klucz albumu w zapisywanych zmianach
    a.zdjecia = /^https:\/\//.test(a.zdjecia || '') ? esc(a.zdjecia) : null;
    // zdjęcia z udostępnionego albumu; kod trafia do adresu, więc przepuszczamy tylko bezpieczne znaki
    // „wszystkie” razem z usuniętymi: podział na strony liczymy z nich, żeby usunięcie nie przetasowało albumu
    a.wszystkie = (a.zdjecia ? a.fotki || [] : []).filter((z) => /^[\w-]+$/.test(z[0])).map(([kod, w, h, id]) => ({ foto: true, klucz: id || kod, baza: `https://lh3.googleusercontent.com/pw/${kod}`, miniatura: `https://lh3.googleusercontent.com/pw/${kod}=w640`, w: Number(w) || 4, h: Number(h) || 3, tytul: '', surowy: '', czas: '' }));
    a.wszystkie.forEach((f) => ustawPodpis(f, (a.podpisy || {})[f.klucz]));
    a.filmy.forEach((f) => { f.surowy = f.tytul; f.tytul = esc(f.tytul); f.czas = esc(f.czas || ''); });
  });
  // podpis zostaje surowy (nie HTML): kto go wstawia na stronę, ten zamienia znaki specjalne
  function ustawPodpis(f, p) { f.podpis = p && p.t ? String(p.t) : ''; f.podpisNaStronie = !!(f.podpis && p.s); }
  const FILMY = new Map();
  for (const a of D.albumy) {
    a.filmy.forEach((f, i) => { f.id = `${a.id}-${i + 1}`; f.album = a; f.nr = i; FILMY.set(f.id, f); });
    a.wszystkie.forEach((f) => { f.id = `${a.id}-z-${f.klucz}`; f.album = a; FILMY.set(f.id, f); });
    widoczne(a);
  }
  function widoczne(a) {
    const u = new Set(a.ukryte || []);
    a.fotki = a.wszystkie.filter((f) => !u.has(f.klucz));
    a.fotki.forEach((f, i) => { f.n = i; });
  }

  function odmien(n, jeden, kilka, wiele) {
    if (n === 1) return `${n} ${jeden}`;
    const d = n % 10, s = n % 100;
    return `${n} ${d >= 2 && d <= 4 && !(s >= 12 && s <= 14) ? kilka : wiele}`;
  }
  const ileFilmow = (n) => odmien(n, 'film', 'filmy', 'filmów');
  const ileW = (a) => (a.filmy.length ? ileFilmow(a.filmy.length) : a.fotki.length ? odmien(a.fotki.length, 'zdjęcie', 'zdjęcia', 'zdjęć') : 'zdjęcia');
  const uprosc = (t) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  // pierwsza z rzeczy o podanych kluczach, która jest w albumie (zdjęcie: klucz, film: „f:” i numer z YouTube)
  const rzecz = (a, klucze) => { for (const k of klucze) { const f = String(k).startsWith('f:') ? a.filmy.find((x) => `f:${x.yt}` === k) : a.fotki.find((x) => x.klucz === k); if (f) return f; } return null; };
  // ---------- zakładka: ostatnio oglądana strona, tylko na tym urządzeniu ----------
  const ZAKLADKA = 'album-zakladka';
  // adres albumu to link rodziny, więc w pamięci zostaje tylko jego krótki skrót
  const skrot = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
  function czytajZakladke() {
    let z = null; try { z = JSON.parse(localStorage.getItem(ZAKLADKA)); } catch { /* brak albo tryb prywatny */ }
    // po dołączeniu zdjęć do filmów adres albumu się zmienia, dlatego sprawdzamy też playlistę
    const a = z && D.albumy.find((x) => [x.adres, x.lista].some((v) => v && skrot(v) === z.a));
    return a ? { a, f: rzecz(a, [z.k]) } : null;
  }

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
    ? `<span class="mini gotowa" data-mini="${f.id}"><img src="${adresMini(f)}" alt="" draggable="false"${f.foto ? ' referrerpolicy="no-referrer"' : ''}></span>`
    : `<span class="mini" data-mini="${f.id}"></span>`;
  function doczytaj(korzen, wZapasie) {
    return Promise.all($$('.mini:not(.gotowa):not(.wdrodze)', korzen).map(async (m) => {
      const f = FILMY.get(m.dataset.mini);
      m.classList.add('wdrodze');
      const o = new Image(); o.alt = ''; o.draggable = false; if (f.foto) o.referrerPolicy = 'no-referrer'; if (wZapasie) o.fetchPriority = 'low'; o.src = adresMini(f);
      try { await o.decode(); } catch { m.classList.remove('wdrodze'); return; } // zostaje pusta odbitka, następne otwarcie strony spróbuje znowu
      m.append(o);
      void m.offsetWidth;
      m.classList.add('gotowa'); doczytane.add(f.id);
    }));
  }

  // ---------- okna dialogowe ----------
  const okna = [];
  // Powiększone zdjęcie i film zajmują dokładnie to, co widać. Po obrocie telefonu Safari potrafi zostać przy starym
  // rozmiarze albo w przybliżeniu, a wtedy przycisk zamykania ucieka poza ekran.
  function dopasujOkna() {
    const v = window.visualViewport; if (!v) return;
    for (const { el } of okna) if (el.matches('.lupa, .odtwarzacz')) Object.assign(el.style, { left: `${v.offsetLeft}px`, top: `${v.offsetTop}px`, width: `${v.width}px`, height: `${v.height}px`, right: 'auto', bottom: 'auto' });
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', dopasujOkna); visualViewport.addEventListener('scroll', dopasujOkna); }
  addEventListener('resize', dopasujOkna);
  addEventListener('orientationchange', () => [100, 450, 1000].forEach((ms) => setTimeout(dopasujOkna, ms)));
  // Przycisk i gest „wstecz” w telefonie zamykają okno zamiast opuszczać album.
  let pomin = 0;
  addEventListener('popstate', () => { if (pomin) pomin--; else zamknijOkno(true); });
  function otworzOkno(el, poZamknieciu) {
    const tlo = $('#album');
    tlo.inert = true;
    document.body.append(el);
    okna.push({ el, poZamknieciu });
    try { history.pushState({ okno: okna.length }, ''); } catch { /* bez historii zostaje przycisk */ }
    dopasujOkna();
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zamknijOkno(); }
      if (e.key !== 'Tab') return;
      const f = $$('button, input, a[href], [tabindex="0"]', el).filter((x) => !x.disabled && x.offsetParent !== null);
      const p = f[0], o = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === p || !el.contains(document.activeElement))) { e.preventDefault(); o.focus(); }
      else if (!e.shiftKey && (document.activeElement === o || !el.contains(document.activeElement))) { e.preventDefault(); p.focus(); }
    });
  }
  // Zamknięcie nie może zależeć od animacji ani od stron pod spodem: okno znika najpóźniej po chwili, choćby coś zawiodło.
  async function zamknijOkno(zHistorii) {
    const o = okna.pop(); if (!o) return;
    if (!okna.length) $('#album').inert = false;
    o.el.style.pointerEvents = 'none';
    const usun = () => o.el.remove();
    setTimeout(usun, 400);
    if (zHistorii !== true && history.state && history.state.okno) { pomin++; history.back(); }
    try { await o.poZamknieciu(); } finally { usun(); }
  }

  // ---------- start ----------
  function uruchom(K) {
    const scena = $('#scena'), strefa = $('#strefa'), glos = $('#glos');
    let uklad, widoki = [], akt = 0, ruch = null, gest = null, tlumKlik = false;
    let kotwica = { rodzaj: 'okladka' };
    let edycja = false; // trwa ozdabianie: kartki stoją, album się nie przebudowuje

    function zbuduj() {
      uklad = K.uklad();
      document.body.dataset.tryb = uklad.tryb;
      document.body.dataset.poziomo = uklad.poziomo ? 'tak' : 'nie';
      widoki = [{ nr: 0, rodzaj: 'okladka', strony: [] }];
      let nrStrony = 0;
      for (const r of K.rozdzialy(uklad)) {
        if (TYLKO && r.rodzaj === 'spis') continue;
        const s = r.strony.slice();
        while (s.length % uklad.naWidok) s.push(K.pusta(r, uklad));
        for (let i = 0; i < s.length; i += uklad.naWidok) {
          const strony = s.slice(i, i + uklad.naWidok);
          strony.forEach((x) => { x.nr = ++nrStrony; });
          widoki.push({ nr: widoki.length, rodzaj: r.rodzaj, album: r.album, czesc: i / uklad.naWidok, strony, filmy: strony.flatMap((x) => x.filmy) });
        }
      }
      widoki.ileStron = nrStrony;
      pokazZakladke();
    }
    function pokazZakladke() {
      const z = czytajZakladke();
      for (const w of widoki) if (w.rodzaj === 'spis') for (const s of w.strony) {
        const b = $('.zakladka', s.el); if (!b) continue;
        b.hidden = !z;
        if (z) { $('.zk-nazwa', b).textContent = z.a.surowaNazwa; b.setAttribute('aria-label', `Wróć, gdzie skończyłeś: ${z.a.surowaNazwa}`); }
      }
    }
    // zapis dopiero, gdy ktoś chwilę zostanie na stronie, a nie przy każdej przewracanej kartce
    let zegarZakladki;
    function zapamietaj(w) {
      clearTimeout(zegarZakladki);
      const f = w.rodzaj === 'album' && FILMY.get((w.filmy || [])[0]);
      if (!f || !w.album.adres || TYLKO) return;
      zegarZakladki = setTimeout(() => {
        try { localStorage.setItem(ZAKLADKA, JSON.stringify({ a: skrot(w.album.adres), k: f.foto ? f.klucz : `f:${f.yt}` })); } catch { /* tryb prywatny */ }
        pokazZakladke();
      }, 1200);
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
      if (film || edycja) return; // pełny ekran filmu nie zmienia albumu pod spodem
      if (zmierz() === rozmiar) return; // np. klawiatura telefonu: strona ma nadal ten sam rozmiar
      if (ruch || gest) { zegarRozmiaru = setTimeout(przebuduj, 120); return; }
      rozmiar = zmierz();
      if (window.Lupka) window.Lupka.zeruj();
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
      zapamietaj(w);
      document.dispatchEvent(new CustomEvent('album-widok'));
      wyslijAlbum.hidden = !(mozeZmieniac() && w.rodzaj === 'album' && !w.czesc && w.album.adres);
      naZapas(akt);
      if (cicho) return;
      const nazwa = w.rodzaj === 'okladka' ? 'Okładka albumu' : w.rodzaj === 'spis' ? 'Spis treści' : `${w.album.surowaNazwa} ${w.album.dataSlownie}, ${ileW(w.album)}`;
      glos.textContent = w.rodzaj === 'okladka' ? nazwa : `${nazwa}. Strona ${w.strony[0].nr} z ${widoki.ileStron}`;
      if (film) {
        const b = $(`[data-film="${film}"]`, scena);
        if (b) { b.focus({ preventScroll: true }); b.classList.add('znaleziony'); setTimeout(() => b.classList.remove('znaleziony'), 2600); }
      } else if (fokus) { const n = $('[data-naglowek]', scena); if (n) n.focus({ preventScroll: true }); }
    }

    // Zdjęcia z sąsiednich stron czekają gotowe, zanim ktoś przewróci kartkę: najpierw to, co widać,
    // potem następna strona, poprzednia i dwie dalsze. Kolejne przewrócenie przerywa starą kolejkę.
    let kolejkaZapasu = 0;
    async function naZapas(i) {
      const moja = ++kolejkaZapasu, najdluzej = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 2500))]);
      const widok = (w, wZapasie) => Promise.all(w.strony.map((s) => { oznaczGlosy(s.el); return doczytaj(s.el, wZapasie); }));
      await najdluzej(widok(widoki[i]));
      for (const d of [1, -1, 2, 3]) {
        if (moja !== kolejkaZapasu) return;
        const w = widoki[i + d]; if (w) await najdluzej(widok(w, true));
      }
    }

    // „Wyślij” przy pierwszej stronie albumu, tylko na urządzeniu z kluczem (bo tworzy plik)
    const wyslijAlbum = wezel('<button type="button" class="guzik w-srodku wyslij-album" data-akcja="wyslij" hidden><svg class="ik" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3L10.500 13.500M21 3l-6.500 18-4-7.500-7.500-4z"/></svg><span>Wyślij</span></button>');
    if ($('#pasek .z-szukaj')) $('#pasek .z-szukaj').before(wyslijAlbum);
    // mały znaczek na zdjęciu, przy którym jest nagranie
    function oznaczGlosy(el) {
      for (const b of $$('.foto[data-film]', el)) {
        const f = FILMY.get(b.dataset.film), jest = !!(f && f.foto && nagranie(f)), znak = $('.ma-glos', b);
        if (jest === !!znak) continue;
        if (jest) ($('.odbitka', b) || b).append(wezel('<i class="ma-glos" title="Jest nagranie"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6"/></svg></i>'));
        else znak.remove();
      }
    }

    // ---------- ruch ----------
    // odKiedy: chwila, w której kartka była w ob.t; po puszczeniu palca pierwsza klatka już jedzie dalej, zamiast stać
    function biegnij(ob, doT, czas, krzywa, poWszystkim, odKiedy) {
      const od = ob.t; let t0 = odKiedy === undefined ? null : odKiedy;
      ob.tempo = 1; ob.zyje = true;
      let przeszlo = 0; const klatki = [];
      const krok = (teraz) => {
        if (!ob.zyje) return;
        if (t0 === null) t0 = teraz; else klatki.push(teraz - t0);
        przeszlo += miedzy(0, teraz - t0, 34) * ob.tempo; /* po zacięciu ruch idzie dalej od tego samego miejsca, bez przeskoku */ t0 = teraz;
        const p = Math.min(1, przeszlo / czas);
        ob.t = od + (doT - od) * krzywa(p);
        ob.tr.postep(ob.t);
        if (p < 1) { requestAnimationFrame(krok); return; }
        // Porządki po ruchu (podmiana strony, doczytywanie) są najcięższe z całości. Dopiero w następnej klatce, gdy kartka już leży na ekranie.
        const koniec = () => { if (!ob.zyje) return; poWszystkim(); (ob.tr.ocen || ocen)(klatki); };
        if (ob.kolejka) koniec(); else requestAnimationFrame(koniec);
      };
      ob.dokoncz = () => { if (!ob.zyje) return; ob.zyje = false; ob.tr.postep(doT); poWszystkim(); };
      requestAnimationFrame(krok);
    }
    // Jeśli pełna animacja gubi klatki (mniej więcej poniżej 40 na sekundę), to urządzenie jest za słabe: odtąd lekka.
    function ocen(klatki) {
      if (document.body.classList.contains('lekki') || klatki.length < 8 || document.hidden) return;
      const s = klatki.slice().sort((x, y) => x - y);
      if (s[s.length >> 1] > 25 || s[Math.floor(s.length * .8)] > 45) { zaWolno = true; setTimeout(() => { if (!ruch && !gest) zmienRuch(); }, 250); }
    }
    // Zmiana dopiero między ruchami: w trakcie następnego przewracania (czekało w kolejce) kartka by zniknęła.
    let zaWolno = false;
    function zmienRuch() { if (zaWolno) lekko(); }
    function lekko(tak = true) { // nie = automatycznie: pełny ruch, dopóki urządzenie nadąża
      zaWolno = false; document.body.classList.toggle('lekki', tak);
      try { if (tak) localStorage.setItem('album-lekki', '1'); else localStorage.removeItem('album-lekki'); } catch { /* tryb prywatny */ }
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
      if (edycja) return;
      n = miedzy(0, n, widoki.length - 1);
      if (window.Lupka) window.Lupka.zeruj();
      if (opcje.fokus === undefined) opcje.fokus = scena.contains(document.activeElement);
      if (ruch) { ruch.kolejka = { n, opcje }; ruch.tempo = 2.6; return; }
      if (n === akt) { if (opcje.film) poZmianie(opcje); return; }
      if (bezRuchu.matches) {
        akt = n; K.ustaw(widoki[n], widoki); poZmianie(opcje);
        scena.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' });
        return;
      }
      zmienRuch();
      const wPrzod = n > akt, a = widoki[Math.min(n, akt)], b = widoki[Math.max(n, akt)];
      const ob = { n, t: wPrzod ? 0 : 1, tr: K.przejscie(a, b, widoki) };
      [...a.strony, ...b.strony].forEach((x) => doczytaj(x.el)); // także te, które dopiero wejdą na lecącą kartkę
      ruch = ob; document.body.classList.add('w-ruchu');
      ob.tr.postep(ob.t); scena.inert = true;
      biegnij(ob, wPrzod ? 1 : 0, ob.tr.czas || K.czas(a, b) * (document.body.classList.contains('lekki') ? .6 : 1), ob.tr.lagodz || K.lagodz, () => zakoncz(ob, n, opcje));
    }
    const cel = () => (ruch ? (ruch.kolejka ? ruch.kolejka.n : ruch.n) : akt);

    // ---------- gest palcem ----------
    const zwolnij = (p) => 1 - Math.pow(1 - p, 3);
    // Prędkość palca w chwili puszczenia (px/ms) z ostatniej 0,1 s. Kto przytrzymał kartkę w miejscu, ma zero.
    function predkosc(g, teraz) {
      const s = g.slad.filter((x) => teraz - x.t <= 100), p = s[0], o = s[s.length - 1];
      return s.length < 2 ? 0 : (o.x - p.x) / Math.max(1, Math.max(o.t, teraz - 16) - p.t);
    }
    /* Kartka po puszczeniu: rusza dokładnie z prędkością palca (v, w jednostkach t na ms) i staje łagodnie.
       Szybsze pstryknięcie skraca drogę w czasie, puszczona bez rozpędu sama się rozpędza i hamuje.
       Przy powrocie v może być skierowane w drugą stronę: kartka najpierw wytraca rozpęd, potem zawraca. */
    function polec(ob, doT, v, spokojnie, poWszystkim, odKiedy) {
      const d = doT - ob.t, ile = Math.abs(d); let ku = d < 0 ? -v : v, czas = miedzy(280, spokojnie * ile * .85, 700);
      if (ku > 0) { czas = Math.max(160, Math.min(czas, 2.5 * ile / ku)); ku = Math.min(ku, 3 * ile / czas); } // powyżej 3 przeleciałaby za cel
      else ku = Math.max(ku, -.8 / czas); // najwyżej około 0,1 drogi dalej
      const m = ile ? ku * czas / ile : 0;
      biegnij(ob, doT, czas, (p) => p * (m * (1 - p) * (1 - p) + p * (3 - 2 * p)), poWszystkim, odKiedy);
    }
    strefa.addEventListener('pointerdown', (e) => {
      if (edycja || okna.length || !e.isPrimary || e.button || e.target.closest('select')) return;
      for (let i = 0; i < 9 && ruch && ruch.dokoncz; i++) ruch.dokoncz(); // razem z tym, co czekało w kolejce
      gest = { x: e.clientX, y: e.clientY, id: e.pointerId, czas: e.timeStamp, dx: 0, slad: [] };
      tlumKlik = false;
    });
    strefa.addEventListener('pointermove', (e) => {
      if (!gest || e.pointerId !== gest.id) return;
      const dx = e.clientX - gest.x, dy = e.clientY - gest.y;
      if (!gest.trwa) {
        if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
        if (Math.abs(dy) > Math.abs(dx) * (akt === 0 ? 2 : 1)) { gest = null; return; } // na okładce wybaczamy ruch po skosie
        gest.trwa = true; gest.wPrzod = dx < 0; tlumKlik = true; gest.x = e.clientX;
        gest.slad.push({ x: e.clientX, t: e.timeStamp });
        try { strefa.setPointerCapture(e.pointerId); } catch { /* wskaźnik mógł już zniknąć */ }
        const n = akt + (gest.wPrzod ? 1 : -1);
        gest.n = n >= 0 && n < widoki.length ? n : null;
        if (gest.n !== null && !bezRuchu.matches) {
          zmienRuch();
          const a = widoki[Math.min(n, akt)], b = widoki[Math.max(n, akt)];
          ruch = { n, t: gest.wPrzod ? 0 : 1, tr: K.przejscie(a, b, widoki) };
          [...a.strony, ...b.strony].forEach((x) => doczytaj(x.el));
          gest.a = a; gest.b = b; document.body.classList.add('trzyma');
          ruch.tr.postep(ruch.t); document.body.classList.add('w-ruchu');
        }
        return;
      }
      gest.slad.push({ x: e.clientX, t: e.timeStamp }); if (gest.slad.length > 40) gest.slad.splice(0, 20);
      gest.dx = dx;
      const droga = Math.max(0, gest.wPrzod ? -dx : dx);
      gest.u = droga / uklad.W;
      if (ruch) {
        ruch.t = K.tZPalca(droga, gest.x, gest.wPrzod, gest.a); gest.u = gest.wPrzod ? ruch.t : 1 - ruch.t;
        const ob = ruch; if (!ob.czeka) { ob.czeka = true; requestAnimationFrame((teraz) => { ob.czeka = false; ob.narysowana = teraz; if (ruch === ob && !ob.zyje) ob.tr.postep(ob.t); }); } // najwyżej raz na klatkę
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
      const v = predkosc(g, e.timeStamp) * (g.wPrzod ? -1 : 1); // dodatnia: w stronę, w którą ruszyła kartka
      // Zamkniętą okładkę otwiera każde przesunięcie w lewo, także krótkie i powolne albo przerwane przez przeglądarkę.
      const zOkladki = akt === 0 && g.wPrzod && g.dx < -24;
      const dalej = zOkladki || (!przerwany && (v > .35 || (g.u > (uklad.tryb === 'stol' ? .4 : .28) && v > -.2)));
      if (!ruch) { if (dalej) idz(g.n); return; }
      const ob = ruch, doT = dalej === g.wPrzod ? 1 : 0;
      const naKoniec = () => zakoncz(ob, dalej ? g.n : akt, dalej ? {} : { cicho: true }), czas = K.czas(g.a, g.b);
      if (g.a.rodzaj === 'okladka') { biegnij(ob, doT, miedzy(170, czas * Math.abs(doT - ob.t) * .85, 700), zwolnij, naKoniec); return; }
      const droga = Math.max(0, g.wPrzod ? -g.dx : g.dx), t = (o) => K.tZPalca(Math.max(0, droga + o), g.x, g.wPrzod, g.a);
      polec(ob, doT, v * (t(1) - t(-1)) / 2, czas, naKoniec, ob.czeka ? undefined : ob.narysowana); // piksele palca na obrót kartki; ostatnie położenie palca może jeszcze czekać na narysowanie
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
      if (akcja === 'szukaj' && !TYLKO) szukaj();
      if (akcja === 'wyslij' && !ruch && mozeZmieniac() && widoki[akt].album) window.ALBUM.wyslij(widoki[akt].album).catch(() => powiedz('Nie udało się wczytać wysyłania. Sprawdź internet.'));
      if (akcja === 'zakladka' && !ruch) { const z = czytajZakladke(); if (z) idz(szukajWidoku({ rodzaj: 'album', album: z.a.id, film: z.f && z.f.id }), { fokus: true }); }
      if (akcja.startsWith('rok-') && !ruch) { // wybór roku w spisie
        K.filtrujRok(akcja.slice(4)); zbuduj(); akt = szukajWidoku({ rodzaj: 'spis' }); K.ustaw(widoki[akt], widoki); poZmianie({ cicho: true });
        const g = $('.lata', scena); if (g) g.focus({ preventScroll: true });
      }
      if (akcja.startsWith('filtr-') && !ruch) { // Wszystko / Filmy / Zdjęcia w spisie
        K.filtruj(akcja.slice(6)); zbuduj(); akt = szukajWidoku({ rodzaj: 'spis' }); K.ustaw(widoki[akt], widoki); poZmianie({ cicho: true });
        const g = $(`[data-akcja="${akcja}"]`, scena); if (g) g.focus({ preventScroll: true });
      }
    }
    document.addEventListener('click', (e) => {
      if (tlumKlik) { tlumKlik = false; e.preventDefault(); return; }
      if (edycja) { if (strefa.contains(e.target)) e.preventDefault(); return; }
      const c = e.target.closest('[data-nic], [data-film], [data-idz], [data-akcja]');
      if (!c || !$('#album').contains(c) || c.hasAttribute('data-nic')) return;
      // puste miejsce na stronie: na komputerze z kluczem dwa kliknięcia otwierają ozdabianie
      const pusta = c.matches('.strona') && c.model && e.detail && window.Ozdabianie && window.Ozdabianie.mozna();
      if (pusta) {
        if (czeka && czeka.f === c) { clearTimeout(czeka.t); czeka = null; return window.Ozdabianie.otworz(c); }
        if (czeka) clearTimeout(czeka.t);
        const akcja = c.dataset.akcja;
        czeka = { f: c, t: setTimeout(() => { czeka = null; wykonaj(akcja); }, 300) };
        return;
      }
      if (c.dataset.film) {
        const f = FILMY.get(c.dataset.film);
        if (!f.foto) return odtworz(f);
        if (!mozeZmieniac() || e.detail === 0) return powieksz(f);
        // na urządzeniu z kluczem czekamy chwilę, czy to nie dwa kliknięcia
        if (czeka && czeka.f === f) { clearTimeout(czeka.t); czeka = null; return zapytajUsun(f); }
        if (czeka) clearTimeout(czeka.t);
        czeka = { f, t: setTimeout(() => { czeka = null; powieksz(f); }, 280) };
        return;
      }
      if (c.dataset.idz) return idz(szukajWidoku({ rodzaj: 'album', album: c.dataset.idz }));
      if (c.getAttribute('aria-disabled') !== 'true') wykonaj(c.dataset.akcja);
    });
    document.addEventListener('change', (e) => { if (e.target.matches('.lata')) wykonaj(`rok-${e.target.value}`); });
    // ---------- usuwanie zdjęć ----------
    let czeka = null, trzyma = null;
    const mozeZmieniac = () => !!window.ALBUM && window.ALBUM.mozeZmieniac();
    const puscTrzymanie = () => { if (trzyma) clearTimeout(trzyma.t); trzyma = null; };
    strefa.addEventListener('pointerdown', (e) => {
      puscTrzymanie();
      const c = e.target.closest('[data-film]'), f = c && FILMY.get(c.dataset.film);
      if (edycja || !e.isPrimary || e.button || !mozeZmieniac() || ruch) return;
      let co = null;
      if (f && f.foto) co = () => zapytajUsun(f);
      else if (!c && !e.target.closest('a, button, select') && window.Ozdabianie && window.Ozdabianie.mozna()) {
        const s = e.target.closest('.strona'); if (s && s.model) co = () => window.Ozdabianie.otworz(s);
      }
      // ruch większy niż kilka pikseli to przeciąganie kartki, nie przytrzymanie
      if (co) trzyma = { x: e.clientX, y: e.clientY, t: setTimeout(() => { trzyma = null; gest = null; tlumKlik = true; co(); }, 600) };
    });
    strefa.addEventListener('pointermove', (e) => { if (trzyma && Math.hypot(e.clientX - trzyma.x, e.clientY - trzyma.y) > 9) puscTrzymanie(); });
    strefa.addEventListener('pointerup', puscTrzymanie);
    strefa.addEventListener('pointercancel', puscTrzymanie);
    strefa.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-film]')) e.preventDefault(); }); // bez menu przeglądarki na zdjęciu

    function powiedz(tekst, cofnij) {
      const stare = $('.dymek'); if (stare) stare.remove();
      const d = wezel(`<div class="dymek" role="status"><span></span>${cofnij ? '<button type="button" class="guzik">Cofnij</button>' : ''}</div>`);
      $('span', d).textContent = tekst;
      if (cofnij) $('button', d).addEventListener('click', () => { d.remove(); cofnij(); });
      document.body.append(d);
      setTimeout(() => d.remove(), 9000);
    }
    function przelicz(a, obok) {
      widoczne(a);
      if (obok) kotwica = { ...kotwica, film: obok };
      rozmiar = ''; przebuduj();
    }
    function ukryj(f, tak) {
      const a = f.album, u = new Set(a.ukryte || []), strona = widoki[akt].filmy || [];
      if (tak) u.add(f.klucz); else u.delete(f.klucz);
      a.ukryte = [...u];
      przelicz(a, tak ? strona.find((id) => id !== f.id) : f.id);
      window.ALBUM.zmien({ co: tak ? 'ukryj' : 'pokaz', album: a.adres, zdjecie: f.klucz }, powiedz);
    }
    function zapytajUsun(f) {
      if (ruch || $('.pytanie')) return;
      const el = wezel(`<div class="okno pytanie" role="alertdialog" aria-modal="true" aria-label="Usunąć to zdjęcie z albumu?"><div class="tlo"></div><div class="karta-szukaj">
        <h2>Usunąć to zdjęcie z albumu?</h2><p>Zniknie u wszystkich. W Zdjęciach Google zostanie.</p>
        <div class="przyciski"><button type="button" class="guzik nie">Zostaw</button><button type="button" class="guzik tak">Usuń</button></div></div></div>`);
      const odKiedy = Date.now(); // palec puszczony po przytrzymaniu nie może od razu nacisnąć przycisku
      const zamknij = (usun) => {
        if (Date.now() - odKiedy < 350) return;
        const lupa = okna.length > 1;
        zamknijOkno();
        if (!usun) return;
        setTimeout(() => {
          if (lupa) zamknijOkno();
          setTimeout(() => { ukryj(f, true); powiedz('Zdjęcie usunięte z albumu.', () => ukryj(f, false)); }, 80);
        }, lupa ? 80 : 0);
      };
      $('.tlo', el).addEventListener('click', () => zamknij(false));
      $('.nie', el).addEventListener('click', () => zamknij(false));
      $('.tak', el).addEventListener('click', () => zamknij(true));
      otworzOkno(el, () => { tlumKlik = false; });
      $('.nie', el).focus({ preventScroll: true });
    }

    function klawisz(k) {
      if (okna.length || edycja) return false;
      if (k === 'ArrowRight' || k === 'PageDown') wykonaj('nastepna');
      else if (k === 'ArrowLeft' || k === 'PageUp') wykonaj('poprzednia');
      else if (k === 'Home') wykonaj('spis');
      else return false;
      return true;
    }
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.target.matches('input, select')) return;
      if (klawisz(e.key)) e.preventDefault();
    });

    // ---------- wyszukiwarka ----------
    const GRUPY = [['Albumy', 'album', 'albumy', 'albumów'], ['Filmy', 'film', 'filmy', 'filmów'], ['Zdjęcia', 'zdjęcie', 'zdjęcia', 'zdjęć'], ['Strony', 'strona', 'strony', 'stron']];
    // Indeks powstaje przy otwarciu okna, nie na starcie. „w” to własny tekst rzeczy, „t” razem z nazwą i datą albumu.
    function indeks() {
      const g = [[], [], [], []];
      for (const a of D.albumy) {
        const tlo = uprosc(`${a.surowaNazwa} ${a.dataSlownie}`);
        const ile = [a.filmy.length && ileFilmow(a.filmy.length), a.fotki.length && odmien(a.fotki.length, 'zdjęcie', 'zdjęcia', 'zdjęć')].filter(Boolean).join(', ') || 'zdjęcia';
        g[0].push({ a, m: a.filmy[0] || a.fotki[0], t: tlo, tytul: () => a.nazwa, opis: `album, ${a.dataSlownie}, ${ile}` });
        for (const f of a.filmy) g[1].push({ a, m: f, f, t: `${uprosc(f.surowy)} ${tlo}`, tytul: () => f.tytul, czas: f.czas });
        for (const f of a.fotki) if (f.podpis) { const w = uprosc(f.podpis); g[2].push({ a, m: f, f, w, t: `${w} ${tlo}`, tytul: () => esc(f.podpis), opis: `podpis zdjęcia, ${a.nazwa}, ${a.dataSlownie}` }); }
        for (const s of a.strony || []) {
          const napisy = (s.t || []).map((e) => String(e.t)), f = napisy.length && rzecz(a, s.z || []);
          if (!f) continue; // strony bez ani jednego widocznego zdjęcia albo filmu nie ma w albumie
          const w = uprosc(napisy.join(' '));
          g[3].push({ a, m: f, f, w, t: `${w} ${tlo}`, tytul: (slowa) => esc(napisy.find((n) => slowa.some((x) => uprosc(n).includes(x))) || napisy[0]), opis: `napis na stronie, ${a.nazwa}, ${a.dataSlownie}` });
        }
      }
      return g;
    }
    function szukaj() {
      if (okna.length) return;
      const wroc = document.activeElement, wszystko = indeks();
      const el = wezel(`<div class="okno szukaj" role="dialog" aria-modal="true" aria-label="Szukaj">
        <div class="tlo" data-zamknij></div>
        <div class="karta-szukaj">
          <div class="szukaj-gora"><h2>Szukaj</h2><button type="button" class="guzik" data-zamknij>${IKONY.zamknij}<span>Zamknij</span></button></div>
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
        // podpis i napis muszą same zawierać choć jedno ze słów, inaczej nazwa albumu wyciągnęłaby wszystkie
        const g = wszystko.map((l) => l.filter((x) => slowa.every((s) => x.t.includes(s)) && (x.w === undefined || slowa.some((s) => x.w.includes(s)))));
        const ile = g.map((l, i) => l.length && odmien(l.length, ...GRUPY[i].slice(1))).filter(Boolean);
        stan.textContent = ile.length ? `Znaleziono ${ile.length > 1 ? `${ile.slice(0, -1).join(', ')} i ${ile[ile.length - 1]}` : ile[0]}` : `Nic nie pasuje do „${pole.value.trim()}”. Spróbuj krótszego słowa albo samego roku, np. 2009.`;
        g.forEach((l, i) => {
          if (l.length && ile.length > 1) lista.append(wezel(`<li class="grupa"><h3>${GRUPY[i][0]}</h3></li>`));
          for (const x of l) {
            const li = wezel(`<li><button type="button"${x.opis ? ' class="dwie"' : ''}>${x.m ? mini(x.m) : '<span class="mini"></span>'}<span class="w-tytul">${x.tytul(slowa)}${x.opis ? `<small>${x.opis}</small>` : ''}</span>${x.czas !== undefined ? `<span class="w-czas">${x.czas}</span>` : ''}</button></li>`);
            li.firstElementChild.addEventListener('click', () => { wybrany = x; zamknijOkno(); });
            lista.append(li);
          }
        });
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
        const f = wybrany && wybrany.f, id = f && f.id;
        if (wybrany) idz(szukajWidoku({ rodzaj: 'album', album: wybrany.a.id, film: id }), id ? { film: id } : { fokus: true });
        else if (wroc && wroc.isConnected) wroc.focus({ preventScroll: true });
        await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: bezRuchu.matches ? 80 : 160, fill: 'forwards' }).finished;
      });
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
      if (!bezRuchu.matches) $('.karta-szukaj', el).animate([{ transform: 'translateY(-18px)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
      pole.focus();
    }

    // ---------- odtwarzacz YouTube ----------
    let film = false;
    // Wszędzie ten sam zwykły odtwarzacz YouTube, bez autoplay i bez wymuszania pełnego ekranu: tamto dawało czarny ekran.
    // Film rusza po „play” w odtwarzaczu, tam też jest przycisk pełnego ekranu.
    function odtworz(f) {
      if (okna.length || ruch) return;
      const el = wezel(`<div class="okno odtwarzacz" role="dialog" aria-modal="true" aria-label="Film ${f.tytul}">
        <div class="od-ekran"></div><div class="od-dol"><p>${f.tytul}</p><a href="https://youtu.be/${encodeURIComponent(f.yt)}" target="_blank" rel="noopener">Otwórz w YouTube</a></div><button type="button" class="guzik od-zamknij" aria-label="Wróć do albumu">${IKONY.zamknij}<span>Wróć do albumu</span></button></div>`);
      const miniatura = () => $(`[data-film="${f.id}"]`, scena);
      $('.od-zamknij', el).addEventListener('click', zamknijOkno);
      el.addEventListener('click', (e) => { if (e.target === el || e.target.className === 'od-dol') zamknijOkno(); });
      kotwica = { ...kotwica, film: f.id };
      film = true;
      otworzOkno(el, async () => {
        const ramka = $('iframe', el); if (ramka) ramka.remove(); // od razu ucisza film
        film = false; przebuduj();
        const m = miniatura(); if (m) m.focus({ preventScroll: true });
        await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: bezRuchu.matches ? 120 : 260, fill: 'forwards' }).finished;
      });
      // Ramka powstaje dopiero po dotknięciu filmu, dzięki temu album otwiera się szybko.
      const r = document.createElement('iframe');
      r.src = `https://www.youtube.com/embed/${encodeURIComponent(f.yt)}?rel=0&hl=pl&playsinline=1`;
      r.title = `Film ${f.surowy}`; r.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; r.allowFullscreen = true;
      r.referrerPolicy = 'strict-origin-when-cross-origin'; // YouTube odmawia odtwarzania bez adresu strony
      $('.od-ekran', el).append(r);
      $('.od-zamknij', el).focus({ preventScroll: true });
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: bezRuchu.matches ? 120 : 260 });
    }

    // ---------- nagrania głosu (kod w glos.mjs dopiero po dotknięciu) ----------
    const nagranie = (f) => { const g = (f.album.glosy || {})[f.klucz]; return g && g.id && g.k ? g : null; };
    const czasGlosu = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60) || 0).padStart(2, '0')}`;
    let modulGlosu = null;
    const zGlosem = (robota) => (modulGlosu = modulGlosu || import('./glos.mjs?v=46')).then(robota).catch(() => { modulGlosu = null; powiedz('Nie udało się wczytać nagrań. Sprawdź internet.'); });
    const CISZA = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

    // ---------- zdjęcie w powiększeniu ----------
    function powieksz(pierwsze) {
      if (okna.length || ruch) return;
      const L = pierwsze.album.fotki, el = wezel(`<div class="okno lupa" role="dialog" aria-modal="true" aria-label="Zdjęcie w powiększeniu">
        <div class="lu-tlo"></div>
        <div class="lu-gora"><p role="status"></p><button type="button" class="guzik lu-zamknij">${IKONY.zamknij}<span>Wróć do albumu</span></button></div>
        <div class="lu-ekran"><figure class="lu-odbitka"><img class="lu-mala" alt="" referrerpolicy="no-referrer" draggable="false"><img class="lu-duza" alt="" referrerpolicy="no-referrer" draggable="false"><p class="lu-blad" hidden>Nie udało się wczytać zdjęcia.</p><figcaption class="lu-podpis" hidden><span class="lu-tekst" tabindex="0"></span><span class="lu-skad"></span></figcaption></figure>
          <button type="button" class="guzik lu-strzalka" data-krok="-1" aria-label="Poprzednie zdjęcie">${IKONY.lewo}</button><button type="button" class="guzik lu-strzalka" data-krok="1" aria-label="Następne zdjęcie">${IKONY.prawo}</button></div>
        ${mozeZmieniac() ? `<form class="lu-forma" hidden><label for="lu-pole">Kto, gdzie, kiedy</label><textarea id="lu-pole" maxlength="200" rows="2" enterkeyhint="done"></textarea>
          <div class="lu-rzad"><label class="lu-na"><input type="checkbox"><span>Pokaż też na stronie albumu</span></label><span class="lu-przyciski"><button type="button" class="guzik lu-anuluj">Anuluj</button><button type="submit" class="guzik lu-zapisz">Zapisz</button></span></div></form>` : ''}
        <div class="lu-glos" hidden></div>
        <div class="lu-dol">${L.length > 1 ? `<button type="button" class="guzik lu-pokaz">${IKONY.graj}<span>Pokaz</span></button>` : ''}${mozeZmieniac() ? '<button type="button" class="guzik lu-pisz"></button><button type="button" class="guzik lu-nagraj"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4"/></svg><span></span></button>' : ''}<a href="${pierwsze.album.zdjecia}" target="_blank" rel="noopener noreferrer">Otwórz w Zdjęciach Google</a>${mozeZmieniac() ? '<button type="button" class="lu-usun">Usuń zdjęcie</button>' : ''}</div></div>`);
      const ekran = $('.lu-ekran', el), odbitka = $('.lu-odbitka', el), mala = $('.lu-mala', el), img = $('.lu-duza', el), blad = $('.lu-blad', el), licznik = $('.lu-gora p', el);
      const lekko = () => document.body.classList.contains('lekki');
      kotwica = { ...kotwica, film: pierwsze.id }; // po obrocie i zamknięciu wraca strona z tym zdjęciem
      // rozmiar pod ekran: stary laptop nie musi dekodować pełnego zdjęcia z aparatu
      const bok = Math.min(2048, Math.ceil(Math.max(screen.width, screen.height) * (window.devicePixelRatio || 1) / 320) * 320);
      const adres = (f) => `${f.baza}=w${bok}-h${bok}`;
      // miniatura z kartki jest już wczytana, więc widać ją od razu
      const naKartce = (f) => [...scena.querySelectorAll(`[data-film="${f.id}"] .mini`)].find((m) => { const r = m.getBoundingClientRect(); return r.width && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; });
      let i = pierwsze.n, zegar = 0;
      const napis = $('.lu-podpis', el), forma = $('.lu-forma', el), pisz = $('.lu-pisz', el);
      let pisze = false, trwaPokaz = null, zamkniete = false;
      const wymierz = () => {
        const f = L[i], a = (f.w && f.h) ? f.w / f.h : img.naturalWidth ? img.naturalWidth / img.naturalHeight : 4 / 3;
        const bokiem = ekran.clientWidth > 700 ? 84 : 8, W = Math.max(60, ekran.clientWidth - 2 * bokiem - 20), H = Math.max(60, ekran.clientHeight - 24);
        let w = Math.round(Math.min(W, H * a)), h = Math.round(w / a), pod = 0, szer = w;
        // podpis zabiera miejsce zdjęciu od dołu; dwa przebiegi, bo węższa odbitka to więcej linijek
        for (let n = 0; f.podpis && n < 2; n++) {
          szer = Math.max(w, Math.min(W, 300)); napis.style.width = `${szer}px`; pod = napis.offsetHeight;
          w = Math.round(Math.min(W, Math.max(40, H - pod) * a)); h = Math.round(w / a);
        }
        szer = f.podpis ? Math.max(w, Math.min(W, 300)) : w;
        if (f.podpis) { napis.style.width = `${szer}px`; pod = napis.offsetHeight; }
        odbitka.style.setProperty('--pod', `${pod}px`);
        odbitka.style.width = `${szer + 20}px`; odbitka.style.height = `${h + 20 + pod}px`;
      };
      // ---------- nagranie ----------
      const pudlo = $('.lu-glos', el), audio = new Audio(), nagrajB = $('.lu-nagraj', el);
      const ucisz = () => { if (modulGlosu && audio.dataset.id) modulGlosu.then((m) => m.stop(audio), () => {}); else audio.pause(); };
      const opiszGlos = () => {
        const g = nagranie(L[i]);
        ucisz();
        pudlo.hidden = !g;
        pudlo.innerHTML = !g ? '' : `<div class="lu-glos-karta"><button type="button" class="guzik lu-sluchaj">${IKONY.graj}${IKONY.pauza}<span>Posłuchaj ${czasGlosu(g.s)}</span></button><div class="lu-postep" aria-hidden="true"><i></i></div>${mozeZmieniac() ? '<button type="button" class="lu-glos-usun">Usuń nagranie</button>' : ''}</div><p class="lu-glos-stan" role="status"></p>`;
        if (nagrajB) $('span', nagrajB).textContent = g ? 'Nagraj od nowa' : 'Nagraj głos';
      };
      const poGlosie = () => { if (el.isConnected) { opiszGlos(); wymierz(); } oznaczGlosy(scena); };
      pudlo.addEventListener('click', (e) => {
        const f = L[i], g = nagranie(f);
        if (e.target.closest('.lu-glos-usun')) { ucisz(); zGlosem((m) => m.usun(f, poGlosie)); return; }
        if (!g || !e.target.closest('.lu-sluchaj')) return;
        // iPhone pozwala grać tylko po dotknięciu, więc odtwarzacz budzimy od razu, zanim nagranie się pobierze
        if (!audio.dataset.id) { audio.src = CISZA; const p = audio.play(); if (p) p.catch(() => {}); }
        zGlosem((m) => { if (el.isConnected && L[i] === f) return m.graj(pudlo, audio, g); });
      });
      if (nagrajB) nagrajB.addEventListener('click', () => { const f = L[i]; ucisz(); zGlosem((m) => { if (el.isConnected && L[i] === f) m.nagraj(f, poGlosie); }); });
      const opisz = () => {
        const f = L[i];
        opiszGlos();
        napis.hidden = !f.podpis;
        $('.lu-tekst', napis).textContent = f.podpis; $('.lu-tekst', napis).scrollTop = 0;
        $('.lu-skad', napis).innerHTML = `${f.album.nazwa}, ${f.album.dataSlownie}`;
        if (pisz) pisz.textContent = f.podpis ? 'Popraw podpis' : 'Dodaj podpis';
      };
      const usun = $('.lu-usun', el); if (usun) usun.addEventListener('click', () => zapytajUsun(L[i]));
      odbitka.addEventListener('dblclick', (e) => { if (mozeZmieniac() && !pisze && !e.target.closest('.lu-podpis')) zapytajUsun(L[i]); });
      // ---------- podpis ----------
      const koniecPisania = () => {
        if (!pisze) return;
        pisze = false; el.classList.remove('pisze'); forma.hidden = true; wymierz();
        pisz.focus({ preventScroll: true });
      };
      if (forma) {
        const tekst = $('textarea', forma), naStronie = $('input', forma);
        pisz.addEventListener('click', () => {
          pisze = true; el.classList.add('pisze'); forma.hidden = false;
          tekst.value = L[i].podpis; naStronie.checked = L[i].podpisNaStronie;
          wymierz(); tekst.focus();
        });
        $('.lu-anuluj', forma).addEventListener('click', koniecPisania);
        tekst.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('.lu-zapisz', forma).click(); } });
        forma.addEventListener('submit', (e) => {
          e.preventDefault();
          const f = L[i], a = f.album, t = tekst.value.replace(/\s+/g, ' ').trim().slice(0, 200), s = t && naStronie.checked ? 1 : 0;
          if (t !== f.podpis || !!s !== f.podpisNaStronie) {
            a.podpisy = { ...a.podpisy };
            if (t) a.podpisy[f.klucz] = s ? { t, s } : { t }; else delete a.podpisy[f.klucz];
            ustawPodpis(f, a.podpisy[f.klucz]);
            przelicz(a); // strona pod spodem przebuduje się po zamknięciu powiększenia
            window.ALBUM.zmien({ co: 'podpis', album: a.adres, zdjecie: f.klucz, t, s }, powiedz);
            opisz();
          }
          koniecPisania();
        });
      }
      const wczytaj = () => { img.src = adres(L[i]); };
      const pokaz = (zwloka = 0) => {
        const f = L[i], m = naKartce(f), z = m && m.querySelector('img');
        blad.hidden = true; img.classList.remove('jest'); img.removeAttribute('src');
        const src = z ? z.currentSrc || z.src : `${f.baza}=w640`;
        if (mala.getAttribute('src') !== src) mala.src = src;
        img.alt = `Zdjęcie ${i + 1} z ${L.length}`; licznik.textContent = `${i + 1} z ${L.length}`;
        $$('[data-krok]', el).forEach((b) => b.setAttribute('aria-disabled', String(!L[i + Number(b.dataset.krok)])));
        opisz(); wymierz(); clearTimeout(zegar); if (zwloka) zegar = setTimeout(wczytaj, zwloka); else wczytaj();
      };
      const krok = (o) => { if (!pisze && L[i + o]) { i += o; pokaz(); if (!bezRuchu.matches) odbitka.animate([{ opacity: .3, transform: `translateX(${o * (lekko() ? 0 : 24)}px)` }, { opacity: 1, transform: 'none' }], { duration: lekko() ? 100 : 180, easing: 'ease-out' }); } };
      img.addEventListener('error', () => { if (img.getAttribute('src')) blad.hidden = false; });
      img.addEventListener('load', () => {
        const to = img.src; (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => { if (img.src === to) img.classList.add('jest'); });
        if (!(L[i].w && L[i].h)) wymierz();
        for (const o of [1, -1]) if (L[i + o]) { const n = new Image(); n.referrerPolicy = 'no-referrer'; n.src = adres(L[i + o]); }
      });
      $$('[data-krok]', el).forEach((b) => b.addEventListener('click', () => krok(Number(b.dataset.krok))));
      // ten nasłuch stoi przed tym z otworzOkno, więc Escape w trakcie pisania tylko anuluje pisanie
      el.addEventListener('keydown', (e) => {
        if (pisze) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); koniecPisania(); } return; }
        const o = { ArrowLeft: -1, ArrowRight: 1, PageUp: -1, PageDown: 1 }[e.key];
        if (o) { e.preventDefault(); if (trwaPokaz) trwaPokaz.krok(o); else krok(o); }
      });
      // ---------- pokaz zdjęć ----------
      const bPokaz = $('.lu-pokaz', el);
      let laduje = false;
      if (bPokaz) bPokaz.addEventListener('click', async () => {
        if (trwaPokaz || laduje || pisze) return;
        laduje = true; ucisz();
        // o pełny ekran trzeba poprosić od razu po dotknięciu; iPhone go nie ma i pokaz działa bez niego
        const pelny = el.requestFullscreen || el.webkitRequestFullscreen;
        if (pelny) try { const p = pelny.call(el); if (p) p.catch(() => {}); } catch { /* bez pełnego ekranu */ }
        try {
          const m = await import('./pokaz.js?v=46');
          if (!zamkniete) trwaPokaz = m.pokaz({ el, fotki: L, od: i, adres, ikony: IKONY, zamknij: () => zamknijOkno(), zmiana: (n) => { i = n; } });
        } catch {
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
          powiedz('Nie udało się wczytać pokazu. Sprawdź internet.');
        }
        laduje = false;
      });
      let x0 = null;
      ekran.addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
      ekran.addEventListener('touchend', (e) => { const dx = x0 === null ? 0 : e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) krok(dx < 0 ? 1 : -1); x0 = null; });
      $('.lu-zamknij', el).addEventListener('click', zamknijOkno);
      ekran.addEventListener('click', (e) => { if (e.target === ekran && !pisze) zamknijOkno(); }); // dotknięcie tła obok zdjęcia zamyka
      // zdjęcie wyrasta ze swojego miejsca na kartce i tam wraca; tylko transform i opacity
      const skad = (m) => {
        const r = m.getBoundingClientRect(), d = odbitka.getBoundingClientRect(), s = Math.max(r.width / d.width, r.height / d.height);
        return `translate(${r.left + r.width / 2 - d.left - d.width / 2}px, ${r.top + r.height / 2 - d.top - d.height / 2}px) scale(${s})`;
      };
      const naRozmiar = () => { el.classList.toggle('ciasno', el.clientHeight < 430); if (el.isConnected) wymierz(); };
      addEventListener('resize', naRozmiar);
      // klawiatura iPhone'a zmniejsza okno bez zdarzenia „resize”
      const straznik = window.ResizeObserver && new ResizeObserver(naRozmiar);
      if (straznik) straznik.observe(ekran);
      film = true; // obrót ekranu przebuduje album dopiero po zamknięciu
      otworzOkno(el, async () => {
        removeEventListener('resize', naRozmiar); clearTimeout(zegar); if (straznik) straznik.disconnect();
        ucisz(); zamkniete = true; const poPokazie = !!trwaPokaz; if (trwaPokaz) trwaPokaz.koniec();
        film = false; przebuduj();
        const g = $(`[data-film="${pierwsze.id}"]`, scena); if (g) g.focus({ preventScroll: true });
        const m = !poPokazie && !bezRuchu.matches && !lekko() && naKartce(L[i]); // po pokazie ekran dopiero wraca do rozmiaru
        if (m) {
          const opcje = { duration: 220, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'forwards' };
          for (const x of $$('.lu-tlo, .lu-gora, .lu-dol, .lu-strzalka', el)) x.animate([{ opacity: 0 }], opcje);
          await odbitka.animate([{ transform: 'none' }, { transform: skad(m) }], opcje).finished;
        } else await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: bezRuchu.matches ? 80 : 140, fill: 'forwards' }).finished;
      });
      document.fonts.load('26px Caveat', 'Zażółć').then(() => { if (el.isConnected) wymierz(); }, () => {});
      const zrodlo = naKartce(pierwsze);
      pokaz(bezRuchu.matches ? 0 : 280); $('.lu-zamknij', el).focus({ preventScroll: true });
      if (bezRuchu.matches || !zrodlo) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
      else {
        for (const x of $$('.lu-tlo, .lu-gora, .lu-dol, .lu-strzalka', el)) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: lekko() ? 120 : 260 });
        odbitka.animate(lekko() ? [{ opacity: .4, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }] : [{ transform: skad(zrodlo) }, { transform: 'none' }], { duration: lekko() ? 120 : 260, easing: 'cubic-bezier(.2,.75,.25,1)' });
      }
    }

    // „Do druku”: tylko na komputerze, przy spisie treści; kod dociągany dopiero po kliknięciu
    const drukuj = wezel('<button type="button" class="do-druku" hidden>Zapisz do druku</button>');
    $('#album').append(drukuj);
    const komputer = matchMedia('(hover: hover) and (pointer: fine)');
    document.addEventListener('album-widok', () => { drukuj.hidden = !(komputer.matches && widoki[akt] && widoki[akt].rodzaj === 'spis'); });
    drukuj.addEventListener('click', async () => {
      try { (await import('./druk.mjs?v=46')).druk(); } catch { powiedz('Nie udało się wczytać drukowania. Sprawdź internet.'); } });

    let zegarRozmiaru;
    addEventListener('resize', () => { clearTimeout(zegarRozmiaru); zegarRozmiaru = setTimeout(przebuduj, 90); });
    addEventListener('orientationchange', () => setTimeout(przebuduj, 450)); // iPhone podaje nowy rozmiar z opóźnieniem
    rozmiar = zmierz(); zbuduj(); K.ustaw(widoki[0], widoki); poZmianie({ cicho: true });
    document.body.focus();

    // po ozdabianiu strony: przelicz i zostań tam, gdzie się było
    const zmienionyAlbum = (obok) => { if (obok) kotwica = { ...kotwica, film: obok }; rozmiar = ''; przebuduj(); };
    window.__album = { widok: () => widoki[akt], zmienionyAlbum, powiedz, idz, lekko, edycja: (tak) => { edycja = tak; }, stan: () => ({ akt, ile: widoki.length, widok: widoki[akt].rodzaj, ruch: !!ruch }) };
  }


  window.Silnik = { otworzOkno, zamknijOkno, uruchom, D, FILMY, $, $$, wezel, miedzy, odmien, ileFilmow, ileW, mini, IKONY, bezRuchu };
})();
