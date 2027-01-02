/* Dociąga zdjęcia z udostępnionych albumów Google do dane.json, a gdy w ustawieniach zlecono „Synchronizuj”, kopiuje też
   same pliki zdjęć, zaszyfrowane, do zdjecia/. Uruchamia go GitHub po każdej zmianie albumu, bo przeglądarka nie może sama
   czytać Zdjęć Google. Przy okazji poprawia pliki wysłanych albumów (wyslane/) i kasuje te, do których nic już nie prowadzi.
   Zapis do repozytorium też jest tutaj: kopiowanie trwa, a w tym czasie ktoś może zmienić album, więc wynik nakładamy
   zawsze na najnowszy dane.json.
   Repozytorium i dzienniki są publiczne, więc skrypt niczego z albumu nie wypisuje, poza liczbami. */
import { readFile, writeFile, readdir, mkdir, unlink, appendFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { webcrypto as krypto } from 'node:crypto';
import { odszyfruj, zaszyfruj } from './aktualizuj.mjs';
import { fotkiZdjec, kopiaAlbumu, scalFotki, kluczFotki, zajete, LIMIT, porownaj } from '../js/zloz.mjs';

const PLIK = new URL('../dane.json', import.meta.url), WYSLANE = new URL('../wyslane/', import.meta.url), PROBA = process.env.PROBA === 'true';
const git = (args, input) => execFileSync('git', args, { cwd: new URL('..', import.meta.url), input, encoding: 'utf8', maxBuffer: 1e8 }).trim();
const czekaj = (ms) => new Promise((r) => setTimeout(r, ms));
const PACZKA = 60, NARAZ = 4;

async function otworz() {
  const paczka = JSON.parse(await readFile(PLIK, 'utf8'));
  for (const haslo of [process.env.HASLO, ' ']) if (haslo) { try { return { paczka, haslo, dane: await odszyfruj(paczka, haslo) }; } catch { /* następne */ } } // sekret można ustawić przed włączeniem hasła albo po nim
  return null;
}
const start = await otworz();
if (!start) { console.log('::warning::Album ma hasło, a sekretu HASLO brakuje albo jest inny. Zdjęcia z linków Google nie są dociągane.'); process.exit(0); }

// ---------- listy zdjęć z Google ----------
const listy = new Map(); let bledy = 0;
for (const a of start.dane.albumy.filter((x) => x.zdjecia)) {
  try {
    const o = await fetch(a.zdjecia, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) });
    const fotki = o.ok ? fotkiZdjec(await o.text()) : [];
    if (!fotki.length) bledy++; // nieudany odczyt nie kasuje zdjęć, które już są
    listy.set(a.zdjecia, { fotki, dlugi: o.url.includes('/share/') ? o.url : '' }); // z „dlugi” składa się odnośnik do pojedynczego zdjęcia
  } catch { bledy++; }
}
console.log(`Albumy ze zdjęciami bez odpowiedzi: ${bledy}.`);

// ---------- pliki zdjęć ----------
async function pobierz(kod, rozmiar) {
  for (let proba = 0; proba < 3; proba++) {
    for (const r of [`${rozmiar}-rw`, rozmiar]) { // „-rw” to WebP, mniejszy od JPEG
      try {
        const o = await fetch(`https://lh3.googleusercontent.com/pw/${kod}=${r}`, { signal: AbortSignal.timeout(60000) }), b = o.ok && new Uint8Array(await o.arrayBuffer());
        if (b && b.length > 100 && ((b[0] === 0xFF && b[1] === 0xD8) || (b[0] === 82 && b[1] === 73))) return b; // tylko JPEG i WebP, bo takie zna js/pliki.js
      } catch { /* następna próba */ }
    }
    await czekaj(1500 * (proba + 1));
  }
  return null;
}
// ten sam zapis, co przy wgrywaniu z przeglądarki (js/wgrywanie.mjs): mała wersja z numerem 1, duża z numerem 2
async function skopiuj(kod) {
  const mala = await pobierz(kod, 'w640'), duza = mala && await pobierz(kod, 'w2048-h2048');
  if (!duza) return null;
  const k = krypto.getRandomValues(new Uint8Array(32)), klucz = await krypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt']);
  const zamknij = async (b, nr) => { const iv = new Uint8Array(12); iv[11] = nr; return Buffer.from(await krypto.subtle.encrypt({ name: 'AES-GCM', iv }, klucz, b)); };
  const a = await zamknij(mala, 1), b = await zamknij(duza, 2);
  let id; do { id = Buffer.from(krypto.getRandomValues(new Uint8Array(16))).toString('base64url'); } while (!/^[a-zA-Z0-9]/.test(id));
  return { wpis: [id, Buffer.from(k).toString('base64url'), a.length, b.length], bajty: Buffer.concat([a, b]) };
}
if (PROBA) {
  const fotki = [...listy.values()].flatMap((l) => l.fotki); let dobre = 0, suma = 0;
  const probka = fotki.filter((_, i) => i % Math.max(1, Math.floor(fotki.length / 6)) === 0).slice(0, 6);
  for (const z of probka) { const w = await skopiuj(z[0]); if (w) { dobre++; suma += w.bajty.length; } }
  console.log(`Próba: albumów ${listy.size}, zdjęć ${fotki.length}, pobrane ${dobre} z ${probka.length}, średnio ${Math.round(suma / (dobre || 1) / 1024)} KB.`);
  process.exit(dobre === probka.length ? 0 : 1);
}

