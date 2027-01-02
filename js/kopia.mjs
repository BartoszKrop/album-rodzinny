/* „Kopia zapasowa” w ukrytych ustawieniach, tylko na komputerze: zdjęcia wszystkich albumów, podpisy, układ stron,
   własne znaczki i nagrania głosu trafiają do jednego folderu (Chrome, Edge) albo do pliku ZIP (pozostałe przeglądarki).
   Zdjęcia idą prosto z Google (albo z wgranych, zaszyfrowanych plików) na dysk tego komputera. Filmy zostają na YouTube, w kopii są ich tytuły i odnośniki. */
import { zB64 } from './zapis.mjs?v=59';
import { bajtyNagrania } from './glos.mjs?v=59';

const NARAZ = 4, CZESC = 3.5e9; // zwykły ZIP kończy się na 4 GB, potem zaczynamy następny plik
const ROZSZERZENIA = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heic', 'image/avif': 'avif', 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3' };
const rozszerzenie = (typ, brak) => ROZSZERZENIA[String(typ || '').split(';')[0].trim()] || brak;
const czystaNazwa = (t) => String(t).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '').slice(0, 80) || 'Album';
const mb = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.round(b / 1e6)} MB`);

// ---------- dokąd piszemy ----------
function folder(korzen) {
  const gotowe = new Map([['', korzen]]);
  async function katalog(sciezka) {
    if (gotowe.has(sciezka)) return gotowe.get(sciezka);
    const i = sciezka.lastIndexOf('/'), k = await (await katalog(i < 0 ? '' : sciezka.slice(0, i))).getDirectoryHandle(sciezka.slice(i + 1), { create: true });
    gotowe.set(sciezka, k); return k;
  }
  let kolej = Promise.resolve(); // zakładanie katalogów po kolei, zapis plików już równolegle
  return {
    async zapisz(sciezka, blob) {
      const i = sciezka.lastIndexOf('/'), k = await (kolej = kolej.catch(() => {}).then(() => katalog(i < 0 ? '' : sciezka.slice(0, i))));
      const p = await (await k.getFileHandle(sciezka.slice(i + 1), { create: true })).createWritable();
      await p.write(blob); await p.close();
    },
    async koniec() { return `w folderze „${korzen.name}”`; }
  };
}
const TABLICA = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function crc(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLICA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
// ZIP bez kompresji: zdjęcia i tak są już skompresowane, a przeglądarka trzyma kawałki na dysku, nie w pamięci
function zip(nazwa) {
  let czesci = [], spis = [], ile = 0, nr = 1;
  const d = new Date(), czas = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), data = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const liczby = (...pary) => { const b = new Uint8Array(pary.reduce((s, [, n]) => s + n, 0)), v = new DataView(b.buffer); let i = 0; for (const [x, n] of pary) { if (n === 2) v.setUint16(i, x, true); else v.setUint32(i, x, true); i += n; } return b; };
  function pobierz(ostatni) {
    const poczatek = ile, rozmiar = spis.reduce((s, x) => s + x.reduce((q, y) => q + y.length, 0), 0);
    const blob = new Blob([...czesci, ...spis.flat(), liczby([0x06054b50, 4], [0, 2], [0, 2], [spis.length, 2], [spis.length, 2], [rozmiar, 4], [poczatek, 4], [0, 2])], { type: 'application/zip' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${nazwa}${nr === 1 && ostatni ? '' : ` część ${nr}`}.zip` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 600000);
    nr++; czesci = []; spis = []; ile = 0;
  }
  return {
    async zapisz(sciezka, blob) {
      const bajty = new Uint8Array(await blob.arrayBuffer()), suma = crc(bajty), n = new TextEncoder().encode(sciezka);
      if (ile + bajty.length > CZESC || spis.length > 60000) pobierz(false);
      const wspolne = [[20, 2], [0x0800, 2], [0, 2], [czas, 2], [data, 2], [suma, 4], [bajty.length, 4], [bajty.length, 4], [n.length, 2], [0, 2]];
      spis.push([liczby([0x02014b50, 4], [20, 2], ...wspolne, [0, 2], [0, 2], [0, 2], [0, 4], [ile, 4]), n]);
      czesci.push(liczby([0x04034b50, 4], ...wspolne), n, new Blob([bajty])); ile += 30 + n.length + bajty.length;
    },
    async koniec() { const wiele = nr > 1; pobierz(!wiele); return wiele ? `w pobranych plikach ZIP (${nr - 1})` : 'w pobranym pliku ZIP'; }
  };
}

