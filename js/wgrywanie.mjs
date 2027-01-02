/* Zdjęcia z plików i hasło albumu: dwie części ukrytych ustawień.
   Repozytorium jest publiczne, więc zdjęcie najpierw tutaj, w przeglądarce, jest zmniejszane (przy okazji traci dane
   o miejscu zrobienia) i szyfrowane własnym losowym kluczem, a dopiero potem wysyłane. Klucze zdjęć leżą w dane.json,
   dlatego bez hasła albumu wgrywanie jest wyłączone: inaczej każdy mógłby je odczytać, także później, z historii. */
import { Blad, b64u, losoweId, wyslijBajty, zapiszPliki, zmienHaslo } from './zapis.mjs?v=54';

const DUZA = 2048, MALA = 640, PACZKA = 25, NARAZ = 2, LIMIT = 950e6; // strona na GitHubie mieści 1 GB, zostawiamy zapas na resztę albumu
const OBRAZ = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
const el = (tag, cechy = {}, ...dzieci) => { const e = Object.assign(document.createElement(tag), cechy); e.append(...dzieci); return e; };
const czekaj = (ms) => new Promise((r) => setTimeout(r, ms));
const odmien = (n) => `${n} ${n === 1 ? 'zdjęcie' : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 'zdjęcia' : 'zdjęć'}`;
const zajete = (dane) => dane.albumy.reduce((s, a) => s + ((a.pliki && a.pliki.f) || []).reduce((q, z) => q + (z[4] || 0) + (z[5] || 0), 0), 0);

// ---------- pliki z dysku ----------
// data zrobienia z EXIF jako milisekundy „bez strefy”; 0, gdy jej nie ma
export function dataExif(bufor) {
  try {
    const v = new DataView(bufor); if (v.getUint16(0) !== 0xFFD8) return 0;
    for (let p = 2; p + 10 < v.byteLength && v.getUint8(p) === 0xFF; p += 2 + v.getUint16(p + 2)) {
      if (v.getUint16(p) !== 0xFFE1 || v.getUint32(p + 4) !== 0x45786966) continue;
      const t = p + 10, le = v.getUint16(t) === 0x4949, u16 = (o) => v.getUint16(t + o, le), u32 = (o) => v.getUint32(t + o, le);
      const szukaj = (ifd, tag) => { for (let i = 0, n = u16(ifd); i < n; i++) if (u16(ifd + 2 + i * 12) === tag) return u32(ifd + 10 + i * 12); return 0; };
      const exif = szukaj(u32(4), 0x8769), d = exif && szukaj(exif, 0x9003); if (!d) return 0;
      const s = Array.from({ length: 19 }, (_, i) => String.fromCharCode(v.getUint8(t + d + i))).join(''), m = s.match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/);
      return m && +m[1] > 1900 ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : 0;
    }
  } catch { /* ucięty albo nietypowy nagłówek */ }
  return 0;
}
// folder upuszczony na okno: wchodzimy też do środka
async function zUpuszczonych(dt) {
  const wejscia = [...dt.items].map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean), pliki = [];
  if (!wejscia.length) return { pliki: [...dt.files], folder: '' };
  const wejdz = async (w, sciezka) => {
    if (w.isFile) { const f = await new Promise((ok, zle) => w.file(ok, zle)); pliki.push(Object.assign(f, { sciezka: sciezka + f.name })); return; }
    const czytnik = w.createReader();
    for (;;) { const czesc = await new Promise((ok, zle) => czytnik.readEntries(ok, zle)); if (!czesc.length) break; for (const x of czesc) await wejdz(x, `${sciezka}${w.name}/`); }
  };
  for (const w of wejscia) await wejdz(w, '');
  return { pliki, folder: wejscia.length === 1 && wejscia[0].isDirectory ? wejscia[0].name : '' };
}
// po dacie, gdy mają ją wszystkie; inaczej po nazwie, tak jak w folderze
async function ulozone(pliki) {
  const w = [];
  for (const f of pliki) w.push({ f, n: f.sciezka || f.webkitRelativePath || f.name, czas: dataExif(await f.slice(0, 131072).arrayBuffer().catch(() => new ArrayBuffer(0))) });
  const nazwa = (a, b) => a.n.localeCompare(b.n, 'pl', { numeric: true });
  return w.sort(w.every((x) => x.czas) ? (a, b) => a.czas - b.czas || nazwa(a, b) : nazwa);
}

