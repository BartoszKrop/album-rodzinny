/* Wspólne dla skryptu i przeglądarki. */
// Data na początku nazwy: "07 2009 Zakopane" to miesiąc i rok, "2009 Zakopane" to sam rok. Między nimi może być spacja, kropka albo myślnik.
export function czytajDate(t) {
  const m = t.match(/^\s*(?:(0?[1-9]|1[0-2])[\s.\-–\/_]+|(0[1-9]|1[0-2]))?((?:19|20)\d{2})(?!\d)[\s.\-–:,_]*(.*?)\s*$/s);
  return m ? { miesiac: Number(m[1] || m[2] || 0), rok: m[3], reszta: m[4] } : null;
}
const rokZ = (t) => (t.match(/(?:^|\D)((?:19|20)\d{2})(?!\d)/) || ['', ''])[1];
// Od najstarszych: rok, potem miesiąc. W danym roku albumy bez miesiąca są po tych z miesiącem, a bez roku na samym końcu.
export const porownaj = (a, b) => (a.rok || '9999').slice(0, 4).localeCompare((b.rok || '9999').slice(0, 4)) || (a.miesiac || 13) - (b.miesiac || 13) || a.nazwa.localeCompare(b.nazwa, 'pl', { numeric: true });

// Jedna playlista to jeden album: nazwa i data z playlisty, a gdy jej brakuje, rok z filmów "2009 Zakopane 01"
export function zlozAlbum({ nazwa, filmy, lista, zdjecia = null, fotki }) {
  const opisane = filmy.map((f) => { const d = czytajDate(f.tytul), n = d && d.reszta.match(/^(.*?)(?:\s+(\d{1,3}))?$/s); return { f, d: d && { ...d, tekst: n[1], nr: Number(n[2] || 0) } }; });
  const data = czytajDate(nazwa), lata = opisane.filter((x) => x.d).map((x) => x.d.rok).sort();
  const od = lata[0] || '', doRoku = lata[lata.length - 1] || '';
  const rok = (data && data.rok) || rokZ(nazwa) || (od === doRoku ? od : `${od}\u2013${doRoku.slice(2)}`);
  // Gdy wszystkie tytuły mają rok, układamy filmy po kolei. W przeciwnym razie zostaje kolejność z playlisty.
  if (opisane.every((x) => x.d)) opisane.sort(({ d: a }, { d: b }) => a.rok.localeCompare(b.rok) || (a.miesiac || 13) - (b.miesiac || 13) || a.tekst.localeCompare(b.tekst, 'pl') || a.nr - b.nr);
  // lista i playlista (surowa nazwa) są potrzebne do ukrytego odświeżania w przeglądarce
  return { rok, miesiac: data ? data.miesiac : 0, lista, playlista: nazwa, nazwa: (data ? data.reszta : nazwa.trim()) || opisane[0].d?.tekst || filmy[0].tytul, zdjecia, fotki, filmy: opisane.map((x) => x.f) };
}

// To, co rodzina dopisała do albumu. Musi przetrwać każde składanie albumu od nowa.
export const POLA = ['strony', 'papier', 'podpisy', 'glosy', 'ukryte', 'skasowane', 'dlugi', 'link', 'ulubione', 'pliki', 'kopie', 'rokZeZdjec', 'kategoria'];
export function przeniesPola(z, na) { for (const k of POLA) if (z[k] !== undefined) na[k] = z[k]; return na; }

// ---------- zdjęcia z Google skopiowane na GitHub: a.kopie = { klucz zdjęcia: [id pliku, klucz szyfru, bajty małej, bajty dużej] } ----------
// ile miejsca zajmują zaszyfrowane zdjęcia; strona na GitHubie mieści 1 GB, zostawiamy zapas na resztę albumu
export const LIMIT = 950e6;
export const zajete = (dane) => dane.albumy.reduce((s, a) => s + ((a.pliki && a.pliki.f) || []).reduce((q, z) => q + (z[4] || 0) + (z[5] || 0), 0) + Object.values(a.kopie || {}).reduce((q, z) => q + z[2] + z[3], 0), 0);
export const kluczFotki = (z) => z[3] || z[0];
/* Nowa lista zdjęć z Google nałożona na starą. Zdjęcie, które zniknęło z Google, zostaje na swoim miejscu, jeśli ma kopię
   i nie jest usunięte z albumu. Dzięki temu kopia naprawdę jest zapasem, a nie odbiciem Google. */