// ---------- co zapisujemy ----------
function plan(dane) {
  const zdjecia = [], nagrania = [], teksty = [], uzyte = new Set();
  for (const a of dane.albumy) {
    let kat = czystaNazwa([`${a.rok || ''}${a.miesiac ? `-${String(a.miesiac).padStart(2, '0')}` : ''}`, a.nazwa].filter(Boolean).join(' '));
    for (let n = 2, k = kat; uzyte.has(kat.toLowerCase()); n++) kat = `${k} (${n})`;
    uzyte.add(kat.toLowerCase());
    const ukryte = new Set([...(a.ukryte || []), ...(a.skasowane || [])]), opisy = [];
    const wpis = (klucz, nazwa) => {
      const p = (a.podpisy || {})[klucz], g = (a.glosy || {})[klucz];
      if (p && p.t) opisy.push(`${nazwa}: ${p.t}`);
      if (g) nagrania.push({ g, kat, nazwa: `${nazwa} nagranie`, opis: `${a.nazwa}, nagranie przy „${nazwa}”` });
    };
    (a.zdjecia ? a.fotki || [] : []).filter((z) => /^[\w-]+$/.test(z[0]) && !ukryte.has(z[3] || z[0])).forEach((z, i) => {
      const nazwa = `${String(i + 1).padStart(3, '0')}${z[4] ? ` ${new Date(z[4]).toISOString().slice(0, 10)}` : ''}`;
      zdjecia.push({ kod: z[0], kopia: (a.kopie || {})[z[3] || z[0]], kat, nazwa, opis: `${a.nazwa}, zdjęcie ${i + 1}` }); wpis(z[3] || z[0], nazwa);
    });
    const zGoogle = a.zdjecia ? (a.fotki || []).length : 0; // wgrane pliki numerujemy dalej
    ((a.pliki && a.pliki.f) || []).filter((z) => z[3] && !ukryte.has(z[0])).forEach((z, i) => {
      const nazwa = `${String(zGoogle + i + 1).padStart(3, '0')}${z[6] ? ` ${new Date(z[6]).toISOString().slice(0, 10)}` : ''}`;
      zdjecia.push({ plik: z[0], wpis: z, kat, nazwa, opis: `${a.nazwa}, zdjęcie ${zGoogle + i + 1}` }); wpis(z[0], nazwa);
    });
    const filmy = (a.filmy || []).map((f, i) => { wpis(`f:${f.yt}`, `film ${i + 1}`); return `${i + 1}. ${f.tytul}${f.czas ? ` (${f.czas})` : ''}\n   https://youtu.be/${f.yt}`; });
    const napisy = (a.strony || []).flatMap((s) => (s.t || []).map((e) => e.t)).filter(Boolean);
    const t = [a.nazwa, [a.rok, a.miesiac && `miesiąc ${a.miesiac}`].filter(Boolean).join(', '), a.zdjecia && `Album w Zdjęciach Google: ${a.zdjecia}`, opisy.length && `\nPODPISY\n${opisy.join('\n')}`, napisy.length && `\nNAPISY NA STRONACH\n${napisy.join('\n')}`, filmy.length && `\nFILMY (zostają na YouTube)\n${filmy.join('\n')}`].filter(Boolean).join('\n');
    teksty.push([`${kat}/opis albumu.txt`, t]);
  }
  return { zdjecia, nagrania, teksty };
}