// ---------- zapis ----------
// lata, z których są zdjęcia albumu; miesiąc tylko wtedy, gdy wszystkie są z tego samego
function okres(fotki) {
  const d = fotki.filter((z) => z[4]).map((z) => new Date(z[4])), lata = d.map((x) => x.getUTCFullYear()).sort((x, y) => x - y), m = new Set(d.map((x) => x.getUTCMonth() + 1));
  if (!lata.length) return {};
  const od = lata[0], koniec = lata[lata.length - 1];
  return { rok: String(od), rokDo: koniec > od ? String(koniec) : '', miesiac: koniec === od && m.size === 1 ? [...m][0] : 0 };
}
// nakłada na dane to, co przyszło z Google, i gotowe kopie; zwraca pliki do dopisania i do skasowania
function naloz(dane, kopie, wynik) {
  const dopisz = [], skasuj = [];
  for (const a of dane.albumy) {
    const l = a.zdjecia && listy.get(a.zdjecia);
    if (l && l.fotki.length) a.fotki = scalFotki(a, l.fotki);
    if (l && l.dlugi) a.dlugi = l.dlugi;
    if (a.rokZeZdjec && l && l.fotki.length) { if (!a.rok) Object.assign(a, okres(a.fotki)); delete a.rokZeZdjec; } // rok zamiast wpisanego ręcznie; wpisanego nigdy nie zmieniamy
    for (const x of a.zdjecia ? kopie.filter((y) => y.album === a.zdjecia) : []) if (!(a.kopie || {})[x.klucz]) { a.kopie = { ...a.kopie, [x.klucz]: x.wpis }; dopisz.push(x); }
    if (!a.kopie) continue;
    // skasowane na dobre z albumu albo ukryte i usunięte w Google: kopia nie jest już potrzebna
    const sa = new Set((a.fotki || []).map(kluczFotki)), skasowane = new Set(a.skasowane || []);
    for (const [k, w] of Object.entries(a.kopie)) if (!sa.has(k) || skasowane.has(k)) { skasuj.push(w[0]); delete a.kopie[k]; }
    if (!Object.keys(a.kopie).length) delete a.kopie;
  }
  dane.albumy.sort(porownaj);
  if (wynik) dane.syncWynik = wynik;
  return { dopisz, skasuj };
}
const aes = (k) => krypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function poprawWyslane(dane) { // ten sam zapis, co w przeglądarce (AES-GCM losowym kluczem z linku)
  const potrzebne = new Set();
  for (const a of dane.albumy.filter((x) => x.link && /^[\w-]+$/.test(x.link.id))) {
    const plik = new URL(`${a.link.id}.json`, WYSLANE), kopia = JSON.stringify(kopiaAlbumu(dane, a)), klucz = await aes(a.link.k);
    potrzebne.add(`${a.link.id}.json`);
    try {
      const p = JSON.parse(await readFile(plik, 'utf8'));
      if (new TextDecoder().decode(await krypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(p.iv, 'base64') }, klucz, Buffer.from(p.dane, 'base64'))) === kopia) continue;
    } catch { /* brak pliku albo uszkodzony */ }
    const iv = krypto.getRandomValues(new Uint8Array(12));
    const tresc = await krypto.subtle.encrypt({ name: 'AES-GCM', iv }, klucz, new TextEncoder().encode(kopia));
    await mkdir(WYSLANE, { recursive: true });
    await writeFile(plik, `${JSON.stringify({ v: 1, iv: Buffer.from(iv).toString('base64'), dane: Buffer.from(tresc).toString('base64') })}\n`);
  }
  // link trafia do dane.json przed plikiem, więc plik bez linku jest naprawdę niepotrzebny
  for (const n of await readdir(WYSLANE).catch(() => [])) if (n.endsWith('.json') && !potrzebne.has(n)) await unlink(new URL(n, WYSLANE));
}
async function zapisz(kopie, wynik) {
  for (let proba = 1; ; proba++) {
    git(['fetch', '-q', 'origin', 'main']); git(['reset', '-q', '--hard', 'origin/main']); git(['clean', '-fdq', 'wyslane']);
    const teraz = await otworz();
    if (!teraz) throw new Error('hasło zmieniło się w trakcie');
    const { paczka, haslo, dane } = teraz, przed = JSON.stringify(dane), { dopisz, skasuj } = naloz(dane, kopie, wynik);
    if (JSON.stringify(dane) !== przed) await writeFile(PLIK, `${JSON.stringify(await zaszyfruj(dane, haslo, Buffer.from(paczka.sol, 'base64')))}\n`);
    await poprawWyslane(dane);
    git(['add', '-A', '--', 'dane.json']);
    if ((await readdir(WYSLANE).catch(() => [])).length || git(['ls-files', 'wyslane'])) git(['add', '-A', '--', 'wyslane']);
    // wprost do indeksu: katalogu zdjecia/ nie ma na dysku, bo bywa duży
    for (const x of dopisz) git(['update-index', '--add', '--cacheinfo', `100644,${x.sha},zdjecia/${x.wpis[0]}.bin`]);
    for (const id of skasuj) git(['update-index', '--force-remove', `zdjecia/${id}.bin`]);
    if (!git(['diff', '--cached', '--name-only'])) return dane;
    git(['commit', '-qm', 'Aktualizacja albumu']);
    try { git(['push', '-q', 'origin', 'HEAD:main']); } catch (b) { if (proba >= 6) throw b; await czekaj(2000 * proba); continue; } // ktoś zapisał w międzyczasie
    if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'zmiany=1\n');
    return dane;
  }
}

