/* „Wyślij” jeden album. Kopia samego albumu, zaszyfrowana osobnym losowym kluczem, leży w wyslane/<id>.json.
   Klucz jest w linku po znaku „#”, więc nie trafia do serwera. Link otwiera tylko ten album, także wtedy,
   gdy cały album ma hasło. Id i klucz zapamiętane w a.link, więc ponowne „Wyślij” daje ten sam link. */
import { kopiaAlbumu } from './zloz.mjs?v=60';
import { Blad, b64u, zB64u, losoweId, zamknij, otworz, czytajPlik, wyslijPlik, usunPlik, powtarzaj, poKolei, kopie, najnowsze, zmienDlaWszystkich, zastosuj, nalozKolejke } from './zapis.mjs?v=60';

const sciezka = (id) => `wyslane/${id}.json`;

// wszystkie wysłane albumy: plik zmienia się tylko wtedy, gdy zmieniło się coś, co w nim widać
export async function odswiezKopie(surowy) {
  const { dane } = await najnowsze(surowy);
  for (const { link: { id } } of dane.albumy.filter((a) => a.link)) {
    await powtarzaj(async () => {
      // najpierw plik, potem dane: jeśli ktoś zapisze w międzyczasie, „sha” się nie zgodzi i zaczniemy od nowa
      const jest = await czytajPlik(sciezka(id)), { dane: d } = await najnowsze(surowy);
      const a = d.albumy.find((x) => x.link && x.link.id === id);
      if (!a) return;
      const klucz = zB64u(a.link.k), kopia = kopiaAlbumu(d, a);
      if (jest) { try { if (JSON.stringify(await otworz(klucz, jest.p)) === JSON.stringify(kopia)) return; } catch { /* zepsuty plik piszemy od nowa */ } }
      await wyslijPlik(sciezka(id), { v: 1, ...await zamknij(klucz, kopia) }, jest && jest.sha);
    });
  }
}

const znajdz = (dane, adres) => dane.albumy.find((x) => x.zdjecia === adres) || dane.albumy.find((x) => x.lista === adres) || dane.albumy.find((x) => x.pliki && x.pliki.id === adres);
async function zapiszLink(otwarty, zapiszTutaj, adres, link) {
  const w = await zmienDlaWszystkich(otwarty.surowy, async (d) => { zastosuj(d, { co: 'link', album: adres, link }); return 'Zapisane.'; });
  otwarty.dane = await nalozKolejke(otwarty.surowy, w.dane);
  try { await zapiszTutaj(otwarty.dane); } catch { /* bez pamięci przeglądarki zmiana pokaże się po chwili */ }
  return w.dane;
}

async function skopiuj(tekst, pole) {
  try { await navigator.clipboard.writeText(tekst); return true; } catch { /* stary sposób */ }
  pole.focus(); pole.select(); pole.setSelectionRange(0, tekst.length);
  try { return document.execCommand('copy'); } catch { return false; }
}