class Przerwane extends Error {}
/* Zwraca { ile, nieudane, gdzie, google }. google: Google nie oddaje przeglądarce samych plików (pokazać je wolno, zapisać nie). */
async function zrobKopie(dane, cel, { postep, trwa, tylko }) {
  const p = plan(dane), zdjecia = tylko ? tylko.zdjecia : p.zdjecia, nagrania = tylko ? tylko.nagrania : p.nagrania, nieudane = { zdjecia: [], nagrania: [] };
  let ile = 0, bajty = 0, google = false;
  const czekaj = (ms) => new Promise((r) => setTimeout(r, ms)), sprawdz = () => { if (!trwa()) throw new Przerwane(); };
  async function zdjecie(z) {
    if (z.plik) window.Pliki.dodaj([z.wpis]);
    for (let proba = 0; proba < 3; proba++) {
      sprawdz();
      if (z.plik) { try { return await window.Pliki.blob(z.plik, false); } catch { /* następna próba */ } }
      // „=d” to oryginalny plik razem z datą i miejscem, „=s0” pełny rozmiar przeliczony przez Google
      if (google && z.kopia) proba = 2;
      for (const r of z.plik || google ? [] : ['d', 's0']) {
        try {
          const o = await fetch(`https://lh3.googleusercontent.com/pw/${z.kod}=${r}`, { referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' });
          const b = o.ok && await o.blob();
          if (b && b.size && /^image\//.test(b.type)) return b;
        } catch { /* następna próba */ }
      }
      // Google nie oddaje pliku, ale mamy jego kopię na GitHubie
      if (z.kopia) { const [id, k, m, d] = z.kopia; window.Pliki.dodaj([[id, 0, 0, k, m, d]]); try { const b = await window.Pliki.blob(id, false); z.zKopii = true; return b; } catch { /* następna próba */ } }
      if (proba < 2) await czekaj(1200 * (proba + 1));
    }
    return null;
  }
  // znaki i układ najpierw: są małe, a najtrudniej byłoby je odtworzyć
  if (!tylko) {
    for (const [s, t] of p.teksty) { sprawdz(); await cel.zapisz(s, new Blob([`\ufeff${t}\n`.replace(/\n/g, '\r\n')], { type: 'text/plain' })); }
    for (const [i, z] of (dane.znaczki || []).entries()) { const m = /^data:(image\/\w+);base64,(.+)$/.exec(z.d || ''); if (m) await cel.zapisz(`Własne znaczki/znaczek ${i + 1}.${rozszerzenie(m[1], 'png')}`, new Blob([zB64(m[2])], { type: m[1] })); }
    await cel.zapisz('Układ albumu/album.json', new Blob([JSON.stringify(dane, null, 1)], { type: 'application/json' }));
    await cel.zapisz('PRZECZYTAJ.txt', new Blob([`\ufeffKopia zapasowa albumu rodzinnego, ${new Date().toLocaleDateString('pl-PL')}\n\nKażdy album ma swój folder: zdjęcia w kolejności z albumu, „opis albumu.txt” z podpisami i listą filmów, nagrania głosu obok zdjęć.\n„Własne znaczki” to naklejki zrobione w albumie.\n„Układ albumu/album.json” to wszystkie dane albumu: układ stron, podpisy i ustawienia. Z tego pliku można odtworzyć album.\nFilmy zostają na YouTube, tu są tylko ich tytuły i odnośniki.\nZdjęć usuniętych z albumu w kopii nie ma.\n`.replace(/\n/g, '\r\n')], { type: 'text/plain' }));
  }
  const razem = zdjecia.length + nagrania.length, licz = () => postep(ile, razem, bajty);
  licz();
  for (const n of nagrania) {
    sprawdz();
    try { const b = await bajtyNagrania(n.g); await cel.zapisz(`${n.kat}/${n.nazwa}.${rozszerzenie(n.g.typ, 'webm')}`, new Blob([b], { type: String(n.g.typ || '') })); ile++; bajty += b.length; } catch (e) { if (e instanceof Przerwane || e.name === 'QuotaExceededError' || e.name === 'NotAllowedError') throw e; nieudane.nagrania.push(n); }
    licz();
  }
  let i = 0, udane = 0, zle = 0;
  await Promise.all(Array.from({ length: NARAZ }, async () => {
    while (i < zdjecia.length) {
      const z = zdjecia[i++]; if (google && z.kod && !z.kopia) continue;
      const b = await zdjecie(z);
      sprawdz();
      if (b) { await cel.zapisz(`${z.kat}/${z.nazwa}.${rozszerzenie(b.type, 'jpg')}`, b); if (z.kod && !z.zKopii) udane++; ile++; bajty += b.size; } else { nieudane.zdjecia.push(z); if (z.kod) zle++; }
      if (!udane && zle >= NARAZ && navigator.onLine) google = true; // ani jedno z pierwszych: dalej nie ma po co
      licz();
    }
  }));
  if (google) nieudane.zdjecia = zdjecia.filter((z) => (z.kod && !z.kopia) || nieudane.zdjecia.includes(z));
  return { ile, bajty, nieudane, google, gdzie: await cel.koniec() };
}

// ---------- kawałek okna ustawień ----------
export function kopia(wezDane) {
  const el = (tag, cechy = {}, ...dzieci) => { const e = Object.assign(document.createElement(tag), cechy); e.append(...dzieci); return e; };
  const stan = el('p', { className: 'kz-stan' }), pasek = el('progress', { hidden: true, max: 1, value: 0 }), wynik = el('div', { className: 'kz-wynik' }), start = el('button', { type: 'button', className: 'guzik', textContent: 'Zrób kopię zapasową' }), stop = el('button', { type: 'button', className: 'odlacz', textContent: 'Przerwij', hidden: true });
  stan.setAttribute('role', 'status'); pasek.setAttribute('aria-label', 'Postęp kopii');
  const sekcja = el('details', { className: 'kopia' }, el('summary', { textContent: 'Kopia zapasowa na tym komputerze' }),
    el('p', { textContent: `Zdjęcia wszystkich albumów, podpisy, układ stron, znaczki i nagrania zapiszą się na tym komputerze${window.showDirectoryPicker ? ', w folderze, który wskażesz' : ', w pliku ZIP'}. Przy kilkuset zdjęciach może to potrwać. Nie zamykaj w tym czasie tego okna.` }), start, pasek, stan, stop, wynik);
  let trwa = false;
  const pilnuj = (e) => { e.preventDefault(); e.returnValue = ''; };
  async function rob(tylko) {
    if (trwa) return;
    let cel;
    const nazwa = `Album rodzinny, kopia ${new Date().toLocaleDateString('sv-SE')}`;
    if (window.showDirectoryPicker) {
      try { const k = await window.showDirectoryPicker({ mode: 'readwrite', id: 'album-kopia' }); cel = folder(await k.getDirectoryHandle(nazwa, { create: true })); } catch (b) { if (b.name !== 'AbortError') stan.textContent = 'Nie mogę pisać w tym folderze. Wybierz inny.'; return; }
    } else cel = zip(nazwa);
    trwa = true; start.disabled = true; stop.hidden = pasek.hidden = false; wynik.replaceChildren(); addEventListener('beforeunload', pilnuj);
    try {
      const w = await zrobKopie(wezDane(), cel, { tylko, trwa: () => trwa && sekcja.isConnected, postep: (ile, razem, bajty) => { pasek.max = razem || 1; pasek.value = ile; stan.textContent = `Zapisane ${ile} z ${razem}${bajty > 5e5 ? `, ${mb(bajty)}` : ''}…`; } });
      const zle = [...w.nieudane.zdjecia, ...w.nieudane.nagrania];
      stan.textContent = `${zle.length ? 'Kopia jest niepełna' : 'Kopia gotowa'}, ${w.gdzie}. Zdjęć i nagrań: ${w.ile}${w.bajty > 5e5 ? `, ${mb(w.bajty)}` : ''}.`;
      if (w.google) {
        wynik.append(el('p', { textContent: 'Google nie pozwolił przeglądarce zapisać plików zdjęć. Reszta kopii jest zapisana. Zdjęcia pobierzesz tak: otwórz album poniżej, a potem w menu z trzema kropkami wybierz „Pobierz wszystko”.' }),
          el('ul', {}, ...wezDane().albumy.filter((a) => a.zdjecia).map((a) => el('li', {}, el('a', { href: a.zdjecia, target: '_blank', rel: 'noopener noreferrer', textContent: `${a.nazwa}${a.rok ? `, ${a.rok}` : ''}` })))));
      } else if (zle.length) {
        wynik.append(el('p', { textContent: `Nie udało się pobrać (${zle.length}):` }), el('ul', {}, ...zle.map((x) => el('li', { textContent: x.opis }))),
          el('button', { type: 'button', className: 'guzik', textContent: 'Spróbuj pobrać brakujące', onclick: () => rob(w.nieudane) }));
      }
    } catch (b) {
      stan.textContent = b instanceof Przerwane ? 'Kopia przerwana. To, co już się zapisało, zostaje.' : b.name === 'QuotaExceededError' ? 'Na dysku zabrakło miejsca.' : 'Nie udało się zapisać kopii na dysku. Spróbuj w innym folderze.';
    }
    trwa = false; start.disabled = false; stop.hidden = pasek.hidden = true; removeEventListener('beforeunload', pilnuj);
  }
  start.onclick = () => rob(); stop.onclick = () => { trwa = false; stan.textContent = 'Przerywam…'; };
  return sekcja;
}