export function scalFotki(a, nowe) {
  const sa = new Set(nowe.map(kluczFotki)), usuniete = new Set([...(a.ukryte || []), ...(a.skasowane || [])]), wynik = nowe.slice();
  (a.fotki || []).forEach((z, i, stare) => {
    const k = kluczFotki(z);
    if (sa.has(k) || usuniete.has(k) || !(a.kopie || {})[k]) return;
    const przed = i ? wynik.findIndex((x) => kluczFotki(x) === kluczFotki(stare[i - 1])) : -1;
    wynik.splice(przed + 1, 0, z);
  });
  return wynik;
}

// ---------- kopia jednego albumu dla linku „Wyślij” (przeglądarka i skrypt muszą budować ją tak samo) ----------
/* Zawiera tylko ten album. Usunięte zdjęcia zostają jako puste miejsca bez adresu, bo z liczby i kolejności
   wszystkich zdjęć wynika podział na strony. Odnośnik do albumu w Google pokazałby usunięte, więc wtedy go nie ma. */
export function kopiaAlbumu(dane, a) {
  const schowane = new Set([...(a.ukryte || []), ...(a.skasowane || [])]), puste = new Map();
  const fotki = (a.zdjecia ? a.fotki || [] : []).filter((z) => /^[\w-]+$/.test(z[0])).map((z, i) => {
    const k = z[3] || z[0];
    if (!schowane.has(k)) return z.slice(0, 4);
    puste.set(k, `-${i}`);
    return ['_', 1, 1, `-${i}`];
  });
  const zGoogle = puste.size;
  // wgrane pliki idą z własnymi kluczami; skrót i czas oryginału są tylko dla właściciela
  const pliki = ((a.pliki && a.pliki.f) || []).map(([id, w, h, k, mala, duza], i) => {
    if (k && !schowane.has(id)) return [id, w, h, k, mala, duza];
    puste.set(id, `-p${i}`);
    return [`-p${i}`, 1, 1, '', 0, 0];
  });
  const widac = new Set([...fotki.map((z) => z[3] || z[0]), ...pliki.map((z) => z[0]), ...a.filmy.map((f) => `f:${f.yt}`)]);
  for (const k of puste.values()) widac.delete(k);
  const nowy = (k) => (widac.has(k) ? k : puste.get(k) || '-');
  const tylkoWidoczne = (o) => { const w = Object.fromEntries(Object.entries(o || {}).filter(([k]) => widac.has(k))); return Object.keys(w).length ? w : undefined; };
  const kopia = { nazwa: a.nazwa, rok: a.rok, miesiac: a.miesiac, rokDo: a.rokDo, papier: a.papier, zdjecia: null, filmy: a.filmy.map(({ yt, tytul, czas, m }) => ({ yt, tytul, czas, m })) };
  if (a.zdjecia) Object.assign(kopia, { zdjecia: zGoogle ? 'https://photos.google.com/' : a.zdjecia, bezGoogle: zGoogle ? 1 : undefined, fotki });
  if (pliki.length) kopia.pliki = { id: 'pliki', f: pliki };
  if (puste.size) kopia.ukryte = [...puste.values()];
  if (a.strony) kopia.strony = a.strony.map((s) => ({ ...s, z: (s.z || []).map(nowy), kot: s.kot && nowy(s.kot), el: s.el && s.el.map((e) => ({ ...e, k: nowy(e.k) })) }));
  Object.assign(kopia, { podpisy: tylkoWidoczne(a.podpisy), glosy: tylkoWidoczne(a.glosy), kopie: a.zdjecia ? tylkoWidoczne(a.kopie) : undefined });
  const uzyte = new Set((a.strony || []).flatMap((s) => (s.n || []).map((e) => e.n)));
  const znaczki = (dane.znaczki || []).filter((z) => uzyte.has(`moj:${z.id}`));
  // przez JSON, żeby puste pola znikły i porównanie ze starą kopią było dokładne
  return JSON.parse(JSON.stringify({ tytul: dane.tytul, albumy: [kopia], znaczki: znaczki.length ? znaczki : undefined }));
}

