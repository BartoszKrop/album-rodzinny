/* Ukryte ustawienia (trzy dotknięcia napisu „Album rodzinny” albo przytrzymanie go przez 3 sekundy): dodawanie i odłączanie albumów oraz odświeżanie.
   Kto ma klucz GitHuba do tego repozytorium, zapisuje zmiany dla całej rodziny. Klucz leży tylko w pamięci
   przeglądarki na jego urządzeniu i jest wysyłany wyłącznie do api.github.com. Bez klucza nic nie da się zmienić
   na stronie; „Odśwież” działa wtedy tylko na tym urządzeniu. */
import { porownaj, czytajDate, przeniesPola } from './zloz.mjs?v=65';
import { KLUCZ, Blad, token, github, zmienDlaWszystkich, zastosuj, usunPlik, zapiszPliki } from './zapis.mjs?v=65';
import { sekcjaPlikow, sekcjaHasla, sekcjaGoogle } from './wgrywanie.mjs?v=65';
import { sekcjaWgran, naLata, rozdziel, pytania, podobny } from './wgrania.mjs?v=65';
import { wczytajApi, nowyAlbum, tytul } from './odswiez.mjs?v=65';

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
const idPlikow = (a) => (a.pliki ? a.pliki.id : '');
const tenSam = (x, a) => x.nazwa === a.nazwa && x.lista === a.lista && x.zdjecia === a.zdjecia && idPlikow(x) === idPlikow(a);
const opis = (a) => `${a.nazwa}${a.miesiac ? `, ${String(a.miesiac).padStart(2, '0')}/${a.rok}` : a.rok ? `, ${a.rok}` : ''}${a.rokDo ? `\u2013${a.rokDo}` : ''}`;

const MIESIACE = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
// „10/2006 Nazwa”, „2006 Nazwa” albo „Nazwa, 2006” rozkładamy na osobne pola
export function rozbierz(t) {
  const d = czytajDate(t);
  if (d) return { nazwa: d.reszta.trim(), rok: d.rok, miesiac: d.miesiac };
  const k = t.match(/^(.*?)[\s,(]+((?:19|20)\d{2})\)?\s*$/s);
  return k ? { nazwa: k[1].trim(), rok: k[2], miesiac: 0 } : { nazwa: t.trim(), rok: '', miesiac: 0 };
}
function sprawdz({ nazwa, rok, miesiac, rokDo, kategoria }) {
  const w = { nazwa: nazwa.trim(), rok: rok.trim(), miesiac: Number(miesiac) || 0, rokDo: (rokDo || '').trim(), kategoria: (kategoria || '').replace(/\s+/g, ' ').trim() };
  if (!w.nazwa) throw new Blad('Wpisz nazwę albumu.');
  if (w.rok && !/^(19|20)\d{2}$/.test(w.rok)) throw new Blad('Rok to cztery cyfry, np. 2006.');
  if (w.rokDo && !(/^(19|20)\d{2}$/.test(w.rokDo) && w.rok && w.rokDo >= w.rok)) throw new Blad('Rok końcowy musi być późniejszy niż początkowy.');
  if (w.rokDo === w.rok) w.rokDo = '';
  return w;
}
export function popraw(dane, a0, pola) {
  const a = dane.albumy.find((x) => tenSam(x, a0));
  if (!a) throw new Blad('Tego albumu już nie ma.');
  const w = sprawdz(pola);
  if (/\u2013/.test(a.rok) && !w.rok) w.rok = a.rok; // zakres odczytany z filmów zostaje, gdy rok zostawiono pusty
  Object.assign(a, w, { wlasne: true }); delete a.rokZeZdjec;
  return `Zapisane: „${opis(a)}”.`;
}

