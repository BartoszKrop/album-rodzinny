/* Ukryte odświeżanie. Listę filmów podaje zwykły odtwarzacz YouTube, a tytuły usługa oEmbed,
   więc nie trzeba klucza ani serwera. Panel z przyciskami jest w ustawienia.mjs. */
import { zlozAlbum } from './zloz.mjs?v=39';

let api;
export const wczytajApi = () => (api = api || new Promise((ok, zle) => {
  if (window.YT && window.YT.Player) return ok();
  window.onYouTubeIframeAPIReady = ok;
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; zle(new Error('brak API')); };
  document.head.append(s); setTimeout(() => zle(new Error('czas')), 15000);
}));

function zOdtwarzacza(lista, gdzie) {
  return new Promise((ok) => {
    const el = document.createElement('div'); gdzie.append(el);
    let zegar, gracz;
    const koniec = (w) => { clearInterval(zegar); clearTimeout(limit); try { gracz.destroy(); } catch { /* już usunięty */ } ok(w); };
    const limit = setTimeout(() => koniec(null), 12000);
    gracz = new window.YT.Player(el, { width: 200, height: 200, playerVars: { listType: 'playlist', list: lista }, events: {
      onReady() { zegar = setInterval(() => { const l = gracz.getPlaylist && gracz.getPlaylist(); if (l && l.length) koniec([...new Set(l)]); }, 250); }
    } });
  });
}
export /* Odtwarzacz YouTube czasem gubi film z listy, więc pytamy trzy razy i sumujemy odpowiedzi.
   Film usunięty z playlisty nie wróci w żadnej z nich. */
async function idFilmow(lista, gdzie) {
  const listy = (await Promise.all([1, 2, 3].map(() => zOdtwarzacza(lista, gdzie)))).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!listy.length) return null;
  const wynik = listy[0].slice();
  for (const l of listy.slice(1)) l.forEach((id, i) => { if (!wynik.includes(id)) wynik.splice(i ? wynik.indexOf(l[i - 1]) + 1 : 0, 0, id); });
  return wynik;
}
export async function tytul(yt, adres = `https://www.youtube.com/watch?v=${yt}`) {
  try {
    const o = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(adres)}`);
    return o.ok ? (await o.json()).title : null;
  } catch { return null; }
}
export async function nowyAlbum(a, gdzie) {
  const id = a.lista && await idFilmow(a.lista, gdzie);
  if (!id) return { album: a, blad: !!a.lista };
  const stare = new Map(a.filmy.map((f) => [f.yt, f]));
  const filmy = (await Promise.all(id.map(async (yt) => { const s = stare.get(yt), t = await tytul(yt); return t || s ? { yt, tytul: t || s.tytul, czas: s ? s.czas : '', m: s ? s.m : '' } : null; }))).filter(Boolean);
  const nazwa = await tytul('', `https://www.youtube.com/playlist?list=${a.lista}`) || a.playlista || ''; // playlista mogła zmienić nazwę
  if (!filmy.length) return { album: a };
  const nowy = zlozAlbum({ nazwa, lista: a.lista, zdjecia: a.zdjecia, fotki: a.fotki, filmy });
  // nazwa i lata poprawione w ustawieniach zostają, choćby playlista na YouTube nazywała się inaczej
  if (a.wlasne) Object.assign(nowy, { wlasne: true, nazwa: a.nazwa, rok: a.rok, miesiac: a.miesiac, rokDo: a.rokDo });
  for (const k of ['ukryte', 'skasowane', 'strony', 'dlugi']) if (a[k]) nowy[k] = a[k];
  return { album: nowy };
}
