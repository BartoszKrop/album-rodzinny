/* „Zapisz do druku”: wybrane albumy układane pod format papieru i zapisywane do PDF przez okno drukowania.
   Układ robi ten sam kod co na ekranie (strony ozdobione ręcznie zostają w tych samych proporcjach),
   tylko strona ma proporcje papieru, zdjęcia są w dużej rozdzielczości, a dookoła jest spad. */
const { D, FILMY, $, $$, wezel, otworzOkno, zamknijOkno } = window.Silnik;
const FORMATY = [['a4', 'A4 pionowo (21 × 29,7 cm)', 210, 297], ['kw', 'Kwadrat 21 × 21 cm', 210, 210]];
const SPAD = 3, W = 760, DPI = 220, NAJWIECEJ = 96, WIELOKROTNOSC = 8, NAJMNIEJ = 24; // warunki typowe dla fotoksiążek w twardej oprawie
const mmNaPx = 96 / 25.4;

export function druk() {
  if ($('.okno')) return;
  const okno = wezel(`<div class="okno dr-okno" role="dialog" aria-modal="true" aria-label="Zapisz do druku"><div class="tlo"></div><form class="karta-szukaj">
    <h2>Zapisz do druku</h2>
    <fieldset><legend>Które albumy</legend><div class="dr-albumy"></div></fieldset>
    <fieldset><legend>Format</legend>${FORMATY.map(([k, n], i) => `<label><input type="radio" name="f" value="${k}"${i ? '' : ' checked'}> ${n}</label>`).join('')}</fieldset>
    <label class="dr-qr"><input type="checkbox" name="qr" checked> Kody QR do filmów</label>
    <p class="dr-uwaga">Kto ma wydrukowaną książkę, ten zeskanuje kod i obejrzy film. Odznacz, jeśli tego nie chcesz.</p>
    <p class="dr-stan" role="status"></p>
    <div class="przyciski"><button type="button" class="guzik" data-zamknij>Anuluj</button><button type="submit" class="guzik tak2">Przygotuj strony</button></div>
  </form></div>`);
  const lista = $('.dr-albumy', okno), stan = $('.dr-stan', okno);
  D.albumy.forEach((a, i) => {
    const l = wezel(`<label><input type="checkbox" value="${i}"> <span></span></label>`), ile = a.wszystkie.length - (a.ukryte || []).length;
    $('span', l).textContent = `${a.surowaNazwa}, ${a.data} (${[a.filmy.length && `filmy: ${a.filmy.length}`, ile > 0 && `zdjęcia: ${ile}`].filter(Boolean).join(', ')})`;
    lista.append(l);
  });
  $('.tlo', okno).addEventListener('click', () => zamknijOkno());
  $('[data-zamknij]', okno).addEventListener('click', () => zamknijOkno());
  $('form', okno).addEventListener('submit', (z) => {
    z.preventDefault();
    const wybrane = $$('.dr-albumy input:checked', okno).map((x) => D.albumy[+x.value]);
    if (!wybrane.length) { stan.textContent = 'Zaznacz przynajmniej jeden album.'; return; }
    const format = FORMATY.find(([k]) => k === $('input[name="f"]:checked', okno).value), qr = $('input[name="qr"]', okno).checked;
    zamknijOkno(); setTimeout(() => podglad(wybrane, format, qr), 120);
  });
  otworzOkno(okno, () => {});
}

const skrypt = (src) => new Promise((ok, zle) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => zle(new Error(src)); document.body.append(s); });
function kodQr(tekst) {
  const q = window.qrcode(0, 'M'); q.addData(tekst); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
}

