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
   rozdzial(k)       -> otwiera rozdział spisu ('' to lista rozdziałów), bez argumentu mówi, który jest otwarty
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
    a.kategoria = String(a.kategoria || '').trim();
    a.surowaNazwa = a.nazwa; a.nazwa = esc(a.nazwa); a.rok = esc(a.rok);
    // miesiąc cyfrą rzymską, jak w papierowym albumie: „II 2006”; czytnikom ekranu i wyszukiwarce podajemy słowo
    const zMies = a.miesiac && a.rok.length === 4; // przy zakresie lat miesiąc się nie mieści
    a.data = zMies ? `${RZYMSKIE[a.miesiac - 1]} ${a.rok}` : a.rok; a.dataSlownie = zMies ? `${MIESIACE[a.miesiac - 1]} ${a.rok}` : a.rok;
    a.adres = a.zdjecia || a.lista || (a.pliki && a.pliki.id); // klucz albumu w zapisywanych zmianach
    a.zdjecia = /^https:\/\//.test(a.zdjecia || '') ? esc(a.zdjecia) : null;
    // zdjęcia z udostępnionego albumu; kod trafia do adresu, więc przepuszczamy tylko bezpieczne znaki
    // „wszystkie” razem z usuniętymi: podział na strony liczymy z nich, żeby usunięcie nie przetasowało albumu
    a.wszystkie = (a.zdjecia ? a.fotki || [] : []).filter((z) => /^[\w-]+$/.test(z[0])).map(([kod, w, h, id]) => {
      // zdjęcie skopiowane na GitHub pokazujemy z kopii, żeby album nie zależał od Google
      const google = `https://lh3.googleusercontent.com/pw/${kod}`, k = (a.kopie || {})[id || kod], jest = k && /^[\w-]+$/.test(k[0]);
      if (jest) window.Pliki.dodaj([[k[0], 0, 0, k[1], k[2], k[3]]]);
      const baza = jest ? `plik:${k[0]}` : google;
      return { foto: true, plik: !!jest, google, klucz: id || kod, baza, miniatura: `${baza}=w640`, w: Number(w) || 4, h: Number(h) || 3, tytul: '', surowy: '', czas: '' };
    });
    // zdjęcia wgrane jako pliki, zaszyfrowane (js/pliki.js); stoją za zdjęciami z Google
    const wgrane = ((a.pliki && a.pliki.f) || []).filter((z) => /^[\w-]+$/.test(z[0])); window.Pliki.dodaj(wgrane);
    a.wszystkie.push(...wgrane.map(([id, w, h]) => ({ foto: true, plik: true, klucz: id, baza: `plik:${id}`, miniatura: `plik:${id}=w640`, w: Number(w) || 4, h: Number(h) || 3, tytul: '', surowy: '', czas: '' })));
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

  /* ---------- „Ulubione” ----------
     Album złożony ze zdjęć z serduszkiem. Zdjęcia są w nim kopiami z własnym id (zrodlo prowadzi do prawdziwego), żeby
     skoki po id nie myliły stron. Serduszka z urządzenia z kluczem leżą w danych albumu, pozostałe tylko na tym urządzeniu. */
  const SERCA = 'album-serca', zr = (f) => f.zrodlo || f;
  let moje = { plus: [], minus: [] }; try { moje = { ...moje, ...JSON.parse(localStorage.getItem(SERCA)) }; } catch { /* brak albo tryb prywatny */ }
  const wspolne = (f) => (f.album.ulubione || []).includes(f.klucz);
  const maSerce = (x) => { const f = zr(x); return !moje.minus.includes(f.klucz) && (wspolne(f) || moje.plus.includes(f.klucz)); };
  const U = D.ulubione = { id: 'ulubione', surowaNazwa: 'Ulubione', nazwa: 'Ulubione', rok: '', data: '', dataSlownie: 'z całego albumu', filmy: [], wszystkie: [], fotki: [], zdjecia: null };
  function zbierzUlubione() {
    if (TYLKO) return;
    U.fotki.forEach((f) => FILMY.delete(f.id));
    U.wszystkie = D.albumy.flatMap((a) => a.fotki.filter(maSerce)).map((f) => ({ ...f, id: `ulub-${f.id}`, album: U, zrodlo: f }));
    U.fotki = U.wszystkie; U.fotki.forEach((f, i) => { f.n = i; FILMY.set(f.id, f); });
  }
  zbierzUlubione();
  function zmienSerce(x, powiedz) {
    const f = zr(x), a = f.album, tak = !maSerce(f), bez = (l) => l.filter((k) => k !== f.klucz);
    moje = { plus: bez(moje.plus), minus: bez(moje.minus) };
    if (window.ALBUM.mozeZmieniac()) {
      a.ulubione = (a.ulubione || []).filter((k) => k !== f.klucz).concat(tak ? [f.klucz] : []);
      window.ALBUM.zmien({ co: 'serce', album: a.adres, zdjecie: f.klucz, tak: tak ? 1 : 0 }, powiedz);
    } else if (tak !== wspolne(f)) (tak ? moje.plus : moje.minus).push(f.klucz);
    try { localStorage.setItem(SERCA, JSON.stringify(moje)); } catch { powiedz('Ta przeglądarka nie zapamięta serduszka.'); }
    zbierzUlubione();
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
    const a = z && D.albumy.find((x) => [x.adres, x.lista, x.pliki && x.pliki.id].some((v) => v && skrot(v) === z.a));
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
  const mini = (f) => doczytane.has(f.id) && window.Pliki.teraz(adresMini(f))
    ? `<span class="mini gotowa" data-mini="${f.id}"><img src="${window.Pliki.teraz(adresMini(f))}"${f.plik ? ` data-plik="${adresMini(f)}"` : ''} alt="" draggable="false"${f.foto ? ' referrerpolicy="no-referrer"' : ''}></span>`
    : `<span class="mini" data-mini="${f.id}"></span>`;
  function doczytaj(korzen, wZapasie) {
    return Promise.all($$('.mini:not(.gotowa):not(.wdrodze)', korzen).map(async (m) => {
      const f = FILMY.get(m.dataset.mini), adr = m.dataset.duza || adresMini(f); // data-duza: mocno przybliżony kadr
      m.classList.add('wdrodze');
      const dlugo = setTimeout(() => m.classList.add('czeka'), 5000); // słaby internet: napis zamiast szarej plamy
      const o = new Image(); o.alt = ''; o.draggable = false; if (f.foto) o.referrerPolicy = 'no-referrer'; if (wZapasie) o.fetchPriority = 'low';
      try { await window.Pliki.dekoduj(o, adr); } catch { clearTimeout(dlugo); m.classList.remove('wdrodze'); m.classList.add('czeka'); window.zapomnijZdjecie(adresMini(f)); ponow(m); return; }
      clearTimeout(dlugo); m.classList.remove('czeka');
      m.append(o);
      void m.offsetWidth;
      m.classList.add('gotowa'); if (!m.dataset.duza) doczytane.add(f.id);
    }));
  }

  // Zdjęcie, które się nie wczytało, próbujemy jeszcze raz sami: po 3 sekundach, potem coraz rzadziej, a gdy wróci internet, od razu.
  const czekajace = new Set();
  let zegarPonow = null, proba = 0; // proba zeruje się na każdej nowej stronie
  function ponow(m) {
    czekajace.add(m);
    if (!navigator.onLine) brakInternetu();
    if (!zegarPonow) zegarPonow = setTimeout(sprobuj, Math.min(60000, 3000 * 1.8 ** proba++));
  }
  function sprobuj() {
    clearTimeout(zegarPonow); zegarPonow = null;
    const te = [...czekajace]; czekajace.clear();
    for (const m of te) if (m.isConnected && m.parentNode) doczytaj(m.parentNode); // strony spoza ekranu spróbują, gdy ktoś do nich dojdzie
  }
  let brakPowiedziany = false;
  function brakInternetu() {
    if (brakPowiedziany || !window.__album) return;
    brakPowiedziany = true; window.__album.powiedz('Nie ma internetu. Brakujące zdjęcia pokażą się same, gdy wróci.');
  }
  addEventListener('offline', () => setTimeout(() => { if (!navigator.onLine) brakInternetu(); }, 1500)); // krótkie mignięcie sieci to nie powód do napisu
  addEventListener('online', () => {
    if (brakPowiedziany) { const d = $('.dymek'); if (d && /^Nie ma internetu/.test(d.textContent)) d.remove(); }
    brakPowiedziany = false; proba = 0; sprobuj();
  });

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
  // Bez okna „wstecz” ze strony albumu wraca do spisu treści (poWstecz ustawia uruchom).
  let poWstecz = null;
  addEventListener('popstate', (e) => {
    if (pomin) pomin--; else if (okna.length) zamknijOkno(true); else if (poWstecz) return poWstecz(e.state);
    if (poWstecz && !pomin) poWstecz();
  });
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
        if (TYLKO && (r.rodzaj === 'spis' || r.rodzaj === 'koniec')) continue;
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

    /* Historia przeglądarki ma dwa piętra: spis treści i nad nim jedna pozycja dla strony albumu, niezależnie od tego,
       ile kartek ktoś przewróci. Przy pozycji zapisana jest strona (skrót albumu i klucz rzeczy, bez adresów),
       dlatego odświeżenie otwiera album w tym samym miejscu. */
    let wystartowal = false, zapisany = '', zegarHistorii;
    const pietro = (s) => (s && s.w === 'album' ? s : null);
    const opisMiejsca = (w) => { const f = FILMY.get((w.filmy || [])[0]); return { w: 'album', r: w.rodzaj, a: w.album ? skrot(w.album.adres || w.album.id) : '', k: f ? (f.foto ? f.klucz : `f:${f.yt}`) : '', c: w.czesc || 0 }; };
    function zHistorii(s) { // numer widoku albo -1, gdy tej strony już nie ma
      const n = widoki.findIndex((w) => w.rodzaj === s.r && (w.album ? skrot(w.album.adres || w.album.id) : '') === s.a);
      if (n < 0) return -1;
      const a = widoki[n].album, f = a && s.k && rzecz(a, [s.k]), dokladnie = f ? widoki.findIndex((w) => w.album === a && w.filmy.includes(f.id)) : -1;
      return dokladnie > 0 ? dokladnie : Math.min(n + (s.c || 0), widoki.reduce((o, w, i) => (w.album === a && w.rodzaj === s.r ? i : o), n));
    }
    function zgrajHistorie() {
      if (!wystartowal || ruch || edycja || pomin || okna.length) return;
      const s = history.state, w = widoki[akt], wAlbumie = w.rodzaj !== 'okladka' && w.rodzaj !== 'spis';
      if (s && (s.okno || s.ozdabia)) return; // za chwilę samo się cofnie
      clearTimeout(zegarHistorii);
      try {
        if (!wAlbumie) { // otwarty rozdział spisu ma własną pozycję, więc „wstecz” wraca z niego do listy rozdziałów
          const r = K.rozdzial();
          if (TYLKO) return;
          if (pietro(s) || (!r && s && s.roz)) { pomin++; history.back(); } else if (r && !(s && s.roz)) history.pushState({ roz: r }, ''); else if (r && s.roz !== r) history.replaceState({ roz: r }, '');
          return;
        }
        const o = opisMiejsca(w), t = JSON.stringify(o);
        if (!pietro(s) && !TYLKO) { zapisany = t; history.pushState(o, ''); return; }
        if (t !== zapisany) zegarHistorii = setTimeout(() => { if (pietro(history.state) || (TYLKO && !history.state)) try { history.replaceState(o, ''); zapisany = t; } catch { /* Safari liczy zapisy; następna strona spróbuje znowu */ } }, 250);
      } catch { /* bez historii zostają przyciski */ }
    }
    poWstecz = (s) => {
      if (s === undefined || edycja) return zgrajHistorie();
      const w = widoki[akt], wAlbumie = w.rodzaj !== 'okladka' && w.rodzaj !== 'spis';
      if (pietro(s)) { const t = JSON.stringify(s); if (wAlbumie && t === zapisany) return; const n = zHistorii(s); zapisany = t; if (n > 0) idz(n); else zgrajHistorie(); return; }
      if (ruch) { setTimeout(() => { if (!pietro(history.state)) poWstecz(history.state); }, 120); return; }
      const r = (s && s.roz) || '';
      if (r !== K.rozdzial()) { if (!wAlbumie) return otworzRozdzial(r); K.rozdzial(r); rozmiar = ''; przebuduj(); }
      if (wAlbumie) idz(szukajWidoku({ rodzaj: 'spis' }));
    };
    function otworzRozdzial(k) { // tylko, gdy kartki stoją
      K.rozdzial(k); zbuduj(); akt = szukajWidoku({ rodzaj: 'spis' }); K.ustaw(widoki[akt], widoki); poZmianie({ fokus: true });
      scena.animate([{ opacity: .2 }, { opacity: 1 }], { duration: bezRuchu.matches ? 1 : 220, easing: 'ease-out' });
    }
    // po odświeżeniu z otwartym oknem najpierw schodzimy z jego pozycji
    try { const s = history.state; if (s && (s.okno || s.ozdabia)) { pomin++; history.go(-(s.okno || 1)); } } catch { /* bez historii */ }
    // okładka otwiera się od razu na stronie, na której ktoś był przed odświeżeniem
    function start() { const s = pietro(history.state), n = s ? zHistorii(s) : -1; if (n > 0) zapisany = JSON.stringify(s); idz(n > 0 ? n : 1, { fokus: true }); }

    function poZmianie({ fokus, film, cicho } = {}) {
      const w = widoki[akt];
      if (!cicho) kotwica = { rodzaj: w.rodzaj, czesc: w.rodzaj === 'spis' ? w.czesc / widoki.filter((x) => x.rodzaj === 'spis').length : 0, album: w.album && w.album.id, film: film || (w.filmy && w.filmy[0]) };
      document.body.dataset.widok = w.rodzaj;
      const wl = (akcja, tak) => $$(`[data-akcja="${akcja}"]`).forEach((b) => b.tagName === 'BUTTON' && b.setAttribute('aria-disabled', String(!tak)));
      wl('poprzednia', akt > 0); wl('nastepna', akt < widoki.length - 1); wl('spis', w.rodzaj !== 'spis' || !!K.rozdzial());
      if (K.poZmianie) K.poZmianie(w, widoki);
      zapamietaj(w);
      document.dispatchEvent(new CustomEvent('album-widok'));
      pokazGdzie(w); schowajRog(); podpowiedzRogiem(w);
      if (akt > 0) wystartowal = true;
      zgrajHistorie();
      wyslijAlbum.hidden = !(mozeZmieniac() && w.rodzaj === 'album' && !w.czesc && w.album.adres);
      naZapas(akt);
      if (cicho) return;
      const nazwa = w.rodzaj === 'okladka' ? 'Okładka albumu' : w.rodzaj === 'spis' ? K.nazwaRozdzialu() || 'Spis treści' : w.rodzaj === 'koniec' ? 'Koniec albumu' : `${w.album.surowaNazwa} ${w.album.dataSlownie}, ${ileW(w.album)}`;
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
      if (proba) { proba = 0; clearTimeout(zegarPonow); zegarPonow = null; }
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

    // ---------- gdzie jestem: nazwa albumu i rok, a po dotknięciu pasek z miniaturami stron ----------
    const gdzie = wezel('<button type="button" class="gdzie" data-akcja="strony" aria-haspopup="dialog" hidden><span class="gd-nazwa"></span><span class="gd-nr"></span></button>');
    $('#pasek').append(gdzie);
    const stronyTego = (w) => widoki.filter((x) => x.rodzaj === 'album' && x.album === w.album);
    function pokazGdzie(w) {
      const S = w.rodzaj === 'album' ? stronyTego(w) : [];
      gdzie.hidden = S.length < 2; if (gdzie.hidden) return;
      const nr = `${S.indexOf(w) + 1} z ${S.length}`;
      $('.gd-nazwa', gdzie).textContent = w.album.surowaNazwa; $('.gd-nr', gdzie).textContent = w.album.rok || nr; // bez roku (Ulubione) zostaje numer, żeby przycisk nie był pusty
      gdzie.setAttribute('aria-label', `${w.album.surowaNazwa}${w.album.rok ? ` ${w.album.rok}` : ''}, strona ${nr}. Pokaż wszystkie strony`);
    }
    // malutka miniatura: dużo mniejszy plik niż na stronie, chyba że ten ze strony już jest
    const adresMaly = (f) => (f.foto && !doczytane.has(f.id) ? `${f.baza}=w200-h200` : adresMini(f));
    function pasekStron() {
      const w = widoki[akt]; if (okna.length || ruch || w.rodzaj !== 'album') return;
      const S = stronyTego(w), teraz = S.indexOf(w), naj = uklad.naWidok === 2 ? 6 : 4; let wybrany = null;
      const el = wezel(`<div class="okno strony" role="dialog" aria-modal="true" aria-label="Strony albumu"><div class="tlo"></div><div class="st-karta"><div class="st-gora"><b></b><span>strona ${teraz + 1} z ${S.length}</span><button type="button" class="st-zamknij" aria-label="Zamknij">${IKONY.zamknij}</button></div><div class="st-rzad"></div></div></div>`);
      $('b', el).textContent = w.album.surowaNazwa;
      const rzad = $('.st-rzad', el);
      // same puste kartki; obrazki dostaje tylko to, co jest na ekranie albo zaraz obok
      S.forEach((x, i) => {
        const ile = Math.min(naj, x.filmy.length);
        const b = wezel(`<button type="button" class="st-strona" data-ile="${ile}" aria-label="Strona ${i + 1}"${i === teraz ? ' aria-current="page"' : ''}><span class="st-kartka">${'<i></i>'.repeat(ile)}</span><small>${i + 1}</small></button>`);
        b.addEventListener('click', () => { wybrany = x; zamknijOkno(); });
        rzad.append(b);
      });
      const wczytaj = (b) => { const x = S[[...rzad.children].indexOf(b)]; $$('i', b).forEach((m, i) => { const f = FILMY.get(x.filmy[i]), o = new Image(); o.alt = ''; o.draggable = false; if (f.foto) o.referrerPolicy = 'no-referrer'; o.onload = () => o.classList.add('jest'); window.Pliki.ustaw(o, adresMaly(f)); m.append(o); }); };
      let straznik = null;
      const obserwuj = () => {
        if (!window.IntersectionObserver) { [...rzad.children].slice(Math.max(0, teraz - 6), teraz + 7).forEach(wczytaj); return; }
        straznik = new IntersectionObserver((z) => z.forEach((e) => { if (e.isIntersecting) { straznik.unobserve(e.target); wczytaj(e.target); } }), { root: rzad, rootMargin: '0px 250px' });
        [...rzad.children].forEach((b) => straznik.observe(b));
      };
      rzad.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); rzad.scrollLeft += e.deltaY; } }, { passive: false });
      rzad.addEventListener('keydown', (e) => { const o = { ArrowLeft: -1, ArrowRight: 1 }[e.key], b = o && document.activeElement, n = b && (o > 0 ? b.nextElementSibling : b.previousElementSibling); if (o) { e.preventDefault(); if (n) n.focus(); } });
      $('.tlo', el).addEventListener('click', zamknijOkno); $('.st-zamknij', el).addEventListener('click', zamknijOkno);
      const karta = $('.st-karta', el), ruchy = [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], t = bezRuchu.matches ? 1 : 180;
      otworzOkno(el, async () => {
        if (straznik) straznik.disconnect();
        if (wybrany) { const n = widoki.indexOf(wybrany); if (n > 0) idz(n); } else gdzie.focus({ preventScroll: true });
        await karta.animate(ruchy.slice().reverse(), { duration: t, fill: 'forwards' }).finished;
      });
      const b = rzad.children[teraz]; rzad.scrollLeft = b.offsetLeft - (rzad.clientWidth - b.offsetWidth) / 2;
      obserwuj(); b.focus({ preventScroll: true });
      karta.animate(ruchy, { duration: t, easing: 'ease-out' });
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
      ruch = ob; document.body.classList.add('w-ruchu'); schowajRog();
      ob.tr.postep(ob.t); scena.inert = true;
      biegnij(ob, wPrzod ? 1 : 0, ob.tr.czas || K.czas(a, b) * (document.body.classList.contains('lekki') ? .6 : 1), ob.tr.lagodz || K.lagodz, () => zakoncz(ob, n, opcje));
    }
    const cel = () => (ruch ? (ruch.kolejka ? ruch.kolejka.n : ruch.n) : akt);

    /* ---------- róg kartki ----------
       Podwija się pod myszką, a na telefonie raz, jako podpowiedź. To osobny rysunek nad stroną: przewracanie nic o nim nie wie. */
    const rog = wezel('<svg class="rog" viewBox="0 0 150 150" aria-hidden="true"><defs><linearGradient id="rog-papier" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfcabc"/><stop offset=".35" stop-color="#fffdf5"/><stop offset=".5" stop-color="#e3decf"/></linearGradient></defs><path fill="#ebe7da"/><path fill="url(#rog-papier)"/></svg>');
    strefa.append(rog);
    let podwiniety = { k: 0, cel: 0, strona: '' }, klatkaRogu = 0;
    function rysujRog(k) {
      const a = k * 78, [spod, zagiete] = rog.querySelectorAll('path');
      rog.style.visibility = k > .01 ? 'visible' : 'hidden';
      spod.setAttribute('d', `M150 ${150 - a * 1.15}L${150 - a} 150L150 150Z`);
      zagiete.setAttribute('d', `M150 ${150 - a * 1.15}Q${150 - a * .42} ${150 - a * .62} ${150 - a} ${150 - a * 1.06}Q${150 - a * .72} ${150 - a * .5} ${150 - a} 150Z`);
    }
    function podwin(ile, strona_, tempo = 1) {
      const p = podwiniety;
      if (strona_ && strona_ !== p.strona) {
        const s = $(strona_ === 'l' ? '.slot.l' : '.slot.p', scena).getBoundingClientRect(); p.strona = strona_; p.k = 0;
        Object.assign(rog.style, { left: `${strona_ === 'l' ? s.left : s.right - 150}px`, top: `${s.bottom - 150}px`, transform: strona_ === 'l' ? 'scaleX(-1)' : '' });
      }
      p.cel = ile; p.tempo = tempo;
      if (!klatkaRogu) { let t0 = performance.now(); const krok = (t) => { const d = Math.min(40, t - t0); t0 = t; p.k += (p.cel - p.k) * (1 - Math.exp(-d / (95 / p.tempo))); if (Math.abs(p.cel - p.k) < .01) p.k = p.cel; rysujRog(p.k); klatkaRogu = p.k === p.cel ? 0 : requestAnimationFrame(krok); if (!p.k && !p.cel) p.strona = ''; }; klatkaRogu = requestAnimationFrame(krok); }
    }
    function schowajRog() { clearTimeout(zegarRogu); cancelAnimationFrame(klatkaRogu); klatkaRogu = 0; podwiniety = { k: 0, cel: 0, strona: '' }; rysujRog(0); }
    strefa.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || gest || ruch || edycja || okna.length || bezRuchu.matches) return;
      let st = '';
      if (akt > 0) for (const q of ['p', 'l']) {
        if (q === 'l' ? uklad.tryb !== 'stol' || akt < 2 : akt >= widoki.length - 1) continue;
        const s = $(`.slot.${q}`, scena).getBoundingClientRect(), x = q === 'l' ? e.clientX - s.left : s.right - e.clientX, y = s.bottom - e.clientY;
        if (x > -6 && y > -6 && x < 76 && y < 76) st = q;
      }
      if (st) podwin(.72, st); else if (podwiniety.cel) podwin(0);
    });
    strefa.addEventListener('pointerleave', () => { if (podwiniety.cel) podwin(0); });
    strefa.addEventListener('pointerdown', schowajRog);
    // podpowiedź na ekranie dotykowym: raz na urządzeniu, na pierwszej stronie albumu, na której ktoś się zatrzyma
    let zegarRogu;
    function podpowiedzRogiem(w) {
      clearTimeout(zegarRogu);
      try { if (localStorage.getItem('album-rog')) return; } catch { return; }
      if (w.rodzaj !== 'album' || akt >= widoki.length - 1 || bezRuchu.matches || !matchMedia('(hover: none)').matches) return;
      zegarRogu = setTimeout(() => {
        if (ruch || gest || okna.length || edycja) return;
        try { localStorage.setItem('album-rog', '1'); } catch { /* tryb prywatny */ }
        podwin(1, 'p', .5); zegarRogu = setTimeout(() => podwin(0, '', .6), 1500);
      }, 1500);
    }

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
      // z albumu wraca do rozdziału, z którego się przyszło, a drugie dotknięcie do listy rozdziałów
      if (akcja === 'spis') { if (widoki[akt].rodzaj === 'spis' && K.rozdzial() && !ruch) otworzRozdzial(''); else idz(szukajWidoku({ rodzaj: 'spis' })); }
      if (akcja.startsWith('rozdzial-') && !ruch) otworzRozdzial(akcja.slice(9));
      if (akcja === 'szukaj' && !TYLKO) szukaj();
      if (akcja === 'strony') pasekStron();
      if (akcja === 'od-poczatku') idz(widoki.findIndex((w) => w.rodzaj === 'album' && w.album === D.albumy[0]), { fokus: true });
      if (akcja === 'wyslij' && !ruch && mozeZmieniac() && widoki[akt].album) window.ALBUM.wyslij(widoki[akt].album).catch(() => powiedz('Nie udało się wczytać wysyłania. Sprawdź internet.'));
      if (akcja === 'zakladka' && !ruch) { const z = czytajZakladke(); if (z) idz(szukajWidoku({ rodzaj: 'album', album: z.a.id, film: z.f && z.f.id }), { fokus: true }); }
      if (akcja.startsWith('rok-') && !ruch) { // wybór roku w spisie
        K.filtrujRok(akcja.slice(4)); zbuduj(); akt = szukajWidoku({ rodzaj: 'spis' }); K.ustaw(widoki[akt], widoki); poZmianie({ cicho: true });
        const g = $('.lata', scena); if (g) g.focus({ preventScroll: true });
      }
      if (akcja.startsWith('filtr-') && !ruch) { // Wszystko / Filmy / Zdjęcia w spisie
        K.filtruj(akcja.slice(6)); zbuduj(); akt = szukajWidoku({ rodzaj: 'spis' }); K.ustaw(widoki[akt], widoki); poZmianie({ cicho: true });
        const g = $(`[data-akcja="${akcja}"]`, scena) || $('.co-pokazac', scena); if (g) g.focus({ preventScroll: true });
      }
    }
    // ---------- naklejki ożywają po dotknięciu ----------
    let naklikana = null, naklikanaO = 0;
    const PODSKOK = { klatki: [{ transform: 'none' }, { transform: 'translateY(-30%) rotate(-8deg)', offset: .25 }, { transform: 'scale(1.08,.9)', offset: .5 }, { transform: 'translateY(-12%) rotate(6deg)', offset: .72 }, { transform: 'none' }], czas: 850 };
    const RUCHY = {
      kwiatek: { klatki: [{ transform: 'rotate(0deg) scale(1)' }, { transform: 'rotate(190deg) scale(1.15)', offset: .5 }, { transform: 'rotate(360deg) scale(1)' }], czas: 950 },
      mis: PODSKOK, kotek: PODSKOK, myszka: PODSKOK, zabka: PODSKOK, prosiaki: { ...PODSKOK, klatki: [{ transform: 'none' }, { transform: 'translateY(-26%) rotate(-1.5deg)', offset: .25 }, { transform: 'scale(1.01,.92)', offset: .5 }, { transform: 'translateY(-11%) rotate(1deg)', offset: .72 }, { transform: 'none' }] }
    };
    const KOLYSANIE = { klatki: [0, 11, -9, 6, -3, 0].map((k) => ({ transform: `rotate(${k}deg)` })), czas: 1000 };
    function ozyw(z) {
      if (bezRuchu.matches || ruch || z.wRuchu) return;
      let { klatki, czas } = RUCHY[z.dataset.zn] || KOLYSANIE;
      if (z.dataset.zn === 'pociag') { // lokomotywa jest z lewej: wyjeżdża za lewy brzeg strony i wraca z prawej
        const s = z.closest('.strona'), i = z.closest('.naklejka'), w = i.offsetWidth, x = i.offsetLeft;
        klatki = [{ transform: 'none', easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: `translateX(${-x - w - 10}px)`, offset: .48, easing: 'step-end' }, { transform: `translateX(${s.offsetWidth - x + 10}px)`, offset: .5, easing: 'cubic-bezier(.2,.5,.4,1)' }, { transform: 'none' }]; czas = 2200;
      }
      z.wRuchu = true;
      z.animate(klatki, { duration: czas, easing: z.dataset.zn === 'pociag' ? 'linear' : 'ease-in-out' }).finished.catch(() => {}).then(() => { z.wRuchu = false; });
    }
    document.addEventListener('click', (e) => {
      if (tlumKlik) { tlumKlik = false; e.preventDefault(); return; }
      if (edycja) { if (strefa.contains(e.target)) e.preventDefault(); return; }
      const c = e.target.closest('[data-nic], [data-film], [data-idz], [data-akcja], [data-zn]');
      if (c && c.dataset.zn) { // naklejka: rusza się, a strona zostaje; dwa kliknięcia na komputerze z kluczem otwierają ozdabianie jak obok
        const s = c.closest('.strona');
        if (s && s.model && window.Ozdabianie && window.Ozdabianie.mozna() && naklikana === c && Date.now() - naklikanaO < 350) { naklikana = null; return window.Ozdabianie.otworz(s); }
        naklikana = c; naklikanaO = Date.now();
        return ozyw(c);
      }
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
        if (!mozeZmieniac() || f.zrodlo || e.detail === 0) return powieksz(f); // w „Ulubionych” się nie usuwa
        // na urządzeniu z kluczem czekamy chwilę, czy to nie dwa kliknięcia
        if (czeka && czeka.f === f) { clearTimeout(czeka.t); czeka = null; return zapytajUsun(f); }
        if (czeka) clearTimeout(czeka.t);
        czeka = { f, t: setTimeout(() => { czeka = null; powieksz(f); }, 280) };
        return;
      }
      if (c.dataset.idz) return idz(szukajWidoku({ rodzaj: 'album', album: c.dataset.idz }));
      if (c.getAttribute('aria-disabled') !== 'true') wykonaj(c.dataset.akcja);
    });
    document.addEventListener('change', (e) => { if (e.target.matches('.lata')) wykonaj(`rok-${e.target.value}`); if (e.target.matches('.co-pokazac')) wykonaj(`filtr-${e.target.value}`); });
    // ---------- usuwanie zdjęć ----------
    let czeka = null, trzyma = null;
    const mozeZmieniac = () => !!window.ALBUM && window.ALBUM.mozeZmieniac();
    const puscTrzymanie = () => { if (trzyma) clearTimeout(trzyma.t); trzyma = null; };
    strefa.addEventListener('pointerdown', (e) => {
      puscTrzymanie();
      const c = e.target.closest('[data-film]'), f = c && FILMY.get(c.dataset.film);
      if (edycja || !e.isPrimary || e.button || !mozeZmieniac() || ruch) return;
      let co = null;
      if (f && f.foto) { if (!f.zrodlo) co = () => zapytajUsun(f); }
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
      widoczne(a); zbierzUlubione();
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
      const odKiedy = Date.now(), wroc = document.activeElement; // palec puszczony po przytrzymaniu nie może od razu nacisnąć przycisku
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
      otworzOkno(el, () => { tlumKlik = false; if (wroc && wroc.isConnected && okna.length) wroc.focus({ preventScroll: true }); });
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
    /* Miniatura, która wyrasta ze swojego miejsca na kartce do odtwarzacza (i z powrotem). Leci kopia obrazka
       w wielkości odtwarzacza: skala i przycięcie udają miejsce na stronie, więc nic się nie rozciąga. */
    function lecMiniatura(f, skad, dokad, powrot) {
      const a = skad.getBoundingClientRect(), b = dokad.getBoundingClientRect();
      if (bezRuchu.matches || !a.width || !b.width || a.right < 0 || a.left > innerWidth) return null;
      const lot = wezel(`<div class="od-lot" aria-hidden="true"><img src="${adresMini(f)}" alt=""></div>`), lekki = document.body.classList.contains('lekki');
      Object.assign(lot.style, { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` });
      document.body.append(lot);
      const sk = Math.max(a.width / b.width, a.height / b.height), px = Math.max(0, (b.width - a.width / sk) / 2), py = Math.max(0, (b.height - a.height / sk) / 2);
      const male = { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${sk})`, clipPath: `inset(${py}px ${px}px)` }, duze = { transform: 'none', clipPath: 'inset(0px 0px)' };
      const ruchy = powrot ? [{ ...duze, opacity: 1 }, { opacity: 1, offset: .72 }, { ...male, opacity: 0 }] : [male, duze];
      const koniec = lot.animate(ruchy, { duration: lekki ? 260 : powrot ? 380 : 420, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'both' }).finished.catch(() => {});
      return { koniec, znikaj() { lot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).finished.then(() => lot.remove(), () => lot.remove()); }, usun() { lot.remove(); } };
    }
    // album pod spodem staje na stronie z tą rzeczą, bez przewracania
    function stanPrzy(f) {
      const n = widoki.findIndex((w) => w.filmy && w.filmy.includes(f.id));
      if (n > 0 && n !== akt && !ruch) { akt = n; K.ustaw(widoki[n], widoki); poZmianie(); }
      kotwica = { ...kotwica, film: f.id };
    }
    function odtworz(pierwszy) {
      if (okna.length || ruch) return;
      const L = pierwszy.album.filmy; let f = pierwszy, lot = null;
      const el = wezel(`<div class="okno odtwarzacz" role="dialog" aria-modal="true"><div class="od-ekran"></div><div class="od-dol"><p role="status"></p><a target="_blank" rel="noopener">Otwórz w YouTube</a></div>
        <div class="od-inne"><button type="button" class="od-poprzedni" hidden>${IKONY.lewo}<span>Poprzedni film</span></button><button type="button" class="od-nastepny" hidden></button></div>
        <button type="button" class="guzik od-zamknij" aria-label="Wróć do albumu">${IKONY.zamknij}<span>Wróć do albumu</span></button></div>`);
      const ekran = $('.od-ekran', el), dalej = $('.od-nastepny', el), wstecz = $('.od-poprzedni', el), miniatura = () => $(`[data-film="${f.id}"]`, scena);
      // Ramka powstaje dopiero po dotknięciu filmu, dzięki temu album otwiera się szybko. Przy każdym filmie nowa, żeby „wstecz” nie wracało do poprzedniego w środku ramki.
      const ramka = () => {
        const r = document.createElement('iframe');
        r.src = `https://www.youtube.com/embed/${encodeURIComponent(f.yt)}?rel=0&hl=pl&playsinline=1`;
        r.title = `Film ${f.surowy}`; r.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; r.allowFullscreen = true;
        r.referrerPolicy = 'strict-origin-when-cross-origin'; // YouTube odmawia odtwarzania bez adresu strony
        ekran.replaceChildren(r);
        return r;
      };
      const opisz = () => {
        el.setAttribute('aria-label', `Film ${f.surowy}`);
        $('.od-dol p', el).textContent = f.surowy; $('.od-dol a', el).href = `https://youtu.be/${encodeURIComponent(f.yt)}`;
        const n = L[f.nr + 1];
        wstecz.hidden = !f.nr; dalej.hidden = !n;
        if (n) dalej.innerHTML = `<img src="${adresMini(n)}" alt=""><span class="od-opis"><small>Następny film, ${n.nr + 1} z ${L.length}</small><b>${n.tytul}</b></span>${IKONY.prawo}`;
        kotwica = { ...kotwica, film: f.id }; // po zamknięciu album jest na stronie ostatnio oglądanego filmu
      };
      const zmien = (o) => {
        const n = L[f.nr + o]; if (!n) return;
        if (lot) { lot.usun(); lot = null; }
        f = n; opisz(); ramka();
        ekran.animate([{ opacity: 0 }, { opacity: 1 }], { duration: bezRuchu.matches ? 80 : 240 });
        if (document.activeElement === document.body || (document.activeElement && document.activeElement.hidden)) $('.od-zamknij', el).focus({ preventScroll: true });
      };
      dalej.addEventListener('click', () => zmien(1)); wstecz.addEventListener('click', () => zmien(-1));
      $('.od-zamknij', el).addEventListener('click', zamknijOkno);
      el.addEventListener('click', (e) => { if (e.target === el || e.target.className === 'od-dol') zamknijOkno(); });
      opisz();
      film = true;
      otworzOkno(el, async () => {
        const stad = ekran.getBoundingClientRect();
        ekran.replaceChildren(); // od razu ucisza film
        if (lot) lot.usun();
        film = false; przebuduj(); stanPrzy(f);
        const m = miniatura(), o = m && $('.mini', m); if (m) m.focus({ preventScroll: true });
        const powrot = o && lecMiniatura(f, o, { getBoundingClientRect: () => stad }, true);
        if (powrot) powrot.koniec.then(powrot.usun);
        await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: bezRuchu.matches ? 120 : 260, fill: 'forwards' }).finished;
      });
      $('.od-zamknij', el).focus({ preventScroll: true });
      const m = miniatura(), o = m && $('.mini', m), moj = o && lecMiniatura(f, o, ekran);
      lot = moj;
      // ramka YouTube jest ciężka, więc wczytuje się po locie; do tej chwili widać w tym miejscu obrazek z kartki
      if (moj) moj.koniec.then(() => {
        if (lot !== moj || !el.isConnected) return;
        let juz = false; const odslon = () => { if (!juz && lot === moj) { lot = null; moj.znikaj(); } juz = true; };
        ramka().addEventListener('load', odslon); setTimeout(odslon, 2500);
      }); else ramka();
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: bezRuchu.matches ? 120 : 260 });
    }

    // ---------- nagrania głosu (kod w glos.mjs dopiero po dotknięciu) ----------
    const nagranie = (f) => { const g = (zr(f).album.glosy || {})[f.klucz]; return g && g.id && g.k ? g : null; };
    const czasGlosu = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60) || 0).padStart(2, '0')}`;
    let modulGlosu = null;
    const zGlosem = (robota) => (modulGlosu = modulGlosu || import('./glos.mjs?v=65')).then(robota).catch(() => { modulGlosu = null; powiedz('Nie udało się wczytać nagrań. Sprawdź internet.'); });
    const CISZA = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

    // ---------- zdjęcie w powiększeniu (samo zdjęcie, przybliżanie i ruch: zblizenie.js) ----------
    IKONY.blizej = ik('<circle cx="10.5" cy="10.5" r="6.500"/><path d="M15.500 15.500L21 21M10.500 7.500v6M7.500 10.500h6"/>');
    IKONY.dalej = ik('<circle cx="10.5" cy="10.5" r="6.500"/><path d="M15.500 15.500L21 21M7.500 10.500h6"/>');
    IKONY.serce = ik('<path d="M12 20.500C5 15 2.500 11.500 2.800 7.800 3.200 3.300 9 2.200 12 6.600c3-4.400 8.800-3.300 9.200 1.200.3 3.700-2.200 7.200-9.200 12.700z"/>');
    IKONY.pisak = ik('<path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4"/>');
    IKONY.mikrofon = ik('<path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4"/>');
    IKONY.kosz = ik('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>');
    function powieksz(pierwsze) {
      if (okna.length || ruch) return;
      const L = pierwsze.album.fotki, klucz = mozeZmieniac(), ulub = pierwsze.album === U;
      // na telefonie przyciski właściciela są drobne i mają krótkie nazwy, żeby nie zabierały miejsca zdjęciu
      const dwaNapisy = (dlugi, krotki) => `<span class="dl">${dlugi}</span><span class="kr" aria-hidden="true">${krotki}</span>`;
      const el = wezel(`<div class="okno lupa${klucz ? ' z-kluczem' : ''}" role="dialog" aria-modal="true" aria-label="Zdjęcie w powiększeniu" tabindex="-1">
        <div class="lu-tlo"></div>
        <div class="lu-ekran"></div>
        <div class="lu-gora"><button type="button" class="guzik lu-blizej"><span></span></button>${TYLKO ? '' : `<button type="button" class="guzik lu-serce">${IKONY.serce}<span>Ulubione</span></button>`}<button type="button" class="guzik lu-zamknij">${IKONY.zamknij}<span>Wróć do albumu</span></button></div>
        <div class="lu-pole"></div>
        <div class="lu-kroki"><button type="button" class="guzik lu-strzalka" data-krok="-1" aria-label="Poprzednie zdjęcie">${IKONY.lewo}</button><p role="status"></p><button type="button" class="guzik lu-strzalka" data-krok="1" aria-label="Następne zdjęcie">${IKONY.prawo}</button></div>
        ${klucz ? `<form class="lu-forma" hidden><label for="lu-pole">Kto, gdzie, kiedy</label><textarea id="lu-pole" maxlength="200" rows="2" enterkeyhint="done"></textarea>
          <div class="lu-rzad"><label class="lu-na"><input type="checkbox"><span>Pokaż też na stronie albumu</span></label><span class="lu-przyciski"><button type="button" class="guzik lu-anuluj">Anuluj</button><button type="submit" class="guzik lu-zapisz">Zapisz</button></span></div></form>` : ''}
        <div class="lu-glos" hidden></div>
        <div class="lu-dol">${L.length > 1 ? `<button type="button" class="guzik lu-pokaz">${IKONY.graj}<span>Pokaz</span></button>` : ''}${klucz ? `<button type="button" class="guzik lu-pisz">${IKONY.pisak}${dwaNapisy('', 'Podpis')}</button><button type="button" class="guzik lu-nagraj">${IKONY.mikrofon}${dwaNapisy('', 'Głos')}</button>` : ''}<a href="${zr(pierwsze).album.zdjecia || '#'}" target="_blank" rel="noopener noreferrer">${IKONY.zdjecia}${dwaNapisy('Otwórz w Zdjęciach Google', 'Google')}</a>${klucz && !ulub ? `<button type="button" class="lu-usun">${IKONY.kosz}${dwaNapisy('Usuń zdjęcie', 'Usuń')}</button>` : ''}</div></div>`);
      const nazwij = (b, t) => { $('.dl', b).textContent = t; b.setAttribute('aria-label', t); };
      const licznik = $('.lu-kroki p', el), bBlizej = $('.lu-blizej', el), forma = $('.lu-forma', el), pisz = $('.lu-pisz', el);
      kotwica = { ...kotwica, film: pierwsze.id }; // po obrocie i zamknięciu wraca strona z tym zdjęciem
      // rozmiar pod ekran: stary laptop nie musi dekodować pełnego zdjęcia z aparatu
      const bok = Math.min(2048, Math.ceil(Math.max(screen.width, screen.height) * (window.devicePixelRatio || 1) / 320) * 320);
      const naKartce = (f) => [...scena.querySelectorAll(`[data-film="${f.id}"] .mini`)].find((m) => { const r = m.getBoundingClientRect(); return r.width && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; });
      let i = pierwsze.n, pisze = false, trwaPokaz = null, zamkniete = false;
      const Z = window.Zblizenie({
        el, fotki: L, od: i, bok, naKartce, zamknij: () => zamknijOkno(), mozna: () => !pisze && !trwaPokaz,
        zmiana: (n) => {
          i = n; licznik.textContent = `${i + 1} z ${L.length}`;
          $$('[data-krok]', el).forEach((b) => b.setAttribute('aria-disabled', String(!L[i + Number(b.dataset.krok)])));
          opisz();
        },
        zblizono: (tak) => {
          bBlizej.innerHTML = `${tak ? IKONY.dalej : IKONY.blizej}<span>${tak ? 'Całe zdjęcie' : 'Przybliż'}</span>`;
          bBlizej.setAttribute('aria-label', tak ? 'Całe zdjęcie' : 'Przybliż');
          if (tak) { schowajRade(true); if (document.activeElement && document.activeElement.closest('.lu-kroki, .lu-dol, .lu-glos')) bBlizej.focus({ preventScroll: true }); }
        }
      });
      // ---------- nagranie ----------
      const pudlo = $('.lu-glos', el), audio = new Audio(), nagrajB = $('.lu-nagraj', el);
      const ucisz = () => { if (modulGlosu && audio.dataset.id) modulGlosu.then((m) => m.stop(audio), () => {}); else audio.pause(); };
      const opiszGlos = () => {
        const g = nagranie(L[i]);
        ucisz();
        pudlo.hidden = !g;
        pudlo.innerHTML = !g ? '' : `<div class="lu-glos-karta"><button type="button" class="guzik lu-sluchaj">${IKONY.graj}${IKONY.pauza}<span>Posłuchaj ${czasGlosu(g.s)}</span></button><div class="lu-postep" aria-hidden="true"><i></i></div>${mozeZmieniac() ? '<button type="button" class="lu-glos-usun">Usuń nagranie</button>' : ''}</div><p class="lu-glos-stan" role="status"></p>`;
        if (nagrajB) nazwij(nagrajB, g ? 'Nagraj od nowa' : 'Nagraj głos');
      };
      const poGlosie = () => { if (el.isConnected) { opiszGlos(); Z.rozmiar(); } oznaczGlosy(scena); };
      pudlo.addEventListener('click', (e) => {
        const f = L[i], g = nagranie(f);
        if (e.target.closest('.lu-glos-usun')) { ucisz(); zGlosem((m) => m.usun(zr(f), poGlosie)); return; }
        if (!g || !e.target.closest('.lu-sluchaj')) return;
        // iPhone pozwala grać tylko po dotknięciu, więc odtwarzacz budzimy od razu, zanim nagranie się pobierze
        if (!audio.dataset.id) { audio.src = CISZA; const p = audio.play(); if (p) p.catch(() => {}); }
        zGlosem((m) => { if (el.isConnected && L[i] === f) return m.graj(pudlo, audio, g); });
      });
      if (nagrajB) nagrajB.addEventListener('click', () => { const f = L[i]; ucisz(); zGlosem((m) => { if (el.isConnected && L[i] === f) m.nagraj(zr(f), poGlosie); }); });
      const serce = $('.lu-serce', el), linkGoogle = $('.lu-dol a', el);
      const opiszSerce = () => { if (!serce) return; const jest = maSerce(L[i]); serce.setAttribute('aria-pressed', String(jest)); serce.setAttribute('aria-label', jest ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'); };
      if (serce) serce.addEventListener('click', () => {
        zmienSerce(L[i], powiedz); opiszSerce();
        rozmiar = ''; // spis i „Ulubione” przebudują się po zamknięciu powiększenia
        if (!bezRuchu.matches) $('.ik', serce).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
      });
      const opisz = () => { opiszGlos(); opiszSerce(); const wGoogle = L[i].google && zr(L[i]).album.zdjecia; linkGoogle.style.display = wGoogle ? '' : 'none'; if (ulub && wGoogle) linkGoogle.href = wGoogle.replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)); if (pisz) nazwij(pisz, L[i].podpis ? 'Popraw podpis' : 'Dodaj podpis'); };
      const usun = $('.lu-usun', el); if (usun) usun.addEventListener('click', () => zapytajUsun(L[i]));
      // ---------- podpis ----------
      const koniecPisania = () => {
        if (!pisze) return;
        pisze = false; el.classList.remove('pisze'); forma.hidden = true; Z.rozmiar();
        pisz.focus({ preventScroll: true });
      };
      if (forma) {
        const tekst = $('textarea', forma), naStronie = $('input', forma);
        pisz.addEventListener('click', () => {
          pisze = true; el.classList.add('pisze'); forma.hidden = false;
          tekst.value = L[i].podpis; naStronie.checked = L[i].podpisNaStronie;
          Z.rozmiar(); tekst.focus();
        });
        $('.lu-anuluj', forma).addEventListener('click', koniecPisania);
        tekst.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('.lu-zapisz', forma).click(); } });
        forma.addEventListener('submit', (e) => {
          e.preventDefault();
          const f = zr(L[i]), a = f.album, t = tekst.value.replace(/\s+/g, ' ').trim().slice(0, 200), s = t && naStronie.checked ? 1 : 0;
          if (t !== f.podpis || !!s !== f.podpisNaStronie) {
            a.podpisy = { ...a.podpisy };
            if (t) a.podpisy[f.klucz] = s ? { t, s } : { t }; else delete a.podpisy[f.klucz];
            ustawPodpis(f, a.podpisy[f.klucz]); ustawPodpis(L[i], a.podpisy[f.klucz]);
            przelicz(a); // strona pod spodem przebuduje się po zamknięciu powiększenia
            window.ALBUM.zmien({ co: 'podpis', album: a.adres, zdjecie: f.klucz, t, s }, powiedz);
            opisz(); Z.opisz();
          }
          koniecPisania();
        });
      }
      $$('[data-krok]', el).forEach((b) => b.addEventListener('click', () => Z.krok(Number(b.dataset.krok))));
      bBlizej.addEventListener('click', () => Z.przelacz());
      // ten nasłuch stoi przed tym z otworzOkno, więc Escape w trakcie pisania tylko anuluje pisanie
      el.addEventListener('keydown', (e) => {
        if (pisze) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); koniecPisania(); } return; }
        if (!trwaPokaz && Z.klawisz(e)) { e.preventDefault(); return; }
        const o = { ArrowLeft: -1, ArrowRight: 1, PageUp: -1, PageDown: 1 }[e.key];
        if (o) { e.preventDefault(); if (trwaPokaz) trwaPokaz.krok(o); else Z.krok(o); }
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
          const m = await import('./pokaz.js?v=65');
          if (!zamkniete) trwaPokaz = m.pokaz({ el, fotki: L, od: i, adres: (f) => `${f.baza}=w${bok}-h${bok}`, ikony: IKONY, zamknij: () => zamknijOkno(), zmiana: (n) => { i = n; } });
        } catch {
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
          powiedz('Nie udało się wczytać pokazu. Sprawdź internet.');
        }
        laduje = false;
      });
      $('.lu-zamknij', el).addEventListener('click', zamknijOkno);
      // ---------- rada przy pierwszych razach, dopóki ktoś nie przybliży ----------
      const RADA = 'album-rada';
      let rada = null, ileRad = 0; try { ileRad = Number(localStorage.getItem(RADA)) || 0; } catch { ileRad = 9; }
      const schowajRade = (naDobre) => {
        if (naDobre) try { localStorage.setItem(RADA, 9); } catch { /* tryb prywatny */ }
        if (rada) { const r = rada; rada = null; r.classList.remove('jest'); setTimeout(() => r.remove(), 400); }
      };
      if (ileRad < 3) {
        rada = wezel(`<p class="lu-rada">${matchMedia('(hover: none)').matches ? 'Dotknij zdjęcia, żeby je przybliżyć' : 'Kliknij zdjęcie, żeby je przybliżyć'}</p>`);
        $('.lu-pole', el).append(rada);
        setTimeout(() => { if (rada) { rada.classList.add('jest'); try { localStorage.setItem(RADA, ileRad + 1); } catch { /* tryb prywatny */ } } }, 700);
        setTimeout(schowajRade, 5200);
      }
      const naRozmiar = () => { el.classList.toggle('ciasno', el.clientHeight < 430); if (el.isConnected) Z.rozmiar(); };
      addEventListener('resize', naRozmiar);
      // klawiatura iPhone'a zmniejsza okno bez zdarzenia „resize”
      const straznik = window.ResizeObserver && new ResizeObserver(naRozmiar);
      if (straznik) straznik.observe($('.lu-pole', el));
      film = true; // obrót ekranu przebuduje album dopiero po zamknięciu
      otworzOkno(el, async () => {
        removeEventListener('resize', naRozmiar); if (straznik) straznik.disconnect();
        ucisz(); zamkniete = true; const poPokazie = !!trwaPokaz; if (trwaPokaz) trwaPokaz.koniec();
        film = false; przebuduj();
        // po przejściu strzałkami album otwiera się na stronie z tym zdjęciem, które było na ekranie
        const f = L[i] || pierwsze; stanPrzy(f);
        const g = $(`[data-film="${f.id}"]`, scena); if (g) g.focus({ preventScroll: true });
        await Z.odloz(!poPokazie); // po pokazie ekran dopiero wraca do rozmiaru
      });
      bBlizej.innerHTML = `${IKONY.blizej}<span>Przybliż</span>`; bBlizej.setAttribute('aria-label', 'Przybliż');
      naRozmiar(); Z.otworz();
      document.fonts.load('26px Caveat', 'Zażółć').then(() => { if (el.isConnected && !zamkniete && L[i].podpis) Z.opisz(); }, () => {});
      $('.lu-zamknij', el).focus({ preventScroll: true });
    }

    // „Do druku”: tylko na komputerze, przy spisie treści; kod dociągany dopiero po kliknięciu
    const drukuj = wezel('<button type="button" class="do-druku" hidden>Zapisz do druku</button>');
    $('#album').append(drukuj);
    const komputer = matchMedia('(hover: hover) and (pointer: fine)');
    document.addEventListener('album-widok', () => { drukuj.hidden = !(komputer.matches && widoki[akt] && widoki[akt].rodzaj === 'spis'); });
    drukuj.addEventListener('click', async () => {
      try { (await import('./druk.mjs?v=65')).druk(); } catch { powiedz('Nie udało się wczytać drukowania. Sprawdź internet.'); } });

    let zegarRozmiaru;
    addEventListener('resize', () => { clearTimeout(zegarRozmiaru); zegarRozmiaru = setTimeout(przebuduj, 90); });
    addEventListener('orientationchange', () => setTimeout(przebuduj, 450)); // iPhone podaje nowy rozmiar z opóźnieniem
    try { if (history.state && history.state.roz) K.rozdzial(history.state.roz); } catch { /* bez historii */ }
    rozmiar = zmierz(); zbuduj(); K.ustaw(widoki[0], widoki); poZmianie({ cicho: true });
    document.body.focus();

    // po ozdabianiu strony: przelicz i zostań tam, gdzie się było
    const zmienionyAlbum = (obok) => { if (obok) kotwica = { ...kotwica, film: obok }; rozmiar = ''; przebuduj(); };
    window.__album = { start, widok: () => widoki[akt], zmienionyAlbum, powiedz, idz, lekko, edycja: (tak) => { edycja = tak; }, stan: () => ({ akt, ile: widoki.length, widok: widoki[akt].rodzaj, ruch: !!ruch }) };
  }


  window.Silnik = { otworzOkno, zamknijOkno, uruchom, D, FILMY, $, $$, wezel, miedzy, odmien, ileFilmow, ileW, mini, IKONY, bezRuchu };
})();