export function wyslij(otwarty, zapiszTutaj, a) {
  const S = window.Silnik;
  if (S.$('.okno')) return;
  const strona = location.origin + location.pathname;
  const el = S.wezel(`<div class="okno wyslij" role="dialog" aria-modal="true" aria-label="Wyślij album"><div class="tlo"></div><div class="karta-szukaj">
    <div class="szukaj-gora"><h2></h2><button type="button" class="guzik zamknij">Zamknij</button></div>
    <p class="wy-kto"></p><p class="wy-stan" role="status"></p><div class="wy-link"></div>
    <details class="wy-caly"><summary>Cały album</summary><p>Zwykły adres strony, ze wszystkimi albumami.</p><div></div></details>
    <div class="wy-wylacz"></div></div></div>`);
  if (otwarty.dane.haslo) el.querySelector('.wy-caly p').textContent = 'Zwykły adres strony, ze wszystkimi albumami. Zapyta o hasło.';
  const $ = (s) => el.querySelector(s), stan = $('.wy-stan'), miejsce = $('.wy-link'), wylacz = $('.wy-wylacz');
  $('h2').textContent = `Wyślij „${a.surowaNazwa}”`;
  $('.wy-kto').textContent = `Kto ma ten link, zobaczy tylko ten album: ${a.surowaNazwa}.`;
  const guzik = (napis, klik, klasa = 'guzik') => Object.assign(document.createElement('button'), { type: 'button', className: klasa, textContent: napis, onclick: klik });
  // „Wyślij” przez telefon: navigator.share musi ruszyć od razu po dotknięciu, więc link jest już gotowy
  function przyciski(gdzie, adres, tytul) {
    const pole = Object.assign(document.createElement('input'), { type: 'text', readOnly: true, value: adres, className: 'wy-adres' });
    pole.setAttribute('aria-label', 'Link');
    const telefon = !!navigator.share && matchMedia('(pointer: coarse)').matches;
    const kopiuj = guzik('Skopiuj link', async () => { stan.textContent = await skopiuj(adres, pole) ? 'Link skopiowany. Wklej go w wiadomości.' : 'Nie udało się skopiować. Zaznacz link i skopiuj ręcznie.'; }, telefon ? 'guzik drugi' : 'guzik');
    gdzie.textContent = '';
    if (telefon) gdzie.append(guzik('Wyślij…', () => { navigator.share({ title: tytul, url: adres }).catch((b) => { if (b.name !== 'AbortError') stan.textContent = 'Nie udało się wysłać. Skopiuj link.'; }); }));
    gdzie.append(kopiuj, pole);
  }
  przyciski($('.wy-caly div'), strona, 'Album rodzinny');

  async function przygotuj() {
    miejsce.textContent = ''; wylacz.textContent = ''; stan.textContent = 'Przygotowuję link…';
    try {
      await window.ALBUM.zmien(null, () => {}); // najpierw to, co czeka na wysłanie
      const zapisany = znajdz(otwarty.dane, a.adres);
      let link = zapisany && zapisany.link, nowy = false;
      if (!link) {
        const d = await zapiszLink(otwarty, zapiszTutaj, a.adres, { id: losoweId(), k: b64u(crypto.getRandomValues(new Uint8Array(32))) });
        const x = znajdz(d, a.adres);
        if (!x || !x.link) throw new Blad('Tego albumu już nie ma.');
        link = x.link; nowy = true;
      }
      try { await kopie(otwarty.surowy); } catch (b) { if (nowy) throw b; } // stary link działa dalej, świeża kopia poczeka
      // ktoś mógł wyłączyć link na innym urządzeniu; kopia powstaje tylko dla linku, który nadal jest
      const teraz = znajdz((await najnowsze(otwarty.surowy).catch(() => ({ dane: otwarty.dane }))).dane, a.adres);
      if (teraz && !teraz.link) { otwarty.dane = JSON.parse(JSON.stringify(otwarty.dane)); delete znajdz(otwarty.dane, a.adres).link; return przygotuj(); }
      link = (teraz && teraz.link) || link;
      stan.textContent = nowy ? 'Gotowe. Nowy link zacznie działać po około minucie.' : '';
      przyciski(miejsce, `${strona}#album=${link.id}.${link.k}`, a.surowaNazwa);
      pytanie(link);
    } catch (b) {
      stan.textContent = b instanceof Blad ? b.message : 'Nie udało się przygotować linku. Sprawdź internet.';
      miejsce.textContent = ''; miejsce.append(guzik('Spróbuj jeszcze raz', przygotuj));
    }
  }
  function pytanie(link) {
    wylacz.textContent = '';
    wylacz.append(guzik('Wyłącz ten link', () => {
      wylacz.textContent = '';
      const p = Object.assign(document.createElement('p'), { textContent: 'Kto dostał ten link, nie otworzy już albumu. Wyłączyć?' });
      const zostaw = guzik('Zostaw', () => { pytanie(link); wylacz.firstChild.focus(); }, 'guzik drugi');
      wylacz.append(p, zostaw, guzik('Wyłącz', () => usun(link), 'guzik czerwony'));
      zostaw.focus(); // fokus zostaje w oknie, żeby Escape dalej je zamykał
    }, 'wy-tekstowy'));
  }
  async function usun(link) {
    $('.zamknij').focus(); wylacz.textContent = ''; miejsce.textContent = ''; stan.textContent = 'Wyłączam…';
    try {
      await zapiszLink(otwarty, zapiszTutaj, a.adres, null);
      // gdyby kasowanie pliku zawiodło, posprząta skrypt na GitHubie
      await poKolei(() => usunPlik(sciezka(link.id))).catch(() => {});
      stan.textContent = 'Link wyłączony. Za kilka minut przestanie działać.';
      miejsce.append(guzik('Utwórz nowy link', () => { $('.zamknij').focus(); przygotuj(); }));
      miejsce.firstChild.focus();
    } catch (b) {
      stan.textContent = b instanceof Blad ? b.message : 'Nie udało się wyłączyć linku. Spróbuj jeszcze raz.';
      przyciski(miejsce, `${strona}#album=${link.id}.${link.k}`, a.surowaNazwa); pytanie(link);
    }
  }
  const wroc = document.activeElement;
  $('.tlo').addEventListener('click', () => S.zamknijOkno());
  $('.zamknij').addEventListener('click', () => S.zamknijOkno());
  S.otworzOkno(el, () => { if (wroc && wroc.isConnected) wroc.focus({ preventScroll: true }); });
  $('.zamknij').focus({ preventScroll: true });
  przygotuj();
}
