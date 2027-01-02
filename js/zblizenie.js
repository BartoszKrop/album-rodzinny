/* Podgląd zdjęcia: odbitka wyjęta z albumu na stół. Wyrasta ze swojego miejsca na stronie i tam wraca, a na stole
   można ją przybliżyć (palce, dotknięcie, kółko, gładzik), przesuwać i przekładać na następną.
   Położenie to zawsze x, y, obrót i skala wokół środka zdjęcia, rysowane jednym przekształceniem.
   Zblizenie({ el, fotki, od, bok, naKartce, zmiana, zblizono, zamknij, mozna }) */
(() => {
  const miedzy = (a, x, b) => Math.max(a, Math.min(b, x));
  const lacz = (a, b, p) => a + (b - a) * p;
  const hamuj = (p) => 1 - Math.pow(1 - p, 3);
  const wyjmij = (p) => 1 - Math.pow(1 - p, 3.5) * (1 + 2.2 * p); // rusza łagodnie, ląduje miękko
  // opór za krawędzią: im dalej, tym ciężej
  const opor = (v, a, b) => (v < a ? a - (a - v) * .3 : v > b ? b + (v - b) * .3 : v);

  window.Zblizenie = ({ el, fotki, od, bok, naKartce, zmiana, zblizono, zamknij, mozna }) => {
    const $ = (s, e = el) => e.querySelector(s), ekran = $('.lu-ekran'), pole = $('.lu-pole');
    const lekko = () => document.body.classList.contains('lekki'), bezRuchu = matchMedia('(prefers-reduced-motion: reduce)');
    const otwarte = performance.now();
    let i = od, k = null, blisko = false, koniec = false, wyjmuje = false, niesie = false;

    // ---------- odbitka ----------
    const zapas = new Map(); // sąsiednie zdjęcia czekają już wczytane
    const adres = (f, b) => `${f.baza}=w${b}-h${b}`;
    const obraz = (klasa, src) => { const o = new Image(); o.className = klasa; o.alt = ''; o.draggable = false; o.referrerPolicy = 'no-referrer'; if (src) o.wczytane = window.Pliki.ustaw(o, src); return o; };
    function nowa(n) {
      const f = fotki[n], e = document.createElement('figure');
      e.className = 'lu-odbitka';
      e.innerHTML = '<span class="lu-papier"></span><span class="lu-foto"></span><p class="lu-blad" hidden>Nie udało się wczytać zdjęcia.</p><figcaption class="lu-podpis" hidden><span class="lu-tekst" tabindex="0"></span><span class="lu-skad"></span></figcaption>';
      const m = naKartce(f), z = m && m.querySelector('img');
      const q = { n, f, el: e, foto: $('.lu-foto', e), papier: $('.lu-papier', e), a: f.w / f.h || 4 / 3, x: 0, y: 0, z: 1, r: 0, o: 1, bieg: 0 };
      // miniatura z kartki jest już wczytana, więc widać ją od razu
      const mala = obraz('lu-mala'); mala.decoding = 'sync'; if (z && z.src) mala.src = z.currentSrc || z.src; else window.Pliki.ustaw(mala, `${f.baza}=w640`);
      q.foto.append(mala);
      const gotowe = zapas.get(n);
      if (gotowe && gotowe.complete && gotowe.naturalWidth) { zapas.delete(n); gotowe.className = 'lu-duza jest'; wstaw(q, gotowe); }
      opisz(q);
      return q;
    }
    function wstaw(q, o) {
      o.alt = `Zdjęcie ${q.n + 1} z ${fotki.length}`; q.duza = o; q.foto.append(o);
      const a = o.naturalWidth / o.naturalHeight; // gdy wymiary z listy się nie zgadzają albo ich brak
      if (a && Math.abs(a / q.a - 1) > .02) { q.a = a; wymierz(q); }
    }
    function opisz(q) {
      const p = $('.lu-podpis', q.el);
      p.hidden = !q.f.podpis;
      $('.lu-tekst', p).textContent = q.f.podpis; $('.lu-tekst', p).scrollTop = 0;
      $('.lu-skad', p).innerHTML = `${q.f.album.nazwa}, ${q.f.album.dataSlownie}`;
    }
    function wczytaj(q) {
      if (q.duza) { if (q.duza.classList.contains('jest')) sasiedzi(); return; }
      const o = obraz('lu-duza');
      wstaw(q, o);
      o.addEventListener('error', () => { window.zapomnijZdjecie(o.src); $('.lu-blad', q.el).hidden = false; });
      o.addEventListener('load', () => {
        (o.decode ? o.decode() : Promise.resolve()).catch(() => {}).then(() => { o.classList.add('jest'); if (q === k) sasiedzi(); });
        const a = o.naturalWidth / o.naturalHeight; if (Math.abs(a / q.a - 1) > .02) { q.a = a; wymierz(q); }
      });
      window.Pliki.ustaw(o, adres(q.f, bok));
    }
    function sasiedzi() {
      for (const n of zapas.keys()) if (Math.abs(n - i) > 1) zapas.delete(n);
      for (const n of [i + 1, i - 1]) if (fotki[n] && !zapas.has(n)) { const o = obraz('lu-duza', adres(fotki[n], bok)); zapas.set(n, o); o.wczytane.then(() => o.decode && o.decode()).catch(() => {}); }
    }

    /* Całe zdjęcie, tak duże, jak się da. Na telefonie pionowo sięga od brzegu do brzegu ekranu. */
    function wymierz(q) {
      const E = ekran.getBoundingClientRect(), P = pole.getBoundingClientRect(), wasko = E.width <= 700 && E.width < E.height;
      const r = wasko ? 5 : Math.min(9, E.height * .016), luz = wasko ? 0 : r + 6;
      const W = Math.max(60, P.width - 2 * luz), H = Math.max(60, P.height - 2 * Math.max(luz, r + 2)), podpis = $('.lu-podpis', q.el);
      const opis = q.f.podpis && getComputedStyle(podpis).display !== 'none'; // przy pisaniu na ciasnym ekranie podpis się chowa
      let w = Math.min(W, H * q.a), szer = w, pod = 0;
      // podpis zabiera miejsce zdjęciu od dołu; dwa przebiegi, bo węższa odbitka to więcej linijek
      if (opis) for (let n = 0; n < 2; n++) { szer = Math.max(w, Math.min(W, 300)); podpis.style.width = `${szer}px`; pod = podpis.offsetHeight; w = Math.min(W, Math.max(40, H - pod) * q.a); }
      if (opis) { szer = Math.max(w, Math.min(W, 300)); podpis.style.width = `${szer}px`; pod = podpis.offsetHeight; }
      w = Math.round(w); const h = Math.round(w / q.a), lewo = Math.round(P.left - E.left + (P.width - w) / 2), gora = Math.round(P.top - E.top + (P.height - h - pod) / 2);
      const bokiem = r + Math.max(0, (szer - w) / 2);
      Object.assign(q, { w, h, cx: lewo + w / 2, cy: gora + h / 2, ramka: { l: -bokiem, g: -r, p: w + bokiem, d: h + r + pod } });
      Object.assign(q.el.style, { left: `${lewo}px`, top: `${gora}px`, width: `${w}px`, height: `${h}px` });
      Object.assign(q.papier.style, { left: `${-bokiem}px`, top: `${-r}px`, width: `${w + 2 * bokiem}px`, height: `${h + 2 * r + pod}px` });
    }
    const rysuj = (q) => {
      q.el.style.transform = `translate3d(${q.x.toFixed(2)}px, ${q.y.toFixed(2)}px, 0) rotate(${q.r.toFixed(3)}deg) scale(${q.z.toFixed(4)})`;
      q.el.style.opacity = q.o >= 1 ? '' : q.o.toFixed(3);
    };

    // ---------- ruch ----------
    const stoj = (q) => { cancelAnimationFrame(q.bieg); q.bieg = 0; };
    // Jedzie do celu { x, y, z, r, o }; każdy ruch da się przerwać palcem i poprowadzić dalej z tego samego miejsca.
    function jedz(q, cel, czas, krzywa, potem, klatka) {
      stoj(q);
      const start = {}; for (const c in cel) start[c] = q[c];
      let t0 = null, minelo = 0;
      const krok = (t) => {
        if (t0 !== null) minelo += Math.min(50, t - t0); t0 = t; // po zacięciu bez przeskoku
        const p = Math.min(1, minelo / czas), e = krzywa(p);
        for (const c in cel) q[c] = lacz(start[c], cel[c], e);
        if (klatka) klatka(p, e);
        rysuj(q);
        if (p < 1) q.bieg = requestAnimationFrame(krok); else { q.bieg = 0; if (potem) potem(); }
      };
      q.bieg = requestAnimationFrame(krok);
    }

    // ---------- przybliżanie ----------
    const najwiecej = () => Math.max(5, naEkran() * 1.5);
    // tyle, żeby zdjęcie wypełniło cały ekran, ale nie mniej niż dwa razy
    const naEkran = () => miedzy(2, Math.max(ekran.clientWidth / k.w, ekran.clientHeight / k.h), 4.5);
    // Jak daleko wolno przesunąć: brzeg zdjęcia nie odkleja się od brzegu ekranu, a węższe od ekranu stoi na środku.
    function granice(z) {
      const os = (W, w, c) => { const a = W - w * z / 2 - c, b = w * z / 2 - c; if (a <= b) return [a, b]; const s = z <= 1 || w >= W ? 0 : miedzy(0, (z - 1) / (W / w - 1), 1) * (W / 2 - c); return [s, s]; };
      return { x: os(ekran.clientWidth, k.w, k.cx), y: os(ekran.clientHeight, k.h, k.cy) };
    }
    // położenie, przy którym punkt (px, py) ekranu pokazuje po zmianie skali to samo miejsce zdjęcia
    const wokol = (px, py, z, b = k) => ({ z, x: px - k.cx - (px - k.cx - b.x) * z / b.z, y: py - k.cy - (py - k.cy - b.y) * z / b.z });
    const wGranicach = (c) => { const g = granice(c.z); return { z: c.z, x: miedzy(g.x[0], c.x, g.x[1]), y: miedzy(g.y[0], c.y, g.y[1]) }; };
    function oglos() {
      const jest = k.z > 1.02;
      if (jest !== blisko) { blisko = jest; el.classList.toggle('blisko', jest); zblizono(jest); }
      clearTimeout(zegarOstrosci); if (jest) zegarOstrosci = setTimeout(ostrzej, 220);
    }
    function ustaw(c) { stoj(k); Object.assign(k, c); rysuj(k); oglos(); }
    function dojedz(c, czas = 320) {
      c = { ...wGranicach(c), r: 0, o: 1 };
      if (c.z <= 1.02) Object.assign(c, { x: 0, y: 0, z: 1 });
      if (bezRuchu.matches) { ustaw(c); return; }
      const jest = c.z > 1.02; if (jest !== blisko) { blisko = jest; el.classList.toggle('blisko', jest); zblizono(jest); }
      jedz(k, c, lekko() ? Math.min(czas, 200) : czas, hamuj, oglos);
    }
    const przelacz = (px = ekran.clientWidth / 2, py = ekran.clientHeight / 2) => dojedz(blisko ? { x: 0, y: 0, z: 1 } : wokol(px, py, naEkran()));

    // Ostrzejsza wersja dopiero, gdy ktoś naprawdę przybliży i zatrzyma obraz. Kładziemy ją na poprzedniej, już rozkodowaną.
    let zegarOstrosci = 0;
    function ostrzej() {
      if (k.f.plik && !k.f.google) return; // wgrane zdjęcie ma jedną dużą wersję i ona już jest
      const q = k, calosc = Math.max(q.f.w, q.f.h), teraz = q.bok || (q.f.plik ? 2048 : bok);
      const trzeba = Math.max(q.w, q.h) * q.z * (window.devicePixelRatio || 1), gora = lekko() ? 2560 : 4096;
      const nowy = [2048, 2560, 3200, 4096].find((b) => b >= trzeba || b >= gora);
      if (trzeba < teraz * 1.1 || nowy <= teraz || (calosc > 100 && calosc <= teraz)) return;
      q.bok = nowy;
      const o = obraz('lu-duza lu-ostra', `${q.f.google || q.f.baza}=w${nowy}-h${nowy}`); // ostrzejszą niż kopia ma tylko Google
      const poloz = () => {
        if (koniec || q !== k) return;
        if (palce.size || q.bieg) { setTimeout(poloz, 120); return; } // nie w trakcie ruchu
        const stara = $('.lu-ostra', q.foto);
        q.foto.append(o); void o.offsetWidth; o.classList.add('jest');
        if (stara) setTimeout(() => stara.remove(), 400);
      };
      (o.decode ? o.decode() : new Promise((ok, zle) => { o.onload = ok; o.onerror = zle; })).then(poloz, () => { if (q.bok === nowy) q.bok = teraz; });
    }

    // ---------- następne zdjęcie ----------
    // Odbitki leżą na stosie: wierzchnia odjeżdża w bok, a spod niej wychodzi następna.
    const MNIEJ = .93;
    function podloz(n) { const q = nowa(n); q.o = 0; q.z = lekko() ? 1 : MNIEJ; ekran.insertBefore(q.el, k.el); wymierz(q); rysuj(q); return q; }
    const zdejmij = (q) => { stoj(q); q.el.remove(); };
    function przeloz(o, pod, v = 0) {
      const stara = k; i += o; wyjmuje = false; if (stara.odloz) stara.odloz(); k = pod || podloz(i);
      for (const e of ekran.querySelectorAll('.lu-odbitka')) if (e !== stara.el && e !== k.el) e.remove();
      stara.el.classList.add('odchodzi'); stara.el.setAttribute('aria-hidden', 'true');
      clearTimeout(zegarOstrosci); blisko = false; el.classList.remove('blisko'); zblizono(false);
      wczytaj(k); zmiana(i);
      if (bezRuchu.matches) {
        zdejmij(stara); Object.assign(k, { x: 0, y: 0, z: 1, r: 0, o: 1 }); rysuj(k);
        k.el.animate([{ opacity: .2 }, { opacity: 1 }], { duration: 160 });
        return;
      }
      const cel = -o * (ekran.clientWidth / 2 + stara.w * stara.z / 2 + 40), droga = Math.abs(cel - stara.x);
      const czas = miedzy(lekko() ? 140 : 200, v ? 2.2 * droga / Math.max(v, .8) : lekko() ? 200 : 360, lekko() ? 220 : 420);
      jedz(stara, { x: cel, r: lekko() ? 0 : -o * 5 }, czas, v ? hamuj : (p) => p * p * (3 - 2 * p), () => zdejmij(stara));
      jedz(k, { x: 0, y: 0, z: 1, r: 0, o: 1 }, czas * .9, hamuj);
      setTimeout(() => zdejmij(stara), 900); // gdyby klatki stanęły, np. w tle
    }
    const krok = (o) => { if (mozna() && !koniec && fotki[i + o]) { pusc(); przeloz(o); } };

    // ---------- palce i mysz ----------
    const palce = new Map();
    let g = null, tlum = false, ramka = 0;
    const pusc = () => { palce.clear(); if (g && g.pod) zdejmij(g.pod); g = null; };
    const gdzie = (e) => { const r = ekran.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp }; };
    const dwa = () => { const [a, b] = [...palce.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
    // rysujemy najwyżej raz na klatkę
    const wKlatce = (fn) => { cancelAnimationFrame(ramka); ramka = requestAnimationFrame(fn); };
    const tlo = (o) => { for (const e of el.querySelectorAll('.lu-tlo, .lu-gora, .lu-kroki, .lu-glos, .lu-dol, .lu-rada')) e.style.opacity = o === 1 ? '' : o; };
    function zacznij(e) {
      const p = palce.size === 1 ? [...palce.values()][0] : dwa();
      g = { x0: p.x, y0: p.y, d0: p.d, baza: { x: k.x, y: k.y, z: k.z }, jak: palce.size === 2 ? 'dwa' : blisko ? 'przesun' : null, slad: [p], dx: 0, dy: 0, dotyk: e.pointerType !== 'mouse' };
    }
    ekran.addEventListener('pointerdown', (e) => {
      if (e.isPrimary) { pusc(); tlum = false; }
      if (!mozna() || koniec || wyjmuje || e.button || palce.size > 1) return;
      const tekst = e.target.closest('.lu-tekst');
      if (tekst && (e.pointerType === 'mouse' || tekst.scrollHeight > tekst.clientHeight + 1)) return; // podpis można przewinąć i zaznaczyć
      palce.set(e.pointerId, gdzie(e));
      if (palce.size === 2) {
        tlum = true;
        if (g && g.pod) zdejmij(g.pod);
        if (g && g.jak === 'zamknij') { tlo(1); schowaj(null); }
        stoj(k); k.r = 0; k.o = 1;
      }
      if (niesie && k.bieg) { stoj(k); tlum = true; } // dotknięcie zatrzymuje rozpędzone zdjęcie
      niesie = false;
      zacznij(e);
    });
    ekran.addEventListener('pointermove', (e) => {
      if (!palce.has(e.pointerId) || !g) return;
      const p = gdzie(e); palce.set(e.pointerId, p);
      if (g.jak === 'dwa') { wKlatce(szczypnij); return; }
      let dx = p.x - g.x0, dy = p.y - g.y0;
      if (!tlum) {
        const d = Math.hypot(dx, dy), prog = g.dotyk ? 9 : 5;
        if (d < prog) return;
        tlum = true; stoj(k); g.baza = { x: k.x, y: k.y, z: k.z };
        g.x0 += dx * prog / d; g.y0 += dy * prog / d; dx = p.x - g.x0; dy = p.y - g.y0; // bez skoku na starcie
        if (!g.jak) g.jak = Math.abs(dx) > Math.abs(dy) ? 'krok' : g.dotyk ? 'zamknij' : 'nic';
        try { ekran.setPointerCapture(e.pointerId); } catch { /* wskaźnik mógł już zniknąć */ }
      }
      g.dx = dx; g.dy = dy; g.slad.push(p); if (g.slad.length > 30) g.slad.splice(0, 15);
      wKlatce(ciagnij);
    });
    function szczypnij() {
      if (!g || g.jak !== 'dwa' || palce.size < 2) return;
      const p = dwa(), max = najwiecej(); let z = g.baza.z * p.d / g.d0;
      if (z < 1) z = 1 - (1 - z) * .4; else if (z > max) z = max + (z - max) * .25;
      const c = { z, x: p.x - k.cx - (g.x0 - k.cx - g.baza.x) * z / g.baza.z, y: p.y - k.cy - (g.y0 - k.cy - g.baza.y) * z / g.baza.z }, q = granice(z);
      ustaw({ z, x: opor(c.x, ...q.x), y: opor(c.y, ...q.y) });
    }
    function ciagnij() {
      if (!g || koniec) return;
      const { dx, dy } = g, W = ekran.clientWidth;
      if (g.jak === 'przesun') { const q = granice(k.z); ustaw({ x: opor(g.baza.x + dx, ...q.x), y: opor(g.baza.y + dy, ...q.y) }); }
      else if (g.jak === 'krok') {
        const o = dx < 0 ? 1 : -1;
        if (g.pod && g.o !== o) { zdejmij(g.pod); g.pod = null; }
        if (!g.pod && fotki[i + o]) { g.pod = podloz(i + o); g.o = o; }
        const x = fotki[i + o] ? dx : dx * .25, p = Math.min(1, Math.abs(dx) / (W * .7));
        Object.assign(k, { x: g.baza.x + x, r: lekko() || bezRuchu.matches ? 0 : 4 * miedzy(-1, x / W, 1) }); rysuj(k);
        if (g.pod) { g.pod.o = Math.min(1, p * 1.5); g.pod.z = lekko() ? 1 : lacz(MNIEJ, 1, p); rysuj(g.pod); }
      } else if (g.jak === 'zamknij') {
        const p = Math.min(1, Math.abs(dy) / (ekran.clientHeight * .55));
        if (!g.odkryte) { g.odkryte = true; schowaj(naKartce(k.f)); }
        Object.assign(k, { x: g.baza.x + dx, y: g.baza.y + dy, z: 1 - p * .3 }); rysuj(k); tlo(1 - p * .75);
      }
    }
    function puszczono(e) {
      if (!palce.has(e.pointerId)) return;
      cancelAnimationFrame(ramka); if (g && tlum) { if (g.jak === 'dwa') szczypnij(); else ciagnij(); } // ostatni ruch mógł czekać na klatkę
      palce.delete(e.pointerId); if (!g) return;
      if (palce.size) { zacznij(e); g.jak = 'przesun'; return; } // po szczypaniu drugi palec dalej przesuwa
      const d = g, s = d.slad.filter((p) => e.timeStamp - p.t < 100), a = s[0], b = s[s.length - 1]; g = null;
      const v = s.length > 1 ? { x: (b.x - a.x) / Math.max(8, e.timeStamp - a.t), y: (b.y - a.y) / Math.max(8, e.timeStamp - a.t) } : { x: 0, y: 0 };
      if (!tlum) return; // zwykłe dotknięcie obsługuje „click”
      const przerwane = e.type === 'pointercancel';
      if (d.jak === 'krok') {
        const dx = d.dx || 0, dalej = d.pod && !przerwane && (v.x * -d.o > .3 || (Math.abs(dx) > ekran.clientWidth * .22 && v.x * -d.o > -.15));
        if (dalej) { przeloz(d.o, d.pod, Math.abs(v.x)); return; }
        jedz(k, { x: 0, y: 0, z: 1, r: 0, o: 1 }, 240, hamuj);
        if (d.pod) jedz(d.pod, { o: 0, z: lekko() ? 1 : MNIEJ }, 200, hamuj, () => zdejmij(d.pod));
      } else if (d.jak === 'zamknij') {
        const dy = d.dy || 0;
        if (!przerwane && (Math.abs(dy) > Math.max(64, ekran.clientHeight * .12) || (Math.abs(v.y) > .4 && v.y * dy > 0 && Math.abs(dy) > 24))) { zamknij(); return; }
        const od2 = Number($('.lu-tlo').style.opacity || 1);
        jedz(k, { x: 0, y: 0, z: 1 }, 240, hamuj, () => { tlo(1); schowaj(null); }, (p, e2) => tlo(Math.min(.999, lacz(od2, 1, e2))));
      } else if (d.jak === 'przesun' || d.jak === 'dwa') {
        // rozpęd palca niesie zdjęcie jeszcze kawałek
        const max = najwiecej(), c = k.z > max ? wokol(d.x0, d.y0, max) : { x: k.x, y: k.y, z: k.z }, rozped = Math.hypot(v.x, v.y) > .1 && k.z <= max;
        niesie = rozped;
        dojedz(rozped ? { ...c, x: c.x + v.x * 190, y: c.y + v.y * 190 } : c, rozped ? 570 : 240);
      }
    }
    ekran.addEventListener('pointerup', puszczono);
    ekran.addEventListener('pointercancel', puszczono);
    // Dotknięcie i kliknięcie przybliżają w tym miejscu, następne oddala; drugie z pary „dwa razy” nic już nie zmienia.
    let ostatni = 0;
    ekran.addEventListener('click', (e) => {
      const teraz = performance.now();
      if (tlum || !mozna() || koniec || teraz - otwarte < 400 || teraz - ostatni < 380) return;
      if (e.target.closest('.lu-podpis')) return;
      if (e.target.closest('.lu-odbitka')) { ostatni = teraz; const p = gdzie(e); przelacz(p.x, p.y); } else if (blisko) { ostatni = teraz; przelacz(); } else zamknij();
    });
    if (!window.PointerEvent) { // bardzo stare tablety: samo przekładanie
      let x0 = null;
      ekran.addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
      ekran.addEventListener('touchend', (e) => { const dx = x0 === null ? 0 : e.changedTouches[0].clientX - x0; if (!blisko && Math.abs(dx) > 40) { tlum = true; setTimeout(() => { tlum = false; }, 400); krok(dx < 0 ? 1 : -1); } x0 = null; });
    }

    // ---------- kółko i gładzik ----------
    /* Kółko myszy i szczypanie na gładziku (Ctrl) przybliżają. Dwa palce na gładziku przesuwają przybliżone zdjęcie,
       a całe przybliżają. O tym, co to za gest, decyduje jego początek, bo rozpęd przysyła zdarzenia jeszcze długo. */
    let gestKolka = null, celZ = 1;
    el.addEventListener('wheel', (e) => {
      if (!mozna() || koniec || e.target.closest('.lu-tekst, textarea')) return;
      e.preventDefault();
      const teraz = performance.now(), p = gdzie(e), skok = e.deltaMode ? 30 : 1, dy = e.deltaY * skok;
      const mysz = !e.ctrlKey && (e.deltaMode > 0 || (!e.deltaX && Math.abs(e.wheelDeltaY || 0) >= 120 && e.wheelDeltaY % 120 === 0));
      if (!gestKolka || teraz - gestKolka.t > 260) { gestKolka = { przesuwa: blisko && !mysz && !e.ctrlKey }; if (!k.bieg) celZ = k.z; }
      gestKolka.t = teraz;
      if (mysz) { // ząbek kółka to skok, więc dojeżdżamy płynnie
        celZ = miedzy(1, (k.bieg ? celZ : k.z) * Math.exp(-Math.sign(dy) * Math.min(3, Math.max(1, Math.abs(e.wheelDeltaY || 120) / 120)) * .24), najwiecej());
        dojedz(wokol(p.x, p.y, celZ), 200);
      } else if (e.ctrlKey || !gestKolka.przesuwa) {
        const z = miedzy(1, k.z * Math.exp(-miedzy(-60, dy, 60) / (e.ctrlKey ? 100 : 260)), najwiecej());
        ustaw(z <= 1 ? { x: 0, y: 0, z: 1 } : wGranicach(wokol(p.x, p.y, z)));
      } else if (blisko) ustaw(wGranicach({ z: k.z, x: k.x - e.deltaX * skok, y: k.y - dy }));
    }, { passive: false });
    // Safari ma własne gesty szczypania, które powiększałyby całą stronę. Na Macu niosą skalę, na iPhonie są palce.
    let odZ = 1;
    for (const z of ['gesturestart', 'gesturechange', 'gestureend']) el.addEventListener(z, (e) => {
      e.preventDefault();
      if (palce.size || !mozna() || koniec || !e.clientX) return;
      if (z === 'gesturestart') odZ = k.z;
      if (z === 'gesturechange') { const p = gdzie(e), n = miedzy(1, odZ * e.scale, najwiecej()); ustaw(n <= 1.01 ? { x: 0, y: 0, z: 1 } : wGranicach(wokol(p.x, p.y, n))); }
    }, { passive: false });
    el.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });

    // ---------- wyjmowanie ze strony i odkładanie ----------
    let schowane = null;
    // na stronie zostaje puste miejsce po wyjętym zdjęciu
    function schowaj(m) {
      const o = m && m.closest('.odbitka');
      if (schowane && schowane !== o) schowane.style.transition = schowane.style.opacity = '';
      schowane = o; if (o) { o.style.transition = 'opacity .12s linear'; o.style.opacity = '0'; }
    }
    /* Skąd zdjęcie rusza: ten sam kąt, skala i kadr co na stronie, liczone w układzie odbitki leżącej na stole. */
    function zeStrony(m, q) {
      const E = ekran.getBoundingClientRect(), r = m.getBoundingClientRect(), o = m.closest('.odbitka'), so = getComputedStyle(o), img = m.querySelector('img');
      const mac = new DOMMatrix(so.transform === 'none' ? '' : so.transform), kat = Math.atan2(mac.b, mac.a), W = m.offsetWidth, H = m.offsetHeight, c = Math.abs(Math.cos(kat)), s = Math.abs(Math.sin(kat));
      const skala = r.width / (W * c + H * s); // razem z przybliżeniem strony
      const si = img && getComputedStyle(img), [px, py] = (si ? si.objectPosition : '50% 36%').split(' ').map((v) => parseFloat(v) / 100 || 0), kz = si && si.transform !== 'none' ? new DOMMatrix(si.transform).a : 1;
      const wyp = Math.max(W / q.w, H / q.h), nx = (x) => ((x - px * W) / kz + px * W - (W - q.w * wyp) * px) / wyp, ny = (y) => ((y - py * H) / kz + py * H - (H - q.h * wyp) * py) / wyp;
      const kadr = { l: nx(0), g: ny(0), p: nx(W), d: ny(H) }, z = wyp * kz * skala, ile = wyp * kz;
      const dx = ((kadr.l + kadr.p) / 2 - q.w / 2) * z, dy = ((kadr.g + kadr.d) / 2 - q.h / 2) * z;
      const wynik = { z, r: kat * 180 / Math.PI, kadr, x: r.left + r.width / 2 - E.left - q.cx - (dx * Math.cos(kat) - dy * Math.sin(kat)), y: r.top + r.height / 2 - E.top - q.cy - (dx * Math.sin(kat) + dy * Math.cos(kat)) };
      const brzeg = (n) => parseFloat(so[`padding${n}`]) / ile || 0;
      wynik.ramka = { l: kadr.l - brzeg('Left'), g: kadr.g - brzeg('Top'), p: kadr.p + brzeg('Right'), d: kadr.d + brzeg('Bottom') };
      // wycięte nożyczkami: kształt rozsuwa się od środka, aż odsłoni całe zdjęcie
      const sciezka = o.matches('.wycieta') && o.querySelector('svg path');
      if (sciezka && sciezka.getPointAtLength) {
        const dl = sciezka.getTotalLength(), sx = (kadr.l + kadr.p) / 2, sy = (kadr.g + kadr.d) / 2, dal = 1.3 * Math.hypot(q.w, q.h);
        wynik.ksztalt = Array.from({ length: 64 }, (_, j) => { const p = sciezka.getPointAtLength(dl * j / 64), a = [nx(p.x), ny(p.y)], t = Math.hypot(a[0] - sx, a[1] - sy) || 1; return { a, b: [sx + (a[0] - sx) / t * dal, sy + (a[1] - sy) / t * dal] }; });
      }
      return wynik;
    }
    // t: 0 kadr i ramka jak na stronie, 1 cała odbitka
    function kadruj(q, s, t) {
      // przycinamy same obrazki: przycięty rodzic z osobnymi warstwami w środku WebKit obrysowywał przerywaną kreską
      const tnij = (v) => { for (const o of q.foto.children) { o.style.clipPath = v; o.style.webkitClipPath = v; } };
      if (t >= 1) { tnij(''); q.papier.style.transform = q.papier.style.opacity = ''; return; }
      const l = (a, b) => lacz(a, b, t), R = q.ramka, a = s.ramka;
      const g1 = { l: l(a.l, R.l), g: l(a.g, R.g), p: l(a.p, R.p), d: l(a.d, R.d) };
      q.papier.style.transform = `translate(${g1.l - R.l}px, ${g1.g - R.g}px) scale(${(g1.p - g1.l) / (R.p - R.l)}, ${(g1.d - g1.g) / (R.d - R.g)})`;
      if (s.ksztalt) {
        q.papier.style.opacity = miedzy(0, t * 2.5 - 1.2, 1);
        tnij(`polygon(${s.ksztalt.map((p) => `${l(p.a[0], p.b[0]).toFixed(1)}px ${l(p.a[1], p.b[1]).toFixed(1)}px`).join(',')})`);
      } else tnij(`inset(${Math.max(0, l(s.kadr.g, 0))}px ${Math.max(0, l(q.w - s.kadr.p, 0))}px ${Math.max(0, l(q.h - s.kadr.d, 0))}px ${Math.max(0, l(s.kadr.l, 0))}px)`);
    }
    const reszta = '.lu-tlo, .lu-gora, .lu-kroki, .lu-glos, .lu-dol'; // rada pojawia się sama, później
    const przenikaj = (ile, odO, doO) => { for (const e of el.querySelectorAll(doO ? reszta : `${reszta}, .lu-rada`)) e.animate([{ opacity: odO === undefined ? getComputedStyle(e).opacity : odO }, { opacity: doO }], { duration: ile, easing: 'ease-out', fill: doO ? 'none' : 'forwards' }); };

    let stare = '';
    const wymiary = () => { const p = pole.getBoundingClientRect(); return [p.left, p.top, p.width, p.height, ekran.clientWidth, ekran.clientHeight].map(Math.round).join(); };
    function otworz() {
      k = nowa(i); ekran.append(k.el); zmiana(i); wymierz(k); rysuj(k); stare = wymiary();
      const m = naKartce(k.f);
      setTimeout(() => { if (k.n === od && !koniec) wczytaj(k); }, bezRuchu.matches ? 0 : 430); // duże zdjęcie po animacji
      if (bezRuchu.matches || !m) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); return; }
      const s = zeStrony(m, k), podpis = $('.lu-podpis', k.el), q = k, cel = { x: 0, y: 0, z: 1, r: 0, o: 1 };
      if (lekko()) { // bez kadrowania: cała odbitka rośnie z tego samego miejsca
        przenikaj(160, 0, 1); wyjmuje = true;
        Object.assign(q, { x: s.x, y: s.y, z: s.z, r: s.r, o: 0 }); rysuj(q);
        jedz(q, cel, 200, hamuj, () => { wyjmuje = false; });
        return;
      }
      przenikaj(300, 0, 1); wyjmuje = true;
      podpis.style.opacity = 0;
      Object.assign(q, { x: s.x, y: s.y, z: s.z, r: s.r }); kadruj(q, s, 0); rysuj(q); schowaj(m);
      const gotowe = () => { wyjmuje = false; q.odloz = null; kadruj(q, s, 1); podpis.style.opacity = ''; };
      q.odloz = gotowe; // przerwane wyjmowanie: od razu cała odbitka
      jedz(q, cel, 420, wyjmij, gotowe, (p, e) => { kadruj(q, s, e); podpis.style.opacity = miedzy(0, e * 4 - 3, 1); });
    }
    // oddaje obietnicę spełnioną, gdy zdjęcie leży z powrotem na stronie; całość musi się zmieścić w 0,4 s
    function odloz(ladnie) {
      koniec = true; clearTimeout(zegarOstrosci); cancelAnimationFrame(ramka); pusc();
      const m = ladnie && naKartce(k.f), q = k;
      setTimeout(() => schowaj(null), 390);
      for (const e of ekran.querySelectorAll('.lu-odbitka')) if (e !== q.el) e.remove();
      stoj(q); if (q.odloz) q.odloz(); if (!m) schowaj(null);
      if (bezRuchu.matches || !ladnie) return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: bezRuchu.matches ? 100 : 140, fill: 'forwards' }).finished;
      const czas = lekko() ? 180 : 300, ob = $('.lu-podpis', q.el);
      przenikaj(czas * .9, undefined, 0);
      return new Promise((ok) => {
        if (!m) { jedz(q, { y: q.y + 26, z: q.z * .9, o: 0 }, 180, hamuj, ok); return; } // tego zdjęcia nie ma na otwartej stronie
        const s = zeStrony(m, q), cel = { x: s.x, y: s.y, z: s.z, r: s.r };
        if (lekko()) { jedz(q, { ...cel, o: 0 }, czas, (p) => p * (2 - p), ok); return; }
        schowaj(m); ob.style.opacity = 0;
        jedz(q, cel, czas, (p) => p * p * (3 - 2 * p), () => {
          // taśma, rożki i podpis na stronie wracają pod spodem, a dopiero potem znika wierzch
          schowaj(null); q.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 70, fill: 'forwards' }).finished.then(ok, ok);
        }, (p, e) => kadruj(q, s, Math.min(.999, 1 - e)));
      });
    }

    return {
      otworz, odloz, krok, przelacz,
      zeruj() { if (blisko) dojedz({ x: 0, y: 0, z: 1 }, 200); },
      numer: () => i,
      opisz() { opisz(k); wymierz(k); },
      // po obrocie ekranu, klawiaturze i zmianie przycisków: całe zdjęcie na nowo
      rozmiar() {
        const teraz = wymiary(); if (koniec || !k || teraz === stare) return;
        stare = teraz;
        if (blisko) ustaw({ x: 0, y: 0, z: 1 });
        pusc(); wymierz(k); if (!k.bieg) { Object.assign(k, { x: 0, y: 0, z: 1, r: 0, o: 1 }); rysuj(k); tlo(1); }
      },
      klawisz(e) {
        if (e.ctrlKey || e.altKey || e.metaKey) return false;
        if (e.key === '+' || e.key === '=') dojedz(wokol(ekran.clientWidth / 2, ekran.clientHeight / 2, Math.min(najwiecej(), k.z * 1.4)), 220);
        else if (e.key === '-') dojedz(wokol(ekran.clientWidth / 2, ekran.clientHeight / 2, k.z / 1.4), 220);
        else if (e.key === '0') dojedz({ x: 0, y: 0, z: 1 });
        else if (blisko && /^Arrow/.test(e.key)) { const o = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; dojedz({ z: k.z, x: k.x + o[0] * ekran.clientWidth * .25, y: k.y + o[1] * ekran.clientHeight * .25 }, 220); }
        else return false;
        return true;
      }
    };
  };
})();