// cel: album wskazany w odpowiedzi na pytanie; bez niego link zawsze zakłada osobny album
const wskazany = (dane, cel) => { if (!cel) return -1; const i = dane.albumy.findIndex((x) => tenSam(x, cel)); if (i < 0) throw new Blad('Tego albumu już nie ma.'); return i; };
export function dodajZdjecia(dane, pola, adres, cel, zeZdjec) {
  if (dane.albumy.some((a) => a.zdjecia === adres)) throw new Blad('Ten album zdjęć jest już podłączony.');
  const nowy = { ...sprawdz(pola), zdjecia: adres, filmy: [], wlasne: true };
  if (zeZdjec && !nowy.rok) nowy.rokZeZdjec = 1; // datę dopisze skrypt na GitHubie, bo przeglądarka nie widzi dat zdjęć w Google
  const a = dane.albumy[wskazany(dane, cel)];
  if (a) { a.zdjecia = adres; delete a.fotki; return `Dodane zdjęcia do albumu „${opis(a)}”. Pojawią się w środku po kilku minutach.`; }
  dane.albumy.push(nowy);
  return `Nowy album „${opis(nowy)}”. Zdjęcia pojawią się w środku po kilku minutach.`;
}
export function dodajFilmy(dane, album, pola, cel) {
  if (pola && (pola.nazwa.trim() || pola.rok.trim())) {
    const w = sprawdz({ ...pola, nazwa: pola.nazwa.trim() || album.nazwa });
    if (!w.rok) { delete w.rok; delete w.rokDo; if (!w.miesiac) delete w.miesiac; } // rok z tytułów filmów jest lepszy niż żaden
    Object.assign(album, w, { wlasne: true });
  } else if (pola && pola.kategoria) album.kategoria = pola.kategoria;
  if (dane.albumy.some((a) => a.lista === album.lista)) throw new Blad('Ta playlista jest już podłączona.');
  const i = wskazany(dane, cel);
  if (i < 0) { dane.albumy.push(album); return `Nowy album „${opis(album)}”, filmów: ${album.filmy.length}.`; }
  const x = dane.albumy[i];
  dane.albumy[i] = przeniesPola(x, { ...album, zdjecia: x.zdjecia, fotki: x.fotki, rok: album.rok || x.rok, miesiac: album.miesiac || x.miesiac });
  if (x.wlasne) Object.assign(dane.albumy[i], { wlasne: true, nazwa: x.nazwa, rok: x.rok, miesiac: x.miesiac, rokDo: x.rokDo });
  return `Dodane filmy do albumu „${opis(dane.albumy[i])}”, filmów: ${album.filmy.length}.`;
}
export function odlacz(dane, a0, co) {
  const i = dane.albumy.findIndex((a) => tenSam(a, a0));
  if (i < 0) throw new Blad('Tego albumu już nie ma.');
  const a = dane.albumy[i];
  // Strony, podpisy, nagrania i usunięte zdjęcia zostają przy albumie: czego w nim nie ma, to się nie pokazuje,
  // a po ponownym podłączeniu wraca. Tylko kotwica strony nie może wskazywać na odłączoną rzecz, bo strona by zniknęła.
  const bezKotwic = (odlaczona) => { if (a.strony) a.strony = a.strony.map((s) => { if (!s.kot || !odlaczona(s.kot)) return s; const { kot, ...reszta } = s; return reszta; }); };
  if (co === 'filmy') {
    bezKotwic((k) => k.startsWith('f:'));
    const { lista, playlista, ...reszta } = a;
    dane.albumy[i] = { ...reszta, filmy: [] };
  } else if (co === 'pliki') {
    const sa = new Set(a.pliki.f.map((z) => z[0])); bezKotwic((k) => sa.has(k)); delete a.pliki;
  } else { const sa = new Set(a.pliki ? a.pliki.f.map((z) => z[0]) : []); bezKotwic((k) => !k.startsWith('f:') && !sa.has(k)); a.zdjecia = null; delete a.fotki; delete a.dlugi; delete a.kopie; }
  if (!dane.albumy[i].zdjecia && !dane.albumy[i].pliki && !dane.albumy[i].filmy.length) dane.albumy.splice(i, 1);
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

// uprawnienie „contents” wystarcza do wszystkiego, co robi album; repozytorium GitHub każe wybrać ręcznie
const NOWY_KLUCZ = 'https://github.com/settings/personal-access-tokens/new?name=Album%20rodzinny&description=Dodawanie%20album%C3%B3w%20i%20zdj%C4%99%C4%87&expires_in=366&contents=write';

// ---------- okno ----------
let trwa = false, otwarteUsuniete = false;
export function ustawienia(otwarty, zapiszTutaj) {
  if (trwa) return;
  trwa = true;
  const wroc = document.activeElement;
  let dane = JSON.parse(JSON.stringify(otwarty.dane)), zmienione = false, zajete = false;
  const okno = document.createElement('div');
  okno.className = 'okno ustawienia'; okno.setAttribute('role', 'dialog'); okno.setAttribute('aria-modal', 'true'); okno.setAttribute('aria-label', 'Ustawienia albumu');
  okno.innerHTML = '<div class="tlo"></div><div class="karta-szukaj"><div class="odczyt" aria-hidden="true" inert></div><div class="szukaj-gora"><h2 tabindex="-1">Ustawienia</h2><button type="button" class="guzik zamknij">Zamknij</button></div><p class="stan" role="status"></p><div class="tresc"></div></div>';
  const $ = (s) => okno.querySelector(s), stan = $('.stan'), tresc = $('.tresc'), odczyt = $('.odczyt');
  const el = (tag, cechy = {}, ...dzieci) => { const e = Object.assign(document.createElement(tag), cechy); e.append(...dzieci); return e; };
  const guzik = (napis, klik, klasa = 'guzik') => el('button', { type: 'button', className: klasa, textContent: napis, onclick: klik });

  // Zamknąć można zawsze, także w trakcie zapisu: zapis dokończy się sam.
  const zamknij = () => window.Silnik.zamknijOkno();
  let wgrywanie = null; // sekcja „Wgraj zdjęcia z tego urządzenia”
  async function poZamknieciu() {
    trwa = false;
    if (wgrywanie && zajete) { wgrywanie.przerwij(); window.__album.powiedz('Kończę wgrywanie zaczętych zdjęć…'); while (zajete) await new Promise((r) => setTimeout(r, 200)); }
    if (zmienione) setTimeout(() => location.reload(), 150); else if (wroc && wroc.isConnected) wroc.focus({ preventScroll: true });
  }
  async function zrob(napis, robota) {
    if (zajete) return false;
    zajete = true; stan.textContent = napis; okno.querySelectorAll('button:not(.zamknij):not(.przerwij):not(.kopia *), input, select').forEach((e) => { e.disabled = true; });
    let ok = false;
    try { stan.textContent = await robota(); ok = true; } catch (b) { stan.textContent = b instanceof Blad ? b.message : 'Nie udało się. Spróbuj za chwilę.'; }
    zajete = false; okno.querySelectorAll('button:not(.kopia *), input, select').forEach((e) => { e.disabled = false; });
    return ok;
  }
  async function przyjmij(w) {
    dane = w.dane; zmienione = true;
    try { await zapiszTutaj(w.dane); } catch { /* bez pamięci przeglądarki zmiana pokaże się po chwili */ }
  }
  // zmiana, przy której znikają też wgrane pliki: wszystko w jednym zapisie
  const razemZPlikami = (pliki, zmiana) => async () => { const w = await zapiszPliki(otwarty.surowy, pliki.map((z) => ({ path: `zdjecia/${z[0]}.bin`, sha: null })), zmiana); await przyjmij(w); return `${w.komunikat} Inni zobaczą to za kilka minut.`; };
  // zmiana dla całej rodziny; to urządzenie widzi ją od razu, pozostałe po kilku minutach
  const dlaWszystkich = (zmiana, zawsze) => async () => {
    const w = await zmienDlaWszystkich(otwarty.surowy, zmiana, zawsze);
    if (!w.dane) return w.komunikat;
    await przyjmij(w);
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
    // kategorie już używane, potem podpowiedzi, na końcu własna
    const sa = [...new Map(dane.albumy.filter((x) => x.kategoria).map((x) => [x.kategoria.toLocaleLowerCase('pl'), x.kategoria])).values()].sort((x, y) => x.localeCompare(y, 'pl'));
    for (const k of ['Wakacje', 'Święta', 'Rodzina', 'Uroczystości']) if (!sa.some((x) => x.toLocaleLowerCase('pl') === k.toLocaleLowerCase('pl'))) sa.push(k);
    const NOWA = '+', wlasna = el('input', { type: 'text', autocomplete: 'off', maxLength: 30, placeholder: 'Nazwa kategorii' }); wlasna.setAttribute('aria-label', 'Nazwa nowej kategorii');
    const kategoria = el('select', { onchange: () => { nowaKat.hidden = kategoria.value !== NOWA; if (!nowaKat.hidden) wlasna.focus(); } }, el('option', { value: '', textContent: 'bez kategorii' }), ...sa.map((k) => el('option', { value: k, textContent: k })), el('option', { value: NOWA, textContent: 'Nowa kategoria…' }));
    const nowaKat = el('div', { className: 'cala', hidden: true }, wlasna);
    const ustaw = (w) => { if (w.kategoria !== undefined) { kategoria.value = sa.find((x) => x.toLocaleLowerCase('pl') === w.kategoria.toLocaleLowerCase('pl')) || ''; nowaKat.hidden = true; } nazwa.value = w.nazwa || ''; rok.value = w.rok || ''; miesiac.value = String(w.miesiac || 0); rokDo.value = w.rokDo || ''; };
    ustaw(a);
    return { ustaw, wartosci: () => ({ nazwa: nazwa.value, rok: rok.value, miesiac: miesiac.value, rokDo: rokDo.value, kategoria: kategoria.value === NOWA ? wlasna.value : kategoria.value }), el: el('div', { className: 'pola' }, pole('Nazwa', nazwa, 'cala'), pole('Rok', rok), pole('Miesiąc', miesiac), pole('Do roku', rokDo), pole('Kategoria w spisie treści', kategoria, 'cala'), nowaKat) };
  }

  // bez klucza na tym urządzeniu nic się nie zmieni, więc każda opcja prowadzi najpierw do niego
  function odslon(klasa, tekst) {
    const d = $(klasa); d.open = true; stan.textContent = tekst;
    d.scrollIntoView({ block: 'start' }); // zapas na przyklejony nagłówek i komunikat daje scroll-margin w css
    const p = d.querySelector('input'); if (p) p.focus({ preventScroll: true });
    return false;
  }
  const mozna = () => !!token() || odslon('.pierwszy-klucz', 'Najpierw wklej klucz z GitHuba. Wystarczy raz na tym urządzeniu.');
  for (const z of ['click', 'submit']) tresc.addEventListener(z, (e) => {
    if (token() || !e.target.closest(z === 'click' ? 'button' : 'form') || e.target.closest('.pierwszy-klucz, .bez-klucza, .kopia')) return;
    e.preventDefault(); e.stopPropagation(); mozna();
  }, true);

  // ustawienia idą grupami: dodawanie, albumy, kopie i hasło, to urządzenie
  const grupa = (nazwa, ...dzieci) => el('section', { className: 'grupa' }, el('h3', { textContent: nazwa }), el('div', { className: 'panel' }, ...dzieci));
  const miejsceKopii = el('div', { className: 'miejsce-kopii' }); // ten sam element po każdym rysowaniu, więc odświeżenie listy nie przerywa kopii
  // działa od razu, tylko na tym urządzeniu; album mógł też sam to włączyć, gdy gubił klatki
  const spokojne = el('input', { type: 'checkbox', id: 'spokojne', checked: document.body.classList.contains('lekki'), onchange: () => window.__album.lekko(spokojne.checked) });
  spokojne.setAttribute('role', 'switch'); spokojne.setAttribute('aria-describedby', 'spokojne-opis');
  const przewracanie = el('div', { className: 'spokojne' }, el('label', {}, spokojne, el('span', { textContent: 'Spokojne przewracanie' })), el('p', { id: 'spokojne-opis', textContent: 'Prostszy ruch kartek, płynniejszy na starszym komputerze.' }));

  function rysuj() {
    tresc.textContent = '';
    if (!token()) {
      const pole = el('input', { type: 'password', placeholder: 'Wklej klucz z GitHuba', autocomplete: 'off', spellcheck: false });
      pole.setAttribute('aria-label', 'Klucz z GitHuba');
      // opcje niżej są te same co z kluczem; klucz pokazujemy dopiero, gdy ktoś którejś użyje
      tresc.append(el('details', { className: 'pierwszy-klucz' }, el('summary', { textContent: 'Klucz z GitHuba (jeszcze go tu nie ma)' }), el('p', { textContent: 'Raz na każdym urządzeniu trzeba wkleić klucz z GitHuba. Zostanie tylko tutaj.' }),
          el('ol', {}, el('li', {}, 'Otwórz ', el('a', { href: NOWY_KLUCZ, target: '_blank', rel: 'noopener noreferrer', textContent: 'nowy klucz na GitHubie' }), '. Nazwa i uprawnienia są już wpisane.'),
            el('li', { textContent: 'W „Repository access” wybierz „Only select repositories” i zaznacz album-rodzinny.' }), el('li', { textContent: 'Dotknij „Generate token”, skopiuj klucz i wklej go tutaj.' })),
          el('form', { onsubmit: async (e) => { e.preventDefault(); const k = pole.value.trim(); if (!k) return;
            if (await zrob('Sprawdzam klucz…', async () => { const plik = await github({}, k); try { await github({ method: 'PUT', body: JSON.stringify({ message: 'Sprawdzenie klucza', sha: '0'.repeat(40), content: plik.content.replace(/\s/g, '') }) }, k); } catch (b) { if (!/właśnie zmienił|błędem 422/.test(b.message)) throw b; } localStorage.setItem(KLUCZ, k); return 'Klucz zapisany na tym urządzeniu.'; })) rysuj(); } },
          pole, el('button', { type: 'submit', className: 'guzik', textContent: 'Zapisz klucz' }))));
    }
    const link = el('input', { type: 'url', placeholder: 'https://', id: 'nowy-link', autocomplete: 'off', spellcheck: false });
    const pola = polaAlbumu({ nazwa: '', rok: '', miesiac: 0 });
    let pytane = '', samo = ''; // samo: nazwa wpisana z playlisty, a nie ręką; przy innym linku wolno ją wymienić
    link.oninput = async () => {
      const r = rozpoznaj(link.value);
      if (samo && pola.wartosci().nazwa === samo && !(r && r.lista === pytane)) { pola.ustaw({}); samo = ''; pytane = ''; }
      if (!r || !r.lista || r.lista === pytane) return;
      pytane = r.lista; // nazwę playlisty da się odczytać, nazwy ze Zdjęć Google przeglądarka nie widzi
      const n = await tytul('', `https://www.youtube.com/playlist?list=${r.lista}`);
      const juz = pola.wartosci();
      if (n && !juz.nazwa && rozpoznaj(link.value)?.lista === r.lista) { const z = rozbierz(n); samo = z.nazwa; pola.ustaw(juz.rok ? { ...juz, nazwa: z.nazwa } : z); }
    };
    const zLinku = el('form', { className: 'z-linku', noValidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const r = rozpoznaj(link.value), w = pola.wartosci();
      if (!r) { stan.textContent = 'To nie wygląda na link do playlisty ani do Zdjęć Google.'; return; }
      if (r.zdjecia && !w.nazwa.trim()) { pola.el.querySelector('input').focus(); stan.textContent = 'Wpisz nazwę albumu zdjęć. Strona nie może jej sama odczytać.'; return; }
      let n = w, cel = null, zeZdjec = false;
      if (!w.nazwa.trim()) { const t = await tytul('', `https://www.youtube.com/playlist?list=${r.lista}`); n = { ...rozbierz(t || ''), ...(w.rok.trim() ? { rok: w.rok } : {}) }; }
      try { sprawdz({ ...w, nazwa: w.nazwa.trim() || '-' }); } catch (b) { stan.textContent = b.message; pola.el.querySelectorAll('input')[1].focus(); return; }
      if (!n.rok.trim()) { // bez roku albumy o tej samej nazwie mieszają się ze sobą
        const o = await pyt.zapytaj(r.zdjecia ? 'Z którego roku są te zdjęcia? Po roku odróżniam albumy o tej samej nazwie.' : 'Z którego roku są te filmy? Po roku odróżniam albumy o tej samej nazwie. Bez niego spróbuję go znaleźć w tytułach filmów.',
          ['Wpiszę rok', null], ...(r.zdjecia ? [['Weź rok ze zdjęć', 'zdjecia']] : []), ['Dodaj bez roku', 'bez']);
        if (!o) { pola.el.querySelectorAll('input')[1].focus(); return; }
        zeZdjec = o === 'zdjecia';
      }
      const wolne = dane.albumy.filter((x) => (r.zdjecia ? !x.zdjecia : !x.filmy.length)), jest = podobny({ pasuje }, wolne, { nazwa: n.nazwa, rok: n.rok.trim(), miesiac: Number(n.miesiac) || 0 });
      if (jest) { const o = await pyt.zapytaj(`Masz już album „${opis(jest)}”. Dodać ${r.zdjecia ? 'te zdjęcia' : 'te filmy'} do niego czy zrobić osobny album?`, ['Dodaj do niego', 'tam'], ['Zrób osobny', 'osobny'], ['Wróć', null]); if (!o) return; if (o === 'tam') cel = jest; }
      if (await zrob('Dodaję…', dlaWszystkich(async (d) => (r.zdjecia ? dodajZdjecia(d, w, r.zdjecia, cel, zeZdjec) : dodajFilmy(d, await zPlaylisty(r.lista, odczyt), w, cel))))) rysuj();
    } }, el('label', { htmlFor: 'nowy-link', textContent: 'Link do Zdjęć Google albo playlisty YouTube' }), link, pola.el, el('button', { type: 'submit', className: 'guzik', textContent: 'Dodaj z linku' })), pyt = pytania(zLinku, zLinku.lastChild);
    const usuniete = dane.albumy.flatMap((a) => (a.ukryte || []).filter((k) => !(a.skasowane || []).includes(k)).map((k) => ({ a, k, f: (a.fotki || []).find((z) => (z[3] || z[0]) === k), p: ((a.pliki && a.pliki.f) || []).find((z) => z[0] === k && z[3]) }))).filter((x) => x.f || x.p);
    const u = { otwarty, dane: () => dane, zrob, przyjmij, polaAlbumu, rozbierz, sprawdz, pasuje, tenSam, opis, rysuj, mozna };
    wgrywanie = sekcjaPlikow(u);
    const spis = el('ul'), albumy = [spis];
    for (const a of dane.albumy) {
      const wiersz = el('li', {}, el('span', { textContent: opis(a) }, el('small', { textContent: a.kategoria || 'bez kategorii' })));
      const edytuj = guzik('Edytuj', () => {
        const stare = wiersz.querySelector('.edycja'); edytuj.setAttribute('aria-expanded', String(!stare)); if (stare) { stare.remove(); return; }
        const od = /\u2013/.test(a.rok) ? '' : a.rok, p0 = a.wlasne || od ? { nazwa: a.nazwa, rok: od, miesiac: a.miesiac, rokDo: a.rokDo } : rozbierz(a.nazwa);
        const pola = polaAlbumu({ ...(p0.rok ? p0 : { ...p0, ...rozbierz(a.nazwa) }), kategoria: a.kategoria || '' });
        wiersz.append(el('div', { className: 'edycja' }, el('form', { noValidate: true, onsubmit: async (e) => {
          e.preventDefault();
          if (await zrob('Zapisuję…', dlaWszystkich((d) => popraw(d, a, pola.wartosci())))) rysuj();
        } }, pola.el, el('button', { type: 'submit', className: 'guzik', textContent: 'Zapisz' })), el('div', { className: 'odlaczanie' }, ...odlaczanie)));
        pola.el.querySelector('input').focus();
      }, 'odlacz'), odlaczanie = []; // rzadkie i nieodwracalne rzeczy dopiero po wejściu w „Edytuj”
      edytuj.setAttribute('aria-expanded', 'false');
      wiersz.append(guzik('Dodaj zdjęcia', () => wgrywanie.dla(a), 'odlacz'), edytuj);
      for (const [co, jest, napis] of [['filmy', a.filmy.length, 'Odłącz filmy'], ['zdjecia', a.zdjecia, 'Odłącz zdjęcia'], ['pliki', a.pliki, 'Skasuj wgrane zdjęcia']]) {
        if (!jest) continue;
        const b = guzik(napis, async () => {
          if (b.textContent === napis) { b.textContent = co === 'zdjecia' && a.kopie ? 'Na pewno? Kopia też zniknie' : 'Na pewno?'; setTimeout(() => { b.textContent = napis; }, 4000); return; }
          // gdy album znika cały, kasujemy też jego wysłany plik i nagrania
          let zbedne = [];
          const wgrane = co === 'pliki' ? a.pliki.f.filter((z) => z[3]) : co === 'zdjecia' ? Object.values(a.kopie || {}) : [], zapisz = wgrane.length || co === 'pliki' ? (zmiana) => razemZPlikami(wgrane, zmiana) : dlaWszystkich;
          if (await zrob('Odłączam…', zapisz((d) => {
            const x = d.albumy.find((y) => tenSam(y, a)), ile = d.albumy.length, wynik = odlacz(d, a, co);
            zbedne = d.albumy.length < ile ? [...(x.link ? [`wyslane/${x.link.id}.json`] : []), ...Object.values(x.glosy || {}).map((g) => `glosy/${g.id}.json`)] : [];
            return wynik;
          }))) { rysuj(); for (const plik of zbedne) await usunPlik(plik).catch(() => {}); }
        }, 'odlacz grozny');
        odlaczanie.push(b);
      }
      const l = naLata(a);
      if (l.length) odlaczanie.unshift(guzik(`Rozdziel na lata: ${l.map(([r, n]) => `${r} (${n})`).join(', ')}`, async () => {
        if (await zrob('Rozdzielam…', async () => { let nowe = []; await przyjmij(await zapiszPliki(otwarty.surowy, [], (d) => { nowe = rozdziel(d, a.pliki.id).map(opis); })); return `Rozdzielone. Osobno jest teraz: „${nowe.join('”, „')}”. Inni zobaczą to za kilka minut.`; })) rysuj();
      }, 'odlacz'));
      spis.append(wiersz);
    }
    if (usuniete.length) {
      const zrobione = (t) => (t ? new Date(t).toLocaleString('pl-PL', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) : 'bez daty');
      // wprost do zdjęcia, gdy znamy długi adres albumu; inaczej do całego albumu
      const wGoogle = (a, f) => { if (!a.dlugi || !f[3]) return a.zdjecia; const [adres, reszta] = a.dlugi.split('?'); return `${adres}/photo/${f[3]}${reszta ? `?${reszta}` : ''}`; };
      const zmien = (co, a, k, napis) => async () => { if (await zrob('Zapisuję…', dlaWszystkich((d) => { zastosuj(d, { co, album: a.zdjecia || a.lista || idPlikow(a), zdjecie: k }); return napis; }))) rysuj(); };
      const skasuj = (a, p) => async () => { if (await zrob('Kasuję…', razemZPlikami([p], (d) => { zastosuj(d, { co: 'skasowane', album: a.zdjecia || a.lista || idPlikow(a), zdjecie: p[0] }); return 'Skasowane.'; }))) rysuj(); };
      const podglad = (p) => { const o = el('img', { alt: '' }); window.Pliki.dodaj([p]); window.Pliki.ustaw(o, `plik:${p[0]}=w640`); return o; };
      albumy.push(el('details', { open: otwarteUsuniete, ontoggle: (e) => { otwarteUsuniete = e.target.open; } }, el('summary', { textContent: `Usunięte zdjęcia (${usuniete.length})` }),
        el('p', { textContent: 'W albumie już ich nie ma. Żeby skasować któreś także w Google, otwórz je i usuń tam. „Usuń z tej listy” niczego nie kasuje w Google, a zdjęcie nadal nie wróci do albumu.' }),
        el('div', { className: 'usuniete' }, ...usuniete.map(({ a, k, f, p }) => (p ? el('figure', {}, podglad(p),
          el('figcaption', {}, el('span', { textContent: `${a.nazwa}, ${zrobione(p[6])}` }), el('div', { className: 'us-rzad' },
            guzik('Przywróć do albumu', zmien('pokaz', a, k, 'Przywrócone.'), 'us-guzik'), guzik('Skasuj na dobre', skasuj(a, p), 'us-guzik')))) : el('figure', {},
          el('img', { src: `https://lh3.googleusercontent.com/pw/${f[0]}=w200`, alt: '', referrerPolicy: 'no-referrer', loading: 'lazy' }),
          el('figcaption', {}, el('span', { textContent: `${a.nazwa}, ${zrobione(f[4])}` }),
            el('div', { className: 'us-rzad' }, el('a', { href: wGoogle(a, f), target: '_blank', rel: 'noopener noreferrer', textContent: 'Otwórz w Google, żeby skasować' }),
              guzik('Przywróć do albumu', zmien('pokaz', a, k, 'Przywrócone.'), 'us-guzik'), guzik('Usuń z tej listy', zmien('skasowane', a, k, 'Zdjęte z listy.'), 'us-guzik')))))))));
    }
    albumy.push(el('div', { className: 'odswiez' }, ...(token()
      ? [el('p', { textContent: 'Sprawdza, czy w playlistach i albumach z linków przybyło coś nowego.' }), guzik('Odśwież albumy', async () => { if (await zrob('Sprawdzam YouTube…', dlaWszystkich((d) => odswiezWszystko(d, odczyt), true))) rysuj(); }, 'guzik drugi')]
      : [el('p', { textContent: 'Sprawdza, czy w playlistach przybyło coś nowego. Zmiana będzie widoczna tylko na tym urządzeniu.' }), guzik('Odśwież filmy', () => zrob('Sprawdzam YouTube…', tylkoTutaj), 'guzik drugi bez-klucza')])));
    tresc.append(grupa('Dodaj zdjęcia i filmy', wgrywanie.el, sekcjaWgran(u), zLinku), grupa(`Albumy (${dane.albumy.length})`, ...albumy), grupa('Kopie i hasło', sekcjaGoogle(u), miejsceKopii, sekcjaHasla(u)),
      grupa('To urządzenie', przewracanie, ...(token() ? [el('div', { className: 'usun-klucz' }, el('p', { textContent: 'Klucz z GitHuba jest zapisany. Bez niego nic tu nie zmienisz.' }), guzik('Usuń klucz', () => { localStorage.removeItem(KLUCZ); stan.textContent = 'Klucz usunięty.'; rysuj(); }, 'odlacz grozny'))] : [])));
  }

  // wynik poprzedniej rzeczy znika, gdy zaczyna się następna, żeby nie zasłaniał pól
  for (const z of ['input', 'change', 'click']) tresc.addEventListener(z, (e) => { if (!zajete && (z !== 'click' || e.target.closest('summary'))) stan.textContent = ''; });
  $('.zamknij').addEventListener('click', zamknij);
  $('.tlo').addEventListener('click', zamknij);
  // kopia na dysk ma sens tylko na komputerze
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) import('./kopia.mjs?v=65').then((m) => miejsceKopii.append(m.kopia(() => dane)), () => {});
  window.Silnik.otworzOkno(okno, poZamknieciu); rysuj(); $('h2').focus();
}