// ---------- zmniejszanie i szyfrowanie ----------
async function zmniejsz(o, w, h, jakosc) {
  const c = el('canvas', { width: w, height: h }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, w, h);
  const zapisz = (typ) => new Promise((ok) => c.toBlob(ok, typ, jakosc));
  let b = await zapisz('image/webp'); if (!b || b.type !== 'image/webp') b = await zapisz('image/jpeg'); // Safari nie zapisuje WebP
  c.width = c.height = 0; // iPhone długo trzyma pamięć płótna
  if (!b) throw new Error('brak obrazu');
  return new Uint8Array(await b.arrayBuffer());
}
async function przygotuj(f) {
  const adres = URL.createObjectURL(f), o = new Image();
  try {
    await new Promise((ok, zle) => { o.onload = ok; o.onerror = zle; o.src = adres; });
    const W = o.naturalWidth, H = o.naturalHeight, d = Math.min(1, DUZA / Math.max(W, H)), m = Math.min(1, MALA / W);
    if (!W || !H) throw new Error('pusty obraz');
    const w = Math.max(1, Math.round(W * d)), h = Math.max(1, Math.round(H * d));
    const duza = await zmniejsz(o, w, h, .82), mala = await zmniejsz(o, Math.max(1, Math.round(W * m)), Math.max(1, Math.round(H * m)), .78);
    const k = crypto.getRandomValues(new Uint8Array(32)), klucz = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt']);
    const zamknij = async (b, nr) => { const iv = new Uint8Array(12); iv[11] = nr; return new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, klucz, b)); };
    const a = await zamknij(mala, 1), b = await zamknij(duza, 2), razem = new Uint8Array(a.length + b.length); // numery 1 i 2 zna też js/pliki.js
    razem.set(a); razem.set(b, a.length);
    return { w, h, k: b64u(k), mala: a.length, duza: b.length, razem };
  } finally { URL.revokeObjectURL(adres); o.src = ''; }
}
// GitHub przy wielu plikach każe czasem odczekać, a telefon gubi sieć: czekamy i próbujemy dalej
async function cierpliwie(robota, powiedz, trwa) {
  for (let proba = 1; ; proba++) {
    try { return await robota(); } catch (b) {
      if (!(b.przerwa || b.siec || b.status >= 500) || proba >= 8 || !trwa()) throw b;
      const sek = b.przerwa || Math.min(60, 4 * proba);
      powiedz(b.przerwa ? `GitHub prosi o przerwę. Za ${sek} s wgrywam dalej.` : 'Nie ma połączenia. Zaraz spróbuję dalej.');
      for (let i = 0; i < sek && trwa(); i++) await czekaj(1000);
    }
  }
}

/* wybrane: wynik ulozone(). znajdz(dane, id) oddaje album docelowy albo zakłada nowy. Zapis idzie paczkami,
   więc po przerwaniu zostaje to, co już weszło, a ponowny wybór tego samego folderu pomija gotowe zdjęcia. */
