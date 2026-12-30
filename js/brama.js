/* Pyta o hasło, odszyfrowuje dane.json w przeglądarce i dopiero wtedy uruchamia album. */
{
  const $ = (id) => document.getElementById(id);
  const formularz = $('wejscie'), pole = $('haslo'), komunikat = $('komunikat'), guzik = formularz.querySelector('button');
  const PAMIEC = 'album-klucz';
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

  async function otworz(dane) {
    window.DANE = dane;
    await document.fonts.load('700 20px Caveat').catch(() => {});
    $('album').hidden = false;
    await skrypt('js/silnik.js');
    await skrypt('js/album.js');
    const b = $('brama'), bezRuchu = matchMedia('(prefers-reduced-motion: reduce)').matches;
    b.inert = true;
    await b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: bezRuchu ? 120 : 350, fill: 'forwards' }).finished;
    b.remove();
    // Okładka otwiera się sama, chyba że ktoś już ją otworzył.
    setTimeout(() => { if (window.__album.stan().akt === 0) window.__album.idz(1, { fokus: true }); }, bezRuchu ? 0 : 500);
  }

  formularz.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (guzik.disabled) return;
    guzik.disabled = true; guzik.textContent = 'Otwieram…'; komunikat.textContent = '';
    let p, dane;
    try { p = await paczka; } catch { komunikat.textContent = 'Nie udało się pobrać albumu. Sprawdź internet i odśwież stronę.'; }
    if (p) {
      try {
        const surowy = await wyprowadz(pole.value.trim(), p);
        dane = await odszyfruj(surowy, p);
        pamiec.pisz($('pamietaj').checked ? { sol: p.sol, klucz: tekst(surowy) } : null);
      } catch { komunikat.textContent = 'To hasło nie pasuje. Spróbuj jeszcze raz.'; pole.select(); }
    }
    guzik.disabled = false; guzik.textContent = 'Otwórz album';
    if (dane) otworz(dane);
  });

  (async () => {
    const z = pamiec.czytaj();
    if (z) {
      let dane;
      try { const p = await paczka; if (z.sol === p.sol) dane = await odszyfruj(bajty(z.klucz), p); } catch { /* zapytamy o hasło */ }
      if (dane) return otworz(dane);
    }
    if (matchMedia('(hover: hover)').matches) pole.focus();
  })();
}
