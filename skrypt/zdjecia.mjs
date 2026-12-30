/* Dociąga zdjęcia z udostępnionych albumów Google do dane.json. Uruchamia go GitHub po każdej zmianie albumu,
   bo przeglądarka nie może sama czytać Zdjęć Google. Działa na tym, co już jest w dane.json.
   Repozytorium jest publiczne, więc skrypt niczego z albumu nie wypisuje. */
import { readFile, writeFile } from 'node:fs/promises';
import { odszyfruj, zaszyfruj } from './aktualizuj.mjs';
import { fotkiZdjec } from '../js/zloz.mjs';

const PLIK = new URL('../dane.json', import.meta.url), haslo = process.env.HASLO || ' ';
const paczka = JSON.parse(await readFile(PLIK, 'utf8')), dane = await odszyfruj(paczka, haslo), przed = JSON.stringify(dane);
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
console.log(`Albumy ze zdjęciami bez odpowiedzi: ${bledy}.`);