async function wgraj({ otwarty, dane, wybrane, znajdz, postep, powiedz, trwa, poPaczce }) {
  const cel = znajdz(JSON.parse(JSON.stringify(dane)), losoweId()), mam = new Set(cel.pliki.f.filter((z) => z[3]).map((z) => z[7])), id0 = cel.pliki.id;
  const wynik = { ile: 0, byly: 0, zle: [], pelno: false };
  let miejsce = LIMIT - zajete(dane), zrobione = 0;
  for (let i = 0; i < wybrane.length && trwa() && !wynik.pelno; i += PACZKA) {
    const czesc = wybrane.slice(i, i + PACZKA), gotowe = []; let n = 0;
    const praca = async () => {
      while (n < czesc.length && trwa() && !wynik.pelno) {
        const nr = n++, { f, czas } = czesc[nr];
        let p = null, skrot = '';
        try {
          skrot = b64u((await crypto.subtle.digest('SHA-256', await f.arrayBuffer())).slice(0, 9));
          if (mam.has(skrot)) { wynik.byly++; postep(++zrobione); continue; }
          p = await przygotuj(f);
        } catch { wynik.zle.push(f.name); postep(++zrobione); continue; }
        if (p.razem.length > miejsce) { wynik.pelno = true; break; }
        miejsce -= p.razem.length; mam.add(skrot);
        const id = losoweId(), sha = await cierpliwie(() => wyslijBajty(p.razem), powiedz, trwa);
        gotowe.push({ nr, sha, wpis: [id, p.w, p.h, p.k, p.mala, p.duza, czas, skrot] });
        postep(++zrobione);
      }
    };
    const wyniki = await Promise.allSettled(Array.from({ length: NARAZ }, praca)), blad = wyniki.find((w) => w.status === 'rejected');
    if (gotowe.length) {
      gotowe.sort((a, b) => a.nr - b.nr);
      const w = await cierpliwie(() => zapiszPliki(otwarty.surowy, gotowe.map((g) => ({ path: `zdjecia/${g.wpis[0]}.bin`, sha: g.sha })), (d) => {
        const a = znajdz(d, id0), sa = new Set(a.pliki.f.map((z) => z[0]));
        a.pliki.f.push(...gotowe.map((g) => g.wpis).filter((z) => !sa.has(z[0])));
      }), powiedz, () => true);
      wynik.ile += gotowe.length;
      await poPaczce(w);
    }
    if (blad) throw blad.reason;
  }
  return wynik;
}

