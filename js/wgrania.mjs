/* Ostatnie wgrania: cofnięcie pomyłki, przeniesienie do innego albumu i rozdzielenie albumu na lata.
   Każde wgrane zdjęcie pamięta, z którego wgrania pochodzi: z[9] w a.pliki.f to chwila jego rozpoczęcia, wspólna dla całej grupy. */
import { losoweId, zapiszPliki, usunPlik, Blad } from './zapis.mjs?v=65';

const el = (tag, cechy = {}, ...dzieci) => { const e = Object.assign(document.createElement(tag), cechy); e.append(...dzieci); return e; };
export const odmien = (n) => `${n} ${n === 1 ? 'zdjęcie' : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 'zdjęcia' : 'zdjęć'}`;
export const rokZdjecia = (czas) => (czas ? String(new Date(czas).getUTCFullYear()) : ''); // czas jest „bez strefy”, zapisany jako UTC
export function lata(czasy) { const w = {}; for (const c of czasy) { const r = rokZdjecia(c); if (r) w[r] = (w[r] || 0) + 1; } return w; }

// ---------- kiedy to ten sam album ----------
/* Ta sama nazwa z inną datą to zawsze osobny album. Pytamy tylko, gdy data też jest ta sama albo której brakuje,
   i nigdy nie łączymy sami. u.pasuje odrzuca różne daty, tenSamCzas wymaga, żeby były identyczne. */
export const tenSamCzas = (a, b) => (a.rok || '') === (b.rok || '') && (a.miesiac || 0) === (b.miesiac || 0);
export const podobny = (u, albumy, n) => { const p = albumy.filter((a) => u.pasuje(a, n)); return p.find((a) => tenSamCzas(a, n)) || p[0]; };
// pytanie w miejscu przycisku formularza; zmiana czegokolwiek w polach je odwołuje
export function pytania(forma, wyslij) {
  const pytanie = el('div', { className: 'wg-pytanie', hidden: true }); pytanie.setAttribute('role', 'alert'); wyslij.before(pytanie);
  let odpowiedz = null;
  const bezPytania = (co = null) => { const f = odpowiedz; odpowiedz = null; pytanie.hidden = true; wyslij.hidden = false; if (f) f(co); };
  const zapytaj = (tekst, ...wybory) => new Promise((ok) => {
    bezPytania(); odpowiedz = ok; wyslij.hidden = true; pytanie.hidden = false;
    pytanie.replaceChildren(el('p', { textContent: tekst }), el('div', { className: 'wg-guziki' }, ...wybory.map(([napis, co], i) => el('button', { type: 'button', className: i ? 'guzik drugi' : 'guzik', textContent: napis, onclick: () => bezPytania(co) }))));
    pytanie.scrollIntoView({ block: 'nearest' }); pytanie.querySelector('button').focus({ preventScroll: true });
  });
  forma.addEventListener('input', () => bezPytania());
  return { zapytaj, bezPytania };
}

