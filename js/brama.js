/* Pyta o hasło, odszyfrowuje dane.json w przeglądarce i dopiero wtedy uruchamia album. */
{
  // ---------- brakujące funkcje na starszych tabletach ----------
  if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...n) { while (this.firstChild) this.firstChild.remove(); this.append(...n); };
  const ruszaj = Element.prototype.animate;
  if (!ruszaj || !('finished' in Animation.prototype)) Element.prototype.animate = function (klatki, opcje) { // bez animacji od razu stan końcowy
    const a = ruszaj ? ruszaj.call(this, klatki, opcje) : { cancel() {} }, czas = (opcje && opcje.duration) || 0;
    if (!ruszaj && opcje && /forwards|both/.test(opcje.fill || '')) Object.assign(this.style, klatki[klatki.length - 1]);
    try { Object.defineProperty(a, 'finished', { value: new Promise((ok) => setTimeout(ok, ruszaj ? czas : 0)) }); } catch { /* jest */ }
    return a;
  };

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
  // Zwraca klucz i dane albo null, gdy hasło nie pasuje. Gdy crypto przeglądarki zawiedzie z jakiegokolwiek powodu, liczymy sami.
  async function odczytaj(haslo, p) {
    try { const surowy = await wyprowadz(haslo, p); return { surowy, dane: await odszyfruj(surowy, p) }; } catch { /* zaraz drugi sposób */ }
    if (!window.Zapas) await skrypt('js/krypto.js?v=34');
    const surowy = window.Zapas.klucz(haslo, bajty(p.sol), p.iteracje);
    try { return { surowy, dane: window.Zapas.odszyfruj(surowy, bajty(p.iv), bajty(p.dane)) }; } catch { return null; }
  }
  const skrypt = (src) => new Promise((ok, zle) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => zle(new Error(`brak pliku ${src}`)); document.body.append(s); });

  // ---------- ukryte ustawienia: trzy szybkie dotknięcia napisu „Album rodzinny” ----------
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
  // Zmiany z albumu (np. usunięcie zdjęcia): tylko na urządzeniu z kluczem z ustawień.
  let modulZapisu = null;
  const zapis = () => (modulZapisu = modulZapisu || import('./zapis.mjs?v=34'));
  const maKlucz = () => { try { return !!localStorage.getItem('album-token'); } catch { return false; } };
  window.ALBUM = {
    mozeZmieniac: maKlucz,
    async zmien(op, powiedz) { (await zapis()).dodaj(otwarty, zapiszNowsze, op, powiedz); }
  };
  addEventListener('online', () => { if (otwarty && maKlucz()) window.ALBUM.zmien(null, () => {}); });
  async function odswiez() { (await import('./ustawienia.mjs?v=34')).ustawienia(otwarty, zapiszNowsze); }
  document.addEventListener('click', (e) => {
    const napis = e.target.closest('.etykieta');
    if (!napis || (!otwarty && !napis.closest('#brama'))) return;
    e.stopPropagation(); clearTimeout(zegar);
    if (++dotkniec >= 3) {
      dotkniec = 0;
      if (otwarty) odswiez(); else { poHasle = true; komunikat.textContent = 'Po wpisaniu hasła pokażę ustawienia.'; }
      return;
    }
    zegar = setTimeout(() => { const raz = dotkniec === 1; dotkniec = 0; if (raz && otwarty) window.__album.idz(1); }, 450); // jedno dotknięcie okładki otwiera album jak zwykle
  }, true);

  async function otworz(dane0, surowy, p) {
    let dane = await nowsze(surowy, p, dane0);
    otwarty = { surowy, p, dane: JSON.parse(JSON.stringify(dane)) };
    if (maKlucz()) { // wyślij to, co ostatnio nie poszło
      try { dane = await (await zapis()).nalozKolejke(surowy, dane); window.ALBUM.zmien(null, () => {}); } catch { /* bez zmian z kolejki */ }
    }
    window.DANE = dane;
    await Promise.all(['Oooh Baby', 'Mynerve'].map((k) => document.fonts.load(`20px "${k}"`, 'Zażółć 1'))).catch(() => {}); // układ stron mierzy pismo
    $('album').hidden = false;
    await skrypt('js/silnik.js?v=34');
    await skrypt('js/album.js?v=34');
    await skrypt('js/lupka.js?v=34');
    await skrypt('js/ozdabianie.js?v=34');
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
    let p, w;
    try { p = await paczka; w = await odczytaj(pole.value.trim().replace(/！/g, '!') || BEZ_HASLA, p); } catch (b) { return bezPola(b); }
    guzik.disabled = false; guzik.textContent = 'Otwórz album';
    if (!w) { komunikat.textContent = 'To hasło nie pasuje. Spróbuj jeszcze raz.'; pole.select(); return; }
    pamiec.pisz($('pamietaj').checked ? { sol: p.sol, klucz: tekst(w.surowy) } : null);
    wejdz(w, p);
  });

  // Pole hasła pokazujemy tylko wtedy, gdy album naprawdę ma hasło. Przy innym kłopocie zostaje opis błędu i ponowna próba.
  function bezPola(b) {
    const brak = b && b.message === 'brak danych' || !navigator.onLine;
    formularz.querySelectorAll('label, #haslo').forEach((e) => { e.hidden = true; });
    const wersja = (navigator.userAgent.match(/(?:Version|Chrome|Firefox|OS)[/ ][\d._]+/g) || []).join(', ');
    komunikat.textContent = `Nie udało się wczytać albumu. ${brak ? 'Sprawdź internet.' : `Błąd: ${b ? `${b.name}: ${b.message}` : 'nieznany'} (${wersja})`}`;
    guzik.type = 'button'; guzik.disabled = false; guzik.textContent = 'Spróbuj ponownie'; guzik.addEventListener('click', () => location.reload());
    formularz.classList.remove('czeka');
  }
  const wejdz = (w, p) => otworz(w.dane, w.surowy, p).catch((b) => { if (window.__album) { if ($('brama')) $('brama').remove(); if (window.__album.stan().akt === 0) window.__album.idz(1); } else bezPola(b); });

  (async () => {
    let z = null;
    try { z = JSON.parse(sessionStorage.getItem(RAZ)); sessionStorage.removeItem(RAZ); } catch { /* brak */ }
    z = z || pamiec.czytaj();
    let p, w = null;
    try { p = await paczka; } catch (b) { return bezPola(b); }
    if (z && z.sol === p.sol) try { w = { surowy: bajty(z.klucz), dane: await odszyfruj(bajty(z.klucz), p) }; } catch { /* stary klucz */ }
    try { w = w || await odczytaj(BEZ_HASLA, p); } catch (b) { return bezPola(b); }
    if (w) return wejdz(w, p);
    formularz.classList.remove('czeka');
    if (matchMedia('(hover: hover)').matches) pole.focus();
  })();
}
