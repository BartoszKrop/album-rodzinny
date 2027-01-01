/* Zapis zmian dla całej rodziny. Zmiana to mała operacja („ukryj to zdjęcie”), którą nakładamy na najnowszy
   dane.json prosto z repozytorium, więc dwa urządzenia nie nadpisują sobie nawzajem pracy. Operacje, których nie
   udało się wysłać, czekają na tym urządzeniu (zaszyfrowane) i idą przy następnej okazji.
   Klucz GitHuba leży tylko w pamięci przeglądarki i jest wysyłany wyłącznie do api.github.com. */
import { porownaj } from './zloz.mjs?v=52';

const REPO = 'https://api.github.com/repos/BartoszKrop/album-rodzinny/contents/';
export const KLUCZ = 'album-token';
const KOLEJKA = 'album-kolejka', KOPIE = 'album-kopie'; // KOPIE: wysłane albumy czekają na odświeżenie
export class Blad extends Error {}
export const token = () => { try { return localStorage.getItem(KLUCZ) || ''; } catch { return ''; } };
export const b64 = (b) => btoa(Array.from(new Uint8Array(b), (z) => String.fromCharCode(z)).join(''));
export const zB64 = (t) => Uint8Array.from(atob(t.replace(/\s/g, '')), (z) => z.charCodeAt(0));
// postać do adresów i nazw plików
export const b64u = (b) => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const zB64u = (t) => zB64(t.replace(/-/g, '+').replace(/_/g, '/'));
export const losoweId = () => { let id; do { id = b64u(crypto.getRandomValues(new Uint8Array(16))); } while (!/^[a-zA-Z0-9]/.test(id)); return id; }; // GitHub Pages nie pokazuje plików od „_”
const kluczAes = (surowy) => crypto.subtle.importKey('raw', surowy, 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function zamknij(surowy, obiekt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), dane: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await kluczAes(surowy), new TextEncoder().encode(JSON.stringify(obiekt)))) };
}
export const otworz = async (surowy, p) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: zB64(p.iv) }, await kluczAes(surowy), zB64(p.dane))));

export async function github({ surowy, brak, ...opcje } = {}, klucz = token(), sciezka = 'dane.json') {
  let o;
  try { o = await fetch(REPO + sciezka + (opcje.method ? '' : `?t=${Date.now()}`), { ...opcje, cache: 'no-store', headers: { Accept: surowy ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: `Bearer ${klucz}` } }); }
  catch { throw new Blad('Nie udało się połączyć z GitHubem. Sprawdź internet.'); }
  if (brak && o.status === 404) return null;
  if (o.status === 401) throw new Blad('GitHub nie przyjął klucza. Mógł wygasnąć, wtedy zrób nowy.');
  if (o.status === 403 || o.status === 404) throw new Blad('Ten klucz nie ma prawa zapisu do albumu (Contents: Read and write).');
  if (o.status === 409) throw Object.assign(new Blad('Ktoś właśnie zmienił album. Spróbuj jeszcze raz.'), { konflikt: true });
  if (!o.ok) throw Object.assign(new Blad(`GitHub odpowiedział błędem ${o.status}.`), { status: o.status });
  return o.json();
}

// ---------- pliki obok dane.json: wysłane albumy i nagrania ----------
// GitHub przy nieaktualnym albo brakującym „sha” odpowiada 409 lub 422; wtedy czytamy plik jeszcze raz
export async function powtarzaj(robota) {
  for (let proba = 1; ; proba++) {
    try { return await robota(); } catch (b) { if (!(b.konflikt || b.status === 422) || proba >= 4) throw b; }
  }
}
// powyżej 1 MB GitHub nie dołącza treści do odpowiedzi, wtedy bierzemy plik osobno
const zawartosc = async (plik, sciezka) => (plik.content ? JSON.parse(new TextDecoder().decode(zB64(plik.content))) : github({ surowy: true }, token(), sciezka));
export async function czytajPlik(sciezka) {
  const plik = await github({ brak: true }, token(), sciezka);
  return plik && { sha: plik.sha, p: await zawartosc(plik, sciezka) };
}
export const wyslijPlik = (sciezka, p, sha) => github({ method: 'PUT', body: JSON.stringify({ message: 'Aktualizacja albumu', sha: sha || undefined, content: btoa(`${JSON.stringify(p)}\n`) }) }, token(), sciezka);
export const usunPlik = (sciezka) => powtarzaj(async () => {
  const plik = await github({ brak: true }, token(), sciezka);
  if (plik) await github({ method: 'DELETE', body: JSON.stringify({ message: 'Aktualizacja albumu', sha: plik.sha }) }, token(), sciezka);
});