let dane = await zapisz([], null);
if (dane.sync) {
  const brakujace = [];
  for (const a of dane.albumy.filter((x) => x.zdjecia)) {
    const bez = new Set([...(a.ukryte || []), ...(a.skasowane || [])]);
    for (const z of a.fotki || []) if (/^[\w-]+$/.test(z[0]) && !bez.has(kluczFotki(z)) && !(a.kopie || {})[kluczFotki(z)]) brakujace.push({ album: a.zdjecia, klucz: kluczFotki(z), kod: z[0] });
  }
  let miejsce = LIMIT - zajete(dane), nowe = 0, zle = 0, pelno = false;
  for (let i = 0; i < brakujace.length && !pelno; i += PACZKA) {
    const czesc = brakujace.slice(i, i + PACZKA), gotowe = []; let n = 0;
    await Promise.all(Array.from({ length: NARAZ }, async () => {
      while (n < czesc.length && !pelno) {
        const x = czesc[n++], w = await skopiuj(x.kod);
        if (!w) { zle++; continue; }
        if (w.bajty.length > miejsce) { pelno = true; break; }
        miejsce -= w.bajty.length;
        gotowe.push({ ...x, wpis: w.wpis, sha: git(['hash-object', '-w', '--stdin'], w.bajty) });
      }
    }));
    nowe += gotowe.length;
    if (gotowe.length) await zapisz(gotowe, null); // po kawałku: przerwane kopiowanie nie zaczyna się od zera
    if (!nowe && zle >= 20) { zle = brakujace.length; break; } // Google nic nie oddaje, dalej nie ma po co
  }
  if (brakujace.length || !dane.syncWynik || dane.syncWynik.t < dane.sync) await zapisz([], { t: Date.now(), nowe, zle, pelno: pelno ? 1 : 0 });
  console.log(`Kopia zdjęć z Google: nowych ${nowe}, nieudanych ${zle}${pelno ? ', skończyło się miejsce' : ''}.`);
}
