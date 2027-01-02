/* Zdjęcia z plików i hasło albumu: dwie części ukrytych ustawień.
   Repozytorium jest publiczne, więc zdjęcie najpierw tutaj, w przeglądarce, jest zmniejszane (przy okazji traci dane
   o miejscu zrobienia) i szyfrowane własnym losowym kluczem, a dopiero potem wysyłane. Klucze zdjęć leżą w dane.json,
   więc zdjęcia chroni dopiero hasło albumu. Bez hasła też można wgrywać (decyzja właściciela), ale takie zdjęcia da się
   odczytać, także później z historii repozytorium: przy włączaniu hasła potrzebne są dla nich nowe klucze i czysta historia. */
import { zajete, LIMIT, kluczFotki } from './zloz.mjs?v=61';
import { odmien, dataZdjec, innyRok } from './wgrania.mjs?v=61';
import { Blad, b64u, zB64u, losoweId, wyslijBajty, zapiszPliki, zmienHaslo } from './zapis.mjs?v=61';

const DUZA = 2048, MALA = 640, PACZKA = 25, NARAZ = 2;
const OBRAZ = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
const el = (tag, cechy = {}, ...dzieci) => { const e = Object.assign(document.createElement(tag), cechy); e.append(...dzieci); return e; };
const czekaj = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- pliki z dysku ----------
// data zrobienia z EXIF jako milisekundy „bez strefy”; 0, gdy jej nie ma
export function dataExif(bufor) {
  try {
    const v = new DataView(bufor), poczatki = [];
    if (v.getUint16(0) === 0xFFD8) { for (let p = 2; p + 10 < v.byteLength && v.getUint8(p) === 0xFF; p += 2 + v.getUint16(p + 2)) if (v.getUint16(p) === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) poczatki.push(p + 10); }
    else for (let p = 0; p + 20 < v.byteLength; p++) if (v.getUint8(p) === 0x45 && v.getUint32(p) === 0x45786966 && !v.getUint16(p + 4) && /^(4949|4d4d)$/.test(v.getUint16(p + 6).toString(16))) { poczatki.push(p + 6); break; } // HEIC z iPhone'a: szukamy nagłówka wprost
    for (const t of poczatki) {
      const le = v.getUint16(t) === 0x4949, u16 = (o) => v.getUint16(t + o, le), u32 = (o) => v.getUint32(t + o, le);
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
  for (const f of pliki) w.push({ f, n: f.sciezka || f.webkitRelativePath || f.name, czas: dataExif(await f.slice(0, /\.hei[cf]$/i.test(f.name) ? 1048576 : 131072).arrayBuffer().catch(() => new ArrayBuffer(0))) });
  const nazwa = (a, b) => a.n.localeCompare(b.n, 'pl', { numeric: true });
  return w.sort(w.every((x) => x.czas) ? (a, b) => a.czas - b.czas || nazwa(a, b) : nazwa);
}

// ---------- zmniejszanie i szyfrowanie ----------
/* Safari (każdy iPhone) nie umie zapisać WebP, a jego JPEG przy tej samej jakości zajmuje ponad dwa razy więcej.
   Dlatego tam koduje za przeglądarkę js/webp/; JPEG zostaje na wypadek, gdyby i to się nie udało. */
let samaUmie = true, koder = null;
function zakoduj(piksele, w, h, jakosc) {
  if (!koder) {
    const praca = new Worker(new URL('./webp/koduj.mjs?v=61', import.meta.url), { type: 'module' }), czeka = new Map(); let nr = 0;
    praca.onmessage = ({ data: o }) => { const c = czeka.get(o.nr); czeka.delete(o.nr); if (c) { if (o.b) c.ok(o.b); else c.zle(new Error(o.blad)); } };
    praca.onerror = () => { for (const c of czeka.values()) c.zle(new Error('koder')); czeka.clear(); koder = () => Promise.reject(new Error('koder')); };
    koder = (p, ...r) => new Promise((ok, zle) => { czeka.set(++nr, { ok, zle }); praca.postMessage({ nr, piksele: p, w: r[0], h: r[1], jakosc: r[2] }, [p]); });
  }
  return koder(piksele, w, h, jakosc);
}
async function zmniejsz(o, w, h, jakosc) {
  const c = el('canvas', { width: w, height: h }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, w, h);
  const zapisz = (typ, q) => new Promise((ok) => c.toBlob(ok, typ, q));
  try {
    if (samaUmie) { const b = await zapisz('image/webp', jakosc); if (b && b.type === 'image/webp') return new Uint8Array(await b.arrayBuffer()); samaUmie = false; }
    try { return await zakoduj(x.getImageData(0, 0, w, h).data.buffer, w, h, jakosc * 100); } catch { /* starszy iPhone bez potrzebnych funkcji */ }
    const b = await zapisz('image/jpeg', .68); if (!b) throw new Error('brak obrazu');
    return new Uint8Array(await b.arrayBuffer());
  } finally { c.width = c.height = 0; } // iPhone długo trzyma pamięć płótna
}
/* Odcisk obrazu: które z 240 sąsiednich pól jest jaśniejsze. iPhone przy każdym wyborze zapisuje to samo zdjęcie trochę inaczej,
   więc skrót pliku nie pozna powtórki, a odcisk razem z godziną zrobienia tak. */
function odcisk(o) {
  const c = el('canvas', { width: 64, height: 64 }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data, j = new Float64Array(256), b = new Uint8Array(30);
  for (let i = 0; i < 4096; i++) j[((i >> 8) << 4) | ((i & 63) >> 2)] += d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  for (let y = 0, n = 0; y < 16; y++) for (let k = 0; k < 15; k++, n++) if (j[y * 16 + k] > j[y * 16 + k + 1] + 8) b[n >> 3] |= 1 << (n & 7);
  return b64u(b);
}
function rozne(a, b) { const x = zB64u(a), y = zB64u(b); let n = 0; for (let i = 0; i < 30; i++) for (let v = x[i] ^ y[i]; v; v &= v - 1) n++; return n; }
// mam: wpisy już wgrane do tego albumu. Zdjęcia seryjne z tej samej sekundy różnią się odciskiem, więc nie przepadną.
const powtorka = (mam, czas, slad) => !!czas && mam.some((z) => z[6] === czas && z[8] && rozne(z[8], slad) <= 8);

async function przygotuj(f, czyJest) {
  const adres = URL.createObjectURL(f), o = new Image();
  try {
    await new Promise((ok, zle) => { o.onload = ok; o.onerror = zle; o.src = adres; });
    const W = o.naturalWidth, H = o.naturalHeight, d = Math.min(1, DUZA / Math.max(W, H)), m = Math.min(1, MALA / W);
    if (!W || !H) throw new Error('pusty obraz');
    const slad = odcisk(o); if (czyJest(slad)) return { jest: true };
    const w = Math.max(1, Math.round(W * d)), h = Math.max(1, Math.round(H * d));
    const duza = await zmniejsz(o, w, h, .8), mala = await zmniejsz(o, Math.max(1, Math.round(W * m)), Math.max(1, Math.round(H * m)), .78);
    const k = crypto.getRandomValues(new Uint8Array(32)), klucz = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt']);
    const zamknij = async (b, nr) => { const iv = new Uint8Array(12); iv[11] = nr; return new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, klucz, b)); };
    const a = await zamknij(mala, 1), b = await zamknij(duza, 2), razem = new Uint8Array(a.length + b.length); // numery 1 i 2 zna też js/pliki.js
    razem.set(a); razem.set(b, a.length);
    return { slad, w, h, k: b64u(k), mala: a.length, duza: b.length, razem };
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
  const cel = znajdz(JSON.parse(JSON.stringify(dane)), losoweId()), jest = cel.pliki.f.filter((z) => z[3]), mam = new Set(jest.map((z) => z[7])), id0 = cel.pliki.id;
  const wynik = { ile: 0, byly: 0, zle: [], pelno: false };
  let miejsce = LIMIT - zajete(dane), zrobione = 0; const chwila = Date.now(); // wspólna dla całego wgrania, żeby dało się je cofnąć (js/wgrania.mjs)
  for (let i = 0; i < wybrane.length && trwa() && !wynik.pelno; i += PACZKA) {
    const czesc = wybrane.slice(i, i + PACZKA), gotowe = []; let n = 0;
    const praca = async () => {
      while (n < czesc.length && trwa() && !wynik.pelno) {
        const nr = n++, { f, czas } = czesc[nr];
        let p = null, skrot = '';
        try {
          skrot = b64u((await crypto.subtle.digest('SHA-256', await f.arrayBuffer())).slice(0, 9));
          if (mam.has(skrot)) { wynik.byly++; postep(++zrobione); continue; }
          p = await przygotuj(f, (slad) => powtorka(jest, czas, slad));
          if (p.jest) { wynik.byly++; postep(++zrobione); continue; }
        } catch { wynik.zle.push(f.name); postep(++zrobione); continue; }
        if (p.razem.length > miejsce) { wynik.pelno = true; break; }
        miejsce -= p.razem.length; mam.add(skrot); jest.push(['', 0, 0, '', 0, 0, czas, skrot, p.slad]);
        const id = losoweId(), sha = await cierpliwie(() => wyslijBajty(p.razem), powiedz, trwa);
        gotowe.push({ nr, sha, wpis: [id, p.w, p.h, p.k, p.mala, p.duza, czas, skrot, p.slad, chwila] });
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
      await poPaczce(w, id0);
    }
    if (blad) throw blad.reason;
  }
  return wynik;
}

// strona nie widzi albumów z aplikacji Zdjęcia, ale umie wczytać folder z Plików, a tam cały album trafia jednym ruchem
const RADA_IPHONE = () => el('details', { className: 'wg-rada' }, el('summary', { textContent: 'Jak wgrać cały album z iPhone’a' }), el('ol', {},
  ...['W aplikacji Zdjęcia otwórz album i zaznacz wszystkie zdjęcia („Zaznacz”, potem „Zaznacz wszystkie”).', 'Dotknij „Udostępnij”, potem „Zachowaj w Plikach”. Załóż tam folder o nazwie takiej, jak ma mieć album, np. „08 2025 Mazury”, i zapisz.', 'Wróć tutaj, dotknij „Wybierz folder” i wskaż ten folder.'].map((t) => el('li', { textContent: t }))),
  el('p', { textContent: 'Folder w Plikach możesz potem skasować. Gdy w albumie przybędzie zdjęć, zrób to samo jeszcze raz: te, które już są, zostaną pominięte. Kilka zdjęć szybciej dodasz przez „Wybierz zdjęcia”. Wybór folderu działa od iOS 18.4.' }));

// ---------- „Wgraj zdjęcia z tego urządzenia” ----------
/* u: { otwarty, dane(), zrob, przyjmij(w), polaAlbumu, rozbierz, sprawdz, pasuje, tenSam, opis, rysuj } z ustawienia.mjs */
export function sekcjaPlikow(u) {
  const dane = u.dane(), sekcja = el('details', { className: 'wgrywanie', open: true }, el('summary', { textContent: 'Zdjęcia z tego urządzenia' }));
  const TYPY = 'image/jpeg,image/png,image/webp'; // z taką listą iPhone sam zamienia HEIC na JPEG
  const pliki = el('input', { type: 'file', multiple: true, accept: TYPY, hidden: true }), folder = el('input', { type: 'file', multiple: true, hidden: true });
  folder.webkitdirectory = true;
  let doAlbumu = null; // album wybrany przyciskiem „Dodaj zdjęcia” przy jego nazwie
  const mysz = matchMedia('(hover: hover) and (pointer: fine)').matches, komputer = mysz && 'webkitdirectory' in folder;
  const iphone = /iPhone|iPad/.test(navigator.userAgent), foldery = 'webkitdirectory' in folder; // iPhone umie wybrać folder z Plików od iOS 18.4
  const wybor = el('div', { className: 'wg-miejsce' }, el('div', { className: 'wg-guziki' }, el('button', { type: 'button', className: 'guzik', textContent: 'Wybierz zdjęcia', onclick: () => { doAlbumu = null; if (u.mozna()) pliki.click(); } }),
    ...(foldery ? [el('button', { type: 'button', className: 'guzik', textContent: 'Wybierz folder', onclick: () => { doAlbumu = null; if (u.mozna()) folder.click(); } })] : [])), ...(komputer ? [el('p', { textContent: 'albo przeciągnij tu folder lub zdjęcia' })] : []));
  const rada = iphone ? [RADA_IPHONE()] : [];
  const dokad = el('select', {}, el('option', { value: '', textContent: 'Nowy album' }), ...dane.albumy.map((a, i) => el('option', { value: String(i), textContent: u.opis(a) })));
  const pola = u.polaAlbumu({ nazwa: '', rok: '', miesiac: 0 }), wyslij = el('button', { type: 'submit', className: 'guzik' });
  const pasek = el('progress', { hidden: true, max: 1, value: 0 }), stan = el('p', { className: 'wg-stan' }), stop = el('button', { type: 'button', className: 'odlacz przerwij', textContent: 'Przerwij', hidden: true });
  stan.setAttribute('role', 'status'); pasek.setAttribute('aria-label', 'Postęp wgrywania');
  const pytanie = el('div', { className: 'wg-pytanie', hidden: true }); pytanie.setAttribute('role', 'alert');
  const forma = el('form', { noValidate: true, hidden: true }, el('label', {}, el('span', { textContent: 'Do którego albumu' }), dokad), pola.el, pytanie, wyslij);
  // pytanie w miejscu przycisku „Wgraj”; zmiana czegokolwiek w formularzu je odwołuje
  let odpowiedz = null;
  const bezPytania = (co = null) => { const f = odpowiedz; odpowiedz = null; pytanie.hidden = true; wyslij.hidden = false; if (f) f(co); };
  const zapytaj = (tekst, ...wybory) => new Promise((ok) => {
    bezPytania(); odpowiedz = ok; wyslij.hidden = true; pytanie.hidden = false;
    pytanie.replaceChildren(el('p', { textContent: tekst }), el('div', { className: 'wg-guziki' }, ...wybory.map(([napis, co], i) => el('button', { type: 'button', className: i ? 'guzik drugi' : 'guzik', textContent: napis, onclick: () => bezPytania(co) }))));
    pytanie.scrollIntoView({ block: 'nearest' }); pytanie.querySelector('button').focus({ preventScroll: true });
  });
  forma.addEventListener('input', () => bezPytania());
  const mb = Math.round(zajete(dane) / 1e6); // niżej 28e6 to sto zdjęć po 280 KB, tyle średnio zajmuje jedno z dużą i małą wersją
  sekcja.append(wybor, el('p', { textContent: `Zdjęcia zmniejszą się na tym urządzeniu, zanim trafią na GitHub. Oryginały zachowaj u siebie. ${dane.haslo ? '' : 'Album nie ma hasła, więc zobaczy je każdy, kto zna jego adres. '}Zajęte: ${mb} MB z ${Math.round(LIMIT / 1e6)} MB, zmieści się jeszcze około ${Math.max(0, Math.floor((LIMIT - zajete(dane)) / 28e6) * 100)} zdjęć.` }), ...rada, pliki, folder, forma, pasek, stan, stop);
  /* Podpowiedź, dokąd: folder o nazwie istniejącego albumu do tego albumu, folder z inną nazwą do nowego,
     a same zdjęcia tam, gdzie ostatnio z tego urządzenia, bo najczęściej się je dosyła. */
  const OSTATNI = 'album-wgrywanie';
  const podpowiedz = (nazwa) => {
    let i = -1;
    if (doAlbumu) i = dane.albumy.indexOf(doAlbumu); else if (nazwa) { const r = u.rozbierz(nazwa); i = dane.albumy.findIndex((a) => u.pasuje(a, r)); } else try { i = dane.albumy.findIndex((a) => a.pliki && a.pliki.id === localStorage.getItem(OSTATNI)); } catch { /* tryb prywatny */ }
    if (i >= 0 && !doAlbumu && !nazwa && innyRok(dane.albumy[i], wybrane.map((x) => x.czas))) i = -1; // zdjęcia z innego roku to pewnie inny album
    dokad.value = i < 0 ? '' : String(i); pola.el.hidden = i >= 0;
  };
  dokad.onchange = () => { pola.el.hidden = !!dokad.value; };

  let wybrane = [], trwa = false;
  async function przyjmijPliki(lista, nazwa) {
    const obrazy = [...lista].filter((f) => !f.name.startsWith('.') && (/^image\//.test(f.type) || OBRAZ.test(f.name)));
    if (!obrazy.length) { wybrane = []; forma.hidden = true; stan.textContent = 'Nie ma tu żadnych zdjęć.'; return; }
    stan.textContent = 'Oglądam pliki…';
    wybrane = await ulozone(obrazy);
    bezPytania();
    const n = nazwa ? u.rozbierz(nazwa) : { nazwa: '' }; pola.ustaw(n.rok ? n : { ...n, ...dataZdjec(wybrane.map((x) => x.czas)) });
    podpowiedz(nazwa);
    stan.textContent = ''; forma.hidden = false; wyslij.textContent = `Wgraj ${odmien(wybrane.length)}`;
    forma.scrollIntoView({ block: 'nearest' });
  }
  pliki.onchange = () => { przyjmijPliki(pliki.files, ''); };
  folder.onchange = () => { const f = folder.files[0]; przyjmijPliki(folder.files, f ? f.webkitRelativePath.split('/')[0] : ''); };
  if (komputer) {
    for (const z of ['dragenter', 'dragover']) wybor.addEventListener(z, (e) => { e.preventDefault(); wybor.classList.add('nad'); });
    wybor.addEventListener('dragleave', (e) => { if (!wybor.contains(e.relatedTarget)) wybor.classList.remove('nad'); });
    wybor.addEventListener('drop', async (e) => { e.preventDefault(); wybor.classList.remove('nad'); if (trwa || !u.mozna()) return; doAlbumu = null; try { const w = await zUpuszczonych(e.dataTransfer); await przyjmijPliki(w.pliki, w.folder); } catch { stan.textContent = 'Nie mogę odczytać tego folderu. Użyj przycisku „Wybierz folder”.'; } });
  }
  const przerwij = () => { if (trwa) { trwa = false; stan.textContent = 'Kończę zaczęte zdjęcia…'; } };
  stop.onclick = przerwij;
  const pilnuj = (e) => { e.preventDefault(); e.returnValue = ''; };

  forma.onsubmit = async (e) => {
    e.preventDefault();
    if (trwa || !wybrane.length) return;
    const stary = dokad.value && dane.albumy[+dokad.value]; let nowy = null;
    if (!stary) { try { nowy = { ...u.sprawdz(pola.wartosci()), zdjecia: null, filmy: [], wlasne: true }; } catch (b) { stan.textContent = b.message; pola.el.querySelector('input').focus(); return; } }
    const czasy = wybrane.map((x) => x.czas), zly = innyRok(stary || nowy, czasy);
    let doniego = stary, osobny = false;
    if (nowy) {
      const jest = dane.albumy.find((a) => u.pasuje(a, nowy));
      if (jest) { const o = await zapytaj(`Masz już album „${u.opis(jest)}”. Dodać te zdjęcia do niego czy zrobić osobny album?`, ['Dodaj do niego', 'tam'], ['Zrób osobny', 'osobny'], ['Wróć', null]); if (!o) return; if (o === 'tam') doniego = jest; else osobny = true; }
    }
    if (zly && !await zapytaj(`Te zdjęcia są z ${zly}, a album jest z ${(stary || nowy).rok}. Wgrać je tam mimo to?`, ['Wróć i popraw', null], ['Wgraj mimo to', 'tak'])) { (stary ? dokad : pola.el.querySelectorAll('input')[1]).focus(); return; }
    if (trwa) return;
    const znajdz = (d, id) => {
      let a = d.albumy.find((x) => x.pliki && x.pliki.id === id) || (doniego ? d.albumy.find((x) => u.tenSam(x, doniego)) : osobny ? null : d.albumy.find((x) => u.pasuje(x, nowy)));
      if (!a) { if (doniego) throw new Blad('Tego albumu już nie ma.'); a = JSON.parse(JSON.stringify(nowy)); d.albumy.push(a); }
      a.pliki = a.pliki || { id, f: [] };
      return a;
    };
    trwa = true; stop.hidden = pasek.hidden = false; pasek.max = wybrane.length; pasek.value = 0; addEventListener('beforeunload', pilnuj);
    let ekran = null; try { ekran = await navigator.wakeLock.request('screen'); } catch { /* ekran może zgasnąć */ }
    await u.zrob('', async () => {
      try {
        const w = await wgraj({
          otwarty: u.otwarty, dane: u.dane(), wybrane, znajdz, trwa: () => trwa,
          poPaczce: async (x, id) => { await u.przyjmij(x); try { localStorage.setItem(OSTATNI, id); } catch { /* tryb prywatny */ } }, powiedz: (t) => { stan.textContent = t; },
          postep: (n) => { pasek.value = n; if (trwa) stan.textContent = `Wgrywam ${n} z ${wybrane.length}… Nie zamykaj tej strony.`; }
        });
        const t = [trwa ? `Gotowe, wgrane: ${w.ile}.` : `Przerwane, wgrane: ${w.ile}. Żeby dokończyć, wybierz te same zdjęcia jeszcze raz.`];
        if (w.byly) t.push(`Pominięte, bo już są w tym albumie: ${w.byly}.`);
        if (w.zle.length) t.push(`Nie udało się odczytać: ${w.zle.slice(0, 5).join(', ')}${w.zle.length > 5 ? ` i ${w.zle.length - 5} innych` : ''}.`);
        if (w.pelno) t.push('Skończyło się miejsce na stronie.');
        if (w.ile) t.push('Tutaj zobaczysz je po zamknięciu ustawień, inni za kilka minut. Pomyłkę cofniesz w „Ostatnie wgrania”.');
        return t.join(' ');
      } finally { trwa = false; stop.hidden = pasek.hidden = true; removeEventListener('beforeunload', pilnuj); if (ekran) ekran.release().catch(() => {}); }
    });
    u.rysuj();
  };
  const dla = (a) => { if (!u.mozna()) return; sekcja.open = true; doAlbumu = a; pliki.click(); };
  return { el: sekcja, przerwij, dla };
}

// ---------- „Kopia zdjęć z Google” ----------
/* Przeglądarce Google nie daje plików zdjęć, więc kopiuje je skrypt na GitHubie (skrypt/zdjecia.mjs). Przycisk tylko zapisuje
   zlecenie w dane.json: taki zapis i tak uruchamia skrypt, więc klucz nie potrzebuje żadnych nowych uprawnień. */
export function sekcjaGoogle(u) {
  const dane = u.dane(), z = dane.albumy.filter((a) => a.zdjecia), sekcja = el('details', { className: 'synchronizacja' }, el('summary', { textContent: 'Zapas zdjęć z Google na GitHubie' }));
  if (!z.length) return '';
  let razem = 0, mam = 0;
  for (const a of z) { const bez = new Set([...(a.ukryte || []), ...(a.skasowane || [])]); for (const f of a.fotki || []) if (!bez.has(kluczFotki(f))) { razem++; if ((a.kopie || {})[kluczFotki(f)]) mam++; } }
  const w = dane.syncWynik, czeka = dane.sync && (!w || w.t < dane.sync), kiedy = (t) => new Date(t).toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' });
  const stan = [`Skopiowane: ${mam} z ${razem}.`];
  if (czeka) stan.push(`Zlecone ${kiedy(dane.sync)}, GitHub jeszcze nie skończył.${dane.haslo ? ' Jeśli trwa to dłużej niż pół godziny, sprawdź, czy hasło w sekrecie HASLO jest takie samo.' : ''}`);
  else if (w) stan.push(`Ostatnio ${kiedy(w.t)}, nowych: ${w.nowe}.${w.zle ? ` Nie udało się: ${w.zle}, spróbuj jeszcze raz.` : ''}${w.pelno ? ' Skończyło się miejsce.' : ''}`);
  sekcja.append(el('p', { textContent: 'GitHub pobierze zdjęcia z Twoich linków Google i zapisze je przy tych samych albumach. Bierze tylko te, których jeszcze nie ma. Układ stron i podpisy zostają, a zdjęcie skasowane potem w Google nie zniknie z albumu.' }),
    el('p', { className: 'wg-stan', textContent: stan.join(' ') }),
    el('button', { type: 'button', className: 'guzik', textContent: 'Synchronizuj', onclick: async () => {
      if (!u.mozna()) return;
      if (await u.zrob('Zlecam…', async () => { await u.przyjmij(await zapiszPliki(u.otwarty.surowy, [], (d) => { d.sync = Date.now(); })); return 'Zlecone. GitHub kopiuje w tle, zwykle kilka minut. Możesz zamknąć tę stronę.'; })) u.rysuj();
    } }));
  return sekcja;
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
    ...(!ma && zajete(u.dane()) ? [el('p', { textContent: 'Zdjęcia wgrane przed ustawieniem hasła trzeba potem zabezpieczyć osobno. Samo hasło nie ukryje ich przed kimś, kto wcześniej zajrzał do repozytorium.' })] : []),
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
