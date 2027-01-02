/* Dociąga zdjęcia z udostępnionych albumów Google do dane.json. Uruchamia go GitHub po każdej zmianie albumu,
   bo przeglądarka nie może sama czytać Zdjęć Google. Działa na tym, co już jest w dane.json.
   Przy okazji poprawia pliki wysłanych albumów (wyslane/) i kasuje te, do których nic już nie prowadzi.
   Repozytorium jest publiczne, więc skrypt niczego z albumu nie wypisuje. */
import { readFile, writeFile, readdir, mkdir, unlink } from 'node:fs/promises';
import { webcrypto as krypto } from 'node:crypto';
import { odszyfruj, zaszyfruj } from './aktualizuj.mjs';
import { fotkiZdjec, kopiaAlbumu } from '../js/zloz.mjs';

const PLIK = new URL('../dane.json', import.meta.url), paczka = JSON.parse(await readFile(PLIK, 'utf8'));
let haslo, dane = null; // sekret można ustawić przed włączeniem hasła w albumie albo po nim
for (haslo of [process.env.HASLO, ' ']) if (haslo) { try { dane = await odszyfruj(paczka, haslo); break; } catch { /* następne */ } }
if (!dane) { console.log('::warning::Album ma hasło, a sekretu HASLO brakuje albo jest inny. Zdjęcia z linków Google nie są dociągane.'); process.exit(0); }
const przed = JSON.stringify(dane);
let bledy = 0;
for (const a of dane.albumy.filter((x) => x.zdjecia)) {
  try {
    const o = await fetch(a.zdjecia, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) });
    const fotki = o.ok ? fotkiZdjec(await o.text()) : [];
    if (fotki.length) a.fotki = fotki; else bledy++; // nieudany odczyt nie kasuje zdjęć, które już są
    if (o.url.includes('/share/')) a.dlugi = o.url; // z niego składa się odnośnik do pojedynczego zdjęcia
  } catch { bledy++; }
}
if (JSON.stringify(dane) !== przed) await writeFile(PLIK, `${JSON.stringify(await zaszyfruj(dane, haslo, Buffer.from(paczka.sol, 'base64')))}\n`);

// ---------- wysłane albumy: ten sam zapis, co w przeglądarce (AES-GCM losowym kluczem z linku) ----------
const WYSLANE = new URL('../wyslane/', import.meta.url), potrzebne = new Set();
const aes = (k) => krypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), 'AES-GCM', false, ['encrypt', 'decrypt']);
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
console.log(`Albumy ze zdjęciami bez odpowiedzi: ${bledy}.`);
