/* Album bez internetu i szybszy start. Pliki albumu leżą w pamięci z numerem wersji: nowa wersja pobiera je od nowa
   i kasuje stare. Lista albumów (dane.json) idzie najpierw z sieci, a z pamięci tylko wtedy, gdy sieci nie ma.
   Obejrzane zdjęcia zostają na urządzeniu do limitu, najdawniej oglądane wypadają pierwsze. */
const WERSJA = 66;
const P = 'album-rodzinny-', SKORUPA = `${P}pliki-${WERSJA}`, DANE = `${P}dane`, ZDJECIA = `${P}zdjecia`;
const LIMIT = { jawne: 1500, zakryte: 400 }; // „zakrytą” odpowiedź (bez zgody Google na odczyt) Chrome liczy po kilka MB, więc trzymamy ich mniej
const V = `?v=${WERSJA}`;
const css = ['album', 'ogladanie', 'strona', 'ozdabianie', 'wyslij', 'narzedzia', 'ustawienia'].map((n) => `css/${n}.css${V}`);
const js = ['brama.js', 'krypto.js', 'pliki.js', 'zblizenie.js', 'silnik.js', 'album.js', 'lupka.js', 'ozdabianie.js', 'narzedzia.js', 'pokaz.js', 'zapis.mjs', 'zloz.mjs', 'glos.mjs', 'ustawienia.mjs', 'odswiez.mjs', 'wyslij.mjs', 'kopia.mjs', 'wgrywanie.mjs', 'wgrania.mjs'].map((n) => `js/${n}${V}`);
const czcionki = ['amatic-sc:700', 'caveat:400', 'dancing-script:400', 'mynerve:400', 'oooh-baby:400', 'patrick-hand:400'].flatMap((c) => { const [n, w] = c.split(':'); return ['latin', 'latin-ext'].map((z) => `czcionki/${n}-${z}-${w}-normal.woff2`); });
const grafika = ['buzki.svg', 'mis.webp', 'okladka-papier.webp', 'papier.webp', 'pergamin.webp', 'pociag.svg', 'prosiaki.svg', 'raczki.svg', 'stol.webp'].map((n) => `grafika/${n}`);
const ikony = ['ikona/ikona-64.png?v=4', 'ikona/ikona-180.png?v=4', 'ikona/manifest.webmanifest?v=4'];

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const strona = await fetch('./', { cache: 'no-cache' });
  // tuż po publikacji serwer może jeszcze oddać starą stronę: wtedy nic nie zmieniamy, przeglądarka spróbuje przy następnym wejściu
  if (!strona.ok || !(await strona.clone().text()).includes(`js/brama.js${V}`)) throw new Error('strona w innej wersji');
  const c = await caches.open(SKORUPA);
  await c.addAll([...css, ...js, ...czcionki, ...grafika, ...ikony].map((a) => new Request(a, { cache: 'no-cache' })));
  await c.put('./', strona);
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith(`${P}pliki-`) && n !== SKORUPA) await caches.delete(n);
  await self.clients.claim();
})()));

const zCzasem = (obietnica, ms) => Promise.race([obietnica, new Promise((_, zle) => setTimeout(() => zle(new Error('czas')), ms))]);
// sieć, a po jej braku albo zbyt długim czekaniu pamięć; spóźniona odpowiedź i tak trafi do pamięci
async function najpierwSiec(e, nazwa, klucz, ms, zapisuj) {
  const c = await caches.open(nazwa);
  const siec = fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' }).then(async (o) => { if (zapisuj) { if (o.ok) await c.put(klucz, o.clone()).catch(() => {}); else if (o.status === 404) await c.delete(klucz); } return o; });
  e.waitUntil(siec.catch(() => {}));
  try { const o = await zCzasem(siec, ms); if (o.ok || o.status === 404) return o; return (await c.match(klucz)) || o; } catch { return (await c.match(klucz)) || siec; }
}
async function plik(r) {
  const c = await caches.open(SKORUPA), jest = await c.match(r);
  if (jest) return jest;
  try { return await fetch(r); } catch (b) { const inny = await c.match(r, { ignoreSearch: true }); if (inny) return inny; throw b; }
}

