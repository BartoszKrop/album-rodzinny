/* Aktualizuje album: czyta linki, pobiera tytuły z YouTube, szyfruje wszystko hasłem i zapisuje dane.json.

   Linki:  zmienna PLAYLISTY albo plik playlisty.txt (jeden album w wierszu).
           Link do albumu w Zdjęciach Google może stać w osobnym wierszu: skrypt odczyta jego nazwę
           i dołączy go do playlisty o tej samej nazwie. Bez pary powstaje album z samymi zdjęciami.
   Hasło:  zmienna HASLO albo pytanie w terminalu.

   Repozytorium jest publiczne, więc skrypt nigdy nie wypisuje linków, tytułów ani hasła. */
import { readFile, writeFile } from 'node:fs/promises';
import { webcrypto as krypto } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { zlozAlbum, porownaj, polaczZdjecia, nazwaZdjec, fotkiZdjec, przeniesPola } from '../js/zloz.mjs';

const PLIK = new URL('../dane.json', import.meta.url);
const LISTA = new URL('../playlisty.txt', import.meta.url);
const ITERACJE = 600000;
const NAGLOWKI = {
  'Accept-Language': 'pl,en;q=0.8',
  'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
  Cookie: 'SOCS=CAI' // pomija stronę ze zgodą na ciasteczka, którą YouTube pokazuje w Europie
};
class Blad extends Error {}

// ---------- linki ----------
export function czytajLinki(tekst) {
  return tekst.split('\n').map((w) => w.trim()).filter((w) => w && !w.startsWith('#')).map((wiersz, i) => {
    const wynik = { nr: i + 1, zdjecia: null };
    for (const kawalek of wiersz.split(/\s+/)) {
      let u; try { u = new URL(kawalek); } catch { throw new Blad(`Wiersz ${i + 1}: to nie wygląda na link.`); }
      const host = u.hostname.replace(/^(www|m|music|studio)\./, '');
      if (host === 'youtube.com' || host === 'youtu.be') {
        const lista = u.searchParams.get('list') || (u.pathname.match(/^\/playlist\/([\w-]+)/) || [])[1];
        const film = host === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v');
        if (lista && /^[\w-]+$/.test(lista)) wynik.lista = lista;
        else if (film && /^[\w-]{11}$/.test(film)) wynik.film = film;
      } else if (host === 'photos.app.goo.gl' || host === 'photos.google.com') wynik.zdjecia = u.href;
      else throw new Blad(`Wiersz ${i + 1}: obsługuję tylko linki do YouTube i Zdjęć Google.`);
    }
    if (!wynik.lista && !wynik.film && !wynik.zdjecia) throw new Blad(`Wiersz ${i + 1}: brakuje linku do playlisty na YouTube.`);
    return wynik;
  });
}

// ---------- YouTube ----------
async function pobierz(url, opcje = {}, kto = 'YouTube') {
  let o;
  try { o = await fetch(url, { ...opcje, headers: { ...NAGLOWKI, ...opcje.headers }, signal: AbortSignal.timeout(30000) }); }
  catch { throw new Blad(`nie udało się połączyć z ${kto}`); }
  if (!o.ok) throw new Blad(o.status === 429 ? `${kto}: chwilowa odmowa, spróbuj za godzinę` : `${kto}: serwer odpowiedział błędem ${o.status}`);
  return o;
}
function* szukaj(obiekt, klucz) {
  if (!obiekt || typeof obiekt !== 'object') return;
  if (Object.hasOwn(obiekt, klucz)) yield obiekt[klucz];
  for (const v of Object.values(obiekt)) yield* szukaj(v, klucz);
}
const napis = (t) => (t ? t.simpleText ?? t.content ?? (t.runs || []).map((r) => r.text).join('') : '');