// najnowszy dane.json prosto z repozytorium
export async function najnowsze(surowy) {
  const plik = await github(), p = await zawartosc(plik, 'dane.json');
  try { return { plik, p, dane: await otworz(surowy, p) }; } catch { throw new Blad('Hasło albumu się zmieniło. Odśwież stronę i spróbuj jeszcze raz.'); }
}

/* Pliki wysłanych albumów nadążają za dane.json. Idzie to osobno, po zapisie głównym: gdy się nie uda,
   znacznik zostaje i spróbujemy przy następnej okazji (robi to też skrypt po stronie GitHuba). */
let poprzednia = Promise.resolve();
export const poKolei = (robota) => { const w = poprzednia.then(robota); poprzednia = w.catch(() => {}); return w; };
export function kopie(surowy) {
  try { localStorage.setItem(KOPIE, '1'); } catch { /* tryb prywatny */ }
  return poKolei(async () => {
    await (await import('./wyslij.mjs?v=52')).odswiezKopie(surowy);
    try { localStorage.removeItem(KOPIE); } catch { /* tryb prywatny */ }
  });
}
const kopieCzekaja = () => { try { return !!localStorage.getItem(KOPIE); } catch { return false; } };

/* Pobiera najnowszy dane.json, zmienia go i zapisuje zaszyfrowany tym samym kluczem. Gdy ktoś zdążył zapisać
   w międzyczasie, bierze nową wersję i nakłada zmianę jeszcze raz. */
export async function zmienDlaWszystkich(surowy, zmiana, zawsze) {
  for (let proba = 1; ; proba++) {
    const { plik, p, dane } = await najnowsze(surowy);
    const stare = JSON.stringify(dane);
    const komunikat = await zmiana(dane);
    dane.albumy.sort(porownaj);
    if (JSON.stringify(dane) === stare && !(zawsze && dane.albumy.some((a) => a.zdjecia))) return { komunikat: 'Album jest aktualny.', dane };
    const nowy = { v: p.v, iteracje: p.iteracje, sol: p.sol, ...await zamknij(surowy, dane) };
    try { await github({ method: 'PUT', body: JSON.stringify({ message: 'Aktualizacja albumu', sha: plik.sha, content: btoa(`${JSON.stringify(nowy)}\n`) }) }); }
    catch (b) { if (b.konflikt && proba < 4) continue; throw b; }
    if (dane.albumy.some((a) => a.link)) kopie(surowy).catch(() => {});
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
  if (op.co === 'serce') {
    const u = new Set(a.ulubione || []);
    if (op.tak) u.add(op.zdjecie); else u.delete(op.zdjecie);
    if (u.size) a.ulubione = [...u]; else delete a.ulubione;
    return;
  }
  if (op.co === 'papier') { if (PAPIERY.includes(op.papier)) a.papier = op.papier; else delete a.papier; return; }
  if (op.co === 'podpis') {
    const t = String(op.t || '').trim().slice(0, 200);
    return wpisz(a, 'podpisy', op.zdjecie, t && (op.s ? { t, s: 1 } : { t }));
  }
  if (op.co === 'glos') return wpisz(a, 'glosy', op.zdjecie, op.g && { id: op.g.id, k: op.g.k, s: op.g.s, typ: op.g.typ });
  if (op.co === 'link') { if (!op.link) delete a.link; else a.link = a.link || { id: op.link.id, k: op.link.k }; return; } // z dwóch urządzeń naraz zostaje pierwszy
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
    if (!token()) return;
    if (!ops.length) { if (kopieCzekaja()) await kopie(otwarty.surowy).catch(() => {}); return; }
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