// ---------- „Zdjęcia z plików” ----------
/* u: { otwarty, dane(), zrob, przyjmij(w), polaAlbumu, rozbierz, sprawdz, pasuje, tenSam, opis, rysuj } z ustawienia.mjs */
export function sekcjaPlikow(u) {
  const dane = u.dane(), sekcja = el('details', { className: 'wgrywanie' }, el('summary', { textContent: 'Zdjęcia z plików' }));
  if (!dane.haslo) {
    sekcja.append(el('p', { textContent: 'Zdjęcia z telefonu albo z folderu na komputerze, zaszyfrowane jeszcze przed wysłaniem. Najpierw ustaw hasło albumu, niżej. Bez niego każdy mógłby je odczytać.' }));
    return { el: sekcja, przerwij() {} };
  }
  const TYPY = 'image/jpeg,image/png,image/webp'; // z taką listą iPhone sam zamienia HEIC na JPEG
  const pliki = el('input', { type: 'file', multiple: true, accept: TYPY, hidden: true }), folder = el('input', { type: 'file', multiple: true, hidden: true });
  folder.webkitdirectory = true;
  const komputer = matchMedia('(hover: hover) and (pointer: fine)').matches && 'webkitdirectory' in folder;
  const wybor = el('div', { className: 'wg-miejsce' }, el('div', { className: 'wg-guziki' }, el('button', { type: 'button', className: 'guzik', textContent: 'Wybierz zdjęcia', onclick: () => pliki.click() }),
    ...(komputer ? [el('button', { type: 'button', className: 'guzik', textContent: 'Wybierz folder', onclick: () => folder.click() })] : [])), ...(komputer ? [el('p', { textContent: 'albo przeciągnij tu folder lub zdjęcia' })] : []));
  const dokad = el('select', {}, el('option', { value: '', textContent: 'Nowy album' }), ...dane.albumy.map((a, i) => el('option', { value: String(i), textContent: u.opis(a) })));
  const pola = u.polaAlbumu({ nazwa: '', rok: '', miesiac: 0 }), wyslij = el('button', { type: 'submit', className: 'guzik' });
  const pasek = el('progress', { hidden: true, max: 1, value: 0 }), stan = el('p', { className: 'wg-stan' }), stop = el('button', { type: 'button', className: 'odlacz przerwij', textContent: 'Przerwij', hidden: true });
  stan.setAttribute('role', 'status'); pasek.setAttribute('aria-label', 'Postęp wgrywania');
  const forma = el('form', { noValidate: true, hidden: true }, el('label', {}, el('span', { textContent: 'Do którego albumu' }), dokad), pola.el, wyslij);
  const mb = Math.round(zajete(dane) / 1e6);
  sekcja.append(el('p', { textContent: `Zdjęcia zmniejszą się i zaszyfrują na tym urządzeniu, zanim trafią na GitHub. Oryginały zachowaj u siebie. Zajęte: ${mb} MB z ${Math.round(LIMIT / 1e6)} MB.` }), wybor, pliki, folder, forma, pasek, stan, stop);
  dokad.onchange = () => { pola.el.hidden = !!dokad.value; };

  let wybrane = [], trwa = false;
  async function przyjmijPliki(lista, nazwa) {
    const obrazy = [...lista].filter((f) => !f.name.startsWith('.') && (/^image\//.test(f.type) || OBRAZ.test(f.name)));
    if (!obrazy.length) { wybrane = []; forma.hidden = true; stan.textContent = 'Nie ma tu żadnych zdjęć.'; return; }
    stan.textContent = 'Oglądam pliki…';
    wybrane = await ulozone(obrazy);
    if (nazwa && !pola.wartosci().nazwa) pola.ustaw(u.rozbierz(nazwa));
    stan.textContent = ''; forma.hidden = false; wyslij.textContent = `Wgraj ${odmien(wybrane.length)}`;
  }
  pliki.onchange = () => { przyjmijPliki(pliki.files, ''); };
  folder.onchange = () => { const f = folder.files[0]; przyjmijPliki(folder.files, f ? f.webkitRelativePath.split('/')[0] : ''); };
  if (komputer) {
    for (const z of ['dragenter', 'dragover']) wybor.addEventListener(z, (e) => { e.preventDefault(); wybor.classList.add('nad'); });
    wybor.addEventListener('dragleave', (e) => { if (!wybor.contains(e.relatedTarget)) wybor.classList.remove('nad'); });
    wybor.addEventListener('drop', async (e) => { e.preventDefault(); wybor.classList.remove('nad'); if (trwa) return; try { const w = await zUpuszczonych(e.dataTransfer); await przyjmijPliki(w.pliki, w.folder); } catch { stan.textContent = 'Nie mogę odczytać tego folderu. Użyj przycisku „Wybierz folder”.'; } });
  }
  const przerwij = () => { if (trwa) { trwa = false; stan.textContent = 'Kończę zaczęte zdjęcia…'; } };
  stop.onclick = przerwij;
  const pilnuj = (e) => { e.preventDefault(); e.returnValue = ''; };

  forma.onsubmit = async (e) => {
    e.preventDefault();
    if (trwa || !wybrane.length) return;
    const stary = dokad.value && dane.albumy[+dokad.value]; let nowy = null;
    if (!stary) { try { nowy = { ...u.sprawdz(pola.wartosci()), zdjecia: null, filmy: [], wlasne: true }; } catch (b) { stan.textContent = b.message; pola.el.querySelector('input').focus(); return; } }
    const znajdz = (d, id) => {
      let a = d.albumy.find((x) => x.pliki && x.pliki.id === id) || d.albumy.find((x) => (stary ? u.tenSam(x, stary) : u.pasuje(x, nowy)));
      if (!a) { if (stary) throw new Blad('Tego albumu już nie ma.'); a = JSON.parse(JSON.stringify(nowy)); d.albumy.push(a); }
      a.pliki = a.pliki || { id, f: [] };
      return a;
    };
    trwa = true; stop.hidden = pasek.hidden = false; pasek.max = wybrane.length; pasek.value = 0; addEventListener('beforeunload', pilnuj);
    let ekran = null; try { ekran = await navigator.wakeLock.request('screen'); } catch { /* ekran może zgasnąć */ }
    await u.zrob('', async () => {
      try {
        const w = await wgraj({
          otwarty: u.otwarty, dane: u.dane(), wybrane, znajdz, trwa: () => trwa, poPaczce: u.przyjmij, powiedz: (t) => { stan.textContent = t; },
          postep: (n) => { pasek.value = n; if (trwa) stan.textContent = `Wgrywam ${n} z ${wybrane.length}… Nie zamykaj tej strony.`; }
        });
        const t = [trwa ? `Gotowe, wgrane: ${w.ile}.` : `Przerwane, wgrane: ${w.ile}. Żeby dokończyć, wybierz te same zdjęcia jeszcze raz.`];
        if (w.byly) t.push(`Pominięte, bo już są w tym albumie: ${w.byly}.`);
        if (w.zle.length) t.push(`Nie udało się odczytać: ${w.zle.slice(0, 5).join(', ')}${w.zle.length > 5 ? ` i ${w.zle.length - 5} innych` : ''}.`);
        if (w.pelno) t.push('Skończyło się miejsce na stronie.');
        if (w.ile) t.push('Tutaj zobaczysz je po zamknięciu ustawień, inni za kilka minut.');
        return t.join(' ');
      } finally { trwa = false; stop.hidden = pasek.hidden = true; removeEventListener('beforeunload', pilnuj); if (ekran) ekran.release().catch(() => {}); }
    });
    u.rysuj();
  };
  return { el: sekcja, przerwij };
}

// ---------- „Hasło albumu” ----------
export function sekcjaHasla(u) {
  const ma = !!u.dane().haslo, pole = (nazwa) => el('input', { type: 'password', autocomplete: 'new-password', autocapitalize: 'none', spellcheck: false, placeholder: nazwa, ariaLabel: nazwa });
  const a = pole(ma ? 'Nowe hasło' : 'Hasło'), b = pole('Jeszcze raz to samo'), stan = el('p', { className: 'wg-stan' }); stan.setAttribute('role', 'alert');
  const pokaz = el('input', { type: 'checkbox', onchange: () => { a.type = b.type = pokaz.checked ? 'text' : 'password'; } });
  const link = el('a', { href: 'https://github.com/BartoszKrop/album-rodzinny/settings/secrets/actions', target: '_blank', rel: 'noopener noreferrer', textContent: 'sekretach na GitHubie' });
  return el('details', { className: 'haslo-albumu' }, el('summary', { textContent: ma ? 'Hasło albumu (włączone)' : 'Hasło albumu (wyłączone)' }),
    el('p', { textContent: ma ? 'Po zmianie każdy wpisze nowe hasło raz na swoim urządzeniu.' : 'Cały album będzie prosił o hasło, raz na każdym urządzeniu. Wysłane linki do pojedynczych albumów działają dalej bez hasła.' }),
    el('p', { textContent: 'Najlepsze są trzy albo cztery przypadkowe słowa. Zapisz je w bezpiecznym miejscu: bez hasła nikt nie odzyska albumu ani wgranych zdjęć.' }),
    el('form', { noValidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const h = a.value.trim().replace(/！/g, '!');
      if (h.length < 12) { stan.textContent = 'Hasło musi mieć co najmniej 12 znaków.'; a.focus(); return; }
      if (h !== b.value.trim().replace(/！/g, '!')) { stan.textContent = 'Hasła się różnią.'; b.focus(); return; }
      stan.textContent = '';
      if (await u.zrob('Szyfruję album…', async () => {
        await window.ALBUM.zmien(null, () => {}); // najpierw to, co czeka na wysłanie
        await u.przyjmij(await zmienHaslo(u.otwarty, h));
        return 'Hasło zapisane. Strona zacznie o nie pytać za kilka minut.';
      })) u.rysuj();
    } }, a, b, el('label', { className: 'wg-pokaz' }, pokaz, el('span', { textContent: 'Pokaż hasło' })), el('button', { type: 'submit', className: 'guzik', textContent: ma ? 'Zmień hasło' : 'Ustaw hasło' })), stan,
    el('p', {}, 'Żeby zdjęcia z linków Google dalej same się pobierały, to samo hasło wpisz raz w ', link, ', pod nazwą HASLO.'));
}
