/* Wygląd „Karton na spirali”: strony, okładka i ruch kartek na spirali. */
(() => {
  const { D, wezel, mini, IKONY, ileFilmow, miedzy, przelot } = Silnik;
  const korzen = document.documentElement.style;
  const scena = document.getElementById('scena');
  const lata = D.albumy.flatMap((a) => { const [od, doRoku] = a.rok.split('\u2013'); return od ? [od, doRoku ? od.slice(0, 2) + doRoku : od] : []; }).sort();
  const zakres = !lata.length ? '★' : lata[0] === lata[lata.length - 1] ? lata[0] : `${lata[0]}\u2013${lata[lata.length - 1].slice(2)}`;

  // ---------- drobiazgi wklejane na strony ----------
  const KOLORY = ['#e2a93b', '#4c93a0', '#d9564a', '#6d9a5b'];
  const tasma = (i, styl) => `<i class="tasma" style="background-color:${KOLORY[i % 4]};${styl}"></i>`;
  const TASMY = [
    (i) => tasma(i, 'left:34%;top:-5%;transform:rotate(2deg)'),
    (i) => tasma(i, 'left:-10%;top:-1%;transform:rotate(-40deg)'),
    (i) => tasma(i, 'left:-10%;top:-1%;transform:rotate(-40deg)') + tasma(i, 'right:-10%;top:-1%;transform:rotate(40deg)'),
    (i) => tasma(i, 'left:36%;top:-6%;transform:rotate(-3deg)')
  ];
  let nrStempla = 0;
  function stempel(gora, srodek, kolor, styl) {
    const id = `luk${++nrStempla}`, g = gora.toUpperCase(), ile = g.replace(/&#\d+;/g, '_').length;
    return `<svg class="stempel" style="${styl}" viewBox="0 0 210 210" aria-hidden="true"><defs><path id="${id}" d="M32 105a73 73 0 0 1 146 0"/></defs><g fill="none" stroke="${kolor}"><circle cx="105" cy="105" r="98" stroke-width="6"/><circle cx="105" cy="105" r="62" stroke-width="3"/></g><g fill="${kolor}" text-anchor="middle"><text font-size="${Math.min(27, 300 / ile)}"><textPath href="#${id}" startOffset="50%">${g}</textPath></text><text x="105" y="${srodek.length > 5 ? 113 : 117}" font-size="${srodek.length > 5 ? 26 : 37}">${srodek}</text><text x="105" y="190" font-size="28">★ ★</text></g></svg>`;
  }
  const bilet = (a, styl) => `<a class="bilet" href="${a.zdjecia}" target="_blank" rel="noopener noreferrer" draggable="false" data-nic style="${styl}">${IKONY.zdjecia}<b>Zdjęcia</b><span>otwórz</span></a>`;
  const spirala = '<div class="spirala" aria-hidden="true"></div>';

  // ---------- układ ----------
  const ustawZmienne = (o) => { for (const k in o) korzen.setProperty('--' + k, Math.round(o[k]) + 'px'); };
  function uklad() {
    const vw = innerWidth, vh = innerHeight;
    if (vw >= 1000 && vh >= 540) {
      const pas = 84, H0 = vh - pas - 50, W = Math.floor(Math.min((vw - 90) / 2, H0 * 1.2)), H = Math.floor(Math.min(H0, W * 1.2));
      ustawZmienne({ W, H, Wo: W, Ho: H, pas, pasX: 0 });
      return { tryb: 'stol', naWidok: 2, W, H };
    }
    const poziomo = vw > vh && vh < 540, pas = poziomo ? 0 : 76, pasX = poziomo ? 104 : 0, W = vw - pasX, H = vh - pas;
    let Wo = Math.min(W - 60, 440), Ho = Math.min(H - 100, Wo * 1.3);
    if (poziomo) { Ho = H - 48; Wo = Math.min(W - 90, Ho * 1.35); }
    ustawZmienne({ W, H, Wo, Ho, pas, pasX });
    return { tryb: 'telefon', naWidok: 1, W, H, poziomo };
  }

  // ---------- strony ----------
  const foto = (f, styl) => `<button type="button" class="foto" data-film="${f.id}" style="${styl}" aria-label="Odtwórz film ${f.tytul}${f.czas ? `, ${f.czas}` : ''}"><span class="odbitka">${mini(f)}<span class="odtworz">${IKONY.graj}</span>${TASMY[f.nr % 4](f.nr)}</span><span class="podpis">${f.tytul}</span></button>`;
  const strona = (tresc, filmy = []) => ({ el: wezel(`<section class="strona" data-akcja="nastepna">${tresc}</section>`), filmy: filmy.map((f) => f.id) });
  const naglowek = (a, styl) => `<div class="t-album" style="${styl}" data-naglowek tabindex="-1"><h2 class="tytul" style="--dl:${Math.max(.5, Math.min(1, 11 / a.surowaNazwa.length))}">${a.nazwa}</h2><p class="podtytul">${a.rok ? `${a.rok}, ` : ''}${ileFilmow(a.filmy.length)}</p></div>`;
  const pieczec = (a, styl) => stempel(a.nazwa, a.rok || '★', '#2b4a86', styl);

  function spisy(u) {
    const stol = u.tryb === 'stol', kol = u.poziomo ? 2 : 1;
    const naStrone = stol ? [4, 5] : [Math.max(u.poziomo ? 2 : 3, Math.floor((u.H - 100) / 82)) * kol];
    const strony = []; let i = 0, n = 0;
    while (i < D.albumy.length) {
      const ile = naStrone[Math.min(n, naStrone.length - 1)], cz = D.albumy.slice(i, i + ile); i += ile;
      const wys = Math.min(stol ? 150 : 104, (u.H - (n ? 40 : 110)) / Math.ceil(ile / kol));
      strony.push(strona(`<div class="spis" style="--wys:${Math.floor(wys)}px">${n === 0 ? '<h2 class="tytul" data-naglowek tabindex="-1">Spis treści</h2>' : ''}
        <ul>${cz.map((a) => `<li><button type="button" class="wpis" data-idz="${a.id}"><span class="odb">${mini(a.filmy[0])}</span><span><span class="nazwa">${a.nazwa}</span><span class="ile">${ileFilmow(a.filmy.length)}${a.zdjecia ? ' i zdjęcia' : ''}</span></span><span class="rok">${a.rok}</span></button></li>`).join('')}</ul></div>`));
      n++;
    }
    return { rodzaj: 'spis', strony };
  }

  // miejsca zdjęć na stronie komputera (w % strony): [lewo, góra, szerokość, obrót]
  const MIEJSCA = {
    p1: [[13, 26, 70, -1.8]], p2: [[5, 22, 49, -2], [44, 58, 49, 1.6]],
    n1: [[14, 16, 72, 1.4]], n2: [[7, 6, 54, 1.8], [38, 53, 54, -1.8]],
    n3: [[7, 5, 42, -2], [51, 33, 42, 1.8], [7, 60, 42, 1]],
    n4: [[6, 7, 42, -1.8], [52, 5, 42, 1.6], [6, 53, 42, 1.4], [52, 55, 42, -1.6]]
  };
  function stronyAlbumu(a, u) {
    const strony = [], f = a.filmy;
    if (u.tryb === 'stol') {
      const kladz = (cz, m) => cz.map((x, i) => {
        const [l, t, w0, o] = MIEJSCA[m + cz.length][i];
        const w = Math.min(w0, (u.H * (cz.length === 1 ? .6 : .35) - 24) / .76 / u.W * 100); // na niskim ekranie odbitki maleją
        return foto(x, `left:${l + (w0 - w) / 2}%;top:${t}%;width:${w}%;--o:${o}deg`);
      }).join('');
      const pierw = f.slice(0, 2);
      strony.push(strona(naglowek(a, 'right:30%') + pieczec(a, 'right:5%;top:3.5%;width:20%;transform:rotate(12deg)') + kladz(pierw, 'p') + (a.zdjecia ? bilet(a, pierw.length === 2 ? 'left:11%;top:67%' : 'right:6%;bottom:5%') : ''), pierw));
      for (let i = 2; i < f.length; i += 4) { const cz = f.slice(i, i + 4); strony.push(strona(kladz(cz, 'n'), cz)); }
      return { rodzaj: 'album', album: a, strony };
    }
    if (u.poziomo) { // telefon w poziomie: zdjęcia w rzędzie
      const L = 54, w = Math.min((u.W - L - 20 - 2 * 22) / 3, (u.H - 84) * 1.25), y = Math.max(16, (u.H - w * .78 - 44) / 2);
      const rzad = (cz, od) => cz.map((x, i) => foto(x, `left:${L + (od + i) * (w + 22)}px;top:${y + (i % 2 ? 6 : -4)}px;width:${w}px;--o:${i % 2 ? 1.2 : -1.2}deg`)).join('');
      strony.push(strona(naglowek(a, `left:${L}px;top:26px;width:${w}px`) + (a.zdjecia ? bilet(a, `left:${L + 10}px;bottom:40px`) : pieczec(a, `left:${L + 10}px;bottom:40px;width:104px;transform:rotate(-10deg)`)) + rzad(f.slice(0, 2), 1), f.slice(0, 2)));
      for (let i = 2; i < f.length; i += 3) strony.push(strona(rzad(f.slice(i, i + 3), 0), f.slice(i, i + 3)));
      return { rodzaj: 'album', album: a, strony };
    }
    // telefon w pionie: duże odbitki jedna pod drugą
    const L = 50, kol = u.W > 640 ? 2 : 1, szer = (u.W - L - 18 - (kol - 1) * 26) / kol, gora1 = 142;
    const rzedow = (g) => miedzy(1, Math.floor((u.H - g) / Math.max(205, Math.min(szer * .66, 330))), 3);
    const rozloz = (cz, gora, rz) => {
      const wys = (u.H - gora - 10) / rz, w = Math.min(szer - 8, (wys - 62) / .765);
      return cz.map((x, i) => { const k = i % kol, r = Math.floor(i / kol), wolne = szer - w; return foto(x, `left:${L + k * (szer + 26) + wolne * (kol > 1 ? .5 : i % 2 ? .85 : .2)}px;top:${gora + r * wys + 8}px;width:${w}px;--o:${[-1.6, 1.4, 1, -1.4][i % 4]}deg`); }).join('');
    };
    const rP = Math.min(2, rzedow(gora1)), rN = rzedow(22), p = f.slice(0, rP * kol);
    strony.push(strona(naglowek(a, `left:${L - 2}px;right:124px`) + (a.zdjecia ? bilet(a, 'right:14px;top:14px') : pieczec(a, 'right:12px;top:12px;width:104px;transform:rotate(12deg)')) + rozloz(p, gora1, rP), p));
    for (let i = rP * kol; i < f.length; i += rN * kol) {
      const cz = f.slice(i, i + rN * kol);
      strony.push(strona(rozloz(cz, 22, rN) + (cz.length <= (rN - 1) * kol ? pieczec(a, 'right:12%;bottom:5%;width:150px;transform:rotate(-12deg)') : ''), cz));
    }
    return { rodzaj: 'album', album: a, strony };
  }

  // ---------- scena ----------
  const okladka = () => wezel(`<div class="okladka" data-akcja="otworz"><div class="okl-w">
    <div class="okl-foto"><img src="grafika/okladka-zdjecie.webp" alt="" draggable="false">${tasma(2, 'left:-9%;top:-2%;transform:rotate(-38deg)')}${tasma(1, 'right:-9%;top:-2%;transform:rotate(36deg)')}</div>
    ${stempel('Nasze lata', zakres, '#a32c22', 'right:3%;bottom:2.5%;width:min(23cqw,23cqh);transform:rotate(12deg)')}<div class="etykieta">Album rodzinny</div></div></div>`);
  const S = {};
  let tryb;
  function podzial(u) {
    tryb = u;
    scena.innerHTML = `<div class="ksiega"><div class="deska l"></div><div class="deska p"></div><div class="brzeg l"></div><div class="brzeg p"></div>
      <div class="slot l"><div class="tu"></div><div class="cien"></div></div><div class="slot p"><div class="tu"></div><div class="cien"></div></div>
      <div class="kartka"><div class="lico"><div class="tu"></div><div class="cien"></div></div><div class="odwrot"><div class="tu"></div><div class="cien"></div></div></div>${spirala}</div>
      <div class="blok"><div class="podklad"></div><div class="kartka widac"><div class="lico"></div></div>${spirala}</div>`;
    const q = (s) => scena.querySelector(s);
    Object.assign(S, { ksiega: q('.ksiega'), lewa: q('.slot.l .tu'), prawa: q('.slot.p .tu'), cL: q('.slot.l .cien'), cP: q('.slot.p .cien'), slotP: q('.slot.p'), kartka: q('.ksiega .kartka'), lico: q('.ksiega .lico .tu'), odwrot: q('.ksiega .odwrot .tu'), cLico: q('.ksiega .lico .cien'), cOdw: q('.ksiega .odwrot .cien'), spir: q('.ksiega .spirala'), blok: q('.blok'), blokK: q('.blok .kartka'), blokL: q('.blok .lico') });
    return [spisy(u), ...D.albumy.map((a) => stronyAlbumu(a, u))];
  }
  const oznacz = (s, st) => { s.el.classList.toggle('lewa', st === 'l'); s.el.classList.toggle('prawa', st === 'p'); s.el.dataset.akcja = st === 'l' ? 'poprzednia' : 'nastepna'; return s.el; };

  function ustaw(w) {
    const zam = w.rodzaj === 'okladka';
    S.kartka.classList.remove('widac');
    for (const c of [S.cL, S.cP]) c.style.opacity = 0;
    S.slotP.style.cssText = ''; S.kartka.style.transform = ''; S.spir.style.opacity = 1;
    S.lico.replaceChildren(); S.odwrot.replaceChildren();
    S.ksiega.classList.toggle('otwarta', !zam);
    if (tryb.tryb === 'stol') {
      S.ksiega.style.transform = zam ? `translateX(${-tryb.W / 2}px)` : 'none';
      if (zam) { S.lewa.replaceChildren(); S.prawa.replaceChildren(); S.lico.replaceChildren(okladka()); S.kartka.classList.add('widac'); S.kartka.style.transform = 'translateZ(1px)'; }
      else { S.lewa.replaceChildren(oznacz(w.strony[0], 'l')); S.prawa.replaceChildren(oznacz(w.strony[1], 'p')); }
    } else {
      S.blok.hidden = !zam; S.blok.style.opacity = 1; S.blokK.style.transform = 'none'; S.ksiega.style.visibility = zam ? 'hidden' : '';
      if (zam) { S.prawa.replaceChildren(); if (!S.blokL.firstChild) S.blokL.replaceChildren(okladka()); } else S.prawa.replaceChildren(oznacz(w.strony[0], ''));
    }
  }

  function przejscieStol(a, b) {
    const okl = a.rodzaj === 'okladka';
    S.odwrot.replaceChildren(oznacz(b.strony[0], 'l'));
    if (okl) { S.lewa.replaceChildren(); S.lico.replaceChildren(okladka()); S.ksiega.classList.remove('otwarta'); }
    else { S.lewa.replaceChildren(oznacz(a.strony[0], 'l')); S.lico.replaceChildren(oznacz(a.strony[1], 'p')); S.ksiega.classList.add('otwarta'); }
    S.prawa.replaceChildren(oznacz(b.strony[1], 'p'));
    S.kartka.classList.add('widac');
    return {
      postep(t) {
        const s = Math.sin(t * Math.PI);
        S.kartka.style.transform = `translateZ(2px) rotateY(${-180 * t}deg)`; // karton jest sztywny, więc nie faluje
        S.cLico.style.opacity = s * .45; S.cOdw.style.opacity = s * .45;
        S.cP.style.opacity = .5 * (1 - t); S.cL.style.opacity = t > .5 ? (1 - t) * .8 : 0;
        if (okl) S.ksiega.style.transform = `translateX(${-tryb.W / 2 * (1 - t)}px)`;
      }, koniec() {}
    };
  }
  // telefon: wolny brzeg kartki trzyma się palca, spirala jest przy lewej krawędzi ekranu
  function katDla(x) {
    const P = 1700, W = tryb.W, c = W / 2; let a = 0, b = Math.PI / 2;
    for (let i = 0; i < 22; i++) { const m = (a + b) / 2, px = c + (W * Math.cos(m) - c) * P / (P - W * Math.sin(m)); if (px > x) a = m; else b = m; }
    return a * 180 / Math.PI;
  }
  function przejscieTelefon(a, b) {
    S.prawa.replaceChildren(oznacz(b.strony[0], ''));
    if (a.rodzaj === 'okladka') {
      S.blok.hidden = false; S.ksiega.style.visibility = '';
      if (!S.blokL.firstChild) S.blokL.replaceChildren(okladka());
      const sk = parseFloat(korzen.getPropertyValue('--Wo')) / tryb.W;
      return {
        postep(t) {
          const z = miedzy(0, (t - .22) / .6, 1), p = z * z * (3 - 2 * z);
          S.blokK.style.transform = `rotateY(${-128 * miedzy(0, t / .92, 1)}deg)`;
          S.blok.style.opacity = 1 - miedzy(0, (t - .7) / .3, 1);
          S.slotP.style.opacity = p; S.slotP.style.transform = `scale(${sk + (1 - sk) * p})`;
          S.spir.style.opacity = miedzy(0, (t - .8) / .2, 1);
          S.ksiega.style.transform = 'translateZ(-1px)';
        }, koniec() { S.ksiega.style.transform = 'none'; }
      };
    }
    S.lico.replaceChildren(oznacz(a.strony[0], ''));
    S.kartka.classList.add('widac');
    return {
      postep(t) {
        S.kartka.style.transform = `translateZ(2px) rotateY(${-katDla(tryb.W * (1 - t))}deg)`;
        S.cLico.style.opacity = Math.min(1, t * 1.2) * .5; S.cP.style.opacity = .45 * (1 - t);
        S.kartka.style.opacity = 1 - miedzy(0, (t - .93) / .07, 1);
      }, koniec() { S.kartka.style.opacity = 1; }
    };
  }

  document.getElementById('pasek').innerHTML = `
    <button type="button" class="guzik glowny" data-akcja="otworz">Otwórz album</button>
    <button type="button" class="guzik w-srodku" data-akcja="poprzednia">${IKONY.lewo}<span>Wstecz</span></button>
    <button type="button" class="guzik w-srodku" data-akcja="spis">${IKONY.spis}<span>Spis treści</span></button>
    <button type="button" class="guzik w-srodku" data-akcja="szukaj">${IKONY.lupa}<span>Szukaj</span></button>
    <button type="button" class="guzik w-srodku" data-akcja="nastepna"><span>Dalej</span>${IKONY.prawo}</button>`;

  Silnik.uruchom({
    uklad, rozdzialy: podzial, ustaw,
    pusta: (r) => strona(r.album ? pieczec(r.album, 'left:28%;top:30%;width:44%;transform:rotate(-10deg)') : ''),
    przejscie: (a, b) => (tryb.tryb === 'stol' ? przejscieStol(a, b) : przejscieTelefon(a, b)),
    tZPalca: (u, wPrzod) => (wPrzod ? u : 1 - u),
    czas: (a) => (a.rodzaj === 'okladka' ? 1300 : tryb.tryb === 'stol' ? 950 : 600),
    lagodz: (p) => (p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    wejscieFilmu(el, m) { // odbitka odkleja się ze strony i rośnie
      const r = el.querySelector('.od-rama'), o = m && m.querySelector('.odbitka');
      el.querySelector('.tlo').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, fill: 'backwards' });
      if (o) r.animate([{ transform: przelot(r, o, 'rotate(-2deg)') }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.75,.2,1)', fill: 'backwards' });
    },
    async wyjscieFilmu(el, m) {
      const r = el.querySelector('.od-rama'), o = m && m.querySelector('.odbitka');
      el.querySelector('.tlo').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, fill: 'forwards' });
      if (o) r.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: .75 }, { opacity: 0, offset: 1 }], { duration: 380, fill: 'forwards' });
      await r.animate([{ transform: 'none' }, { transform: o ? przelot(r, o) : 'translateY(40px)' }], { duration: 380, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' }).finished;
    }
  });
})();
