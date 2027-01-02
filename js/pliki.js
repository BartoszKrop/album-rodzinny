/* Zdjęcia wgrane jako pliki. zdjecia/<id>.bin to dwa zaszyfrowane kawałki jeden za drugim: mała i duża wersja.
   Każde zdjęcie ma własny losowy klucz, który stoi w danych albumu (a zatem za hasłem), więc zmiana hasła nie wymaga
   szyfrowania zdjęć od nowa, a link do jednego albumu otwiera tylko jego zdjęcia.
   W reszcie kodu takie zdjęcie ma adres „plik:<id>=w640”; tutaj zamienia się on na adres obrazka w pamięci.
   Wpis w a.pliki.f: [id, szerokość, wysokość, klucz, bajty małej, bajty dużej, czas zrobienia, skrót oryginału]. */
window.Pliki = (() => {
  const ZNAK = 'plik:', spis = new Map(), male = new Map(), duze = new Map(), wdrodze = new Map(), cale = new Map();
  const NAJWIECEJ_DUZYCH = 40; // małe zostają w pamięci wszystkie, z dużych tylko ostatnio oglądane
  const zB64u = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (z) => z.charCodeAt(0));
  const jest = (adres) => String(adres).startsWith(ZNAK);
  const rozbierz = (adres) => { const m = adres.match(/^plik:([\w-]+)=w(\d+)/); return m && { id: m[1], mala: Number(m[2]) <= 640 }; };
  const iv = (mala) => { const b = new Uint8Array(12); b[11] = mala ? 1 : 2; return b; }; // klucz służy tylko tym dwóm kawałkom, więc stałe numery się nie powtórzą

  async function odszyfruj(k, mala, dane) {
    try {
      const klucz = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['decrypt']);
      return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv(mala) }, klucz, dane));
    } catch (b) {
      if (window.crypto && crypto.subtle && b.name === 'OperationError') throw b; // uszkodzony plik
      // starszy tablet bez crypto.subtle
      if (!window.Zapas) await new Promise((ok, zle) => { const s = document.createElement('script'); s.src = 'js/krypto.js?v=55'; s.onload = ok; s.onerror = zle; document.body.append(s); });
      return window.Zapas.bajty(k, iv(mala), dane);
    }
  }
  // zaraz po wgraniu strona jeszcze nie ma pliku, ale urządzenie z kluczem weźmie go z repozytorium
  function zRepozytorium(id) {
    let token = ''; try { token = localStorage.getItem('album-token') || ''; } catch { /* tryb prywatny */ }
    if (!token || (window.ALBUM && window.ALBUM.link)) return null;
    if (!cale.has(id)) {
      cale.set(id, fetch(`https://api.github.com/repos/BartoszKrop/album-rodzinny/contents/zdjecia/${id}.bin`, { headers: { Accept: 'application/vnd.github.raw+json', Authorization: `Bearer ${token}` } })
        .then(async (o) => { if (!o.ok) throw new Error('brak pliku'); return new Uint8Array(await o.arrayBuffer()); }));
      cale.get(id).catch(() => cale.delete(id));
      setTimeout(() => cale.delete(id), 60000);
    }
    return cale.get(id);
  }
  async function bajty(id, mala) {
    const p = spis.get(id); if (!p) throw new Error('nie ma takiego zdjęcia');
    const od = mala ? 0 : p.mala, ile = mala ? p.mala : p.duza;
    const o = await fetch(`zdjecia/${id}.bin?${mala ? 'm' : 'd'}`, { headers: { Range: `bytes=${od}-${od + ile - 1}` } });
    let b = null;
    if (o.ok) b = new Uint8Array(await o.arrayBuffer());
    else { const r = o.status === 404 && zRepozytorium(id); if (!r) throw new Error('brak pliku'); b = await r; }
    if (b.length !== ile) b = b.subarray(od, od + ile); // serwer oddał cały plik zamiast kawałka
    return odszyfruj(p.k, mala, b);
  }
  const typ = (b) => (b[0] === 82 && b[1] === 73 ? 'image/webp' : 'image/jpeg');
  const blob = async (id, mala) => { const b = await bajty(id, mala); return new Blob([b], { type: typ(b) }); };

  function pobierz(id, mala) {
    const gdzie = mala ? male : duze, k = `${id}${mala ? 'm' : 'd'}`;
    if (gdzie.has(id)) { const u = gdzie.get(id); if (!mala) { duze.delete(id); duze.set(id, u); } return Promise.resolve(u); }
    if (!wdrodze.has(k)) {
      wdrodze.set(k, blob(id, mala).then((b) => {
        const u = URL.createObjectURL(b); gdzie.set(id, u);
        if (duze.size > NAJWIECEJ_DUZYCH) { const [stare, adres] = duze.entries().next().value; duze.delete(stare); URL.revokeObjectURL(adres); }
        return u;
      }).finally(() => wdrodze.delete(k)));
    }
    return wdrodze.get(k);
  }

  return {
    jest, blob,
    dodaj(wpisy) { for (const [id, , , k, mala, duza] of wpisy) if (k) spis.set(id, { k: zB64u(k), mala, duza }); },
    // adres, który można od razu wstawić do <img>, albo '' gdy zdjęcie trzeba dopiero odszyfrować
    teraz(adres) { if (!jest(adres)) return adres; const r = rozbierz(adres); return (r && (r.mala ? male : duze).get(r.id)) || ''; },
    /* Wstawia adres do obrazka. Zwykły adres od razu, zaszyfrowany po odszyfrowaniu. Nigdy nie odrzuca:
       kłopot widać jak przy każdym obrazku, po zdarzeniu „error”. */
    async ustaw(img, adres) {
      if (!jest(adres)) { img.src = adres; return; }
      const r = rozbierz(adres); img.dataset.plik = adres;
      const u = this.teraz(adres); if (u) { img.src = u; return; }
      try { const gotowy = await pobierz(r.id, r.mala); if (img.dataset.plik === adres) img.src = gotowy; } catch { img.dispatchEvent(new Event('error')); }
    },
    async dekoduj(img, adres) { await this.ustaw(img, adres); if (!img.src) throw new Error('brak zdjęcia'); return img.decode ? img.decode() : undefined; }
  };
})();