async function podglad(albumy, [, , mmW, mmH], qr) {
  if (qr && !window.qrcode) await skrypt('js/vendor/qrcode.js');
  await document.fonts.ready;
  const H = Math.round(W * mmH / mmW);
  // wszystkie strony po kolei; pierwsza strona książki leży po prawej, stąd parzystość
  const strony = [];
  for (const a of albumy) strony.push(...window.Album.doDruku(a, { tryb: 'stol', W, H, poziomo: false, druk: true, od: 1 + strony.length }));
  const czesci = [];
  for (let i = 0; i < strony.length; i += NAJWIECEJ) czesci.push(strony.slice(i, i + NAJWIECEJ));

  const okno = wezel(`<div class="okno dr-podglad" role="dialog" aria-modal="true" aria-label="Podgląd wydruku" data-tryb="stol">
    <div class="dr-pasek"><button type="button" class="guzik" data-zamknij>Zamknij</button><p role="status"></p><div class="dr-czesci"></div>
    <button type="button" class="guzik zapisz" data-drukuj disabled>Zapisz jako PDF</button></div>
    <p class="dr-rada">W oknie drukowania wybierz „Zapisz jako PDF”. Marginesy: brak. Zaznacz „Grafika w tle”. Rozmiar strony ustawi się sam (ze spadem ${SPAD} mm).</p>
    <div class="dr-kartki"></div></div>`);
  const kartki = $('.dr-kartki', okno), stan = $('.dr-pasek p', okno), guzik = $('[data-drukuj]', okno);
  const styl = document.createElement('style');
  styl.textContent = `@page { size: ${mmW + 2 * SPAD}mm ${mmH + 2 * SPAD}mm; margin: 0 }`;
  let numer = 0;

  async function pokaz(nr) {
    const moje = ++numer; guzik.disabled = true;
    $$('.dr-czesci button', okno).forEach((b, i) => b.setAttribute('aria-pressed', String(i === nr)));
    kartki.replaceChildren(); stan.textContent = 'Układam strony…';
    const czesc = czesci[nr], obrazy = [], male = new Set();
    // drukarnie fotoksiążek liczą strony ósemkami, więc na końcu dokładamy puste
    const ile = Math.max(NAJMNIEJ, Math.ceil(czesc.length / WIELOKROTNOSC) * WIELOKROTNOSC), skala = mmW * mmNaPx / W;
    let pap = ''; // papier strony idzie na całą kartkę razem ze spadem; puste kartki na końcu mają ten sam co ostatnia
    for (let i = 0; i < ile; i++) {
      const k = wezel(`<div class="dr-kartka" style="width:${mmW + 2 * SPAD}mm;height:${mmH + 2 * SPAD - .2}mm"><div class="dr-tresc" style="left:${SPAD}mm;top:${SPAD}mm;width:${W}px;height:${H}px;transform:scale(${skala})"></div></div>`);
      kartki.append(k);
      if (czesc[i]) pap = [...czesc[i].el.classList].find((x) => x.startsWith('pap-')) || '';
      if (pap) k.classList.add(pap);
      if (!czesc[i]) continue;
      const s = czesc[i].el.cloneNode(true);
      $('.dr-tresc', k).append(s);
      $$('.bilet, .odtworz', s).forEach((x) => x.remove()); // odnośniki i przyciski z ekranu
      for (const m of $$('.mini', s)) {
        const f = FILMY.get(m.dataset.mini); if (!f) continue;
        m.classList.add('gotowa'); m.classList.remove('wdrodze');
        const o = new Image(); o.alt = ''; o.referrerPolicy = 'no-referrer'; m.replaceChildren(o);
        // ile milimetrów zajmie zdjęcie na papierze i ile to pikseli przy druku
        const pole = m.closest('.wykroj') || m, szer = pole.offsetWidth * mmW / W, wys = pole.offsetHeight * mmW / W;
        // przybliżony kadr pokazuje tylko wycinek zdjęcia, więc potrzebuje tyle razy więcej pikseli
        const odb = m.closest('.odbitka'), zoom = (odb && parseFloat(odb.style.getPropertyValue('--kz'))) || 1;
        if (f.foto) {
          const zdj = f.w / f.h, naPapierze = Math.max(szer, wys * zdj) * zoom, px = Math.ceil(naPapierze / 25.4 * DPI / 100) * 100;
          if (f.w > 10 && f.w / (naPapierze / 25.4) < 150) male.add(f.id);
          const w = Math.min(px, zoom > 1 ? 4000 : 3000), proba = new Image();
          // kopia ma do 2048 px; większe bierzemy z Google, a gdy Google nie odda, drukujemy z kopii
          if (f.plik && f.google && w > 2048) { proba.referrerPolicy = 'no-referrer'; proba.onload = () => { o.src = proba.src; }; proba.onerror = () => window.Pliki.ustaw(o, `${f.baza}=w${w}`); proba.src = `${f.google}=w${w}`; } else window.Pliki.ustaw(o, `${f.baza}=w${w}`);
        } else {
          o.referrerPolicy = '';
          o.src = `https://i.ytimg.com/vi/${encodeURIComponent(f.yt)}/maxresdefault.jpg`;
          o.addEventListener('load', () => { if (o.naturalWidth <= 120) o.src = f.miniatura || `https://i.ytimg.com/vi/${encodeURIComponent(f.yt)}/hqdefault.jpg`; }, { once: true });
          if (qr) m.closest('.odbitka').append(wezel(`<i class="dr-kod" aria-hidden="true">${kodQr(`https://youtu.be/${f.yt}`)}</i>`));
        }
        obrazy.push(o);
      }
    }
    let gotowe = 0, bledy = 0;
    const licz = () => { if (moje === numer) stan.textContent = `${strony.length} stron, część ${nr + 1}: wczytuję zdjęcia ${gotowe} z ${obrazy.length}…`; };
    licz();
    await Promise.all(obrazy.map((o) => new Promise((ok) => {
      const koniec = (zle) => { gotowe++; if (zle) bledy++; licz(); ok(); };
      if (o.complete && o.naturalWidth) return koniec(false);
      o.addEventListener('load', () => koniec(false), { once: true }); o.addEventListener('error', () => koniec(true), { once: true });
    })));
    if (moje !== numer) return;
    stan.textContent = [`${czesc.length} stron z albumu${ile > czesc.length ? ` i ${ile - czesc.length} pustych` : ''} (razem ${ile})`,
      czesci.length > 1 ? `część ${nr + 1} z ${czesci.length}` : '', male.size ? `Uwaga: ${male.size} zdjęć ma za mało pikseli na swój rozmiar i może wyjść nieostro` : '', bledy ? `Nie wczytało się zdjęć: ${bledy}. Sprawdź internet i wybierz część jeszcze raz` : ''].filter(Boolean).join('. ') + '.';
    guzik.disabled = false;
  }

  if (czesci.length > 1) czesci.forEach((_, i) => { const b = wezel(`<button type="button" class="guzik">Część ${i + 1}</button>`); b.addEventListener('click', () => pokaz(i)); $('.dr-czesci', okno).append(b); });
  $('[data-zamknij]', okno).addEventListener('click', () => zamknijOkno());
  guzik.addEventListener('click', () => window.print());
  document.head.append(styl); document.body.classList.add('drukowanie');
  otworzOkno(okno, () => { numer++; styl.remove(); document.body.classList.remove('drukowanie'); });
  await pokaz(0);
}