// ---------- łączenie albumów ze Zdjęć Google z playlistami po nazwie ----------
const klucz = (t) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(?:19|20)\d{2}\b/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function polaczZdjecia(albumy, osobne) {
  const opis = osobne.map((o) => { const d = czytajDate(o.nazwa); return { ...o, rok: d ? d.rok : rokZ(o.nazwa), miesiac: d ? d.miesiac : 0, tekst: (d && d.reszta) || o.nazwa.trim() }; });
  for (const { rok, miesiac, tekst, zdjecia, fotki } of opis.sort((a, b) => !a.rok - !b.rok || !a.miesiac - !b.miesiac)) { // najpierw nazwy z dokładną datą, są pewniejsze
    const k = klucz(tekst);
    const pasuja = albumy.filter((a) => a.filmy.length && !a.zdjecia && k && klucz(a.nazwa) === k && !(miesiac && a.miesiac && a.miesiac !== miesiac));
    // Ta sama data wygrywa. Bez roku w nazwie łączymy tylko wtedy, gdy pasuje dokładnie jeden album.
    const para = pasuja.find((a) => rok && a.rok === rok && a.miesiac === miesiac) || pasuja.find((a) => rok && a.rok === rok) || (pasuja.length === 1 && (!rok || !/^\d{4}$/.test(pasuja[0].rok)) ? pasuja[0] : null);
    if (para) Object.assign(para, { zdjecia, fotki });
    else albumy.push({ rok, miesiac, nazwa: tekst, zdjecia, fotki, filmy: [] });
  }
  return albumy;
}
// Nazwa ze strony udostępnionego albumu; og:title bywa z dopiskiem daty po kropce środkowej.
export function nazwaZdjec(html) {
  const og = (html.match(/<meta[^>]+property="og:title"[^>]*>/) || [''])[0].match(/content="([^"]*)"/), tytul = html.match(/<title[^>]*>([^<]*)<\/title>/);
  const znaki = (t) => t.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const czysto = (t) => znaki(t || '').replace(/\s+[-–—]\s+(Google Photos|Zdjęcia Google)\s*$/i, '').replace(/\s+·\s.*$/s, '').trim();
  return [og && og[1], tytul && tytul[1]].map(czysto).find((t) => t && !/^(Google Photos|Zdjęcia Google|Google Fotos)$/i.test(t)) || '';
}

// Zdjęcia ze strony udostępnionego albumu: [kod adresu, szerokość, wysokość, trwały identyfikator, czas zrobienia].
// Czas to milisekundy już w strefie, w której zrobiono zdjęcie (0, gdy brak). Nazw plików ta strona nie podaje.
// To nie jest oficjalny interfejs Google: gdy strona się zmieni, lista wyjdzie pusta, a w albumie zostanie sam odnośnik.
export function fotkiZdjec(html) {
  const w = [...html.matchAll(/\["(AF1Qip[\w-]+)",\["https:\/\/lh3\.googleusercontent\.com\/pw\/([\w-]+)",(\d+),(\d+)/g)];
  return [...new Map(w.map(([, id, k, s, h], i) => {
    const czas = html.slice(w[i].index, w[i + 1] ? w[i + 1].index : w[i].index + 3000).match(/\],(\d{12,13}),"[\w-]+",(-?\d+),/);
    return [id, [k, Number(s), Number(h), id, czas ? Number(czas[1]) + Number(czas[2]) : 0]];
  })).values()];
}
