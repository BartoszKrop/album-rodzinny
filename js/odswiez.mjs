/* Ukryte odświeżanie. Listę filmów podaje zwykły odtwarzacz YouTube, a tytuły usługa oEmbed,
   więc nie trzeba klucza ani serwera. Wynik zostaje na tym urządzeniu. */
import { zlozAlbum, porownaj } from './zloz.mjs?v=15';

let api;
const wczytajApi = () => (api = api || new Promise((ok, zle) => {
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
async function nowyAlbum(a, gdzie) {
  const id = a.lista && await idFilmow(a.lista, gdzie);
  if (!id) return { album: a, blad: !!a.lista };
  const stare = new Map(a.filmy.map((f) => [f.yt, f]));
  const filmy = (await Promise.all(id.map(async (yt) => { const s = stare.get(yt), t = await tytul(yt); return t || s ? { yt, tytul: t || s.tytul, czas: s ? s.czas : '', m: s ? s.m : '' } : null; }))).filter(Boolean);
  const nazwa = await tytul('', `https://www.youtube.com/playlist?list=${a.lista}`) || a.playlista || ''; // playlista mogła zmienić nazwę
  return { album: filmy.length ? zlozAlbum({ nazwa, lista: a.lista, zdjecia: a.zdjecia, filmy }) : a };
}

let trwa = false;
export async function odswiez(dane, zapisz) {
  if (trwa) return;
  trwa = true;
  const tlo = document.getElementById('album'), wroc = document.activeElement;
  const okno = document.createElement('div');
  okno.className = 'okno odswiezanie'; okno.setAttribute('role', 'dialog'); okno.setAttribute('aria-modal', 'true'); okno.setAttribute('aria-label', 'Odświeżanie albumu');
  okno.innerHTML = '<div class="tlo"></div><div class="karta-szukaj"><div class="odczyt" aria-hidden="true" inert></div><p role="status">Szukam nowych filmów…</p><button type="button" class="guzik" hidden>Zamknij</button></div>';
  const stan = okno.querySelector('p'), guzik = okno.querySelector('button'), odczyt = okno.querySelector('.odczyt');
  const zamknij = () => { okno.remove(); tlo.inert = false; trwa = false; if (wroc && wroc.isConnected) wroc.focus({ preventScroll: true }); };
  const koniec = (t) => { stan.textContent = t; guzik.hidden = false; guzik.focus(); };
  guzik.addEventListener('click', zamknij);
  okno.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' && !guzik.hidden) zamknij(); });
  tlo.inert = true; document.body.append(okno);
  try {
    await wczytajApi();
    const wyniki = [];
    for (let i = 0; i < dane.albumy.length; i += 3) wyniki.push(...await Promise.all(dane.albumy.slice(i, i + 3).map((a) => nowyAlbum(a, odczyt))));
    const nowe = { ...dane, albumy: wyniki.map((w) => w.album).sort(porownaj) };
    const lista = (d) => d.albumy.flatMap((a) => a.filmy.map((f) => `${a.playlista} ${f.yt} ${f.tytul}`)).sort().join('\n');
    const bledy = wyniki.filter((w) => w.blad).length;
    const bezZmian = lista(nowe) === lista(dane), znak = Date.now().toString(36);
    try { localStorage.setItem('album-mini', znak); } catch { /* tryb prywatny */ }
    if (bezZmian) document.querySelectorAll('img[src*="ytimg.com"]').forEach((i) => { i.src = `${i.src.split('?')[0]}?n=${znak}`; });
    if (bezZmian) return koniec(bledy ? 'Nie udało się odczytać playlist z YouTube. Spróbuj za chwilę.' : 'Album jest aktualny.');
    await zapisz(nowe);
    stan.textContent = 'Są zmiany, otwieram album na nowo.';
    setTimeout(() => location.reload(), 1100);
  } catch { koniec('Nie udało się połączyć z YouTube. Spróbuj za chwilę.'); }
}