// ---------- zmiany w danych ----------
// Wyjmuje zdjęcia z albumu razem z tym, co do nich dopisano. Strona ułożona ręcznie idzie z nimi, gdy są na niej tylko one.
export function wyjmij(a, ids) {
  const w = { f: a.pliki.f.filter((z) => ids.has(z[0])) };
  a.pliki.f = a.pliki.f.filter((z) => !ids.has(z[0]));
  for (const pole of ['podpisy', 'glosy']) if (a[pole]) {
    const wpisy = Object.entries(a[pole]), ida = wpisy.filter(([k]) => ids.has(k)), zostaja = wpisy.filter(([k]) => !ids.has(k));
    if (ida.length) w[pole] = Object.fromEntries(ida);
    if (zostaja.length) a[pole] = Object.fromEntries(zostaja); else delete a[pole];
  }
  for (const pole of ['ukryte', 'skasowane', 'ulubione']) if (a[pole]) {
    const ida = a[pole].filter((k) => ids.has(k)), zostaja = a[pole].filter((k) => !ids.has(k));
    if (ida.length) w[pole] = ida;
    if (zostaja.length) a[pole] = zostaja; else delete a[pole];
  }
  if (a.strony) {
    const idzie = (s) => s.z.length > 0 && s.z.every((k) => ids.has(k));
    const bezKotwicy = (s, zla) => { if (!s.kot || !zla(s.kot)) return s; const { kot, ...reszta } = s; return reszta; }; // kotwica do rzeczy, której tu nie ma, schowałaby stronę
    const ida = a.strony.filter(idzie).map((s) => bezKotwicy(s, (k) => !ids.has(k))), zostaja = a.strony.filter((s) => !idzie(s)).map((s) => bezKotwicy(s, (k) => ids.has(k)));
    if (ida.length) w.strony = ida;
    if (zostaja.length) a.strony = zostaja; else delete a.strony;
  }
  return w;
}
export function wloz(a, w) {
  a.pliki = a.pliki || { id: losoweId(), f: [] };
  a.pliki.f.push(...w.f);
  for (const pole of ['podpisy', 'glosy']) if (w[pole]) a[pole] = { ...a[pole], ...w[pole] };
  for (const pole of ['ukryte', 'skasowane', 'ulubione', 'strony']) if (w[pole]) a[pole] = [...(a[pole] || []), ...w[pole]];
}
// Album bez żadnej treści znika. Zwraca pliki, które nie są już do niczego potrzebne.
export function bezPustego(dane, a) {
  if (a.pliki && !a.pliki.f.some((z) => z[3])) delete a.pliki; // same puste miejsca po skasowanych
  if (a.pliki || a.zdjecia || a.filmy.length) return [];
  dane.albumy.splice(dane.albumy.indexOf(a), 1);
  return [...(a.link ? [`wyslane/${a.link.id}.json`] : []), ...Object.values(a.glosy || {}).map((g) => `glosy/${g.id}.json`)];
}
const poId = (dane, id) => { const a = dane.albumy.find((x) => x.pliki && x.pliki.id === id); if (!a) throw new Blad('Tego albumu już nie ma.'); return a; };
export function przenies(dane, id, ids, cel) {
  const a = poId(dane, id), b = cel(dane);
  if (a === b) throw new Blad('Te zdjęcia już są w tym albumie.');
  wloz(b, wyjmij(a, ids));
  return bezPustego(dane, a);
}
/* Lata, na które można rozdzielić album: [rok, który zostaje, ...pozostałe]. Pusta lista, gdy nie ma czego dzielić. */
export function naLata(a) {
  const w = lata(((a.pliki && a.pliki.f) || []).filter((z) => z[3]).map((z) => z[6])), r = Object.keys(w).sort((x, y) => w[y] - w[x]);
  if (r.length < 2 || a.rokDo) return [];
  const zostaje = w[a.rok] ? a.rok : r[0];
  return [zostaje, ...r.filter((x) => x !== zostaje).sort()].map((x) => [x, w[x]]);
}
export function rozdziel(dane, id) {
  const a = poId(dane, id), [, ...inne] = naLata(a), nowe = [];
  for (const [rok] of inne) {
    const z = a.pliki.f.filter((x) => x[3] && rokZdjecia(x[6]) === rok), { miesiac } = dataZdjec(z.map((x) => x[6]));
    let b = dane.albumy.find((x) => x !== a && x.nazwa === a.nazwa && tenSamCzas(x, { rok, miesiac }));
    if (!b) { b = { nazwa: a.nazwa, rok, miesiac, rokDo: '', zdjecia: null, filmy: [], wlasne: true }; if (a.papier) b.papier = a.papier; if (a.kategoria) b.kategoria = a.kategoria; dane.albumy.push(b); }
    wloz(b, wyjmij(a, new Set(z.map((x) => x[0])))); nowe.push(b);
  }
  if (!nowe.length) throw new Blad('Tego albumu nie trzeba już rozdzielać.');
  return nowe;
}

