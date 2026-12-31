/* Zapis zmian dla całej rodziny. Zmiana to mała operacja („ukryj to zdjęcie”), którą nakładamy na najnowszy
   dane.json prosto z repozytorium, więc dwa urządzenia nie nadpisują sobie nawzajem pracy. Operacje, których nie
   udało się wysłać, czekają na tym urządzeniu (zaszyfrowane) i idą przy następnej okazji.
   Klucz GitHuba leży tylko w pamięci przeglądarki i jest wysyłany wyłącznie do api.github.com. */
import { porownaj } from './zloz.mjs?v=40';

const PLIK = 'https://api.github.com/repos/BartoszKrop/album-rodzinny/contents/dane.json';
export const KLUCZ = 'album-token';
const KOLEJKA = 'album-kolejka';
export class Blad extends Error {}
export const token = () => { try { return localStorage.getItem(KLUCZ) || ''; } catch { return ''; } };
const b64 = (b) => btoa(Array.from(new Uint8Array(b), (z) => String.fromCharCode(z)).join(''));
const zB64 = (t) => Uint8Array.from(atob(t.replace(/\s/g, '')), (z) => z.charCodeAt(0));
const kluczAes = (surowy) => crypto.subtle.importKey('raw', surowy, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function zamknij(surowy, obiekt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), dane: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await kluczAes(surowy), new TextEncoder().encode(JSON.stringify(obiekt)))) };
}
const otworz = async (surowy, p) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: zB64(p.iv) }, await kluczAes(surowy), zB64(p.dane))));

export async function github({ surowy, ...opcje } = {}, klucz = token()) {
  let o;
  try { o = await fetch(PLIK + (opcje.method ? '' : `?t=${Date.now()}`), { ...opcje, cache: 'no-store', headers: { Accept: surowy ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: `Bearer ${klucz}` } }); }
  catch { throw new Blad('Nie udało się połączyć z GitHubem. Sprawdź internet.'); }
  if (o.status === 401) throw new Blad('GitHub nie przyjął klucza. Mógł wygasnąć, wtedy zrób nowy.');
  if (o.status === 403 || o.status === 404) throw new Blad('Ten klucz nie ma prawa zapisu do albumu (Contents: Read and write).');
  if (o.status === 409) throw Object.assign(new Blad('Ktoś właśnie zmienił album. Spróbuj jeszcze raz.'), { konflikt: true });
  if (!o.ok) throw new Blad(`GitHub odpowiedział błędem ${o.status}.`);
  return o.json();
}

/* Pobiera najnowszy dane.json, zmienia go i zapisuje zaszyfrowany tym samym kluczem. Gdy ktoś zdążył zapisać
   w międzyczasie, bierze nową wersję i nakłada zmianę jeszcze raz. */
export async function zmienDlaWszystkich(surowy, zmiana, zawsze) {
  for (let proba = 1; ; proba++) {
    const plik = await github();
    // powyżej 1 MB GitHub nie dołącza treści do odpowiedzi, wtedy bierzemy plik osobno
    const p = plik.content ? JSON.parse(new TextDecoder().decode(zB64(plik.content))) : await github({ surowy: true });
    let dane;
    try { dane = await otworz(surowy, p); } catch { throw new Blad('Hasło albumu się zmieniło. Odśwież stronę i spróbuj jeszcze raz.'); }
    const stare = JSON.stringify(dane);
    const komunikat = await zmiana(dane);
    dane.albumy.sort(porownaj);
    if (JSON.stringify(dane) === stare && !(zawsze && dane.albumy.some((a) => a.zdjecia))) return { komunikat: 'Album jest aktualny.', dane };
    const nowy = { v: p.v, iteracje: p.iteracje, sol: p.sol, ...await zamknij(surowy, dane) };
    try { await github({ method: 'PUT', body: JSON.stringify({ message: 'Aktualizacja albumu', sha: plik.sha, content: btoa(`${JSON.stringify(nowy)}\n`) }) }); }
    catch (b) { if (b.konflikt && proba < 4) continue; throw b; }
    return { komunikat, dane, zapisane: true };
  }
}

