/* Wspólne dla skryptu i przeglądarki. */
// Jedna playlista to jeden album: nazwa z playlisty, rok z playlisty albo z filmów "2009 Zakopane 01"
export function zlozAlbum({ nazwa, filmy, lista, zdjecia = null }) {
  const wzor = /^\s*((?:19|20)\d{2})\s+(.+?)(?:\s+(\d{1,3}))?\s*$/;
  const opisane = filmy.map((f) => ({ f, m: f.tytul.match(wzor) }));
  const zPlaylisty = nazwa.match(/^\s*((?:19|20)\d{2})\s+(.+?)\s*$/);
  const lata = opisane.filter((x) => x.m).map((x) => x.m[1]).sort();
  const od = lata[0] || '', doRoku = lata[lata.length - 1] || '';
  const rok = zPlaylisty ? zPlaylisty[1] : od === doRoku ? od : `${od}\u2013${doRoku.slice(2)}`;
  // Gdy wszystkie tytuły mają rok, układamy filmy po kolei. W przeciwnym razie zostaje kolejność z playlisty.
  if (opisane.every((x) => x.m)) opisane.sort(({ m: a }, { m: b }) => a[1].localeCompare(b[1]) || a[2].localeCompare(b[2], 'pl') || (a[3] ?? 0) - (b[3] ?? 0));
  // lista i playlista (surowa nazwa) są potrzebne do ukrytego odświeżania w przeglądarce
  return { rok, lista, playlista: nazwa, nazwa: zPlaylisty ? zPlaylisty[2] : nazwa.trim() || opisane[0].m?.[2] || filmy[0].tytul, zdjecia, filmy: opisane.map((x) => x.f) };
}

// ---------- łączenie albumów ze Zdjęć Google z playlistami po nazwie ----------
const rokZ = (t) => (t.match(/\b(?:19|20)\d{2}\b/) || [''])[0];
const klucz = (t) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(?:19|20)\d{2}\b/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function polaczZdjecia(albumy, osobne) {
  for (const { nazwa, zdjecia } of osobne.toSorted((a, b) => !rokZ(a.nazwa) - !rokZ(b.nazwa))) { // najpierw nazwy z rokiem, są pewniejsze
    const rok = rokZ(nazwa), k = klucz(nazwa);
    const pasuja = albumy.filter((a) => a.filmy.length && !a.zdjecia && k && klucz(a.nazwa) === k);
    // Ten sam rok wygrywa. Bez roku w nazwie łączymy tylko wtedy, gdy pasuje dokładnie jeden album.
    const para = pasuja.find((a) => rok && a.rok === rok) || (pasuja.length === 1 && (!rok || !/^\d{4}$/.test(pasuja[0].rok)) ? pasuja[0] : null);
    if (para) para.zdjecia = zdjecia;
    else albumy.push({ rok, nazwa: nazwa.replace(/^\s*(?:19|20)\d{2}\s+(?=\S)/, '').trim(), zdjecia, filmy: [] });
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