// ---------- „Ostatnie wgrania” ----------
export function sekcjaWgran(u) {
  const dane = u.dane(), grupy = [];
  for (const a of dane.albumy) {
    const g = new Map(); for (const z of (a.pliki && a.pliki.f) || []) if (z[3] && z[9]) g.set(z[9], [...(g.get(z[9]) || []), z]);
    for (const [t, f] of g) grupy.push({ a, t, f });
  }
  if (!grupy.length) return '';
  const kiedy = (t) => new Date(t).toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' });
  const wiersz = ({ a, t, f }) => {
    const ids = new Set(f.map((z) => z[0])), id = a.pliki.id, l = Object.keys(lata(f.map((z) => z[6])));
    const li = el('li', {}, el('span', {}, `${odmien(f.length)} w albumie „${u.opis(a)}”`, el('small', { textContent: `Wgrane ${kiedy(t)}${l.length ? `, zrobione w ${l.length > 1 ? 'latach' : 'roku'} ${l.join(', ')}` : ''}` })));
    const NAPIS = 'Cofnij wgranie', cofnij = el('button', { type: 'button', className: 'odlacz grozny', textContent: NAPIS, onclick: async () => {
      if (cofnij.textContent === NAPIS) { cofnij.textContent = `Na pewno skasować ${odmien(f.length)}?`; setTimeout(() => { cofnij.textContent = NAPIS; }, 5000); return; }
      let zbedne = [];
      if (await u.zrob('Cofam wgranie…', async () => {
        await u.przyjmij(await zapiszPliki(u.otwarty.surowy, f.map((z) => ({ path: `zdjecia/${z[0]}.bin`, sha: null })), (d) => { const x = poId(d, id), w = wyjmij(x, ids); zbedne = [...Object.values(w.glosy || {}).map((g) => `glosy/${g.id}.json`), ...bezPustego(d, x)]; }));
        return `Cofnięte. Zdjęcia zniknęły z albumu: ${f.length}. Inni zobaczą to za kilka minut.`;
      })) { u.rysuj(); for (const plik of zbedne) await usunPlik(plik).catch(() => {}); }
    } });
    const ruszaj = el('button', { type: 'button', className: 'odlacz', textContent: 'Przenieś', onclick: () => {
      const stare = li.querySelector('.edycja'); ruszaj.setAttribute('aria-expanded', String(!stare)); if (stare) { stare.remove(); return; }
      const inne = dane.albumy.filter((x) => x !== a), dokad = el('select', {}, el('option', { value: '', textContent: 'Nowy album' }), ...inne.map((x, i) => el('option', { value: String(i), textContent: u.opis(x) })));
      const pola = u.polaAlbumu({ nazwa: a.nazwa, kategoria: a.kategoria, ...dataZdjec(f.map((z) => z[6])) });
      dokad.onchange = () => { pola.el.hidden = !!dokad.value; };
      li.append(el('div', { className: 'edycja' }, el('form', { noValidate: true, onsubmit: async (e) => {
        e.preventDefault();
        const stary = dokad.value && inne[+dokad.value]; let zbedne = [], opis = stary && u.opis(stary);
        if (await u.zrob('Przenoszę…', async () => {
          const nowy = stary ? null : { ...u.sprawdz(pola.wartosci()), zdjecia: null, filmy: [], wlasne: true }; if (nowy) opis = u.opis(nowy);
          await u.przyjmij(await zapiszPliki(u.otwarty.surowy, [], (d) => { zbedne = przenies(d, id, ids, (x) => {
            if (stary) { const b = x.albumy.find((y) => u.tenSam(y, stary)); if (!b) throw new Blad('Tego albumu już nie ma.'); return b; }
            const b = JSON.parse(JSON.stringify(nowy)); x.albumy.push(b); return b;
          }); }));
          return `Przeniesione do albumu „${opis}”: ${f.length}. Inni zobaczą to za kilka minut.`;
        })) { u.rysuj(); for (const plik of zbedne) await usunPlik(plik).catch(() => {}); }
      } }, el('label', {}, el('span', { textContent: 'Do którego albumu' }), dokad), pola.el, el('button', { type: 'submit', className: 'guzik', textContent: `Przenieś ${odmien(f.length)}` }))));
    } });
    ruszaj.setAttribute('aria-expanded', 'false');
    li.append(ruszaj, cofnij);
    return li;
  };
  return el('details', { className: 'wgrania' }, el('summary', { textContent: 'Ostatnie wgrania (cofnij lub przenieś)' }), el('ul', {}, ...grupy.sort((x, y) => y.t - x.t).slice(0, 10).map(wiersz)));
}
// rok i miesiąc do podpowiedzi: gdy zdjęcia są z jednego roku, a nawet z jednego miesiąca
export function dataZdjec(czasy) {
  const r = Object.keys(lata(czasy)), m = new Set(czasy.filter(Boolean).map((c) => new Date(c).getUTCMonth() + 1));
  return r.length === 1 ? { rok: r[0], miesiac: m.size === 1 ? [...m][0] : 0 } : { rok: '', miesiac: 0 };
}
/* Czy zdjęcia są z innych lat niż album. Skany starych odbitek mają datę skanu, dużo późniejszą niż album, więc o nie nie pytamy. */
export function innyRok(a, czasy) {
  const od = +String(a.rok || '').slice(0, 4), koniec = +a.rokDo || od, w = czasy.filter(Boolean).map((c) => +rokZdjecia(c));
  if (!od || /\u2013/.test(a.rok) || !w.length) return '';
  const zle = w.filter((r) => r < od || (r > koniec && r - koniec <= 3));
  return zle.length * 2 > w.length ? [...new Set(zle)].sort().join(', ') : '';
}
