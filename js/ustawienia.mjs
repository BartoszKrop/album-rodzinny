/* Ukryte ustawienia (trzy dotknięcia napisu „Album rodzinny”): dodawanie i odłączanie albumów oraz odświeżanie.
   Kto ma klucz GitHuba do tego repozytorium, zapisuje zmiany dla całej rodziny. Klucz leży tylko w pamięci
   przeglądarki na jego urządzeniu i jest wysyłany wyłącznie do api.github.com. Bez klucza nic nie da się zmienić
   na stronie; „Odśwież” działa wtedy tylko na tym urządzeniu. */
import { zlozAlbum, porownaj, czytajDate } from './zloz.mjs?v=25';
import { wczytajApi, nowyAlbum, tytul } from './odswiez.mjs?v=25';

const PLIK = 'https://api.github.com/repos/BartoszKrop/album-rodzinny/contents/dane.json';
const KLUCZ = 'album-token';
class Blad extends Error {}
const token = () => { try { return localStorage.getItem(KLUCZ) || ''; } catch { return ''; } };
const b64 = (b) => btoa(Array.from(new Uint8Array(b), (z) => String.fromCharCode(z)).join(''));
const zB64 = (t) => Uint8Array.from(atob(t.replace(/\s/g, '')), (z) => z.charCodeAt(0));

