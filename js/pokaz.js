/* Pokaz zdjęć w powiększeniu: zdjęcia zmieniają się same. Doczytywany przy pierwszym użyciu.
   pokaz({ el, fotki, od, adres, ikony, zamknij, zmiana }) -> { krok(o), koniec() } */
const PAMIEC = 'album-pokaz', CZASY = [3, 5, 10];

export function pokaz({ el, fotki, od, adres, ikony, zamknij, zmiana }) {
  let sek = 5; try { sek = Number(localStorage.getItem(PAMIEC)) || 5; } catch { /* tryb prywatny */ }
  if (!CZASY.includes(sek)) sek = 5;
  const k = document.createElement('div');
  k.className = 'pk';
  const warstwa = '<div class="pk-warstwa" aria-hidden="true"><figure class="pk-odbitka"><img alt="" referrerpolicy="no-referrer" draggable="false"><figcaption></figcaption></figure></div>';
  k.innerHTML = `<div class="pk-scena">${warstwa}${warstwa}</div>
    <p class="pk-stan" role="status">Wczytuję zdjęcie…</p>
    <div class="pk-gora pk-chowane"><button type="button" class="guzik pk-wroc">${ikony.zamknij}<span>Wróć do albumu</span></button></div>
    <div class="pk-dol pk-chowane"><div class="pk-pasek" role="group" aria-label="Pokaz zdjęć"><button type="button" class="pk-graj"></button>
      <span class="pk-czasy">${CZASY.map((s) => `<button type="button" data-s="${s}" aria-pressed="${s === sek}" aria-label="Zmieniaj co ${s} sekund">co ${s} s</button>`).join('')}</span><span class="pk-nr"></span></div></div>`;
  el.classList.add('pokazuje');
  el.append(k);
  const q = (s) => k.querySelector(s), warstwy = [...k.querySelectorAll('.pk-warstwa')], graj = q('.pk-graj'), stan = q('.pk-stan');

  let i = od, gora = 0, gra = true, zyje = true, tura = 0, zegar = 0, chowanie = 0, klawiatura = false, blokada = null, nastepne = null;

  // obraz jest gotowy dopiero po zdekodowaniu, więc przenikanie nigdy nie pokazuje pustej ramki
  const wczytaj = (n) => {
    const o = new Image(); o.referrerPolicy = 'no-referrer';
    return new Promise((ok, zle) => { o.onload = () => (o.decode ? o.decode() : Promise.resolve()).then(() => ok(o), () => ok(o)); o.onerror = zle; window.Pliki.ustaw(o, adres(fotki[n])); });
  };
  const naZapas = (n) => {
    if (!fotki[n]) return Promise.reject(new Error('koniec'));
    if (!nastepne || nastepne.n !== n) { nastepne = { n, p: wczytaj(n) }; nastepne.p.catch(() => {}); }
    return nastepne.p;
  };
  function wymierz(w) {
    const img = w.querySelector('img'), opis = w.querySelector('figcaption'), a = img.naturalWidth / img.naturalHeight || 4 / 3;
    // przyciski nie mogą zasłaniać podpisu, więc podpisane zdjęcie staje nad nimi
    w.style.bottom = opis.hidden ? '' : `${q('.pk-pasek').offsetHeight + 16}px`;
    const W = Math.max(60, k.clientWidth - 40), H = Math.max(60, w.clientHeight - 40);
    opis.style.width = `${Math.min(W, Math.max(300, H * a))}px`;
    const pod = opis.hidden ? 0 : opis.offsetHeight, x = Math.round(Math.min(W, (H - pod) * a));
    img.style.width = `${x}px`; img.style.height = `${Math.round(x / a)}px`;
    if (!opis.hidden) opis.style.width = `${Math.max(x, Math.min(W, 300))}px`;
  }
  function wstaw(n, o) {
    const w = warstwy[1 - gora], img = w.querySelector('img'), opis = w.querySelector('figcaption');
    img.src = o.src; opis.textContent = fotki[n].podpis; opis.hidden = !fotki[n].podpis;
    i = n; gora = 1 - gora; zmiana(n);
    wymierz(w);
    w.classList.add('jest'); warstwy[1 - gora].classList.remove('jest');
    for (const [nr, x] of warstwy.entries()) x.setAttribute('aria-hidden', String(nr !== gora));
    img.alt = `Zdjęcie ${n + 1} z ${fotki.length}${fotki[n].podpis ? `: ${fotki[n].podpis}` : ''}`;
    q('.pk-nr').textContent = `${n + 1} z ${fotki.length}`;
    stan.textContent = '';
  }
  // Pokazuje zdjęcie n, a gdy się nie wczytuje, następne w tym samym kierunku.
  async function idz(n, kierunek = 1) {
    clearTimeout(zegar);
    const moja = ++tura;
    for (let proby = 0; fotki[n] && proby < 3; n += kierunek, proby++) {
      let o; try { o = await naZapas(n); } catch { nastepne = null; if (moja !== tura || !zyje) return; continue; }
      if (moja !== tura || !zyje) return;
      wstaw(n, o);
      naZapas(n + 1).catch(() => {});
      return licz();
    }
    if (moja !== tura || !zyje || !fotki[n - kierunek]) return;
    stan.textContent = 'Nie udało się wczytać zdjęcia. Sprawdź internet.';
    stoj();
  }
  // czas liczy się od chwili, gdy zdjęcie już widać
  function licz() {
    clearTimeout(zegar);
    if (!gra || document.hidden) return;
    if (!fotki[i + 1]) return stoj();
    zegar = setTimeout(() => idz(i + 1), sek * 1000);
  }
  async function pilnujEkranu() {
    if (!gra || !zyje || document.hidden || blokada || !navigator.wakeLock) return;
    try {
      const b = await navigator.wakeLock.request('screen');
      if (!gra || !zyje || blokada) return void b.release();
      blokada = b; b.addEventListener('release', () => { if (blokada === b) blokada = null; });
    } catch { /* np. oszczędzanie baterii */ }
  }
  const puscEkran = () => { const b = blokada; blokada = null; if (b) b.release().catch(() => {}); };
  function opiszGraj() {
    const koniec = !gra && !fotki[i + 1];
    graj.innerHTML = `${gra ? ikony.pauza : ikony.graj}<span>${gra ? 'Zatrzymaj' : koniec ? 'Od początku' : 'Wznów'}</span>`;
  }
  function stoj() { gra = false; clearTimeout(zegar); puscEkran(); opiszGraj(); obudz(); }
  function ruszaj() {
    gra = true; opiszGraj(); pilnujEkranu(); obudz();
    if (!fotki[i + 1]) idz(0); else licz();
  }
  const przelacz = () => (gra ? stoj() : ruszaj());

  // przyciski chowają się po chwili bezruchu; zatrzymany pokaz i praca klawiaturą zostawiają je na ekranie
  function obudz() {
    k.classList.remove('cicho'); clearTimeout(chowanie);
    chowanie = setTimeout(() => { if (gra && !(klawiatura && k.contains(document.activeElement))) k.classList.add('cicho'); }, 3000);
  }
  const krok = (o) => { if (fotki[i + o]) idz(i + o, o); obudz(); };

  graj.addEventListener('click', przelacz);
  q('.pk-wroc').addEventListener('click', zamknij);
  k.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => {
    sek = Number(b.dataset.s);
    try { localStorage.setItem(PAMIEC, sek); } catch { /* tryb prywatny */ }
    k.querySelectorAll('[data-s]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    licz(); obudz();
  }));
  k.addEventListener('pointermove', obudz);
  k.addEventListener('pointerdown', () => { klawiatura = false; });
  k.addEventListener('click', obudz);
  let x0 = null;
  k.addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  k.addEventListener('touchend', (e) => { const dx = x0 === null ? 0 : e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) krok(dx < 0 ? 1 : -1); x0 = null; });
  const klawisz = (e) => {
    klawiatura = true;
    if (e.key === ' ') { e.preventDefault(); if (e.type === 'keydown' && !e.repeat) przelacz(); } // spacja zawsze zatrzymuje, także na przycisku
    if (e.type === 'keydown') obudz();
  };
  el.addEventListener('keydown', klawisz); el.addEventListener('keyup', klawisz);
  const widocznosc = () => { if (document.hidden) clearTimeout(zegar); else if (gra) { pilnujEkranu(); licz(); } };
  document.addEventListener('visibilitychange', widocznosc);
  const rozmiar = () => warstwy.forEach((w) => { if (w.querySelector('img').src) wymierz(w); });
  const straznik = window.ResizeObserver && new ResizeObserver(rozmiar);
  if (straznik) straznik.observe(k); else addEventListener('resize', rozmiar);

  opiszGraj(); pilnujEkranu(); obudz();
  graj.focus({ preventScroll: true });
  idz(od);

  return {
    krok,
    koniec() {
      zyje = false; gra = false; tura++; clearTimeout(zegar); clearTimeout(chowanie); puscEkran();
      document.removeEventListener('visibilitychange', widocznosc);
      if (straznik) straznik.disconnect(); else removeEventListener('resize', rozmiar);
      el.removeEventListener('keydown', klawisz); el.removeEventListener('keyup', klawisz);
      const pelny = document.fullscreenElement || document.webkitFullscreenElement;
      if (pelny === el) try { const p = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (p) p.catch(() => {}); } catch { /* już wyszliśmy */ }
    }
  };
}
