/* Ukryte odświeżanie. Listę filmów podaje zwykły odtwarzacz YouTube, a tytuły usługa oEmbed,
   więc nie trzeba klucza ani serwera. Panel z przyciskami jest w ustawienia.mjs. */
import { zlozAlbum } from './zloz.mjs?v=22';

let api;
export const wczytajApi = () => (api = api || new Promise((ok, zle) => {
  if (window.YT && window.YT.Player) return ok();
  window.onYouTubeIframeAPIReady = ok;
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; zle(new Error('brak API')); };
  document.head.append(s); setTimeout(() => zle(new Error('czas')), 15000);
}));

function idFilmow(lista, gdzie) {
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
async function tytul(yt, adres = `https://www.youtube.com/watch?v=${yt}`) {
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
  return { album: filmy.length ? zlozAlbum({ nazwa, lista: a.lista, zdjecia: a.zdjecia, fotki: a.fotki, filmy }) : a };
}
