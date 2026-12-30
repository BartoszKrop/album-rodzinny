/* Pyta o hasło, odszyfrowuje dane.json w przeglądarce i dopiero wtedy uruchamia album. */
{
  const $ = (id) => document.getElementById(id);
  const formularz = $('wejscie'), pole = $('haslo'), komunikat = $('komunikat'), guzik = formularz.querySelector('button');
  const PAMIEC = 'album-klucz', BEZ_HASLA = ' '; // lista zaszyfrowana jedną spacją otwiera się bez pytania
  const bajty = (t) => Uint8Array.from(atob(t), (z) => z.charCodeAt(0));
  const tekst = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
  const pamiec = {
    czytaj() { try { return JSON.parse(localStorage.getItem(PAMIEC)); } catch { return null; } },
    pisz(v) { try { if (v) localStorage.setItem(PAMIEC, JSON.stringify(v)); else localStorage.removeItem(PAMIEC); } catch { /* tryb prywatny */ } }
  };
  const paczka = fetch('dane.json', { cache: 'no-cache' }).then((o) => { if (!o.ok) throw new Error('brak danych'); return o.json(); });
  paczka.catch(() => {});

  async function wyprowadz(haslo, p) {
    const m = await crypto.subtle.importKey('raw', new TextEncoder().encode(haslo.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bajty(p.sol), iterations: p.iteracje }, m, 256);
  }
  async function odszyfruj(surowy, p) {
    const k = await crypto.subtle.importKey('raw', surowy, 'AES-GCM', false, ['decrypt']);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bajty(p.iv) }, k, bajty(p.dane))));
  }
  const skrypt = (src) => new Promise((ok, zle) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = zle; document.body.append(s); });

  // ---------- ukryte odświeżanie: trzy szybkie dotknięcia napisu „Album rodzinny” ----------
  const NOWSZE = 'album-nowsze', RAZ = 'album-klucz-raz';
  let otwarty = null, poHasle = false, dotkniec = 0, zegar;
  const kluczAes = (surowy) => crypto.subtle.importKey('raw', surowy, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function zapiszNowsze(dane) { // na tym urządzeniu, też zaszyfrowane
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const tresc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await kluczAes(otwarty.surowy), new TextEncoder().encode(JSON.stringify(dane)));
    localStorage.setItem(NOWSZE, JSON.stringify({ do: otwarty.p.iv, iv: tekst(iv), dane: tekst(tresc) }));
    sessionStorage.setItem(RAZ, JSON.stringify({ sol: otwarty.p.sol, klucz: tekst(otwarty.surowy) }));
  }
  async function nowsze(surowy, p, dane) { // zapis z telefonu ustępuje, gdy na stronie pojawi się nowy dane.json
    try { const n = JSON.parse(localStorage.getItem(NOWSZE)); if (n && n.do === p.iv) return await odszyfruj(surowy, n); if (n) localStorage.removeItem(NOWSZE); } catch { /* zostają dane ze strony */ }
    return dane;
  }
  async function odswiez() { (await import('./odswiez.mjs?v=14')).odswiez(otwarty.dane, zapiszNowsze); }
  document.addEventListener('click', (e) => {
    const napis = e.target.closest('.etykieta');
    if (!napis || (!otwarty && !napis.closest('#brama'))) return;
    e.stopPropagation(); clearTimeout(zegar);
    if (++dotkniec >= 3) {
      dotkniec = 0;
      if (otwarty) odswiez(); else { poHasle = true; komunikat.textContent = 'Po wpisaniu hasła sprawdzę, czy są nowe filmy.'; }
      return;
    }
    zegar = setTimeout(() => { const raz = dotkniec === 1; dotkniec = 0; if (raz && otwarty) window.__album.idz(1); }, 450); // jedno dotknięcie okładki otwiera album jak zwykle
  }, true);

  async function otworz(dane0, surowy, p) {
    const dane = await nowsze(surowy, p, dane0);
    otwarty = { surowy, p, dane: structuredClone(dane) };
    window.DANE = dane;
    await Promise.all(['Oooh Baby', 'Mynerve'].map((k) => document.fonts.load(`20px "${k}"`, 'Zażółć 1'))).catch(() => {}); // układ stron mierzy pismo
    $('album').hidden = false;
    await skrypt('js/silnik.js?v=14');
    await skrypt('js/album.js?v=14');
    await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
    const b = $('brama'), scena = $('scena'), karta = formularz.getBoundingClientRect();
    const bezRuchu = matchMedia('(prefers-reduced-motion: reduce)').matches;
    b.inert = true; b.style.background = 'none';
    document.body.classList.add('samo'); // album otwiera się sam, więc przycisk „Otwórz album” nie musi się pokazywać
    const otwieraj = () => { if (window.__album.stan().akt === 0) window.__album.idz(1, { fokus: true }); };
    if (bezRuchu || !karta.width) await b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).finished;
    else {
      // Karta z hasłem rośnie i staje się okładką: obie poruszają się razem, z tego samego miejsca.
      const o = scena.querySelector('.okladka').getBoundingClientRect();
      const dx = o.left + o.width / 2 - karta.left - karta.width / 2, dy = o.top + o.height / 2 - karta.top - karta.height / 2, s = o.width / karta.width;
      const ruch = { duration: 620, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'both' };
      scena.style.transformOrigin = `${o.left + o.width / 2}px ${o.top + o.height / 2}px`;
      const wejscie = scena.animate([{ transform: `translate(${-dx}px,${-dy}px) scale(${1 / s})` }, { transform: 'none' }], ruch);
      formularz.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${s})` }], ruch);
      formularz.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-in-out', fill: 'both' });
      if (!poHasle) setTimeout(otwieraj, 330); // okładka zaczyna się otwierać, zanim zbliżenie się skończy, więc ruch nie staje
      await wejscie.finished; wejscie.cancel(); scena.style.transformOrigin = '';
    }
    b.remove();
    if (poHasle) odswiez(); else otwieraj();
    setTimeout(() => document.body.classList.remove('samo'), 1500);
  }

  formularz.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (guzik.disabled) return;
    pole.blur(); // chowa klawiaturę telefonu, zanim ruszy animacja
    guzik.disabled = true; guzik.textContent = 'Otwieram…'; komunikat.textContent = '';
    let p, dane, surowy;
    try { p = await paczka; } catch { komunikat.textContent = 'Nie udało się pobrać albumu. Sprawdź internet i odśwież stronę.'; }
    if (p) {
      try {
        surowy = await wyprowadz(pole.value.trim().replace(/！/g, '!') || BEZ_HASLA, p);
        dane = await odszyfruj(surowy, p);
        pamiec.pisz($('pamietaj').checked ? { sol: p.sol, klucz: tekst(surowy) } : null);
      } catch { komunikat.textContent = 'To hasło nie pasuje. Spróbuj jeszcze raz.'; pole.select(); }
    }
    guzik.disabled = false; guzik.textContent = 'Otwórz album';
    if (dane) otworz(dane, surowy, p);
  });

  // Kłopot z internetem to nie powód, żeby pytać o hasło: zostaje komunikat i ponowna próba.
  function bezPola() {
    formularz.querySelectorAll('label, #haslo').forEach((e) => { e.hidden = true; });
    komunikat.textContent = 'Nie udało się wczytać albumu. Sprawdź internet.';
    guzik.type = 'button'; guzik.textContent = 'Spróbuj ponownie'; guzik.addEventListener('click', () => location.reload());
    formularz.classList.remove('czeka');
  }

  (async () => {
    let z = null;
    try { z = JSON.parse(sessionStorage.getItem(RAZ)); sessionStorage.removeItem(RAZ); } catch { /* brak */ }
    z = z || pamiec.czytaj();
    if (z) {
      try { const p = await paczka; if (z.sol === p.sol) return void await otworz(await odszyfruj(bajty(z.klucz), p), bajty(z.klucz), p); } catch { /* zapytamy o hasło */ }
    }
    let dane, surowy, p;
    try { p = await paczka; surowy = await wyprowadz(BEZ_HASLA, p); } catch { return bezPola(); }
    try { dane = await odszyfruj(surowy, p); } catch { /* jest prawdziwe hasło */ }
    if (dane) { try { await otworz(dane, surowy, p); } catch { if (!window.__album) bezPola(); } return; }
    formularz.classList.remove('czeka');
    if (matchMedia('(hover: hover)').matches) pole.focus();
  })();
}
