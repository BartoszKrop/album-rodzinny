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