// ---------- operacje ----------
export function zastosuj(dane, op) {
  // zestaw własnych znaczków; usunięty, ale użyty na którejś stronie, zostaje ukryty, żeby strona się nie zmieniła
  if (op.co === 'znaczek' || op.co === 'usun-znaczek') {
    dane.znaczki = (dane.znaczki || []).filter((z) => z.id !== (op.z ? op.z.id : op.id)).concat(op.z ? [op.z] : (dane.znaczki || []).filter((z) => z.id === op.id).map((z) => ({ ...z, ukryty: true })));
    return sprzatnij(dane);
  }
  // klucz albumu to adres zdjęć albo playlisty; szukamy po obu, bo starsza zmiana mogła czekać, aż albumowi dodano zdjęcia
  const a = op.album && (dane.albumy.find((x) => x.zdjecia === op.album) || dane.albumy.find((x) => x.lista === op.album));
  if (!a) return;
  if (op.co === 'papier') { if (PAPIERY.includes(op.papier)) a.papier = op.papier; else delete a.papier; return; }
  if (op.co === 'podpis') {
    const t = String(op.t || '').trim().slice(0, 200);
    return wpisz(a, 'podpisy', op.zdjecie, t && (op.s ? { t, s: 1 } : { t }));
  }
  if (op.co === 'glos') return wpisz(a, 'glosy', op.zdjecie, op.g && { id: op.g.id, s: op.g.s });
  // strona ułożona ręcznie zastępuje wcześniejsze układy z tymi samymi zdjęciami
  if (op.co === 'strona' || op.co === 'przywroc') {
    const z = op.co === 'strona' ? op.strona.z : op.z;
    a.strony = (a.strony || []).filter((s) => !s.z.some((k) => z.includes(k)));
    if (op.co === 'strona') a.strony.push(op.strona);
    if (!a.strony.length) delete a.strony;
    return sprzatnij(dane);
  }
  if (op.co === 'skasowane') a.skasowane = [...new Set([...(a.skasowane || []), op.zdjecie])]; // zniknęło z listy, nadal się nie pokazuje
  if (op.co === 'ukryj' || op.co === 'pokaz') {
    const u = new Set(a.ukryte || []);
    if (op.co === 'ukryj') u.add(op.zdjecie); else u.delete(op.zdjecie);
    a.ukryte = [...u];
    if (!a.ukryte.length) delete a.ukryte;
    if (op.co === 'pokaz' && a.skasowane) a.skasowane = a.skasowane.filter((z) => z !== op.zdjecie);
  }
}
const PAPIERY = ['bialy', 'kremowy', 'szary', 'linie', 'kratka', 'czarny'];
// wpis pod kluczem rzeczy; pusta wartość go usuwa, a pusty zbiór znika z albumu
function wpisz(a, pole, klucz, wartosc) {
  if (!klucz) return;
  const z = { ...a[pole] };
  if (wartosc) z[klucz] = wartosc; else delete z[klucz];
  if (Object.keys(z).length) a[pole] = z; else delete a[pole];
}
function sprzatnij(dane) {
  if (!dane.znaczki) return;
  const uzyte = new Set(dane.albumy.flatMap((a) => (a.strony || []).flatMap((s) => (s.n || []).map((e) => e.n))));
  dane.znaczki = dane.znaczki.filter((z) => !z.ukryty || uzyte.has(`moj:${z.id}`));
  if (!dane.znaczki.length) delete dane.znaczki;
}
async function czytajKolejke(surowy) {
  try { return await otworz(surowy, JSON.parse(localStorage.getItem(KOLEJKA))); } catch { return []; }
}
async function piszKolejke(surowy, ops) {
  try { if (ops.length) localStorage.setItem(KOLEJKA, JSON.stringify(await zamknij(surowy, ops))); else localStorage.removeItem(KOLEJKA); } catch { /* tryb prywatny */ }
}
// niewysłane zmiany widać na tym urządzeniu od razu po otwarciu albumu
export async function nalozKolejke(surowy, dane) {
  for (const op of await czytajKolejke(surowy)) zastosuj(dane, op);
  return dane;
}

let lancuch = Promise.resolve(), dopisywanie = Promise.resolve(); // wysyłanie idzie po kolei, nigdy dwa naraz
/* Do kolejki trafia od razu, nie dopiero po wysłaniu poprzedniej zmiany: karta zamknięta w trakcie wysyłania
   nie może zgubić drugiej z dwóch zapisywanych stron. */
export function dodaj(otwarty, zapiszTutaj, op, powiedz) {
  const wKolejce = (f) => (dopisywanie = dopisywanie.catch(() => {}).then(f));
  const zapisana = op ? wKolejce(async () => { await piszKolejke(otwarty.surowy, [...await czytajKolejke(otwarty.surowy), op]); zastosuj(otwarty.dane, op); }) : Promise.resolve();
  lancuch = lancuch.then(async () => {
    await zapisana;
    const ops = await wKolejce(() => czytajKolejke(otwarty.surowy));
    if (!ops.length || !token()) return;
    try {
      const w = await zmienDlaWszystkich(otwarty.surowy, async (d) => { ops.forEach((o) => zastosuj(d, o)); return 'Zapisane.'; });
      await wKolejce(async () => {
        const reszta = (await czytajKolejke(otwarty.surowy)).slice(ops.length); // dopisane w czasie wysyłania
        await piszKolejke(otwarty.surowy, reszta);
        reszta.forEach((o) => zastosuj(w.dane, o));
        otwarty.dane = w.dane;
      });
      try { await zapiszTutaj(otwarty.dane); } catch { /* zmiana pokaże się po chwili ze strony */ }
    } catch (b) {
      powiedz(`Nie zapisano dla wszystkich. ${b instanceof Blad ? b.message : ''} Zmiana czeka na tym urządzeniu i spróbuję ponownie.`);
    }
  }).catch(() => powiedz('Nie udało się zapisać zmiany.'));
  return lancuch;
}