export function filmyZOdpowiedzi(json) {
  const filmy = [];
  for (const r of szukaj(json, 'playlistVideoRenderer')) if (r.videoId) filmy.push({ yt: r.videoId, tytul: napis(r.title), czas: napis(r.lengthText) });
  if (filmy.length) return filmy;
  for (const r of szukaj(json, 'lockupViewModel')) { // nowszy wygląd strony playlisty
    if (!/^[\w-]{11}$/.test(r.contentId || '')) continue;
    const czas = [...szukaj(r.contentImage, 'text')].find((t) => typeof t === 'string' && /^[\d:]+$/.test(t));
    filmy.push({ yt: r.contentId, tytul: napis(r.metadata?.lockupMetadataViewModel?.title), czas: czas || '' });
  }
  return filmy;
}
function dalszyCiag(json) {
  for (const c of szukaj(json, 'continuationItemRenderer')) for (const k of szukaj(c, 'continuationCommand')) if (k.token) return k.token;
  return null;
}
async function pobierzPlayliste(id) {
  const html = await (await pobierz(`https://www.youtube.com/playlist?list=${id}&hl=pl`)).text();
  const m = html.match(/ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s);
  if (!m) throw new Blad('YouTube nie pokazał playlisty');
  let json = JSON.parse(m[1]);
  const nazwa = napis([...szukaj(json, 'playlistMetadataRenderer')][0]?.title) || [...szukaj(json, 'playlistMetadataRenderer')][0]?.title || '';
  const filmy = filmyZOdpowiedzi(json);
  const wersja = (html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/) || [])[1];
  for (let token = dalszyCiag(json), i = 0; token && wersja && i < 30; i++) { // playlisty dłuższe niż 100 filmów
    json = await (await pobierz('https://www.youtube.com/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: wersja, hl: 'pl' } }, continuation: token })
    })).json();
    const nowe = filmyZOdpowiedzi(json); if (!nowe.length) break;
    filmy.push(...nowe); token = dalszyCiag(json);
  }
  if (!filmy.length) throw new Blad('playlista jest pusta, prywatna albo link jest niepełny. Ustaw ją jako niepubliczną i skopiuj link przyciskiem „Udostępnij”');
  return { nazwa, filmy: [...new Map(filmy.map((f) => [f.yt, f])).values()] };
}
async function pobierzFilm(id) {
  const o = await (await pobierz(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`)).json();
  return { nazwa: '', filmy: [{ yt: id, tytul: o.title, czas: '' }] };
}

// Odcisk obrazka trafia do adresu miniatury, więc po jej zmianie na YouTube przeglądarka nie pokaże starej z pamięci.
async function odciskMiniatury(yt) {
  const o = await pobierz(`https://i.ytimg.com/vi/${yt}/hqdefault.jpg?n=${Date.now()}`);
  return Buffer.from(await krypto.subtle.digest('SHA-256', await o.arrayBuffer())).toString('hex').slice(0, 8);
}

// ---------- Zdjęcia Google: nazwa i adresy zdjęć z udostępnionego albumu ----------
async function pobierzZdjecia(url) {
  const html = await (await pobierz(url, {}, 'Zdjęcia Google')).text(), nazwa = nazwaZdjec(html), fotki = fotkiZdjec(html);
  if (!nazwa) throw new Blad('nie widzę nazwy albumu w Zdjęciach Google. Sprawdź, czy udostępnianie linkiem jest włączone, albo wklej ten link w wierszu playlisty, po spacji');
  if (!fotki.length) console.log('Uwaga: nie widzę zdjęć w jednym z albumów, zostaje sam odnośnik.');
  return { nazwa, zdjecia: url, fotki };
}

// ---------- szyfrowanie: PBKDF2-SHA256 i AES-256-GCM, to samo robi przeglądarka w js/brama.js ----------
const b64 = (b) => Buffer.from(b).toString('base64');
export async function klucz(haslo, sol, iteracje) {
  const m = await krypto.subtle.importKey('raw', new TextEncoder().encode(haslo.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return krypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sol, iterations: iteracje }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function zaszyfruj(dane, haslo, sol = krypto.getRandomValues(new Uint8Array(16))) {
  const iv = krypto.getRandomValues(new Uint8Array(12));
  const tresc = await krypto.subtle.encrypt({ name: 'AES-GCM', iv }, await klucz(haslo, sol, ITERACJE), new TextEncoder().encode(JSON.stringify(dane)));
  return { v: 1, iteracje: ITERACJE, sol: b64(sol), iv: b64(iv), dane: b64(tresc) };
}
export async function odszyfruj(p, haslo) {
  const z = (t) => Buffer.from(t, 'base64');
  return JSON.parse(new TextDecoder().decode(await krypto.subtle.decrypt({ name: 'AES-GCM', iv: z(p.iv) }, await klucz(haslo, z(p.sol), p.iteracje), z(p.dane))));
}

// ---------- całość ----------
async function main() {
  const tekst = process.env.PLAYLISTY || await readFile(LISTA, 'utf8').catch(() => '');
  const linki = czytajLinki(tekst);
  if (!linki.length) throw new Blad('Brakuje linków. Wpisz je do sekretu PLAYLISTY albo do pliku playlisty.txt.');
  let haslo = process.env.HASLO;
  if (!haslo && process.stdin.isTTY) {
    const r = createInterface({ input: process.stdin, output: process.stdout });
    haslo = (await r.question('Hasło do albumu: ')).trim(); r.close();
  }
  // Jedna spacja oznacza album bez pytania o hasło: strona sama jej próbuje.
  if (!haslo || (haslo !== ' ' && haslo.length < 4)) throw new Blad('Brakuje hasła do albumu albo jest za krótkie (sekret HASLO).');

  const albumy = [], osobne = [];
  for (const l of linki) {
    try {
      if (!l.lista && !l.film) { osobne.push(await pobierzZdjecia(l.zdjecia)); continue; }
      const z = l.zdjecia ? await pobierzZdjecia(l.zdjecia) : {};
      albumy.push(zlozAlbum({ lista: l.lista, zdjecia: l.zdjecia, fotki: z.fotki, ...(l.lista ? await pobierzPlayliste(l.lista) : await pobierzFilm(l.film)) })); }
    catch (e) { throw new Blad(`Wiersz ${l.nr}: ${e instanceof Blad ? e.message : 'nie rozumiem odpowiedzi serwera'}.`); }
  }
  await Promise.all(albumy.flatMap((a) => a.filmy).map(async (f) => { f.m = await odciskMiniatury(f.yt); }));
  polaczZdjecia(albumy, osobne);
  albumy.sort(porownaj);
  const dane = { tytul: 'Album rodzinny', haslo: haslo === ' ' ? undefined : 1, albumy };

  // Ta sama sól przy tym samym haśle: zapamiętane urządzenia rodziny nie muszą go wpisywać ponownie.
  let sol;
  try {
    const stare = JSON.parse(await readFile(PLIK, 'utf8'));
    let d;
    try { d = await odszyfruj(stare, haslo); sol = Buffer.from(stare.sol, 'base64'); }
    catch { d = await odszyfruj(stare, ' '); } // właśnie włączane hasło: dopiski i wysłane linki nie mogą przepaść
    // to, co rodzina dopisała w albumie (strony, podpisy, usunięte zdjęcia), przechodzi do nowo złożonych albumów
    for (const a of albumy) { const s = d.albumy.find((x) => (a.lista && x.lista === a.lista) || (a.zdjecia && x.zdjecia === a.zdjecia)); if (s) przeniesPola(s, a); }
    // albumy z samych wgranych plików nie mają linku na liście
    for (const s of d.albumy) if (s.pliki && !albumy.some((a) => a.pliki && a.pliki.id === s.pliki.id)) albumy.push(s);
    albumy.sort(porownaj);
    if (d.znaczki) dane.znaczki = d.znaczki;
    if (JSON.stringify(d) === JSON.stringify(dane)) { console.log('Bez zmian, album jest aktualny.'); return; }
  } catch { /* pierwszy raz albo nowe hasło */ }
  await writeFile(PLIK, JSON.stringify(await zaszyfruj(dane, haslo, sol)) + '\n');
  console.log(`Gotowe. Albumów: ${albumy.length}, filmów: ${albumy.reduce((n, a) => n + a.filmy.length, 0)}, albumów ze zdjęciami: ${albumy.filter((a) => a.zdjecia).length}.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e instanceof Blad ? e.message : 'Nieoczekiwany błąd skryptu.'); process.exitCode = 1; });
}