// ---------- zdjęcia ----------
let jawnie = null, ruszone = new Set(), sprzatam = null, nowych = 0; // jawnie: czy serwer pozwala czytać odpowiedź
async function zSieci(adres, r) {
  if (r.url.startsWith(self.location.origin)) { // kawałek zaszyfrowanego zdjęcia: odpowiedzi częściowej (206) pamięć nie przyjmuje
    const o = await fetch(r); return o.ok ? new Response(await o.arrayBuffer()) : o;
  }
  const host = new URL(adres).host, opcje = { referrerPolicy: 'no-referrer', credentials: 'omit' }, c = await caches.open(DANE);
  if (!jawnie) jawnie = (async () => { const o = await c.match('./serwery-zdjec'); return o ? o.json() : {}; })().catch(() => ({}));
  const zna = await jawnie;
  if (zna[host] !== false) try { const o = await fetch(adres, { ...opcje, mode: 'cors' }); zna[host] = true; return o; } catch { /* brak sieci albo brak zgody: rozstrzyga druga próba */ }
  const o = await fetch(adres, { ...opcje, mode: 'no-cors' });
  if (zna[host] === undefined) { zna[host] = false; c.put('./serwery-zdjec', new Response(JSON.stringify(zna))).catch(() => {}); }
  return o;
}
async function posprzataj(c) {
  const k = await c.keys(), zna = (await jawnie) || {}; let max = Object.values(zna).includes(false) ? LIMIT.zakryte : LIMIT.jawne;
  try { const m = await navigator.storage.estimate(); if (m.usage > m.quota * .6) max = Math.min(max, Math.floor(k.length * .7)); } catch { /* sam limit liczby */ }
  for (const r of k.slice(0, Math.max(0, k.length - max))) await c.delete(r);
}
async function zdjecie(e) {
  const adres = e.request.url, c = await caches.open(ZDJECIA), jest = await c.match(adres);
  if (jest) {
    // obejrzane znowu: na koniec kolejki do usunięcia (raz na uruchomienie, żeby nie męczyć dysku)
    if (!ruszone.has(adres)) { ruszone.add(adres); const kopia = jest.clone(); e.waitUntil(c.keys().then(async (k) => { if (k.length > 250) { await c.delete(adres); await c.put(adres, kopia); } }).catch(() => {})); }
    return jest;
  }
  try {
    const o = await zSieci(adres, e.request);
    if (o.ok || o.type === 'opaque') {
      const kopia = o.clone(), czas = nowych++ % 15 === 0; ruszone.add(adres);
      e.waitUntil((async () => {
        try { await c.put(adres, kopia); } catch { const k = await c.keys(); for (const r of k.slice(0, Math.ceil(k.length / 3))) await c.delete(r); }
        if (czas) await (sprzatam = sprzatam || posprzataj(c).finally(() => { sprzatam = null; }));
      })().catch(() => {}));
    }
    return o;
  } catch (b) { // bez internetu: to samo zdjęcie w innej wielkości, jeśli jest
    const baza = adres.replace(/[=?][^=?/]*(=[^/]*)?$/, '');
    const inne = (await c.keys()).filter((r) => r.url.startsWith(baza) && /^[=?]/.test(r.url.slice(baza.length)));
    const szer = (r) => +(r.url.match(/=w(\d+)/) || [0, 0])[1];
    if (inne.length) return c.match(inne.sort((x, y) => szer(y) - szer(x))[0]);
    throw b;
  }
}
// małe miniatury z paska i wielkie pliki do druku nie zajmują miejsca w pamięci
const doZapamietania = (u) => { if (u.host === 'i.ytimg.com') return /\/hqdefault\.jpg$/.test(u.pathname); const m = u.pathname.match(/^\/pw\/[\w-]+=w(\d+)(-h\d+)?$/); return !!m && +m[1] > 200 && (+m[1] <= 1280 || !!m[2]); };

self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.host === 'lh3.googleusercontent.com' || u.host === 'i.ytimg.com') {
    if (r.mode !== 'no-cors') return; // kopia zapasowa pobiera oryginały sama
    if (doZapamietania(u)) e.respondWith(zdjecie(e));
    else if (u.host !== 'i.ytimg.com' && !navigator.onLine) e.respondWith(zdjecie(e)); // pasek stron bez internetu
    return;
  }
  const korzen = new URL('./', self.location).href;
  if (!r.url.startsWith(korzen)) return;
  const s = u.pathname.slice(new URL(korzen).pathname.length);
  if (r.mode === 'navigate') { if (!s || s === 'index.html') e.respondWith(najpierwSiec(e, SKORUPA, './', 2500, false)); return; }
  if (s === 'dane.json') return e.respondWith(najpierwSiec(e, DANE, 'dane.json', 5000, true));
  if (/^wyslane\/[\w-]+\.json$/.test(s)) return e.respondWith(najpierwSiec(e, DANE, s, 8000, true));
  if (/^zdjecia\/[\w-]+\.bin$/.test(s)) return e.respondWith(zdjecie(e));
  if (/^(css|js|czcionki|grafika|ikona)\//.test(s)) e.respondWith(plik(r));
});