async function github(opcje = {}, klucz = token()) {
  let o;
  try { o = await fetch(PLIK + (opcje.method ? '' : `?t=${Date.now()}`), { ...opcje, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${klucz}` } }); }
  catch { throw new Blad('Nie udało się połączyć z GitHubem. Sprawdź internet.'); }
  if (o.status === 401) throw new Blad('GitHub nie przyjął klucza. Mógł wygasnąć, wtedy zrób nowy.');
  if (o.status === 403 || o.status === 404) throw new Blad('Ten klucz nie ma prawa zapisu do albumu (Contents: Read and write).');
  if (o.status === 409) throw new Blad('Ktoś właśnie zmienił album. Spróbuj jeszcze raz.');
  if (!o.ok) throw new Blad(`GitHub odpowiedział błędem ${o.status}.`);
  return o.json();
}

/* Pobiera najnowszy dane.json prosto z repozytorium, zmienia go i zapisuje zaszyfrowany tym samym kluczem. */
async function zmienDlaWszystkich(surowy, zmiana, zawsze) {
  const plik = await github(), p = JSON.parse(new TextDecoder().decode(zB64(plik.content)));
  const klucz = await crypto.subtle.importKey('raw', surowy, 'AES-GCM', false, ['encrypt', 'decrypt']);
  let dane;
  try { dane = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: zB64(p.iv) }, klucz, zB64(p.dane)))); }
  catch { throw new Blad('Hasło albumu się zmieniło. Odśwież stronę i spróbuj jeszcze raz.'); }
  const stare = JSON.stringify(dane);
  const komunikat = await zmiana(dane);
  dane.albumy.sort(porownaj);
  if (JSON.stringify(dane) === stare && !(zawsze && dane.albumy.some((a) => a.zdjecia))) return { komunikat: 'Album jest aktualny.' };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const tresc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, klucz, new TextEncoder().encode(JSON.stringify(dane)));
  const nowy = { v: p.v, iteracje: p.iteracje, sol: p.sol, iv: b64(iv), dane: b64(tresc) };
  await github({ method: 'PUT', body: JSON.stringify({ message: 'Aktualizacja albumu', sha: plik.sha, content: btoa(`${JSON.stringify(nowy)}\n`) }) });
  return { komunikat, dane };
}

// ---------- rozpoznawanie linku i łączenie z istniejącym albumem ----------
export function rozpoznaj(tekst) {
  let u; try { u = new URL(tekst.trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^(www|m|studio|music)\./, '');
  if (host === 'photos.app.goo.gl' || host === 'photos.google.com') return { zdjecia: u.href };
  if (host !== 'youtube.com' && host !== 'youtu.be') return null;
  const lista = u.searchParams.get('list') || (u.pathname.match(/^\/playlist\/([\w-]+)/) || [])[1];
  return lista && /^[\w-]+$/.test(lista) ? { lista } : null;
}
const uprosc = (t) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Ten sam album: ta sama nazwa, a rok i miesiąc zgodne wszędzie tam, gdzie obie strony je znają.
const pasuje = (a, n) => uprosc(a.nazwa) === uprosc(n.nazwa) && !(a.rok && n.rok && a.rok !== n.rok) && !(a.miesiac && n.miesiac && a.miesiac !== n.miesiac);
const opis = (a) => `${a.nazwa}${a.miesiac ? `, ${String(a.miesiac).padStart(2, '0')}/${a.rok}` : a.rok ? `, ${a.rok}` : ''}${a.rokDo ? `\u2013${a.rokDo}` : ''}`;

const MIESIACE = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
// „10/2006 Nazwa”, „2006 Nazwa” albo „Nazwa, 2006” rozkładamy na osobne pola
export function rozbierz(t) {
  const d = czytajDate(t);
  if (d) return { nazwa: d.reszta.trim(), rok: d.rok, miesiac: d.miesiac };
  const k = t.match(/^(.*?)[\s,(]+((?:19|20)\d{2})\)?\s*$/s);
  return k ? { nazwa: k[1].trim(), rok: k[2], miesiac: 0 } : { nazwa: t.trim(), rok: '', miesiac: 0 };
}
function sprawdz({ nazwa, rok, miesiac, rokDo }) {
  const w = { nazwa: nazwa.trim(), rok: rok.trim(), miesiac: Number(miesiac) || 0, rokDo: (rokDo || '').trim() };
  if (!w.nazwa) throw new Blad('Wpisz nazwę albumu.');
  if (w.rok && !/^(19|20)\d{2}$/.test(w.rok)) throw new Blad('Rok to cztery cyfry, np. 2006.');
  if (w.rokDo && !(/^(19|20)\d{2}$/.test(w.rokDo) && w.rok && w.rokDo >= w.rok)) throw new Blad('Rok końcowy musi być późniejszy niż początkowy.');
  if (w.rokDo === w.rok) w.rokDo = '';
  return w;
}
export function popraw(dane, a0, pola) {
  const a = dane.albumy.find((x) => x.nazwa === a0.nazwa && x.lista === a0.lista && x.zdjecia === a0.zdjecia);
  if (!a) throw new Blad('Tego albumu już nie ma.');
  const w = sprawdz(pola);
  if (/\u2013/.test(a.rok) && !w.rok) w.rok = a.rok; // zakres odczytany z filmów zostaje, gdy rok zostawiono pusty
  Object.assign(a, w, { wlasne: true });
  return `Zapisane: „${opis(a)}”.`;
}

export function dodajZdjecia(dane, pola, adres) {
  if (dane.albumy.some((a) => a.zdjecia === adres)) throw new Blad('Ten album zdjęć jest już podłączony.');
  const nowy = { ...sprawdz(pola), zdjecia: adres, filmy: [], wlasne: true };
  const a = dane.albumy.find((x) => !x.zdjecia && pasuje(x, nowy));
  if (a) { a.zdjecia = adres; delete a.fotki; return `Dodane zdjęcia do albumu „${opis(a)}”. Pojawią się w środku po kilku minutach.`; }
  dane.albumy.push(nowy);
  return `Nowy album „${opis(nowy)}”. Zdjęcia pojawią się w środku po kilku minutach.`;
}
export function dodajFilmy(dane, album, pola) {
  if (pola && (pola.nazwa.trim() || pola.rok.trim())) Object.assign(album, sprawdz({ ...pola, nazwa: pola.nazwa.trim() || album.nazwa }), { wlasne: true });
  if (dane.albumy.some((a) => a.lista === album.lista)) throw new Blad('Ta playlista jest już podłączona.');
  const i = dane.albumy.findIndex((x) => !x.filmy.length && pasuje(x, album));
  if (i < 0) { dane.albumy.push(album); return `Nowy album „${opis(album)}”, filmów: ${album.filmy.length}.`; }
  const x = dane.albumy[i];
  dane.albumy[i] = { ...album, zdjecia: x.zdjecia, fotki: x.fotki, rok: album.rok || x.rok, miesiac: album.miesiac || x.miesiac };
  if (x.wlasne) Object.assign(dane.albumy[i], { wlasne: true, nazwa: x.nazwa, rok: x.rok, miesiac: x.miesiac, rokDo: x.rokDo });
  return `Dodane filmy do albumu „${opis(dane.albumy[i])}”, filmów: ${album.filmy.length}.`;
}
export function odlacz(dane, a0, co) {
  const i = dane.albumy.findIndex((a) => a.nazwa === a0.nazwa && a.lista === a0.lista && a.zdjecia === a0.zdjecia);
  if (i < 0) throw new Blad('Tego albumu już nie ma.');
  const a = dane.albumy[i];
  if (co === 'filmy') dane.albumy[i] = { rok: a.rok, miesiac: a.miesiac, rokDo: a.rokDo, wlasne: a.wlasne, nazwa: a.nazwa, zdjecia: a.zdjecia, fotki: a.fotki, filmy: [] };
  else { a.zdjecia = null; delete a.fotki; }
  if (!dane.albumy[i].zdjecia && !dane.albumy[i].filmy.length) dane.albumy.splice(i, 1);
  return 'Odłączone.';
}

async function zPlaylisty(lista, odczyt) {
  await wczytajApi();
  const { album } = await nowyAlbum({ lista, zdjecia: null, filmy: [] }, odczyt);
  if (!album.filmy.length) throw new Blad('Nie widzę filmów. Playlista musi być niepubliczna albo publiczna, nie prywatna.');
  return album;
}
async function odswiezWszystko(dane, odczyt) {
  await wczytajApi();
  const wyniki = [];
  for (let i = 0; i < dane.albumy.length; i += 3) wyniki.push(...await Promise.all(dane.albumy.slice(i, i + 3).map((a) => nowyAlbum(a, odczyt))));
  dane.albumy = wyniki.map((w) => w.album);
  return wyniki.some((w) => w.blad) ? 'Część playlist nie odpowiedziała, reszta jest odświeżona.' : 'Odświeżone.';
}

// ---------- okno ----------
let trwa = false;
export function ustawienia(otwarty, zapiszTutaj) {
  if (trwa) return;
  trwa = true;
  const wroc = document.activeElement;
  let dane = JSON.parse(JSON.stringify(otwarty.dane)), zmienione = false, zajete = false;
  const okno = document.createElement('div');
  okno.className = 'okno ustawienia'; okno.setAttribute('role', 'dialog'); okno.setAttribute('aria-modal', 'true'); okno.setAttribute('aria-label', 'Ustawienia albumu');
  okno.innerHTML = '<div class="tlo"></div><div class="karta-szukaj"><div class="odczyt" aria-hidden="true" inert></div><div class="szukaj-gora"><h2>Ustawienia</h2><button type="button" class="guzik zamknij">Zamknij</button></div><p class="stan" role="status"></p><div class="tresc"></div></div>';
  const $ = (s) => okno.querySelector(s), stan = $('.stan'), tresc = $('.tresc'), odczyt = $('.odczyt');
  const el = (tag, cechy = {}, ...dzieci) => { const e = Object.assign(document.createElement(tag), cechy); e.append(...dzieci); return e; };
  const guzik = (napis, klik, klasa = 'guzik') => el('button', { type: 'button', className: klasa, textContent: napis, onclick: klik });

  // Zamknąć można zawsze, także w trakcie zapisu: zapis dokończy się sam.
  const zamknij = () => window.Silnik.zamknijOkno();
  function poZamknieciu() {
    trwa = false;
    if (zmienione) setTimeout(() => location.reload(), 150); else if (wroc && wroc.isConnected) wroc.focus({ preventScroll: true });
  }
  async function zrob(napis, robota) {
    if (zajete) return false;
    zajete = true; stan.textContent = napis; okno.querySelectorAll('button:not(.zamknij), input').forEach((e) => { e.disabled = true; });
    let ok = false;
    try { stan.textContent = await robota(); ok = true; } catch (b) { stan.textContent = b instanceof Blad ? b.message : 'Nie udało się. Spróbuj za chwilę.'; }
    zajete = false; okno.querySelectorAll('button, input').forEach((e) => { e.disabled = false; });
    return ok;
  }
  // zmiana dla całej rodziny; to urządzenie widzi ją od razu, pozostałe po kilku minutach
  const dlaWszystkich = (zmiana, zawsze) => async () => {
    const w = await zmienDlaWszystkich(otwarty.surowy, zmiana, zawsze);
    if (!w.dane) return w.komunikat;
    dane = w.dane; zmienione = true;
    try { await zapiszTutaj(w.dane); } catch { /* bez pamięci przeglądarki zmiana pokaże się po chwili */ }
    return `${w.komunikat} Inni zobaczą to za kilka minut.`;
  };
  const tylkoTutaj = async () => {
    const przed = JSON.stringify(dane.albumy), nowe = JSON.parse(JSON.stringify(dane)), komunikat = await odswiezWszystko(nowe, odczyt);
    nowe.albumy.sort(porownaj);
    if (JSON.stringify(nowe.albumy) === przed) return 'Album jest aktualny.';
    await zapiszTutaj(nowe); dane = nowe; zmienione = true;
    return `${komunikat} Zamknij, żeby zobaczyć.`;
  };

  function polaAlbumu(a) {
    const nazwa = el('input', { type: 'text', autocomplete: 'off' }), rok = el('input', { type: 'text', inputMode: 'numeric', maxLength: 4, autocomplete: 'off' }), rokDo = el('input', { type: 'text', inputMode: 'numeric', maxLength: 4, autocomplete: 'off' });
    const miesiac = el('select', {}, el('option', { value: '0', textContent: 'brak' }), ...MIESIACE.map((m, i) => el('option', { value: String(i + 1), textContent: m })));
    const pole = (napis, e, klasa = '') => el('label', { className: klasa }, el('span', { textContent: napis }), e);
    const ustaw = (w) => { nazwa.value = w.nazwa || ''; rok.value = w.rok || ''; miesiac.value = String(w.miesiac || 0); rokDo.value = w.rokDo || ''; };
    ustaw(a);
    return { ustaw, wartosci: () => ({ nazwa: nazwa.value, rok: rok.value, miesiac: miesiac.value, rokDo: rokDo.value }), el: el('div', { className: 'pola' }, pole('Nazwa', nazwa, 'cala'), pole('Rok', rok), pole('Miesiąc', miesiac), pole('Do roku', rokDo)) };
  }

  function rysuj() {
    tresc.textContent = '';
    if (!token()) {
      const pole = el('input', { type: 'password', placeholder: 'Wklej klucz z GitHuba', autocomplete: 'off', spellcheck: false });
      pole.setAttribute('aria-label', 'Klucz z GitHuba');
      tresc.append(guzik('Odśwież filmy', () => zrob('Sprawdzam YouTube…', tylkoTutaj)),
        el('details', {}, el('summary', { textContent: 'Dodawanie albumów' }), el('p', { textContent: 'Potrzebny jest klucz z GitHuba. Zostanie tylko na tym urządzeniu.' }),
          el('form', { onsubmit: async (e) => { e.preventDefault(); const k = pole.value.trim(); if (!k) return;
            if (await zrob('Sprawdzam klucz…', async () => { const plik = await github({}, k); try { await github({ method: 'PUT', body: JSON.stringify({ message: 'Sprawdzenie klucza', sha: '0'.repeat(40), content: plik.content.replace(/\s/g, '') }) }, k); } catch (b) { if (!/właśnie zmienił|błędem 422/.test(b.message)) throw b; } localStorage.setItem(KLUCZ, k); return 'Klucz zapisany na tym urządzeniu.'; })) rysuj(); } },
          pole, el('button', { type: 'submit', className: 'guzik', textContent: 'Zapisz klucz' }))));
      return;
    }
    const link = el('input', { type: 'url', placeholder: 'Link do playlisty albo do Zdjęć Google', autocomplete: 'off', spellcheck: false });
    link.setAttribute('aria-label', 'Link');
    const pola = polaAlbumu({ nazwa: '', rok: '', miesiac: 0 });
    pola.el.hidden = true;
    let pytane = '';
    link.oninput = async () => {
      const r = rozpoznaj(link.value); pola.el.hidden = !r;
      if (!r || !r.lista || r.lista === pytane) return;
      pytane = r.lista; // nazwę playlisty da się odczytać, nazwy ze Zdjęć Google przeglądarka nie widzi
      const n = await tytul('', `https://www.youtube.com/playlist?list=${r.lista}`);
      if (n && !pola.wartosci().nazwa && rozpoznaj(link.value)?.lista === r.lista) pola.ustaw(rozbierz(n));
    };
    tresc.append(el('form', { noValidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const r = rozpoznaj(link.value), w = pola.wartosci();
      if (!r) { stan.textContent = 'To nie wygląda na link do playlisty ani do Zdjęć Google.'; return; }
      if (r.zdjecia && !w.nazwa.trim()) { pola.el.hidden = false; pola.el.querySelector('input').focus(); stan.textContent = 'Wpisz nazwę albumu zdjęć. Strona nie może jej sama odczytać.'; return; }
      if (await zrob('Dodaję…', dlaWszystkich(async (d) => (r.zdjecia ? dodajZdjecia(d, w, r.zdjecia) : dodajFilmy(d, await zPlaylisty(r.lista, odczyt), w))))) rysuj();
    } }, link, pola.el, el('button', { type: 'submit', className: 'guzik', textContent: 'Dodaj' })));
    const spis = el('ul');
    for (const a of dane.albumy) {
      const wiersz = el('li', {}, el('span', { textContent: opis(a) }));
      const edytuj = guzik('Edytuj', () => {
        const stare = wiersz.querySelector('form'); if (stare) { stare.remove(); return; }
        const od = /\u2013/.test(a.rok) ? '' : a.rok, p0 = a.wlasne || od ? { nazwa: a.nazwa, rok: od, miesiac: a.miesiac, rokDo: a.rokDo } : rozbierz(a.nazwa);
        const pola = polaAlbumu(p0.rok ? p0 : { ...p0, ...rozbierz(a.nazwa) });
        wiersz.append(el('form', { noValidate: true, onsubmit: async (e) => {
          e.preventDefault();
          if (await zrob('Zapisuję…', dlaWszystkich((d) => popraw(d, a, pola.wartosci())))) rysuj();
        } }, pola.el, el('button', { type: 'submit', className: 'guzik', textContent: 'Zapisz' })));
        pola.el.querySelector('input').focus();
      }, 'odlacz');
      wiersz.append(edytuj);
      for (const [co, jest, napis] of [['filmy', a.filmy.length, 'Odłącz filmy'], ['zdjecia', a.zdjecia, 'Odłącz zdjęcia']]) {
        if (!jest) continue;
        const b = guzik(napis, async () => {
          if (b.textContent === napis) { b.textContent = 'Na pewno?'; setTimeout(() => { b.textContent = napis; }, 4000); return; }
          if (await zrob('Odłączam…', dlaWszystkich((d) => odlacz(d, a, co)))) rysuj();
        }, 'odlacz');
        wiersz.append(b);
      }
      spis.append(wiersz);
    }
    tresc.append(spis, guzik('Odśwież wszystko', async () => { if (await zrob('Sprawdzam YouTube…', dlaWszystkich((d) => odswiezWszystko(d, odczyt), true))) rysuj(); }),
      guzik('Usuń klucz z tego urządzenia', () => { localStorage.removeItem(KLUCZ); stan.textContent = 'Klucz usunięty.'; rysuj(); }, 'odlacz'));
  }

  $('.zamknij').addEventListener('click', zamknij);
  $('.tlo').addEventListener('click', zamknij);
  window.Silnik.otworzOkno(okno, poZamknieciu); rysuj(); $('.zamknij').focus();
}
