/* Szyfruje zdjęcie na okładkę: node skrypt/okladka.mjs zdjecie.webp
   Uruchom po aktualizuj.mjs, z tym samym hasłem (HASLO). Wynik to okladka.bin: 12 bajtów iv i szyfrogram.
   Samego zdjęcia nie wkładaj do repozytorium, bo jest publiczne. */
import { readFile, writeFile } from 'node:fs/promises';
import { webcrypto as krypto } from 'node:crypto';
import { klucz, odszyfruj } from './aktualizuj.mjs';
const p = JSON.parse(await readFile(new URL('../dane.json', import.meta.url), 'utf8'));
const haslo = process.env.HASLO || '';
await odszyfruj(p, haslo).catch(() => { console.error('To hasło nie pasuje do dane.json.'); process.exit(1); });
const iv = krypto.getRandomValues(new Uint8Array(12));
const tresc = await krypto.subtle.encrypt({ name: 'AES-GCM', iv }, await klucz(haslo, Buffer.from(p.sol, 'base64'), p.iteracje), await readFile(process.argv[2]));
await writeFile(new URL('../okladka.bin', import.meta.url), Buffer.concat([iv, Buffer.from(tresc)]));
console.log('Okładka zaszyfrowana.');
