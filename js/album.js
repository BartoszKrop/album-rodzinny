/* Wygląd „papierowy album”: białe kartki, wklejone odbitki, podpisy cienkopisem, kremowa okładka z misiem.
   Kompozycję strony liczymy w pikselach: szablon daje pola, a resztę (kółka, naklejki, kopertę)
   dokładamy tam, gdzie zostało wolne miejsce. Losowość pochodzi z ziarna, więc strona zawsze wygląda tak samo. */
(() => {
  const { D, wezel, mini, IKONY, ileW, miedzy } = Silnik;
  const korzen = document.documentElement.style;
  const scena = document.getElementById('scena');
  const lata = D.albumy.flatMap((a) => { const [od, doRoku] = a.rok.split('\u2013'); return od ? [od, doRoku ? od.slice(0, 2) + doRoku : od] : []; }).sort();
  const zakres = !lata.length ? '' : lata[0] === lata[lata.length - 1] ? lata[0] : `${lata[0]}\u2013${lata[lata.length - 1]}`;
  const esc = (t) => t.replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);
  const px = Math.round;

  // ---------- los z ziarna ----------
  const skrot = (t) => { let h = 2166136261; for (const z of t) h = Math.imul(h ^ z.codePointAt(0), 16777619); return h >>> 0; };
  function los(t) { let a = skrot(t); return (od = 0, doo = 1) => { a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return od + (doo - od) * (((x ^ (x >>> 14)) >>> 0) / 4294967296); }; }

  // ---------- pismo: łamanie i wielkość mierzone prawdziwym krojem ----------
  const miara = document.createElement('canvas').getContext('2d');
  const KROJ = '"Oooh Baby", cursive', INTER = 1.08;
  const szerokosc = (t, w, odstep) => { miara.font = `${w}px ${KROJ}`; return miara.measureText(t).width * 1.02 + t.length * odstep * w; };
  function zlam(t, szer, w, odstep, sila) {
    const linie = []; let l = '';
    for (let s of t.split(/\s+/).filter(Boolean)) {
      if (l && szerokosc(`${l} ${s}`, w, odstep) <= szer) { l += ` ${s}`; continue; }
      if (l) linie.push(l);
      while (s.length > 1 && szerokosc(s, w, odstep) > szer) { // słowo szersze niż pole; jednej litery nie ma jak dzielić
        if (!sila) return null;
        let n = Math.max(1, s.length - 1); while (n > 1 && szerokosc(s.slice(0, n), w, odstep) > szer) n--;
        linie.push(s.slice(0, n)); s = s.slice(n);
      }
      l = s;
    }
    if (l) linie.push(l);
    return linie;
  }
  function dopasuj(t, szer, wys, duze, male, { odstep = 0, sila = true } = {}) {
    szer = Math.max(40, szer); // w bardzo małym oknie z odejmowania wychodziło pole węższe niż litera
    for (let w = duze; w >= male; w--) {
      const ile = Math.max(1, Math.floor(wys / (w * INTER))), l = zlam(t, szer, w, odstep);
      if (!l || l.length > ile) continue;
      let s = szer, lepsze = l; // wyrównaj długość linii
      if (l.length > 1) for (let k = szer * .94; k > szer * .5; k *= .95) { const m = zlam(t, k, w, odstep); if (!m || m.length > l.length) break; s = k; lepsze = m; }
      return { w, linie: lepsze, wys: Math.ceil(lepsze.length * w * INTER), szer: s };
    }
    if (!sila) return null;
    const ile = Math.max(1, Math.floor(wys / (male * INTER))), l = zlam(t, szer, male, odstep, true), linie = l.slice(0, ile);
    if (l.length > ile) { const o = linie[ile - 1]; linie[ile - 1] = `${o.length > 4 ? o.slice(0, -1).trim() : o}…`; }
    return { w: male, linie, wys: Math.ceil(linie.length * male * INTER), szer };
  }
  // linie lekko rozjechane, jak pisane ręką
  const pisz = (d, szer, r) => d.linie.map((l) => `<span class="linia" style="margin-left:${px(Math.max(0, Math.min(szer - szerokosc(l, d.w, d.odstep || 0), d.w * .9)) * (d.linie.length > 1 ? r() : .15))}px">${esc(l)}</span>`).join(' ');

  // ---------- rysunki pisakiem i naklejki ----------
  function kolka(r, w, h) {
    const krok = w * 1.75, n = Math.max(3, Math.floor(h / krok)); let d = '', dryf = r(-.1, .1);
    for (let i = 0; i < n; i++) {
      const cx = w / 2 + (i / n - .5) * dryf * w * 2 + r(-.06, .06) * w, cy = krok * (i + .5) + r(-.1, .1) * w, rx = w * r(.29, .37), ry = w * r(.32, .42), obrot = r(0, 6.3), pkt = [];
      for (let k = 0; k <= 9; k++) { const kat = obrot + k * 6.283 / 8.4, f = 1 + r(-.07, .07) + k * .008; pkt.push([cx + Math.cos(kat) * rx * f, cy + Math.sin(kat) * ry * f]); }
      d += `M${pkt[0].map((v) => v.toFixed(1))}`;
      for (let k = 1; k < 9; k++) d += `Q${pkt[k].map((v) => v.toFixed(1))} ${[(pkt[k][0] + pkt[k + 1][0]) / 2, (pkt[k][1] + pkt[k + 1][1]) / 2].map((v) => v.toFixed(1))}`;
    }
    return `<svg width="${w}" height="${px(n * krok)}" viewBox="0 0 ${w} ${px(n * krok)}"><path d="${d}"/></svg>`;
  }
  /* ---------- zdjęcia wycięte nożyczkami ----------
     Kształt to pierścień punktów w pikselach. Wykrój zdjęcia robi clip-path: path(), a biały margines i cień to ta sama
     ścieżka w zwykłym SVG pod spodem: bez filtrów i bez identyfikatorów, bo kartka przy przewracaniu jest powielana. */
  const PUNKTY = 36, TAU = Math.PI * 2, f1 = (v) => +v.toFixed(1);
  // krągłość rogów (2 to elipsa, im więcej, tym bardziej kanciasto) kolejno: prawy dolny, lewy dolny, lewy górny, prawy górny
  const KSZTALTY = [
    (r) => ({ n: Array(4).fill(r(2.15, 2.45)) }), // owal
    (r) => ({ n: Array(4).fill(r(2.3, 2.6)), jajo: r(.17, .26) * (r() < .5 ? -1 : 1) }),
    (r) => ({ n: [0, 0, 0, 0].map(() => r(2.5, 5)) }), // otoczak
    (r) => ({ n: [r(6, 9), r(6, 9), r(2.6, 3.2), r(2.6, 3.2)] }), // bochenek: prosty dół, okrągła góra
    (r) => ({ n: [0, 0, 0, 0].map(() => r(2.8, 3.8)), fala: r(.07, .1), faza: r(0, TAU) })
  ];
  function wytnij(r, w, h, rodzaj) {
    const { n, jajo = 0, fala = 0, faza = 0 } = KSZTALTY[rodzaj](r), pkt = [];
    for (let i = 0; i < PUNKTY; i++) {
      const k = i / PUNKTY * TAU, c = Math.cos(k), s = Math.sin(k), m = (k / TAU * 4 + 3.5) % 4, a = Math.floor(m), u = m - a, g = u * u * (3 - 2 * u), e = n[a] * (1 - g) + n[(a + 1) % 4] * g;
      // fala głównie na dole i po bokach, żeby u góry nie obcinać głów
      const f = (Math.abs(c) ** e + Math.abs(s) ** e) ** (-1 / e) * (1 + fala * (s < 0 ? .4 : 1) * Math.cos(4 * k + faza) + r(-.005, .005));
      pkt.push([c * f, s * f * (1 + jajo * c)]);
    }
    const [x0, x1, y0, y1] = [0, 0, 1, 1].map((o, i) => Math[i % 2 ? 'max' : 'min'](...pkt.map((p) => p[o])));
    return pkt.map(([x, y]) => [(x - x0) / (x1 - x0) * w, (y - y0) / (y1 - y0) * h]);
  }
  const srod = (a, b) => `${f1((a[0] + b[0]) / 2)} ${f1((a[1] + b[1]) / 2)}`;
  const zamknieta = (p) => `M${srod(p[p.length - 1], p[0])}${p.map((a, i) => `Q${f1(a[0])} ${f1(a[1])} ${srod(a, p[(i + 1) % p.length])}`).join('')}Z`;
  const otwarta = (p) => `M${f1(p[0][0])} ${f1(p[0][1])}${p.slice(1, -1).map((a, i) => `Q${f1(a[0])} ${f1(a[1])} ${i === p.length - 3 ? `${f1(p[i + 2][0])} ${f1(p[i + 2][1])}` : srod(a, p[i + 2])}`).join('')}`;
  // punkty odsunięte od kształtu na zewnątrz
  const odsun_ = (p, ile) => p.map((a, i) => { const b = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], x = c[1] - b[1], y = b[0] - c[0], l = Math.hypot(x, y) || 1, o = ile(i); return [a[0] + x / l * o, a[1] + y / l * o]; });
  /* Luźna kreska dookoła: faluje, omija wszystko, co leży na stronie, i nigdy się nie domyka.
     moze(x, y) mówi, czy w tym miejscu jest pusty papier. Zwraca kawałki kreski. */
  function dookola(r, ksztalt, odstep, fala, przerwy, moze) {
    const N = ksztalt.length, [a, b, k] = [r(0, TAU), r(0, TAU), r() < .5 ? 3 : 4], ok = Array(N).fill(true);
    const p = odsun_(ksztalt, (i) => odstep + fala * (1 + Math.sin(i / N * TAU * (k - 1) + a) + .55 * Math.sin(i / N * TAU * (k + 3) + b)));
    let g = r(0, N); for (let i = 0; i < przerwy; i++, g += N / przerwy + r(-2, 2)) for (let j = 0, ile = r(2, 5); j < ile; j++) ok[Math.floor(g + j) % N] = false;
    p.forEach((q, i) => { const w = p[(i + 1) % N]; if (!moze(...q) || !moze((q[0] + w[0]) / 2, (q[1] + w[1]) / 2)) ok[i] = false; });
    const od = ok.indexOf(false), kawalki = []; let l = [];
    for (let i = 1; i <= N; i++) { const j = (od + i) % N; if (ok[j]) l.push(p[j]); else { if (l.length > 5) kawalki.push(l); l = []; } }
    return kawalki;
  }

  // [kształt, kolor, kolor boku]; dalej drobne szczegóły na wierzchu
  const NAKLEJKI = {
    slonce: [[['M50 6l8 14 14-9 1 17 17-2-8 15 14 9-14 9 8 15-17-2-1 17-14-9-8 14-8-14-14 9-1-17-17 2 8-15-14-9 14-9-8-15 17 2 1-17 14 9z', '#f3a52c', '#b8720f'], ['M50 27a23 23 0 1 1-.1 0z', '#fbd33f', '#d79a17']], '<path d="M42 45v4M58 45v4M41 56q9 9 18 0" stroke="#6a4310"/>'],
    zaglowka: [[['M47 10v50H16Q38 40 47 10z', '#fbfaf5', '#b9bcc0'], ['M54 20v40h28Q72 34 54 20z', '#e2503f', '#9c2b20'], ['M10 66h80q-6 21-22 21H32Q16 87 10 66z', '#2d74b5', '#174a7b']], '<path d="M50.500 8v57" stroke="#7a5230" stroke-width="4"/><path d="M22 75h56" stroke="#fff" stroke-dasharray="6 5"/>'],
    choinka: [[['M44 76h13v15H44z', '#8a5a33', '#55341a'], ['M50 40l32 38H18z', '#2f8a43', '#175427'], ['M50 24l26 32H24z', '#3a9b4f', '#1c5f2e'], ['M50 8l20 27H30z', '#48ac5c', '#236b37']], '<g stroke="none"><circle cx="38" cy="68" r="4" fill="#e2503f"/><circle cx="60" cy="64" r="4" fill="#fbd33f"/><circle cx="46" cy="47" r="3.600" fill="#fbd33f"/><circle cx="58" cy="44" r="3.600" fill="#e2503f"/><circle cx="50" cy="28" r="3.400" fill="#fff"/></g>'],
    narty: [[['M22 12q9-7 13 3l37 70q2 7-6 7L25 22q-5-5-3-10z', '#e2503f', '#94291f'], ['M78 12q-9-7-13 3L28 85q-2 7 6 7l41-70q5-5 3-10z', '#2d8fc0', '#175a7e'], ['M42 45h16v11H42z', '#f6c93a', '#b98a14']], '<path d="M32 26l7 13M68 26l-7 13" stroke="#fff"/>'],
    mis: [[['M27 13a13 13 0 1 1-.1 0zM73 13a13 13 0 1 1-.1 0z', '#a86b3c', '#643a1b'], ['M50 17c25 0 37 15 37 33S71 86 50 86 13 69 13 50s12-33 37-33z', '#bd7d49', '#74451f'], ['M50 48c12 0 18 7 18 14S60 76 50 76s-18-7-18-14 6-14 18-14z', '#f3dcb4', '#c39f68']], '<g stroke="none" fill="#2f1c10"><circle cx="35" cy="43" r="4"/><circle cx="65" cy="43" r="4"/><path d="M43 54h14l-7 8z"/></g><path d="M50 61v4M43 67q7 6 14 0" stroke="#2f1c10"/>'],
    kwiatek: [[['M50 50q-16-32 0-40 16 8 0 40zM50 50q16-32 32-18 2 18-32 18zM50 50q34 0 32 18-14 14-32-18zM50 50q16 32 0 40-16-8 0-40zM50 50q-16 32-32 18-2-18 32-18zM50 50q-34 0-32-18 14-14 32 18z', '#ef7fa4', '#ab4168'], ['M50 37a13 13 0 1 1-.1 0z', '#fbd33f', '#c98f14']], '<g stroke="none" fill="#a86b10"><circle cx="46" cy="47" r="1.800"/><circle cx="54" cy="48" r="1.800"/><circle cx="50" cy="55" r="1.800"/></g>'],
    tort: [[['M46 18h8v24h-8z', '#58b4d0', '#2a7690'], ['M50 4q8 9 0 15-8-6 0-15z', '#f8b52e', '#c9780d'], ['M24 40h52v20H24z', '#f7a8bd', '#b9617c'], ['M14 58h72v28H14z', '#f6e3bd', '#b99a62']], '<path d="M15 63q6 9 12 0t12 0 12 0 12 0 12 0 10 0" stroke="#e2607f" stroke-width="5"/><path d="M28 47h44" stroke="#fff" stroke-dasharray="1 7" stroke-width="4"/>'],
    kotek: [[['M22 40L18 10l22 14h20L82 10l-4 30z', '#8b8580', '#55504b'], ['M50 20c22 0 34 13 34 28S70 74 50 74 16 63 16 48s12-28 34-28z', '#9d968f', '#645e58'], ['M30 70h40l6 22H24z', '#9d968f', '#645e58'], ['M42 52h16q0 16-8 16t-8-16z', '#f4efe8', '#bdb4a8']], '<g stroke="none" fill="#2c2420"><ellipse cx="37" cy="44" rx="4" ry="5"/><ellipse cx="63" cy="44" rx="4" ry="5"/><path d="M45 53h10l-5 6z" fill="#e2607f"/></g><path d="M50 59v4M30 56H10M31 62l-18 6M70 56h20M69 62l18 6" stroke="#4a423c" stroke-width="2"/>'],
    myszka: [[['M26 14a18 18 0 1 1-.1 0zM74 14a18 18 0 1 1-.1 0z', '#b9b4ae', '#7d7872'], ['M50 30c20 0 30 14 30 28 0 10-16 26-30 34-14-8-30-24-30-34 0-14 10-28 30-28z', '#cbc6c0', '#8b857f'], ['M26 21a10 10 0 1 1-.1 0zM74 21a10 10 0 1 1-.1 0z', '#f2b3c2', '#c2788a']], '<g stroke="none" fill="#2c2420"><circle cx="39" cy="55" r="4"/><circle cx="61" cy="55" r="4"/><circle cx="50" cy="84" r="6" fill="#e2607f"/></g><path d="M40 76L16 72M40 80l-22 8M60 76l24-4M60 80l22 8" stroke="#55504b" stroke-width="2"/>'],
    zabka: [[['M30 26L26 6l14 10 10-14 10 14 14-10-4 20z', '#fbd33f', '#c9940f'], ['M28 24a13 13 0 1 1-.1 0zM72 24a13 13 0 1 1-.1 0z', '#6cb84c', '#3d7a27'], ['M50 34c26 0 40 14 40 30S72 92 50 92 10 80 10 64s14-30 40-30z', '#7cc657', '#43802c']], '<g stroke="none"><circle cx="28" cy="37" r="7" fill="#fff"/><circle cx="72" cy="37" r="7" fill="#fff"/><circle cx="29" cy="38" r="3.600" fill="#1d2b16"/><circle cx="71" cy="38" r="3.600" fill="#1d2b16"/><circle cx="24" cy="66" r="5" fill="#f08a8a" opacity=".8"/><circle cx="76" cy="66" r="5" fill="#f08a8a" opacity=".8"/></g><path d="M30 68q20 18 40 0" stroke="#24481a" stroke-width="4"/>'],
    motor: [[['M22 60a17 17 0 1 1-.1 0zM78 60a17 17 0 1 1-.1 0z', '#4a4a52', '#222228'], ['M18 56q6-18 26-16l12 10 16-2 12 20H62l-8-8-22 2-6 10z', '#d9433d', '#8d2420'], ['M34 38h24v10H36z', '#5a3b26', '#321f12']], '<g stroke="none" fill="#d9d9df"><circle cx="22" cy="77" r="6"/><circle cx="78" cy="77" r="6"/></g><path d="M78 76L66 34h-10M66 34l12-6" stroke="#55555e" stroke-width="5"/>'],
    autko: [[['M8 52q4-8 18-10l12-20h28l14 20q12 2 14 12v20H8z', '#3fa45a', '#1f6633'], ['M40 28h12v16H30zM56 28h8l10 16H56z', '#bfe3f2', '#6d9fb4'], ['M26 62a13 13 0 1 1-.1 0zM74 62a13 13 0 1 1-.1 0z', '#3c3c44', '#1c1c22']], '<g stroke="none"><circle cx="26" cy="75" r="5" fill="#d9d9df"/><circle cx="74" cy="75" r="5" fill="#d9d9df"/><circle cx="89" cy="56" r="4" fill="#fbd33f"/></g>'],
    serce: [[['M50 88C22 66 10 50 12 34 15 15 40 11 50 32 60 11 85 15 88 34c2 16-10 32-38 54z', '#df4a4a', '#8f2222']], '<path d="M50 78C29 61 20 48 21 36c2-12 19-15 29 7 10-22 27-19 29-7 1 12-8 25-29 42z" stroke="#fff" stroke-opacity=".75" stroke-width="2" stroke-dasharray="5 5"/>']
  };
  const TEMATY = [[/wigili|swiet|boze nar|mikolaj|choin/, 'choinka'], [/nart|sank|zakop|gor[ayze]|tatr|rabk|zim|ferie|bieszcz/, 'narty'], [/morz|leb|hel|plaz|balt|jezior|mazur|wakac|rejs|sopot|gda/, 'zaglowka'], [/urodz|imien|rocz|chrzc|komuni/, 'tort'], [/wesel|slub|rand|walen/, 'serce'], [/dzialk|ogrod|wiosn|wielkan|majow/, 'kwiatek']];
  /* Błyszczące naklejki z arkusza to gotowe pliki, wstawiane jako tło: jeden element zamiast setki.
     W pliku leżą obok siebie; [ile sztuk, szerokość pola, wysokość]. */
  const ARKUSZE = { prosiaki: [5, 110, 130], raczki: [4, 120, 130], buzki: [4, 120, 130], pociag: [1, 312, 110] };
  for (const n in ARKUSZE) new Image().src = `grafika/${n}.svg`;
  const winyl = (n, od, ile = 1) => { const [m] = ARKUSZE[n]; return `<span class="winyl" style="background:url(grafika/${n}.svg) ${m > ile ? f1(od / (m - ile) * 100) : 0}% 50%/${f1(m / ile * 100)}% auto no-repeat"></span>`; };
  // rząd prosiaków, rączek albo pociąg na brzeg strony
  function szereg(r, ktory, wys, szer) {
    const n = ['prosiaki', 'pociag', 'raczki'][ktory % 3], [m, w, h] = ARKUSZE[n], sk = wys / h, ile = Math.min(m, Math.floor(szer / (w * sk)), n === 'prosiaki' ? px(r(3.5, 5.4)) : 3) || 1;
    return { w: w * sk * ile, h: wys, html: winyl(n, Math.floor(r(0, m - ile + .99)), ile) };
  }
  function nazwaNaklejki(a, nr) {
    const t = a.surowaNazwa.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), temat = TEMATY.find(([wz]) => wz.test(t)), inne = ['slonce', 0, 'mis', 1, 'kwiatek', 2, 'zaglowka', 3, 4];
    const nazwa = temat && nr % 2 === 0 ? temat[1] : inne[(skrot(t) + nr) % 9];
    return nazwa >= 0 ? (nazwa < 4 ? `buzka${nazwa}` : `raczka${skrot(t) % 4}`) : nazwa;
  }
  const naklejka = (a, nr) => znak(nazwaNaklejki(a, nr));
  // Wszystkie znaczki, także te, które można wstawić ręcznie. W, H to rozmiar pola (ważny dla kółek i kresek).
  const ZNACZKI = ['kotek', 'myszka', 'zabka', 'motor', 'autko', 'mis', 'serce', 'slonce', 'kwiatek', 'tort', 'choinka', 'zaglowka', 'narty', 'buzka0', 'buzka1', 'buzka2', 'buzka3', 'raczka0', 'raczka1', 'raczka2', 'raczka3', 'prosiaki', 'pociag',
    'kolka', 'obwodka', 'obwodka-zielona', 'obwodka-niebieska', 'zakreslacz', 'zakreslacz-owal', 'fala', 'fala-czerwona', 'zygzak', 'kreska', 'galazka', 'paski'];
  const NAZWY = { kotek: 'Kotek', myszka: 'Myszka', zabka: 'Żabka w koronie', motor: 'Motorek', autko: 'Autko', mis: 'Miś', serce: 'Serce', slonce: 'Słońce', kwiatek: 'Kwiatek', tort: 'Tort', choinka: 'Choinka', zaglowka: 'Żaglówka', narty: 'Narty', prosiaki: 'Prosiaczki', pociag: 'Pociąg', kolka: 'Kółka', obwodka: 'Czerwona obwódka', 'obwodka-zielona': 'Zielona obwódka', 'obwodka-niebieska': 'Niebieska obwódka', zakreslacz: 'Zakreślacz', 'zakreslacz-owal': 'Żółta obwódka', fala: 'Zielona fala', 'fala-czerwona': 'Czerwona fala', zygzak: 'Zygzak', kreska: 'Kreska', galazka: 'Gałązka', paski: 'Kolorowe paski' };
  // własne znaczki rodziny: małe obrazki w zaszyfrowanych danych, w stronie zapisane jako „moj:<id>”
  const mojZnaczek = (n) => String(n).startsWith('moj:') && (D.znaczki || []).find((z) => `moj:${z.id}` === n && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(z.d));
  const nazwaZnaczka = (n) => NAZWY[n] || (n.startsWith('moj:') ? 'Mój znaczek' : n.startsWith('buzka') ? 'Buźka' : 'Rączka');
  // wielkość nowego znaczka: [szerokość, wysokość] w „bokach naklejki”
  const WYMIARY = { kolka: [.35, 2.2], prosiaki: [2.6, .9], pociag: [2.6, .9], obwodka: [2.4, 1.9], 'obwodka-zielona': [2.4, 1.9], 'obwodka-niebieska': [2.4, 1.9], zakreslacz: [2.4, .6], 'zakreslacz-owal': [2.4, 1.9], fala: [2.8, .45], 'fala-czerwona': [2.8, .45], zygzak: [2.2, .45], kreska: [2.6, .3], galazka: [.6, 1.3], paski: [.35, 2.4] };
  const wymiar = (n) => { const z = mojZnaczek(n); if (z) { const m = Math.max(z.w, z.h) || 1; return [1.4 * z.w / m, 1.4 * z.h / m]; } return WYMIARY[n] || [1, 1]; };
  // kreski cienkopisem: [rodzaj, klasa koloru]
  const KRESKI = { obwodka: ['owal', 'czerwona'], 'obwodka-zielona': ['owal', 'zielona'], 'obwodka-niebieska': ['owal', 'niebieska'], 'zakreslacz-owal': ['owal', 'zakreslacz'], zakreslacz: ['smuga', 'zakreslacz'], fala: ['fala', 'zielona'], 'fala-czerwona': ['fala', 'czerwona'], zygzak: ['zygzak', 'czerwona'], kreska: ['prosta', 'zielona'], galazka: ['galazka', 'zielona'] };
  function znak(nazwa, W = 100, H = 100) {
    let m;
    if ((m = /^(buzka|raczka)(\d)$/.exec(nazwa))) return winyl(m[1] === 'buzka' ? 'buzki' : 'raczki', +m[2]);
    if (nazwa === 'prosiaki') return winyl('prosiaki', 0, 5);
    if (nazwa === 'pociag') return winyl('pociag', 0);
    if (nazwa === 'kolka') return `<span class="kolka-w">${kolka(los('kolka'), Math.max(8, px(W)), Math.max(30, px(H)))}</span>`;
    if (nazwa === 'paski') return `<svg class="kreski" viewBox="0 0 10 100" preserveAspectRatio="none">${[['#c9364d', 2], ['#e8a13a', 5], ['#1f5a3c', 8]].map(([k, x]) => `<path style="stroke:${k};stroke-width:1.6" d="M${x} 2q1 25 -.3 50t.4 46"/>`).join('')}</svg>`;
    if (KRESKI[nazwa]) {
      const [rodzaj, klasa] = KRESKI[nazwa], X = (v) => f1(W * v), Y = (v) => f1(H * v);
      const d = rodzaj === 'owal' ? dookola(los(nazwa), wytnij(los('o'), W * .86, H * .86, 0).map(([x, y]) => [x + W * .07, y + H * .07]), 1, W * .012, 1, () => true).map(otwarta).join('')
        : rodzaj === 'smuga' ? `M${X(.04)} ${Y(.62)}Q${X(.35)} ${Y(.38)} ${X(.62)} ${Y(.52)}T${X(.96)} ${Y(.4)}`
        : rodzaj === 'fala' ? `M${X(.02)} ${Y(.5)}${Array.from({ length: 6 }, (_, i) => `Q${X(.1 + i * .16)} ${Y(i % 2 ? .95 : .05)} ${X(.18 + i * .16)} ${Y(.5)}`).join('')}`
        : rodzaj === 'zygzak' ? `M${X(.03)} ${Y(.8)}${Array.from({ length: 10 }, (_, i) => `L${X(.12 + i * .095)} ${Y(i % 2 ? .82 : .18)}`).join('')}`
        : rodzaj === 'prosta' ? `M${X(.02)} ${Y(.6)}Q${X(.3)} ${Y(.45)} ${X(.55)} ${Y(.52)}T${X(.98)} ${Y(.42)}`
        : `M${X(.5)} ${Y(.98)}Q${X(.4)} ${Y(.55)} ${X(.55)} ${Y(.05)}M${X(.47)} ${Y(.7)}Q${X(.2)} ${Y(.66)} ${X(.06)} ${Y(.5)}M${X(.46)} ${Y(.45)}Q${X(.72)} ${Y(.4)} ${X(.94)} ${Y(.22)}M${X(.5)} ${Y(.22)}Q${X(.28)} ${Y(.18)} ${X(.18)} ${Y(.04)}`;
      return `<svg class="kreski" viewBox="0 0 ${px(W)} ${px(H)}"><path class="${klasa}" d="${d}"/></svg>`;
    }
    if (String(nazwa).startsWith('moj:')) { const z = mojZnaczek(nazwa); return z ? `<img src="${z.d}" alt="" draggable="false">` : ''; }
    const [czesci, detale] = NAKLEJKI[nazwa] || NAKLEJKI.serce;
    // cień na kartce, bok pianki, wierzch z włochatym brzegiem filcu
    const w = (dx, dy, f) => `<g transform="translate(${dx} ${dy})">${czesci.map(f).join('')}</g>`;
    return `<svg viewBox="-3 -3 110 110">${w(5, 7, ([d]) => `<path d="${d}" fill="#2b2436" fill-opacity=".2"/>`)}${czesci.map(([d, k, b]) => `<path d="${d}" transform="translate(1.800 3.600)" fill="${b}" stroke="${b}" stroke-width="3"/><path d="${d}" fill="${k}" stroke="${k}" stroke-width="3" stroke-dasharray=".5 2.600" stroke-linecap="round"/><path d="${d}" transform="translate(-.6 -.8)" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.200"/>`).join('')}<g fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${detale}</g></svg>`;
  }

  // ---------- układ ----------
  const ustawZmienne = (o) => { for (const k in o) korzen.setProperty('--' + k, Math.round(o[k]) + 'px'); };
  // Pionowo jedna strona, poziomo zawsze otwarty album: dwie strony. Dookoła zostaje wąski brzeg okładki i kartek.
  const sonda = wezel('<i style="position:fixed;visibility:hidden;pointer-events:none;padding:0 env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)"></i>');
  document.body.append(sonda);
  function uklad() {
    const { clientWidth: vw, clientHeight: vh } = document.documentElement; // bez wpływu klawiatury telefonu
    const st = getComputedStyle(sonda), dolny = parseFloat(st.paddingBottom) || 0, boczny = Math.max(parseFloat(st.paddingLeft) || 0, parseFloat(st.paddingRight) || 0);
    if (vw > vh) {
      const poziomo = vh < 540, ob = poziomo ? 9 : 15, obY = poziomo ? 6 : 10, pas = poziomo ? 0 : 82;
      // niski ekran: zakładki wystają po bokach, album stoi pośrodku
      const min = poziomo ? Math.max(68, boczny + ob) : 32, H0 = vh - pas - 2 * obY - (poziomo ? 4 : 24);
      const W = Math.floor(Math.min((vw - 2 * min) / 2, H0 * 1.2)), H = Math.floor(poziomo ? H0 : Math.min(H0, W * 1.25));
      ustawZmienne({ W, H, pas, ob, obY, bok: vw / 2 - W, pasY: (vh - pas) / 2 + H / 2 + obY });
      return { tryb: 'stol', naWidok: 2, W, H, poziomo };
    }
    const ob = 9, obY = 7, pas = 74 + Math.max(0, dolny - 10), W = vw - ob - 3, H = vh - pas - 2 * obY;
    ustawZmienne({ W, H, pas, ob, obY, bok: 0, pasY: H + 2 * obY });
    return { tryb: 'telefon', naWidok: 1, W, H, poziomo: false };
  }

  /* Szablony: h to pole nagłówka, f to pola zdjęć [x, y, szer., wys., orientacja, podpis, przesunięcie]
     w ułamkach strony. Orientacja: p pionowa, l pozioma. Podpis: d pod zdjęciem, p z prawej, l z lewej. */
  const PIERWSZE = {
    0: [{ h: [0, .02, 1, .3], f: [] }], // album z samymi zdjęciami
    1: [{ h: [.63, .02, .37, .62], f: [[0, 0, .59, .8, 'p', 'd', 0]] }, { h: [0, 0, 1, .21], f: [[.09, .22, .82, .77, 'p', 'd', .5]] }, { h: [0, .02, 1, .24], f: [[0, .27, 1, .66, 'l', 'd', .5]] }],
    2: [{ h: [.6, .01, .4, .5], f: [[0, 0, .56, .52, 'p', 'd', .3], [0, .55, 1, .45, 'l', 'p', 0]] }, { h: [0, .01, .4, .5], f: [[.44, 0, .56, .52, 'p', 'd', .6], [0, .55, 1, .45, 'l', 'l', 1]] }, { h: [.6, .01, .4, .5], f: [[0, 0, .56, .52, 'p', 'd', 0], [.2, .55, .8, .45, 'l', 'd', 1]] }],
    3: [{ h: [.6, .01, .4, .49], f: [[0, 0, .56, .5, 'p', 'd', .2], [0, .53, .45, .47, 'p', 'd', .3], [.55, .54, .45, .46, 'p', 'd', .7]] }, { h: [0, .01, .4, .49], f: [[.44, 0, .56, .5, 'p', 'd', .8], [0, .53, .5, .47, 'l', 'd', 0], [.56, .53, .44, .47, 'p', 'd', .7]] }]
  };
  const DALSZE = {
    1: [{ f: [[.08, .04, .84, .88, 'p', 'd', .5]] }, { f: [[0, .1, 1, .76, 'l', 'd', .5]] }],
    2: [{ f: [[0, 0, 1, .5, 'p', 'p', 0], [0, .54, 1, .46, 'l', 'l', 1]] }, { f: [[0, 0, 1, .47, 'l', 'p', 0], [0, .5, 1, .5, 'p', 'l', 1]] }, { f: [[.06, 0, .94, .47, 'l', 'd', 1], [0, .5, 1, .5, 'p', 'p', .05]] }],
    3: [{ f: [[0, 0, .45, .5, 'p', 'd', .2], [.55, .01, .45, .49, 'p', 'd', .7], [.08, .54, .84, .46, 'l', 'd', .5]] }, { f: [[0, 0, 1, .44, 'l', 'p', 0], [0, .48, .45, .52, 'p', 'd', .3], [.55, .49, .45, .51, 'p', 'd', .7]] }, { f: [[0, 0, .5, .5, 'p', 'd', 0], [.55, .02, .45, .46, 'l', 'd', .5], [0, .54, 1, .46, 'l', 'l', 1]] }],
    4: [{ f: [[0, 0, .55, .42, 'l', 'd', 0], [.6, .02, .4, .5, 'p', 'd', .6], [0, .47, .4, .53, 'p', 'd', .2], [.45, .57, .55, .42, 'l', 'd', .8]] }, { f: [[0, 0, .46, .48, 'p', 'd', .2], [.52, .03, .48, .43, 'l', 'd', .6], [0, .53, .48, .45, 'l', 'd', .2], [.54, .5, .46, .5, 'p', 'd', .7]] }, { f: [[0, 0, .43, .54, 'p', 'd', 0], [.49, .01, .51, .42, 'l', 'd', 1], [0, .58, .51, .42, 'l', 'd', 0], [.57, .46, .43, .54, 'p', 'd', 1]] }]
  };
  /* Strony ze zdjęciami. Układ to podział strony na rzędy albo kolumny (np. rzędy 2+1+2); dziesiątki takich podziałów
     liczymy dla prawdziwych proporcji strony i zdjęć, żeby wypełniały ją w całości. Zdjęcie może zostać przycięte
     najwyżej o kilkanaście procent. Wybór jest losowany z ziarna albumu, więc na tym samym ekranie zawsze taki sam. */
  const UKLADY = (() => {
    const w = [{ d: 'r', g: [1] }, { d: 'r', g: [2] }, { d: 'c', g: [2] }];
    const dziel = (ile, g) => { if (!ile) { if (g.length > 1) for (const d of 'rc') w.push({ d, g }); return; } for (let i = 1; i <= Math.min(3, ile); i++) if (g.length < 4) dziel(ile - i, [...g, i]); };
    for (let k = 2; k <= 7; k++) dziel(k, []);
    return w.map((u, nr) => ({ ...u, nr, ile: u.g.reduce((s, x) => s + x, 0) }));
  })();
  const LUZ = 1.25; // tyle najwyżej rozciągamy pole względem proporcji zdjęcia
  function rzedy(W, H, asp, grupy, odstep) { // pola [x, y, szer., wys.] w kolejności zdjęć
    let i = 0;
    const R = grupy.map((n) => { const a = asp.slice(i, i += n), suma = a.reduce((s, x) => s + x, 0); return { a, suma, h: (W - odstep * (n - 1)) / suma }; });
    const wolne = H - odstep * (R.length - 1), s = wolne / R.reduce((n, r) => n + r.h, 0), sk = miedzy(0, s, LUZ);
    const zapas = Math.max(0, wolne - R.reduce((n, r) => n + r.h * sk, 0)) / (R.length + 1);
    const pola = []; let y = zapas;
    R.forEach((r, nr) => {
      const h = r.h * sk, szer = r.a.map((a) => a * r.h * Math.min(1, sk * LUZ)), luz = Math.max(0, W - odstep * (r.a.length - 1) - szer.reduce((n, x) => n + x, 0));
      let x = r.a.length === 1 ? luz * (nr % 2 ? .75 : .25) : luz / (r.a.length + 1);
      for (const b of szer) { pola.push([x, y, b, h]); x += b + odstep + (r.a.length === 1 ? 0 : luz / (r.a.length + 1)); }
      y += h + odstep + zapas;
    });
    return pola;
  }
  function podziel(uk, W, H, asp, odstep) {
    if (uk.d === 'r') return rzedy(W, H, asp, uk.g, odstep);
    return rzedy(H, W, asp.map((a) => 1 / a), uk.g, odstep).map(([y, x, h, w]) => [x, y, w, h]);
  }
  const proporcja = (f) => miedzy(.66, f.w / f.h, 1.6);
  function ocenUklad(pola, W, H, asp) { // ile strony pokryte, minus przycięcie i maleńkie zdjęcia
    const p = pola.map(([, , w, h]) => w * h), suma = p.reduce((s, x) => s + x, 0);
    const ciecie = pola.reduce((s, [, , w, h], i) => s + 1 - Math.min(w / h / asp[i], asp[i] * h / w), 0) / pola.length;
    const maly = Math.min(...p) / (suma / p.length);
    return suma / (W * H) - .5 * ciecie - (maly < .55 ? (.55 - maly) * 1.1 : 0);
  }
  // Im więcej zdjęć w albumie, tym gęściej: średnio od 2,5 na stronę przy dwudziestu do 6 przy kilkuset.
  const gestosc = (n) => (n <= 30 ? 2.5 : n <= 50 ? 3 : n <= 80 ? 3.6 : n <= 130 ? 4.5 : n <= 200 ? 5.2 : 6);
  const porcje = (a, u, od) => {
    const r = los(`wzory|${a.surowaNazwa}`), L = a.wszystkie, n = L.length, maly = u.tryb !== 'stol' || u.poziomo, max = maly ? 5 : 7, sr = maly ? Math.min(3.6, gestosc(n) * .8) : gestosc(n), wynik = [];
    // Pojedyncze zdjęcie na stronie tylko w naprawdę małych albumach; im większy album, tym wyższe minimum.
    const mn = n <= 15 ? 1 : n <= 80 ? 2 : n <= 130 || maly ? 3 : 4;
    let i = od;
    while (i < n) {
      const zostalo = n - i;
      let ile = miedzy(Math.max(2, mn), px(sr + r(-.9, .9)), max);
      if (zostalo <= max && zostalo < ile + Math.max(2, mn)) ile = zostalo; else if (zostalo - ile < mn) ile = zostalo - mn;
      wynik.push(L.slice(i, i += ile));
    }
    return wynik;
  };
  // Układ dla jednej strony: spośród prawie najlepszych, ale inny niż na dwóch poprzednich.
  function wybierz(co, W, H, odstep, r, ostatnie) {
    if (!co.length) return { nr: -1, pola: [] };
    const asp = co.map(proporcja);
    let k = UKLADY.filter((x) => x.ile === co.length).map((uk) => { const pola = podziel(uk, W, H, asp, odstep); return { nr: uk.nr, pola, o: ocenUklad(pola, W, H, asp) }; });
    const najlepsza = Math.max(...k.map((x) => x.o)), inne = k.filter((x) => !ostatnie.includes(x.nr) && x.o >= najlepsza - .15);
    if (inne.length) k = inne; // inny niż przed chwilą, o ile nie zostawiłby pustej strony
    k.sort((x, y) => y.o - x.o);
    const dobre = k.filter((x, i) => i < 2 || x.o >= k[0].o - .07).slice(0, 6);
    return dobre[Math.floor(r() * dobre.length)];
  }

  // Ile filmów na kolejnych stronach: równo, bez samotnego filmu na końcu.
  function rozloz(n, u) {
    if (n < 2) return [n];
    if (u.tryb === 'stol') { // na dwóch stronach do 7 filmów (na telefonie do 3), pierwsza oddaje miejsce na nazwę
      const naraz = u.poziomo ? 2 : 4, k = 2 * Math.ceil((n + 1) / (2 * naraz)), p = Math.min(naraz - 1, Math.floor(n / k));
      return [p, ...rowno(n - p, k - 1)];
    }
    return rowno(n, Math.ceil(n / 3));
  }
  function rowno(n, k) { const w = Array.from({ length: k }, () => Math.floor(n / k)); for (let i = 0; i < n % k; i++) w[(i * 2 + 1) % k + (i * 2 + 1 >= k && k % 2 === 0 ? -1 : 0)]++; return w; }

  // Podpis bez roku, gdy film nazywa się jak album z tego samego roku.
  const podpis = (f) => {
    const a = f.album, m = f.surowy.match(/^\s*(?:(?:0?[1-9]|1[0-2])[\s.\-\/]+)?((?:19|20)\d{2})\s+(.+)$/);
    return m && m[1] === a.rok && m[2].toLowerCase().startsWith(a.surowaNazwa.toLowerCase()) ? m[2] : f.surowy;
  };

  // ---------- jedna strona ----------
  const naStrone = (r) => `left:${px(r.x)}px;top:${px(r.y)}px;width:${px(r.w)}px;height:${px(r.h)}px`;
  const obrot = (x, y, kat) => { const c = Math.cos(kat * Math.PI / 180), s = Math.sin(kat * Math.PI / 180); return [x * c - y * s, x * s + y * c]; };
  // najmniejszy prostokąt, w którym mieści się pole obrócone wokół środka
  const obrocone = (o, kat) => { const c = Math.cos(kat * Math.PI / 180), s = Math.abs(Math.sin(kat * Math.PI / 180)), w = o.w * c + o.h * s, h = o.w * s + o.h * c; return { x: o.x + (o.w - w) / 2, y: o.y + (o.h - h) / 2, w, h }; };
  const wSrodku = (p, x, y) => { let t = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) t = !t; return t; };
  // Krótkie podpisy wielkimi literami, jak w papierowym albumie; długie zwykłym pismem.
  const DUZE = .05, wielkie = (t) => (t.length <= 20 ? t.toLocaleUpperCase('pl') : t);
  /* Podpis biegnący po łuku nad zdjęciem albo pod nim. Każda litera dostaje własne miejsce i obrót (atrybuty x, y, rotate),
     więc nie trzeba textPath, który wymaga identyfikatora. Zwraca null, gdy łuk byłby za stromy, żeby dało się go czytać. */
  function luk(t, ksztalt, w, gora, r) {
    const N = PUNKTY, zn = [...t], akcent = /[ĆŃÓŚŹŻ]/.test(t), odl = gora ? 10 + (/[ĄĘ]/.test(t) ? w * .16 : 0) : 12 + w * (akcent ? .98 : .8);
    if (zn.length !== t.length || zn.length < 4) return null;
    const p = odsun_(ksztalt, () => odl), od = (gora ? N * .75 : N * .25), baza = Array.from({ length: 17 }, (_, i) => { const j = Math.round(gora ? od - 8 + i : od + 8 - i), q = (o) => p[(j + o + N) % N]; return [0, 1].map((o) => (q(-1)[o] + 2 * q(0)[o] + q(1)[o]) / 4); });
    const dl = [0]; for (let i = 1; i < baza.length; i++) dl.push(dl[i - 1] + Math.hypot(baza[i][0] - baza[i - 1][0], baza[i][1] - baza[i - 1][1]));
    const miejsce = (s) => { let i = 1; while (i < dl.length - 1 && dl[i] < s) i++; const u = (s - dl[i - 1]) / (dl[i] - dl[i - 1]); return [0, 1].map((o) => baza[i - 1][o] + (baza[i][o] - baza[i - 1][o]) * u); };
    const sz = zn.map((l) => szerokosc(l, w, .07)), suma = sz.reduce((x, y) => x + y, 0); let s = dl[8] - suma / 2 + suma * r(-.08, .08);
    if (s < 8 || s + suma > dl[16] - 8) return null;
    const X = [], Y = [], K = [], pola = [];
    for (const l of sz) {
      const c = miejsce(s + l / 2), a = miejsce(s + l / 2 - w * .7), b = miejsce(s + l / 2 + w * .7), kat = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (Math.abs(kat) > .74) return null;
      X.push(c[0] - Math.cos(kat) * l / 2); Y.push(c[1] - Math.sin(kat) * l / 2 + r(-.7, .7)); K.push(kat * 180 / Math.PI);
      const sx = c[0] + Math.sin(kat) * w * .36, sy = c[1] - Math.cos(kat) * w * .36, m = Math.max(l, w * .8) / 2 + 1; pola.push({ x: sx - m, y: sy - w * .52, w: 2 * m, h: w * 1.04 }); s += l;
    }
    return { w, X, Y, K, pola };
  }
  const ramkaPol = (l) => { const x = Math.min(...l.map((o) => o.x)), y = Math.min(...l.map((o) => o.y)); return { x, y, w: Math.max(...l.map((o) => o.x + o.w)) - x, h: Math.max(...l.map((o) => o.y + o.h)) - y }; };

  // wyciete: -1 zwykła odbitka, inaczej numer kształtu
  function zdjecie(f, k, orient, gdzie, ax, r, M, wyciete = -1) {
    const fot = !!f.foto, ciete = wyciete >= 0, pion = orient === 'p' && !ciete, [aMin, aMax] = ciete ? [1.2, 1.5] : pion ? [.78, .95] : [1.2, 1.48], t0 = podpis(f), t = M.wielkie ? wielkie(t0) : t0;
    if (ciete) { const o = Math.min(10, (k.w - 138) / 2); if (o > 0) k = { x: k.x + o, y: k.y + 7, w: k.w - 2 * o, h: k.h - 12 }; } // miejsce na kreski dookoła
    // najpierw wielkimi literami, a gdy się nie mieszczą, zwykłym pismem
    const napis = (szer, wys, o) => { const d = t !== t0 && dopasuj(t, szer, wys, px(M.pismo * .9), 22, { odstep: DUZE, sila: false }); return d && d.linie.length < 3 ? { ...d, odstep: DUZE } : dopasuj(t0, szer, wys, M.pismo, M.pismoMin, o); };
    if (ciete && t !== t0 && r() < .35) gdzie = 'd'; // miejsce na podpis po łuku
    let d, pw, ph, foto, tekst, skos = r(-1.6, .4), pierscien = null, l = null;
    if (fot) { // zdjęcie bez podpisu: zachowuje swoje proporcje i możliwie całe wypełnia pole
      if (gdzie === 'd' && ax === .5) { pw = px(k.w); ph = px(k.h); } // pole już policzone pod to zdjęcie
      else { const asp = proporcja(f); pw = px(Math.min(k.w, k.h * asp)); ph = px(pw / asp); }
      foto = { x: (k.w - pw) * ax, y: (k.h - ph) * .5, w: pw, h: ph }; tekst = { x: foto.x, y: foto.y, w: 1, h: 1 };
    } else if (gdzie !== 'd') { // podpis obok
      ph = Math.min(k.h, k.w * (pion ? .6 : .66) / aMin); pw = Math.min(k.w * (pion ? .6 : .66), ph * aMax);
      const cw = Math.min(k.w - pw - 16, M.pismo * 9);
      d = cw > 84 && napis(cw, ph * .8, { sila: false });
      if (d) {
        const y = (k.h - ph) * r(.2, .8), x = gdzie === 'p' ? Math.min(ax, .2) * (k.w - pw - cw - 16) : k.w - pw;
        foto = { x, y, w: pw, h: ph };
        tekst = { x: gdzie === 'p' ? x + pw + 14 : x - 14 - cw, y: y + (ph - d.wys) * r(.3, .8), w: cw, h: d.wys };
        skos = d.linie.length > 1 ? r(-5, -2) : r(-1.6, .4);
        // czasem wyraźnie po skosie, jeśli po obrocie dalej mieści się w swoim polu
        const tw = Math.max(...d.linie.map((o) => szerokosc(o, d.w, d.odstep || 0))) + 4, kat = r(8, 18), { w: bw, h: bh } = obrocone({ x: 0, y: 0, w: tw, h: d.wys }, kat);
        if (r() < .8 && bw < cw + 4 && bh < ph * .95) { skos = -kat; tekst = { x: tekst.x + (cw - tw) * r(.35, .65), y: y + (ph - d.wys) / 2, w: tw, h: d.wys }; }
      }
    }
    if (!d && ciete && t !== t0 && r() < .85) for (let w = px(M.pismo * .88); !l && w >= 22; w -= 2) { // podpis po łuku
      const gora = r() < .4, zapas = 12 + w * 1.2;
      pw = px(Math.min(k.w, (k.h - zapas) * aMax)); ph = px(Math.min(k.h - zapas, pw / aMin));
      if (pw >= 134) {
        pierscien = wytnij(r, pw, ph, wyciete); l = luk(t, pierscien, w, gora, r);
        if (l) {
          const x = (k.w - pw) * ax, y = (gora ? zapas : 0) + (k.h - zapas - ph) * r(.1, .6); foto = { x, y, w: pw, h: ph };
          const o = ramkaPol(l.pola); tekst = { x: x + o.x, y: y + o.y, w: o.w, h: o.h };
          if (tekst.x < -4 || tekst.x + tekst.w > k.w + 4) l = null;
        }
        if (!l) pierscien = null;
      }
    }
    if (!fot && !d && !l) {
      d = napis(k.w - 4, Math.min(k.h * .36, M.pismoMin * 4.6), {});
      const wolne = k.h - d.wys - 9; pw = Math.min(k.w, wolne * aMax); pw = Math.max(pw, Math.min(k.w, 134)); ph = Math.min(wolne, pw / aMin);
      const y = (wolne - ph) * r(.1, .6), x = (k.w - pw) * ax, cw = Math.min(k.w, Math.max(pw, d.szer + 24));
      foto = { x, y, w: pw, h: ph }; tekst = { x: miedzy(0, x + (pw - cw) * ax, k.w - cw), y: y + ph + 9, w: cw, h: d.wys };
    }
    if (ciete) { foto.w = px(foto.w); foto.h = px(foto.h); pierscien = pierscien || wytnij(r, foto.w, foto.h, wyciete); }
    // przycisk obejmuje dokładnie odbitkę i podpis
    const x0 = Math.min(foto.x, tekst.x), y0 = Math.min(foto.y, tekst.y), x1 = Math.max(foto.x + foto.w, tekst.x + tekst.w), y1 = Math.max(foto.y + foto.h, tekst.y + tekst.h);
    const w = (o) => naStrone({ x: o.x - x0, y: o.y - y0, w: o.w, h: o.h }), abs = (o) => ({ x: k.x + o.x, y: k.y + o.y, w: o.w, h: o.h });
    const kat = r(.4, 1.5) * (r() < .5 ? -1 : 1);
    const poObrocie = l ? tekst : obrocone(tekst, skos); // ozdoby mają go nie dotykać
    let odbitka = `<span class="odbitka" style="${w(foto)};--o:${kat.toFixed(2)}deg">${mini(f)}${fot ? '' : `<span class="odtworz">${IKONY.graj}</span>`}</span>`;
    if (ciete) {
      const sc = zamknieta(pierscien); let gx = foto.w - 30, gy = foto.h - 30; // przycisk zjeżdża z rogu ku środkowi, aż cały leży na zdjęciu
      while (gx > foto.w / 2 && !Array.from({ length: 12 }, (_, i) => i * TAU / 12).every((q) => wSrodku(pierscien, gx + 28 * Math.cos(q), gy + 28 * Math.sin(q)))) { gx -= foto.w * .012; gy -= foto.h * .012; }
      odbitka = `<span class="odbitka wycieta" style="${w(foto)};--o:${kat.toFixed(2)}deg"><svg aria-hidden="true"><path d="${sc}"/><path d="${sc}"/><path d="${sc}"/></svg><span class="wykroj" style="clip-path:path('${sc}')">${mini(f)}</span>${fot ? '' : `<span class="odtworz" style="left:${px(gx - 21)}px;top:${px(gy - 21)}px">${IKONY.graj}</span>`}</span>`;
    }
    const lista = (o, dx) => o.map((v) => f1(v + dx)).join(' ');
    const opis = fot ? '' : l ? `<svg class="podpis luk" style="left:0;top:0;width:${px(x1 - x0)}px;height:${px(y1 - y0)}px"><text font-size="${l.w}" x="${lista(l.X, foto.x - x0)}" y="${lista(l.Y, foto.y - y0)}" rotate="${lista(l.K, 0)}">${esc(t)}</text></svg>`
      : `<span class="podpis${d.odstep ? ' duzymi' : ''}" style="${w(tekst)};font-size:${d.w}px;--o:${skos.toFixed(2)}deg">${pisz(d, tekst.w - 2, r)}</span>`;
    return {
      zajete: [abs(foto), abs(poObrocie)], przycisk: abs({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }), foto: abs(foto), pole: abs(obrocone(foto, kat)), ciete, kat, ks: wyciete,
      // to samo dokładniej, dla kresek: litery z osobna i kształt już na stronie, z obrotem
      podpis: fot ? [] : l ? l.pola.map((o) => abs({ x: o.x + foto.x, y: o.y + foto.y, w: o.w, h: o.h })) : [abs(poObrocie)],
      pierscien: ciete && pierscien.map(([x, y]) => { const [a, b] = obrot(x - foto.w / 2, y - foto.h / 2, kat); return [k.x + foto.x + foto.w / 2 + a, k.y + foto.y + foto.h / 2 + b]; }),
      html: `<button type="button" class="foto" data-film="${f.id}" style="${naStrone(abs({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }))}" aria-label="${fot ? `Powiększ zdjęcie ${f.n + 1} z ${f.album.fotki.length}` : `Odtwórz film ${f.tytul}${f.czas ? `, ${f.czas}` : ''}`}">${odbitka}${opis}</button>`
    };
  }
  const KOPERTA = `<svg viewBox="0 0 120 84" preserveAspectRatio="none" aria-hidden="true"><path d="M16 4l80-3 3 40H18z" fill="#fff" stroke="#c9c4ba" stroke-width=".8"/><path d="M21 8l70-2.500 2 28H22z" fill="#8fbccb"/><path d="M22 34l18-15 14 10 16-16 23 21z" fill="#5f9a4c"/><path d="M2 24h116v58H2z" fill="#e9efc2" stroke="#b7c27a" stroke-width="1"/><path d="M2 24l58 27 58-27" fill="#dfe8ad" stroke="#b7c27a" stroke-width="1.200"/></svg>`;
  const koperta = (a, r, duza) => `<a class="bilet" href="${a.zdjecia}" target="_blank" rel="noopener noreferrer" draggable="false" data-nic style="${naStrone(r)}" aria-label="Otwórz w Zdjęciach Google, w nowej karcie">${KOPERTA}<b${duza ? ' class="duza"' : ''}>${duza ? 'Otwórz zdjęcia' : a.fotki.length ? 'Google' : 'Zdjęcia'}</b></a>`;

  // „Narty! Narty! Narty!” po skosie, tylko przy krótkich nazwach
  const krotka = (a) => a.surowaNazwa.length <= 11 && !/[^\p{L} ]/u.test(a.surowaNazwa);
  const szerO = (a, w) => szerokosc(`${a.surowaNazwa} !`, w, 0) + w * 2;
  const okrzyk = (a, m, w) => `<div class="okrzyk" style="${naStrone(m)};font-size:${w}px" aria-hidden="true">${[0, .5, 1.1].map((o) => `<span style="margin-left:${px(o * w)}px">${a.nazwa} !</span>`).join('')}</div>`;

  /* Strona poprawiona ręcznie: wszystko w ułamkach pola strony. p to proporcje pola, na którym ją układano;
     gdy ekran ma całkiem inne (telefon w pionie), cała kompozycja mieści się w środku bez zniekształceń. */
  function ramkaReczna(m, P) {
    const q = P.w / P.h / m.p;
    if (q > .75 && q < 1.34 && !P.druk) return P; // na papierze zawsze te same proporcje co przy układaniu
    const w = q > 1 ? P.h * m.p : P.w, h = q > 1 ? P.h : P.w / m.p;
    return { x: P.x + (P.w - w) / 2, y: P.y + (P.h - h) / 2, w, h };
  }
  const bezpieczny = (t) => String(t).replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);
  // napis po łuku: każda litera trochę niżej (albo wyżej) i obrócona, jak pisana wokół zdjęcia
  const CZCIONKI = ['druk', 'caveat', 'dancing', 'amatic', 'patrick'];
  function napisHtml(e) {
    const t = e.u ? String(e.t).toLocaleUpperCase('pl') : String(e.t), zn = [...t];
    if (!e.l || zn.length < 4) return bezpieczny(t);
    const kat = Math.min(1.4, zn.length * .06), promien = zn.length * .48 / kat;
    return `<span aria-hidden="true">${zn.map((z, i) => { const k = (i / (zn.length - 1) - .5) * kat; return `<b style="transform:translateY(${((e.l > 0 ? 1 : -1) * promien * (1 - Math.cos(k))).toFixed(2)}em) rotate(${((e.l > 0 ? 1 : -1) * k * 57.3).toFixed(1)}deg)">${z === ' ' ? '&#160;' : bezpieczny(z)}</b>`; }).join('')}</span><span class="ukryte">${bezpieczny(t)}</span>`;
  }
  function recznie(a, m, P) {
    const R = ramkaReczna(m, P), poz = (e) => ({ x: R.x + e.x * R.w, y: R.y + e.y * R.h, w: e.w * R.w, h: e.h * R.h });
    let html = '';
    m.el.forEach((e, i) => {
      const f = a.fotki.find((x) => x.klucz === e.k); if (!f) return;
      const o = poz(e), kat = (+e.r || 0).toFixed(1);
      let srodek = `<span class="odbitka" style="left:0;top:0;width:100%;height:100%;--o:${kat}deg">${mini(f)}</span>`;
      if (e.s >= 0 && KSZTALTY[e.s]) {
        const r = los(e.k), ksztalt = wytnij(r, px(o.w), px(o.h), e.s), sc = zamknieta(ksztalt), kreska = dookola(r, ksztalt, 8, 4, 2, () => true);
        srodek = `<span class="odbitka wycieta" style="left:0;top:0;width:100%;height:100%;--o:${kat}deg"><svg aria-hidden="true"><path d="${sc}"/><path d="${sc}"/><path d="${sc}"/></svg><span class="wykroj" style="clip-path:path('${sc}')">${mini(f)}</span><svg class="kreski" aria-hidden="true">${kreska.map((l) => `<path class="${e.s % 2 ? 'czerwona' : 'zielona'}" d="${otwarta(l)}"/>`).join('')}</svg></span>`;
      }
      html += `<button type="button" class="foto" data-film="${f.id}" data-r="el:${i}" style="${naStrone(o)}" aria-label="Powiększ zdjęcie ${f.n + 1} z ${a.fotki.length}">${srodek}</button>`;
    });
    (m.n || []).forEach((e, i) => { const o = poz(e); html += `<i class="naklejka nad" data-r="n:${i}" style="${naStrone(o)};--o:${(+e.r || 0).toFixed(1)}deg" aria-hidden="true">${znak(ZNACZKI.includes(e.n) || String(e.n).startsWith('moj:') ? e.n : 'serce', o.w, o.h)}</i>`; });
    (m.t || []).forEach((e, i) => { const lam = e.w > 0 && !e.l; html += `<span class="dopisek${e.u ? ' wielkie' : ''}${lam ? ' lamany' : ''}${CZCIONKI.includes(e.f) ? ` cz-${e.f}` : ''}" data-r="t:${i}" style="left:${px(R.x + e.x * R.w)}px;${lam ? `width:${px(e.w * R.w)}px;` : ''}top:${px(R.y + e.y * R.h)}px;font-size:${px(Math.max(16, e.s * R.w))}px;color:${/^#[0-9a-f]{6}$/i.test(e.c) ? e.c : '#1f642a'};--o:${(+e.r || 0).toFixed(1)}deg">${napisHtml(e)}</span>`; });
    return html;
  }

  function zloz(a, filmy, sz, u, nr, strona_, skromnie = 0) {
    const sz0 = sz;
    const stol = u.tryb === 'stol', r = los(`${a.surowaNazwa}|${a.rok}|${nr}`), zajete = [];
    // margines przy grzbiecie jest większy
    const fz = !!sz.fz, grz = u.druk ? 54 : fz ? (stol ? 30 : 22) : stol ? u.W * .075 : 28, zew = u.druk ? 32 : fz ? (stol ? 18 : 12) : stol ? u.W * .055 : 15, gora = u.druk ? 32 : fz ? (u.poziomo ? 8 : 16) : u.poziomo ? 12 : stol ? u.H * .05 : 16;
    // na komputerze nad zdjęciami zostaje pas na przyciski w rogach kartek
    const pas = stol && !fz && !u.druk && matchMedia('(hover: hover) and (pointer: fine)').matches ? Math.max(0, 34 - gora) : 0;
    const P = { x: strona_ === 'l' ? zew : grz, y: gora + pas, w: u.W - grz - zew, h: u.H - gora * (fz ? 2 : stol ? 2 : 1.7) - pas };
    // co trzecia strona dostaje na brzegu rząd naklejek; miejsce odkładamy, zanim rozłożymy zdjęcia
    const los_ = skrot(a.surowaNazwa + a.rok), rzadek = !fz && !skromnie && filmy.length && (los_ + nr) % 3 === 0 && P.h > (stol ? 480 : 610); let pasek_ = null;
    if (rzadek) {
      const o = szereg(r, (los_ >>> 3) + Math.floor(nr / 3), stol ? miedzy(56, u.W * .105, 74) : 60, P.w), dol = sz.h || r() < .5;
      pasek_ = { ...o, x: P.x + (P.w - o.w) * r(.08, .92), y: dol ? P.y + P.h - o.h : P.y }; P.h -= o.h + 12; if (!dol) P.y += o.h + 12;
    }
    const pole = ([x, y, w, h]) => ({ x: P.x + x * P.w, y: P.y + y * P.h, w: w * P.w, h: h * P.h });
    const M = { pismo: px(stol ? miedzy(26, u.W * .046, 33) : miedzy(27, u.W * .074, 34)), pismoMin: stol ? 22 : 23, wielkie: skromnie < 2 };
    const wolne = (o, m = 6) => o.x >= P.x - 2 && o.y >= P.y - 2 && o.x + o.w <= P.x + P.w + 2 && o.y + o.h <= P.y + P.h + 2 && !zajete.some((z) => o.x < z.x + z.w + m && z.x < o.x + o.w + m && o.y < z.y + z.h + m && z.y < o.y + o.h + m);
    // pierwsze wolne miejsce, zaczynając od wskazanego punktu
    const znajdz = (w, h, cx, cy, m) => { let naj = null; for (let y = P.y; y <= P.y + P.h - h; y += 8) for (let x = P.x; x <= P.x + P.w - w; x += 8) { const o = { x, y, w, h }, d = Math.hypot(x + w / 2 - cx, y + h / 2 - cy); if ((!naj || d < naj.d) && wolne(o, m)) naj = { ...o, d }; } return naj; };
    let html = '', srodek = null;
    const same = !filmy.length && !sz.reczne, kw = same ? Math.min(P.w * .74, P.h * (u.poziomo ? .5 : .72), 380) : a.fotki.length ? 80 : stol ? miedzy(92, u.W * .19, 128) : 104, kh = kw * .7, nazwa = a.surowaNazwa.toUpperCase();
    if (sz.h && (sz.h[2] < 1 || u.poziomo) && !same) { // długa nazwa nie mieści się obok zdjęcia: nagłówek idzie na całą szerokość
      const h = pole(sz.h), d = !u.poziomo && dopasuj(nazwa, h.w - 4, h.h - (a.zdjecia ? kh + 12 : 0) - 66, 46, 27, { odstep: .05, sila: false });
      if (!d) {
        const e = dopasuj(nazwa, P.w - (a.zdjecia ? kw + 14 : 4), P.h * .2, u.poziomo ? 36 : stol ? 54 : 42, 26, { odstep: .05 }), H = (e.wys + (stol ? 46 : 38)) / P.h, zb = DALSZE[filmy.length];
        sz = { h: [0, 0, 1, H], f: zb[skrot(nazwa) % zb.length].f.map(([x, y, w, k, ...n]) => [x, H + .015 + y * (.985 - H), w, k * (.985 - H), ...n]) };
      }
    }
    if (fz && !sz.reczne) { // pola zdjęć pod nagłówkiem (jeśli jest)
      const gora_ = sz.h ? sz.h[3] * P.h + 8 : 0, W = P.w, H = P.h - gora_, odstep = stol ? 12 : 8;
      const u_ = wybierz(filmy, W, H, odstep, r, sz.ostatnie || []);
      if (sz.wybrany) sz.wybrany(u_.nr);
      sz = { h: sz.h, fz, f: u_.pola.map(([x, y, w, h]) => [x / P.w, (gora_ + y) / P.h, w / P.w, h / P.h, 'f', 'd', .5]) };
    }
    // Wycinamy od jednej trzeciej do połowy zdjęć, nigdy wszystkich w albumie; co czwarta strona ma same prostokąty.
    const ile = fz ? 0 : [[], [0, 1, 0, 1], [0, 1, 1, 1], [0, 2, 1, 2], [0, 2, 2, 3]][filmy.length][((los_ >>> 5) + nr) % 4] * (skromnie < 2), kszt = (los_ >>> 7) + nr * 3;
    // Małe pola zostają prostokątne, bo przycisk zasłoniłby pół wyciętego zdjęcia.
    // wykrój tylko na mniejszym zdjęciu: owal na pół strony obcinałby za dużo
    const male = fz ? sz.f.map((x, i) => (x[2] * x[3] < .3 ? i : -1)).filter((i) => i >= 0) : [];
    const tne = fz ? new Set(male.length && r() < .55 ? [male[Math.floor(r(0, male.length - .01))]] : []) : new Set(filmy.map((_, i) => [i, (sz.f[i][4] === 'l' ? 0 : .5) + r()]).filter(([i]) => Math.min(sz.f[i][2] * P.w, sz.f[i][3] * P.h * 1.1) > 170).sort((x, y) => x[1] - y[1]).slice(0, ile).map(([i]) => i));
    const zdj = filmy.map((f, i) => { const [x, y, w, h, o, g, ax] = sz.f[i]; const z = zdjecie(f, pole([x, y, w, h]), o, g, ax, r, M, tne.has(i) ? (kszt + i * 2) % KSZTALTY.length : -1); zajete.push(...z.zajete); return z; });
    if (sz.h) {
      const h = pole(sz.h), szeroki = sz.h[2] === 1;
      let drugie = px(miedzy(24, Math.min(h.w * .17, h.h * .24), stol ? 40 : 32)), trzecie = px(M.pismo * .86);
      const nizej = szeroki ? drugie * 1.15 : drugie * 1.15 + trzecie * 1.25; // na szerokim rok i liczba filmów w jednej linii
      const opisIle = ileW(a), linia = () => szerokosc(a.data, drugie, .04) + 16 + szerokosc(opisIle, trzecie, 0);
      if (szeroki) for (const hs = a.zdjecia && !same ? h.w - kw - 18 : h.w - 4; linia() > hs && drugie > 20;) { drugie--; trzecie = Math.max(19, trzecie - 1); } // data z miesiącem jest dłuższa
      const zapas = szeroki || same || !a.zdjecia || h.h < kh + nizej + 50 ? 0 : kh + 12;
      const hw = szeroki && a.zdjecia && !same ? h.w - kw - 14 : h.w - 4;
      const d = dopasuj(nazwa, hw, h.h - zapas - nizej - 4, u.poziomo ? 36 : stol ? 58 : 46, 24, { odstep: .05 }); d.odstep = .05;
      const naj = Math.max(...d.linie.map((l) => szerokosc(l, d.w, .05))), wys = d.wys + nizej + 4, sr = szerokosc(a.data, drugie, .04), ile = opisIle, si = szerokosc(ile, trzecie, 0), dol = szeroki ? sr + 16 + si : Math.max(sr, si), odsun = miedzy(0, naj * .22, Math.max(0, hw - dol - 2));
      const ramka = { x: h.x + (szeroki ? 4 : r(0, Math.max(0, hw - naj) * .6)), y: h.y, w: Math.min(hw, Math.max(naj, odsun + dol) + 4), h: wys };
      if (ramka.x + ramka.w > h.x + h.w) ramka.x = h.x + h.w - ramka.w;
      zajete.push(ramka); srodek = [ramka.x + ramka.w * .6, ramka.y + ramka.h + 50];
      html += `<div class="t-album" style="${naStrone(ramka)};--o:${r(-2.4, -.6).toFixed(1)}deg" data-naglowek tabindex="-1"><h2 class="tytul" style="font-size:${d.w}px">${pisz(d, ramka.w - 2, r)}</h2><p class="podtytul${szeroki ? ' obok' : ''}"><span class="rok" style="font-size:${drugie}px;margin-left:${px(odsun)}px">${a.data !== a.rok ? `<span aria-hidden="true">${a.data}</span><span class="ukryte">${a.dataSlownie}</span>` : a.rok}</span> <span class="ile" style="font-size:${trzecie}px;margin-left:${px(szeroki ? 14 : odsun * .6)}px">${ile}</span></p></div>`;
      if (a.zdjecia) {
        const szukaj = () => { for (const m of [1, .85, .72]) { const k = same ? znajdz(kw * m, kh * m, P.x + P.w * .5, P.y + P.h * (u.poziomo ? .7 : .58), 4) : szeroki ? znajdz(kw * m, kh * m, P.x + P.w, P.y, 4) : znajdz(kw * m, kh * m, h.x + h.w * .55, ramka.y + ramka.h + kh * .6, 4); if (k) return k; } };
        // najpierw miejsce poza całymi przyciskami zdjęć, dopiero potem w pustym rogu obok podpisu
        const bylo = zajete.length; zajete.push(...zdj.map((z) => z.przycisk));
        let k = szukaj(); zajete.length = bylo; k = k || szukaj();
        if (!k && skromnie < 2) return zloz(a, filmy, sz0, u, nr, strona_, skromnie + 1); // koperta jest ważniejsza niż rząd naklejek, a potem niż wycinanki
        k = k || { x: h.x + h.w - kw, y: h.y + h.h - kh, w: kw, h: kh };
        zajete.push(obrocone(k, 3)); html += koperta(a, k, same); // koperta leży trochę krzywo
      }
    }
    P.druk = !!u.druk;
    const gotowa = (tresc, model) => {
      const s = strona(tresc, sz.reczne ? sz.fotki : filmy);
      if (fz) Object.assign(s.el, { model, pole: P, albumId: a.id });
      return s;
    };
    if (sz.reczne) return gotowa(html + recznie(a, sz.reczne, P), sz.reczne);
    html += zdj.map((z) => z.html).join('');
    // to samo jako liczby: od tego zaczyna się ręczne ozdabianie
    const wzgl = (o) => ({ x: +((o.x - P.x) / P.w).toFixed(4), y: +((o.y - P.y) / P.h).toFixed(4), w: +(o.w / P.w).toFixed(4), h: +(o.h / P.h).toFixed(4) });
    const model = fz ? { p: +(P.w / P.h).toFixed(3), el: zdj.map((z, i) => ({ k: filmy[i].klucz, ...wzgl(z.foto), r: +z.kat.toFixed(1), s: z.ks })), n: [], t: [] } : null;
    // jedna naklejka, potem kreski dookoła wyciętych zdjęć albo rzędy kółek przy zwykłych
    const n0 = fz ? (stol ? 62 : 44) : stol ? u.W * .13 : 62, cel = srodek || [r() < .5 ? P.x : P.x + P.w, r() < .5 ? P.y + P.h * .5 : P.y + P.h];
    const kreski = [], barwa = r() < .6 ? 'zielona' : 'czerwona', omijaj = [...zdj.flatMap((z) => z.podpis), ...zajete.slice(zdj.length * 2)]; let nak = null;
    if (!fz && (pasek_ ? srodek && !same : sz.h || nr % 2)) for (const [s, m] of [[n0, 18], [n0, 8], [n0 * .78, 8]]) if ((nak = znajdz(s, s, ...cel, m))) { zajete.push(nak); omijaj.push(nak); html += `<i class="naklejka" style="${naStrone(nak)};--o:${r(-12, 12).toFixed(0)}deg" aria-hidden="true">${naklejka(a, nr)}</i>`; break; }
    // na stronach ze zdjęciami mała naklejka w luce albo zahaczona o róg zdjęcia
    if (fz && r() < .6) {
      const z = zdj[Math.floor(r(0, zdj.length - .01))].foto, s = n0 * .9, brzeg = u.druk ? 28 : 2; // na papierze z dala od cięcia
      nak = znajdz(s, s, z.x + z.w, z.y, 2) || { x: miedzy(brzeg, z.x + (r() < .5 ? -s * .5 : z.w - s * .5), u.W - s - brzeg), y: miedzy(brzeg, z.y - s * .45, u.H - s - brzeg), w: s, h: s };
      omijaj.push(nak); model.n.push({ n: nazwaNaklejki(a, nr), ...wzgl(nak), r: 0 }); html += `<i class="naklejka nad" style="${naStrone(nak)};--o:${r(-12, 12).toFixed(0)}deg" aria-hidden="true">${naklejka(a, nr)}</i>`;
    }
    if (pasek_) omijaj.push(obrocone(pasek_, 1.2));
    if (pasek_) html += `<i class="naklejka" style="${naStrone(pasek_)};--o:${r(-1.2, 1.2).toFixed(1)}deg" aria-hidden="true">${pasek_.html}</i>`;
    const w_ = (o, x, y, m) => x > o.x - m && x < o.x + o.w + m && y > o.y - m && y < o.y + o.h + m;
    const pusto = (m, bez) => (x, y) => x > P.x - (stol ? 14 : 9) && x < P.x + P.w + (stol ? 14 : 8) && y > P.y - 8 && y < P.y + P.h + 8 && !omijaj.some((o) => o !== bez && w_(o, x, y, m)) && !zdj.some((z) => z !== bez && w_(z.pole, x, y, m));
    const rysuj = (kawalki, klasa) => { for (const l of kawalki) { kreski.push(`<path class="${klasa}" d="${otwarta(l)}"/>`); for (let i = 0; i < l.length - 1; i += 2) { const q = l.slice(i, i + 3), x = Math.min(...q.map((o) => o[0])), y = Math.min(...q.map((o) => o[1])); zajete.push({ x, y, w: Math.max(...q.map((o) => o[0])) - x, h: Math.max(...q.map((o) => o[1])) - y }); } } };
    const wyciete = zdj.filter((z) => z.ciete), zolta = wyciete.length && r() < .4 ? wyciete[Math.floor(r(0, wyciete.length - .01))] : null;
    for (const z of wyciete) {
      if (z === zolta) rysuj(dookola(r, z.pierscien, 9, .5, r() < .5 ? 2 : 3, pusto(6, z)), 'zakreslacz');
      rysuj(dookola(r, z.pierscien, z === zolta ? 16 : 10, stol ? 6.5 : 4.5, Math.floor(r(1, 3.6)), pusto(5, z)), wyciete.length > 2 && r() < .3 ? (barwa === 'zielona' ? 'czerwona' : 'zielona') : barwa);
    }
    if (nak && r() < .45) { // czasem obwódka wokół naklejki, tylko gdy jest na nią miejsce prawie dookoła
      const o = wytnij(r, nak.w, nak.h, 2).map(([x, y]) => [nak.x + x, nak.y + y]), l = dookola(r, o, 6.5, 1.8, 1, pusto(4, nak)); if (l.reduce((n, q) => n + q.length, 0) > PUNKTY * .7) rysuj(l, barwa);
    }
    if (kreski.length) html += `<svg class="kreski" aria-hidden="true">${kreski.join('')}</svg>`;
    if (filmy.length === 1 && a.filmy.length < 3 && !stol && krotka(a)) {
      const w = 30, m = znajdz(szerO(a, w), w * 4.6, P.x + P.w * (sz.h && sz.h[0] > .3 ? 1 : .2), P.y + P.h, 8);
      if (m) { zajete.push(m); html += okrzyk(a, m, w); }
    }
    const k = stol ? 24 : 17, krok = k * 1.75; let rzedow = 0;
    const rzad = (o) => { zajete.push(o); rzedow++; if (model) model.n.push({ n: 'kolka', ...wzgl(o), r: 0 }); html += `<i class="kolka" style="${naStrone(o)};--o:${r(-2, 2).toFixed(1)}deg" aria-hidden="true">${kolka(r, k, o.h)}</i>`; };
    for (const { foto: z } of zdj.filter((z) => !z.ciete).sort(() => r() - .5)) for (const x of r() < .5 ? [z.x - k - 10, z.x + z.w + 10] : [z.x + z.w + 10, z.x - k - 10]) {
      if (rzedow >= (zolta ? 0 : wyciete.length || fz ? 1 : stol ? 3 : 2)) break;
      let naj = null; // najdłuższy wolny odcinek obok zdjęcia
      for (let y = z.y + 6; y < z.y + z.h - krok * 4; y += krok / 2) for (let h = z.y + z.h - 6 - y; h >= krok * 4; h -= krok / 2) { const o = { x, y, w: k, h }; if (naj && h <= naj.h) break; if (wolne(o, 6)) { naj = o; break; } }
      if (naj) rzad(naj);
    }
    if (!rzedow && !kreski.length) { const m = znajdz(k + 6, krok * 5, r() < .5 ? P.x : P.x + P.w, P.y + P.h, 6); if (m) rzad({ ...m, w: k }); }
    return gotowa(html, model);
  }

  const strona = (tresc, filmy = []) => ({ el: wezel(`<section class="strona" data-akcja="nastepna">${tresc}</section>`), filmy: filmy.map((f) => f.id) });
  /* Strona powstaje dopiero, gdy ktoś do niej dojdzie: przy setkach zdjęć składanie wszystkich na starcie
     trwałoby na słabym komputerze kilka sekund. Mechanizmowi wystarczy lista tego, co na niej będzie. */
  function stronyAlbumu(a, u) {
    const strony = [], start = skrot(a.surowaNazwa + a.rok) % 6;
    const dodaj = (co, uklad) => {
      const nr = strony.length; let gotowa = null;
      strony.push({ filmy: co.map((f) => f.id), get el() { if (!gotowa) { const sz = uklad(nr); gotowa = zloz(a, sz.reczne ? [] : co, sz, u, nr, u.tryb === 'stol' ? ((nr + (u.od || 0)) % 2 ? 'p' : 'l') : '').el; } return gotowa; } });
    };
    const zTytulem = (ile) => (nr) => { const zb = (nr ? DALSZE : PIERWSZE)[ile]; return zb[(start + nr) % zb.length]; };
    let od = 0; // ile zdjęć poszło na stronę z nazwą albumu
    const zostaja = new Set(a.fotki), widac = (f) => zostaja.has(f);
    // układ każdej strony pamiętamy, żeby następne mogły wybrać inny; strony powstają w dowolnej kolejności
    const wybrane = [], poprzednie = (nr) => [nr - 1, nr - 2].map((i) => wybrane[i]);
    const zReki = new Map((a.strony || []).flatMap((s) => s.z.map((k) => [k, s]))), wstawione = new Set();
    // porcja zdjęć: najpierw strony ułożone ręcznie, które się w niej zaczynają, potem reszta automatycznie
    const porcjaStron = (porcja, h) => {
      let naglowek = h;
      for (const f of porcja) {
        const s = zReki.get(f.klucz); if (!s || wstawione.has(s)) continue;
        wstawione.add(s);
        const fotki = a.fotki.filter((x) => s.z.includes(x.klucz)), hh = naglowek;
        if (fotki.length || hh) { dodaj(fotki, () => ({ fz: true, h: hh, f: [], reczne: s, fotki })); naglowek = null; }
      }
      const co = porcja.filter((x) => widac(x) && !zReki.has(x.klucz));
      if (co.length || naglowek) zdjeciami(co, naglowek);
    };
    const zdjeciami = (co, h) => dodaj(co, (nr) => {
      for (let i = Math.max(0, nr - 2); i < nr; i++) if (wybrane[i] === undefined) void strony[i].el;
      return { fz: true, h, f: [], ostatnie: poprzednie(nr), wybrany: (x) => { wybrane[nr] = x; } };
    });
    if (a.filmy.length || !a.fotki.length) { let i = 0; rozloz(a.filmy.length, u).forEach((ile) => dodaj(a.filmy.slice(i, i += ile), zTytulem(ile))); }
    else { const n = a.wszystkie.length; od = n <= 4 ? n : n <= 30 ? 2 : 3; porcjaStron(a.wszystkie.slice(0, od), [0, 0, 1, u.poziomo ? .28 : u.tryb === 'stol' ? .2 : .22]); }
    for (const porcja of porcje(a, u, od)) porcjaStron(porcja);
    return { rodzaj: 'album', album: a, strony };
  }
  // pusta kartka po prawej: naklejka i kółka, żeby nie wyglądała na niedokończoną
  function pusta(r, u) {
    const brzeg = (nr, l, od) => { const o = szereg(l, nr, miedzy(56, u.W * .11, 78), u.W * .8); if (od + 24 > u.H * .94 - o.h) return ''; return `<i class="naklejka" style="${naStrone({ x: u.W * .52 - o.w / 2, y: u.H * .94 - o.h, w: o.w, h: o.h })};--o:-.8deg" aria-hidden="true">${o.html}</i>`; };
    if (!r.album) { const l = los('spis'), s = u.W * .16, k = (x) => `<i class="kolka" style="${naStrone({ x: u.W * x, y: u.H * .3, w: 24, h: u.H * .34 })}" aria-hidden="true">${kolka(l, 24, u.H * .34)}</i>`; return strona(`${k(.3)}${k(.68)}<i class="naklejka" style="${naStrone({ x: u.W * .43, y: u.H * .38, w: s, h: s })};--o:7deg" aria-hidden="true">${naklejka(D.albumy[0], 0)}</i>${brzeg(1, l, u.H * .38 + s)}`); }
    const a = r.album, l = los(a.surowaNazwa), w = u.W, s = Math.min(w, u.H) * .17, g = u.H * .28, tekst = krotka(a), wo = Math.min(64, u.H * .085, w * .5 / (szerO(a, 10) / 10)), so = szerO(a, wo);
    const kolo = (x, h) => `<i class="kolka" style="${naStrone({ x, y: g, w: 24, h })}" aria-hidden="true">${kolka(l, 24, h)}</i>`;
    return strona(`${tekst ? okrzyk(a, { x: (w - so) / 2, y: g, w: so, h: wo * 4.2 }, wo) : ''}<i class="naklejka" style="${naStrone({ x: w * .43, y: tekst ? g + wo * 4.7 : u.H * .38, w: s, h: s })};--o:-8deg" aria-hidden="true">${naklejka(a, 1)}</i>${kolo(w * .14, u.H * .4)}${kolo(w * .84, u.H * .4)}${brzeg(skrot(a.surowaNazwa) >>> 3, l, (tekst ? g + wo * 4.7 : u.H * .38) + s)}`);
  }

  // ---------- spis i przełącznik Wszystko / Filmy / Zdjęcia (widoczny, gdy są jakieś zdjęcia) ----------
  let filtr = 'wszystko';
  const zeZdjeciami = D.albumy.some((a) => a.zdjecia) && D.albumy.some((a) => a.filmy.length);
  // wybór roku pokazujemy dopiero, gdy albumy są z co najmniej trzech lat
  let rok = '';
  const lataAlbumu = (a) => { const od = +a.rok.slice(0, 4), doRoku = a.rok.length > 4 ? Math.floor(od / 100) * 100 + +a.rok.slice(5) : od; return od ? Array.from({ length: Math.max(1, doRoku - od + 1) }, (_, i) => String(od + i)) : []; };
  const roczniki = [...new Set(D.albumy.flatMap(lataAlbumu))].sort();
  const wyborLat = roczniki.length >= 3;
  const wSpisie = () => D.albumy.filter((a) => (filtr === 'wszystko' || (filtr === 'filmy' ? a.filmy.length : a.zdjecia)) && (!rok || lataAlbumu(a).includes(rok)));
  const lista = () => (wyborLat ? `<select class="lata" data-nic aria-label="Rok"><option value="">Wszystkie lata</option>${roczniki.map((x) => `<option${x === rok ? ' selected' : ''}>${x}</option>`).join('')}</select>` : '');
  const przelacznik = () => (zeZdjeciami || wyborLat ? `<div class="filtr" role="group" aria-label="Co pokazać">${!zeZdjeciami ? '' : [['wszystko', 'Wszystko'], ['filmy', 'Filmy'], ['zdjecia', 'Zdjęcia']].map(([k, n]) => `<button type="button" data-akcja="filtr-${k}" aria-pressed="${k === filtr}">${n}</button>`).join('')}${lista()}</div>` : '');
  const wpis = (a, kl) => (filtr === 'zdjecia' && !a.fotki.length ? `a class="${kl}" href="${a.zdjecia}" target="_blank" rel="noopener noreferrer" draggable="false" data-nic` : `button type="button" class="${kl}" data-idz="${a.id}"`);
  function spisy(u) { // zwarta lista: jeden wiersz na album, bez zdjęć, bo albumów będzie dużo
    const stol = u.tryb === 'stol', L = wSpisie(), dod = zeZdjeciami || wyborLat ? (u.poziomo ? 52 : 60) : 0;
    const tyt0 = u.poziomo ? 58 : stol ? 100 : 80, tyt = tyt0 + dod, miejsce = u.H - tyt - (u.poziomo ? 8 : stol ? 34 : 18);
    const strony = [], duze = stol ? 31 : 29, mal = u.poziomo ? 20 : stol ? 24 : u.W < 365 ? 19 : 22, sIle = Math.max(...L.map((a) => szerokosc(ileW(a), mal, 0))) + 5;
    const sRok = Math.max(...L.map((a) => szerokosc(a.data, mal, 0))) + 6;
    // na wąskiej kartce (telefon) nazwa obok roku i liczby się nie mieści, więc dostaje własny wiersz
    const obok = (u.W - (stol ? u.W * .13 : 43)) - sRok - sIle - 28 - (zeZdjeciami ? 28 : 0), dwa = obok < 170;
    const pole = dwa ? obok + sRok + sIle + 14 : obok, wys = dwa ? 34 + mal : stol ? 54 : 52, ile = Math.max(1, Math.floor(miejsce / wys));
    // wstążka-zakładka stoi obok tytułu i nie może go dotknąć; silnik.js wpisuje nazwę albumu i ją pokazuje
    const obokTytulu = u.W - (stol ? u.W * .075 : 28) - szerokosc('Spis treści', tyt0 * .54, .03) - 26;
    const zakladka = `<button type="button" class="zakladka" data-akcja="zakladka" style="max-width:${px(Math.min(obokTytulu, 300))}px;--zk:${tyt0 - 2}px" hidden><span class="zk-karta"><small>Wróć, gdzie skończyłeś</small><span class="zk-nazwa"></span></span><i class="zk-wstazka" aria-hidden="true"></i></button>`;
    if (!L.length) strony.push(strona(`<div class="spis" style="--tyt:${tyt0}px;--dod:${dod}px"><h2 class="tytul" data-naglowek tabindex="-1">Spis treści</h2>${zakladka}${przelacznik()}<ul><li>Nic z tego roku.</li></ul></div>`));
    for (let i = 0, nr = 0; i < L.length; i += ile, nr++) {
      const cz = L.slice(i, i + ile), r = los('spis' + nr);
      const wpisy = cz.map((a) => {
        const d = dopasuj(a.surowaNazwa, pole, dwa ? wys - mal - 4 : wys - 2, dwa ? Math.min(duze, 25) : duze, u.poziomo ? 18 : u.W < 365 ? 17 : 21);
        return `<li><${wpis(a, dwa ? 'wpis dwa' : 'wpis')}><span class="nazwa" style="font-size:${d.w}px">${pisz(d, pole, () => 0)}</span> <span class="rok" style="width:${px(sRok)}px">${dwa ? `${a.dataSlownie}${a.dataSlownie ? ' ·' : ''}` : a.data !== a.rok ? `<span aria-hidden="true">${a.data}</span><span class="ukryte">${a.dataSlownie}</span>` : a.rok}</span> <span class="ile" style="width:${px(sIle)}px">${filtr !== 'zdjecia' || a.fotki.length ? ileW(filtr === 'zdjecia' ? { filmy: [], fotki: a.fotki } : a) : 'zdjęcia'}</span>${zeZdjeciami ? `<span class="ma-zdjecia">${a.zdjecia && a.filmy.length && filtr === 'wszystko' ? `${IKONY.zdjecia}<span class="ukryte">i zdjęcia</span>` : ''}</span>` : ''}</${filtr === 'zdjecia' && !a.fotki.length ? 'a' : 'button'}></li>`;
      }).join('');
      const zajete = tyt + wys * cz.length, wolne = u.H - zajete, s = Math.min(stol ? 96 : 76, wolne - 40);
      strony.push(strona(`<div class="spis" style="--wys:${wys}px;--mal:${mal}px;--tyt:${tyt0}px;--dod:${dod}px">${nr === 0 ? '<h2 class="tytul" data-naglowek tabindex="-1">Spis treści</h2>' + zakladka + przelacznik() : ''}<ul>${wpisy}</ul></div>${s > 50 ? `<i class="naklejka" style="${naStrone({ x: u.W * .68, y: u.H - s - 26 - Math.max(0, wolne - 160) * .4, w: s, h: s })};--o:8deg" aria-hidden="true">${naklejka(L[0], 1)}</i>` : ''}`));
    }
    return { rodzaj: 'spis', strony };
  }

  // ---------- scena ----------
  const okladka = () => wezel(`<div class="okladka" data-akcja="otworz"><div class="okl-w"><img class="obrazek" src="grafika/mis.webp" alt="" onerror="this.onerror=null;this.src='grafika/mis.png'" draggable="false" decoding="sync"><div class="etykieta">Album rodzinny</div>${zakres ? `<p class="okl-lata">${zakres}</p>` : ''}</div></div>`);
  const S = {};
  let tryb;
  function podzial(u) {
    tryb = u;
    scena.innerHTML = `<div class="ksiega"><div class="deska l"></div><div class="deska p"></div><div class="brzeg l"></div><div class="brzeg p"></div>
      <div class="slot l"><div class="tu"></div><div class="cien"></div></div><div class="slot p"><div class="tu"></div><div class="cien"></div></div>
      <div class="kartka"><div class="lico"><div class="tu"></div><div class="cien"></div></div><div class="odwrot"><div class="tu"></div><div class="cien"></div></div></div><div class="gnij perg"></div><div class="gnij"></div></div>`;
    const q = (s) => scena.querySelector(s);
    Object.assign(S, { ksiega: q('.ksiega'), lewa: q('.slot.l .tu'), prawa: q('.slot.p .tu'), cL: q('.slot.l .cien'), cP: q('.slot.p .cien'), slotP: q('.slot.p'), kartka: q('.ksiega .kartka'), lico: q('.ksiega .lico .tu'), odwrot: q('.ksiega .odwrot .tu'), cLico: q('.ksiega .lico .cien'), cOdw: q('.ksiega .odwrot .cien') });
    S.karta = giecie(q('.gnij:not(.perg)'), u); S.perg = giecie(q('.gnij.perg'), u);
    return [spisy(u), ...D.albumy.map((a) => stronyAlbumu(a, u))];
  }
  /* Zginana kartka: pionowe paski połączone jak łańcuszek. Każdy pokazuje swój kawałek strony,
     a drobna różnica kątów między nimi daje wygięcie papieru. */
  const PASKI = 9;
  function giecie(el, u) {
    const N = PASKI, w = u.W / N, paski = []; let rodzic = el;
    for (let i = 0; i < N; i++) {
      const p = wezel(`<div class="pas"><div class="przod"><div class="tu"></div><div class="mrok"></div></div><div class="tyl"><div class="tu"></div><div class="mrok"></div></div></div>`);
      // zakładka na sąsiedni pasek: przy węższej w skali 125–150% było widać jasne pionowe kreski
      const zak = i < N - 1 ? 2 : 0;
      p.style.cssText = `left:${i ? w : 0}px;width:${w + zak}px`;
      const [pt, pm, tt, tm] = p.querySelectorAll('.tu, .mrok');
      pt.style.cssText = `left:${-i * w}px`; tt.style.cssText = `left:${-(N - 1 - i) * w + zak}px`; // tył jest odbity, więc zakładkę ma z drugiej strony
      rodzic.append(p); rodzic = p; paski.push({ p, pt, pm, tt, tm });
    }
    const kopia = (s) => { if (!s) return []; const k = s.el.cloneNode(true); k.querySelectorAll('img').forEach((o) => { o.decoding = 'sync'; }); k.querySelectorAll('.mini:not(.gotowa)').forEach((m) => m.classList.remove('wdrodze')); return [k]; };
    return {
      wloz(przod, tyl) { for (const q of paski) { q.pt.replaceChildren(...kopia(przod)); q.tt.replaceChildren(...kopia(tyl)); } },
      pokaz(tak) { el.classList.toggle('widac', tak); if (!tak) el.style.opacity = ''; },
      katy(a) { // kąt każdego paska względem stołu, w stopniach
        // jeden odcień dla całej kartki: osobny na każdym pasku było widać jako jasne i ciemne pionowe pasy
        const m = Math.sin(a[N >> 1] * Math.PI / 180);
        for (let i = 0; i < N; i++) {
          const q = paski[i];
          q.p.style.transform = `rotateY(${-(a[i] - (i ? a[i - 1] : 0))}deg)`;
          q.pm.style.opacity = m * .14; q.tm.style.opacity = m * .11;
        }
      },
      krycie(o) { el.style.opacity = o; }
    };
  }
  // wygięcie: najpierw prowadzi wolny brzeg, przy opadaniu zostaje z tyłu, bo hamuje go powietrze
  const katyKartki = (baza, wygiecie, max) => Array.from({ length: PASKI }, (_, i) => miedzy(0, baza + (i / (PASKI - 1) * 2 - 1) * wygiecie, max));

  const oznacz = (s, st) => { s.el.classList.toggle('lewa', st === 'l'); s.el.classList.toggle('prawa', st === 'p'); s.el.dataset.akcja = st === 'l' ? 'poprzednia' : 'nastepna'; return s.el; };

  const pasek = document.getElementById('pasek');
  // Wymiana tylko wtedy, gdy trzeba: ponowne wstawienie tej samej strony mruga w Safari.
  const wstaw = (gdzie, ...el) => { if (gdzie.childNodes.length !== el.length || el.some((e, i) => gdzie.childNodes[i] !== e)) gdzie.replaceChildren(...el); };

  /* Zamknięty album i otwarta strona to ten sam przedmiot widziany z dwóch odległości.
     p = 0: cały zamknięty album na stole, p = 1: otwarty album z bliska. */
  function kamera(p) {
    if (tryb.tryb === 'stol') return p === 1 ? 'none' : `translate3d(${-tryb.W / 2 * (1 - p)}px,0,0) scale(${.9 + .1 * p})`;
    const s0 = .8, s = s0 + (1 - s0) * p;
    return p === 1 ? 'none' : `translate3d(${((tryb.W * (1 - s0)) / 2 + 9) * (1 - p)}px,${tryb.H * (1 - s0) * .42 * (1 - p)}px,0) scale(${s})`;
  }
  let okl;
  const wezOkladke = () => (okl = okl || okladka());

  const lekki = () => document.body.classList.contains('lekki');
  // Płaska kartka: zwęża się do grzbietu, a na rozkładówce rozszerza się po drugiej stronie (ujemna skala i druga, zwrotna, na treści).
  function plasko(przod, tyl) {
    let strona_ = null;
    return (t) => {
      const druga = !!tyl && t >= .5;
      if (druga !== strona_) { strona_ = druga; wstaw(S.lico, ...[druga ? tyl : przod].filter(Boolean)); S.lico.style.transform = druga ? 'scaleX(-1)' : ''; }
      // skewY unosi wolny brzeg, dzięki temu widać, że to kartka, a nie zasłona
      S.kartka.style.transform = `scaleX(${tyl ? 1 - 2 * t : 1 - t}) skewY(${-6 * Math.sin(Math.PI * t)}deg)`;
    };
  }

  function ustaw(w, widoki) {
    const gdzie = w.nr / Math.max(1, widoki.length - 1), warstw = (x) => (1 + 3 * x).toFixed(2);
    S.ksiega.style.setProperty('--kP', warstw(1 - gdzie)); S.ksiega.style.setProperty('--kL', warstw(gdzie));
    const zam = w.rodzaj === 'okladka', stol = tryb.tryb === 'stol';
    for (const c of [S.cL, S.cP]) c.style.opacity = 0;
    S.karta.pokaz(false); S.perg.pokaz(false); S.lico.style.transform = '';
    S.ksiega.classList.toggle('otwarta', !zam);
    S.ksiega.style.transform = kamera(zam ? 0 : 1);
    pasek.style.opacity = '';
    if (zam) {
      wstaw(S.lico, wezOkladke()); wstaw(S.odwrot); wstaw(S.lewa); wstaw(S.prawa);
      S.kartka.style.transform = 'translateZ(1px)'; S.kartka.style.opacity = 1; S.kartka.classList.add('widac');
      return;
    }
    if (stol) wstaw(S.lewa, oznacz(w.strony[0], 'l'));
    wstaw(S.prawa, stol ? oznacz(w.strony[1], 'p') : oznacz(w.strony[0], ''));
    S.kartka.classList.remove('widac'); S.kartka.style.transform = ''; S.kartka.style.opacity = 1;
    wstaw(S.lico); wstaw(S.odwrot);
  }

  // Otwieranie okładki: obrót okładki i zbliżenie to jeden ciągły ruch, bez podmiany obrazu.
  function otwieranie(b) {
    const stol = tryb.tryb === 'stol';
    if (lekki()) {
      wstaw(S.prawa, stol ? oznacz(b.strony[1], 'p') : oznacz(b.strony[0], ''));
      wstaw(S.lewa); S.ksiega.classList.remove('otwarta'); S.kartka.classList.add('widac'); S.kartka.style.opacity = 1;
      const kartka = plasko(wezOkladke(), stol ? oznacz(b.strony[0], 'l') : null);
      let nawigacja = null;
      return {
        postep(t) {
          S.ksiega.style.transform = kamera(t); kartka(t);
          const teraz = t < .45 ? 'okladka' : 'spis';
          if (teraz !== nawigacja) { nawigacja = teraz; document.body.dataset.widok = teraz; }
        }, koniec() {}
      };
    }
    wstaw(S.lewa); wstaw(S.lico, wezOkladke());
    wstaw(S.odwrot, wezel('<div class="wnetrze"></div>'), ...(stol ? [oznacz(b.strony[0], 'l')] : []));
    wstaw(S.prawa, stol ? oznacz(b.strony[1], 'p') : oznacz(b.strony[0], ''));
    S.ksiega.classList.remove('otwarta'); S.kartka.classList.add('widac'); S.kartka.style.opacity = 1;
    let strona_ = null;
    return {
      postep(t) {
        S.ksiega.style.transform = kamera(t);
        S.kartka.style.transform = `translateZ(2px) rotateY(${-180 * t}deg)`;
        S.cLico.style.opacity = Math.sin(t * Math.PI) * .35; S.cOdw.style.opacity = Math.sin(t * Math.PI) * .35;
        S.cP.style.opacity = .55 * (1 - t) * (1 - t);
        // pasek: przycisk znika na początku, nawigacja wchodzi na końcu
        const teraz = t < .45 ? 'okladka' : 'spis';
        if (teraz !== strona_) { strona_ = teraz; document.body.dataset.widok = teraz; }
        pasek.style.opacity = t < .45 ? miedzy(0, 1 - t * 5, 1) : miedzy(0, (t - .6) / .4, 1);
      }, koniec() {}
    };
  }

  // Komputer, tablet i telefon na boku: cała kartka przechodzi z prawej strony na lewą, a za nią cienki pergamin.
  function przejscieStol(a, b) {
    if (a.rodzaj === 'okladka') return otwieranie(b);
    if (lekki()) {
      wstaw(S.lewa, oznacz(a.strony[0], 'l')); wstaw(S.prawa, oznacz(b.strony[1], 'p'));
      S.kartka.classList.add('widac'); S.kartka.style.opacity = 1;
      return { postep: plasko(oznacz(a.strony[1], 'p'), oznacz(b.strony[0], 'l')), koniec() {} };
    }
    S.karta.wloz(oznacz(a.strony[1], 'p') && a.strony[1], oznacz(b.strony[0], 'l') && b.strony[0]);
    const katy = (t) => katyKartki(180 * t, 34 * Math.sin(2 * Math.PI * t), 180);
    let gotowe = false;
    return {
      postep(t) {
        S.karta.katy(katy(t));
        const g = miedzy(0, (t - .07) / .93, 1); S.perg.katy(katy(g)); S.perg.krycie(.85 * miedzy(0, t / .1, 1) * miedzy(0, (1 - t) / .2, 1));
        if (!gotowe) { gotowe = true; S.karta.pokaz(true); S.perg.pokaz(true); wstaw(S.lewa, oznacz(a.strony[0], 'l')); wstaw(S.prawa, oznacz(b.strony[1], 'p')); }
        S.cP.style.opacity = .55 * (1 - t) * (1 - t); S.cL.style.opacity = t > .5 ? .6 * Math.sin(t * Math.PI) : 0;
      }, koniec() {}
    };
  }
  // Telefon: wolny brzeg kartki trzyma się palca, grzbiet jest przy lewej krawędzi ekranu.
  function katyTelefon(x, t) {
    const P = 1700, W = tryb.W, c = W / 2, w = W / PASKI, zg = 30 * Math.sin(Math.PI * Math.min(1, t)); let a = 0, b = 125, k;
    for (let i = 0; i < 18; i++) {
      const m = (a + b) / 2; let X = 0, Z = 0; k = katyKartki(m, zg, 180);
      for (const s of k) { X += w * Math.cos(s * Math.PI / 180); Z += w * Math.sin(s * Math.PI / 180); }
      if (c + (X - c) * P / (P - Z) > x) a = m; else b = m;
    }
    return k;
  }
  function przejscieTelefon(a, b) {
    if (a.rodzaj === 'okladka') return otwieranie(b);
    if (lekki()) {
      wstaw(S.prawa, oznacz(b.strony[0], '')); S.kartka.classList.add('widac'); S.kartka.style.opacity = 1;
      return { postep: plasko(oznacz(a.strony[0], ''), null), koniec() {} };
    }
    S.karta.wloz(oznacz(a.strony[0], '') && a.strony[0], null);
    let gotowe = false;
    return {
      postep(t) {
        const x = tryb.W * (1 - t * 1.04);
        S.karta.katy(katyTelefon(x, t));
        const g = Math.max(0, (t - .09) / .91); S.perg.katy(katyTelefon(tryb.W * (1 - g * 1.04), g)); S.perg.krycie(.8 * miedzy(0, t / .15, 1) * miedzy(0, (1 - t) / .3, 1));
        if (!gotowe) { gotowe = true; S.karta.pokaz(true); S.perg.pokaz(true); wstaw(S.prawa, oznacz(b.strony[0], '')); }
        S.cP.style.opacity = .5 * (1 - t);
        S.karta.krycie(1 - miedzy(0, (t - .9) / .1, 1));
      }, koniec() {}
    };
  }

  pasek.innerHTML = `
    <button type="button" class="guzik glowny" data-akcja="otworz">Otwórz album</button>
    <button type="button" class="guzik w-srodku z-poprzednia" data-akcja="poprzednia">${IKONY.lewo}<span>Wstecz</span></button>
    <button type="button" class="guzik w-srodku z-spis" data-akcja="spis">${IKONY.spis}<span>Spis treści</span></button>
    <button type="button" class="guzik w-srodku z-szukaj" data-akcja="szukaj">${IKONY.lupa}<span>Szukaj</span></button>
    <button type="button" class="guzik w-srodku z-nastepna" data-akcja="nastepna"><span>Dalej</span>${IKONY.prawo}</button>`;

  window.Album = { recznie, ramkaReczna, znak, ZNACZKI, wymiar, nazwaZnaczka, doDruku: (a, u) => stronyAlbumu(a, u).strony };

  Silnik.uruchom({
    filtruj(co) { filtr = co; },
    filtrujRok(x) { rok = x; },
    uklad, rozdzialy: podzial, ustaw,
    pusta,
    przejscie: (a, b) => (tryb.tryb === 'stol' ? przejscieStol(a, b) : przejscieTelefon(a, b)),
    /* Kartka idzie za ręką. Rozkładówka: chwycone miejsce wędruje po łuku na drugą stronę grzbietu,
       więc ruch od brzegu do brzegu przewraca całą kartkę. Jedna strona: brzeg trzyma się palca. */
    tZPalca(droga, x0, wPrzod, a) {
      let t = miedzy(0, droga / tryb.W, 1);
      if (tryb.tryb === 'stol' && a.rodzaj !== 'okladka') {
        const grzbiet = document.documentElement.clientWidth / 2;
        t = Math.acos(miedzy(-1, 1 - droga / Math.max(Math.abs(x0 - grzbiet), tryb.W * .3), 1)) / Math.PI;
      }
      return wPrzod ? t : 1 - t;
    },
    czas: (a) => (a.rodzaj === 'okladka' ? 1500 : tryb.tryb === 'stol' ? 1150 : 800),
    lagodz: (p) => (1 - Math.cos(Math.PI * Math.pow(p, .9))) / 2, // rusza od razu po dotknięciu, staje bez szarpnięcia
  });
})();
