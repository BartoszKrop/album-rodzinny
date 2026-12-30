/* Wygląd „papierowy album”: białe kartki, wklejone odbitki, podpisy cienkopisem, kremowa okładka z misiem.
   Kompozycję strony liczymy w pikselach: szablon daje pola, a resztę (kółka, naklejki, kopertę)
   dokładamy tam, gdzie zostało wolne miejsce. Losowość pochodzi z ziarna, więc strona zawsze wygląda tak samo. */
(() => {
  const { D, wezel, mini, IKONY, ileFilmow, miedzy } = Silnik;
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
      while (szerokosc(s, w, odstep) > szer) { // słowo szersze niż pole
        if (!sila) return null;
        let n = s.length - 1; while (n > 1 && szerokosc(s.slice(0, n), w, odstep) > szer) n--;
        linie.push(s.slice(0, n)); s = s.slice(n);
      }
      l = s;
    }
    if (l) linie.push(l);
    return linie;
  }
  function dopasuj(t, szer, wys, duze, male, { odstep = 0, sila = true } = {}) {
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
  // [kształt, kolor, kolor boku]; dalej drobne szczegóły na wierzchu
  const NAKLEJKI = {
    slonce: [[['M50 6l8 14 14-9 1 17 17-2-8 15 14 9-14 9 8 15-17-2-1 17-14-9-8 14-8-14-14 9-1-17-17 2 8-15-14-9 14-9-8-15 17 2 1-17 14 9z', '#f3a52c', '#b8720f'], ['M50 27a23 23 0 1 1-.1 0z', '#fbd33f', '#d79a17']], '<path d="M42 45v4M58 45v4M41 56q9 9 18 0" stroke="#6a4310"/>'],
    zaglowka: [[['M47 10v50H16Q38 40 47 10z', '#fbfaf5', '#b9bcc0'], ['M54 20v40h28Q72 34 54 20z', '#e2503f', '#9c2b20'], ['M10 66h80q-6 21-22 21H32Q16 87 10 66z', '#2d74b5', '#174a7b']], '<path d="M50.500 8v57" stroke="#7a5230" stroke-width="4"/><path d="M22 75h56" stroke="#fff" stroke-dasharray="6 5"/>'],
    choinka: [[['M44 76h13v15H44z', '#8a5a33', '#55341a'], ['M50 40l32 38H18z', '#2f8a43', '#175427'], ['M50 24l26 32H24z', '#3a9b4f', '#1c5f2e'], ['M50 8l20 27H30z', '#48ac5c', '#236b37']], '<g stroke="none"><circle cx="38" cy="68" r="4" fill="#e2503f"/><circle cx="60" cy="64" r="4" fill="#fbd33f"/><circle cx="46" cy="47" r="3.600" fill="#fbd33f"/><circle cx="58" cy="44" r="3.600" fill="#e2503f"/><circle cx="50" cy="28" r="3.400" fill="#fff"/></g>'],
    narty: [[['M22 12q9-7 13 3l37 70q2 7-6 7L25 22q-5-5-3-10z', '#e2503f', '#94291f'], ['M78 12q-9-7-13 3L28 85q-2 7 6 7l41-70q5-5 3-10z', '#2d8fc0', '#175a7e'], ['M42 45h16v11H42z', '#f6c93a', '#b98a14']], '<path d="M32 26l7 13M68 26l-7 13" stroke="#fff"/>'],
    mis: [[['M27 13a13 13 0 1 1-.1 0zM73 13a13 13 0 1 1-.1 0z', '#a86b3c', '#643a1b'], ['M50 17c25 0 37 15 37 33S71 86 50 86 13 69 13 50s12-33 37-33z', '#bd7d49', '#74451f'], ['M50 48c12 0 18 7 18 14S60 76 50 76s-18-7-18-14 6-14 18-14z', '#f3dcb4', '#c39f68']], '<g stroke="none" fill="#2f1c10"><circle cx="35" cy="43" r="4"/><circle cx="65" cy="43" r="4"/><path d="M43 54h14l-7 8z"/></g><path d="M50 61v4M43 67q7 6 14 0" stroke="#2f1c10"/>'],
    kwiatek: [[['M50 50q-16-32 0-40 16 8 0 40zM50 50q16-32 32-18 2 18-32 18zM50 50q34 0 32 18-14 14-32-18zM50 50q16 32 0 40-16-8 0-40zM50 50q-16 32-32 18-2-18 32-18zM50 50q-34 0-32-18 14-14 32 18z', '#ef7fa4', '#ab4168'], ['M50 37a13 13 0 1 1-.1 0z', '#fbd33f', '#c98f14']], '<g stroke="none" fill="#a86b10"><circle cx="46" cy="47" r="1.800"/><circle cx="54" cy="48" r="1.800"/><circle cx="50" cy="55" r="1.800"/></g>'],
    tort: [[['M46 18h8v24h-8z', '#58b4d0', '#2a7690'], ['M50 4q8 9 0 15-8-6 0-15z', '#f8b52e', '#c9780d'], ['M24 40h52v20H24z', '#f7a8bd', '#b9617c'], ['M14 58h72v28H14z', '#f6e3bd', '#b99a62']], '<path d="M15 63q6 9 12 0t12 0 12 0 12 0 12 0 10 0" stroke="#e2607f" stroke-width="5"/><path d="M28 47h44" stroke="#fff" stroke-dasharray="1 7" stroke-width="4"/>'],
    serce: [[['M50 88C22 66 10 50 12 34 15 15 40 11 50 32 60 11 85 15 88 34c2 16-10 32-38 54z', '#df4a4a', '#8f2222']], '<path d="M50 78C29 61 20 48 21 36c2-12 19-15 29 7 10-22 27-19 29-7 1 12-8 25-29 42z" stroke="#fff" stroke-opacity=".75" stroke-width="2" stroke-dasharray="5 5"/>']
  };
  const TEMATY = [[/wigili|swiet|boze nar|mikolaj|choin/, 'choinka'], [/nart|sank|zakop|gor[ayze]|tatr|rabk|zim|ferie|bieszcz/, 'narty'], [/morz|leb|hel|plaz|balt|jezior|mazur|wakac|rejs|sopot|gda/, 'zaglowka'], [/urodz|imien|rocz|chrzc|komuni/, 'tort'], [/wesel|slub|rand|walen/, 'serce'], [/dzialk|ogrod|wiosn|wielkan|majow/, 'kwiatek']];
  function naklejka(a, nr) {
    const t = a.surowaNazwa.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), temat = TEMATY.find(([wz]) => wz.test(t)), inne = ['slonce', 'mis', 'kwiatek', 'zaglowka'];
    const nazwa = temat && nr % 2 === 0 ? temat[1] : inne[(skrot(t) + nr) % 4], [czesci, detale] = NAKLEJKI[nazwa];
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
    const a = f.album, m = f.surowy.match(/^\s*(?:(?:0?[1-9]|1[0-2])[\s.\-]+)?((?:19|20)\d{2})\s+(.+)$/);
    return m && m[1] === a.rok && m[2].toLowerCase().startsWith(a.surowaNazwa.toLowerCase()) ? m[2] : f.surowy;
  };

  // ---------- jedna strona ----------
  const naStrone = (r) => `left:${px(r.x)}px;top:${px(r.y)}px;width:${px(r.w)}px;height:${px(r.h)}px`;
  function zdjecie(f, k, orient, gdzie, ax, r, M) {
    const pion = orient === 'p', [aMin, aMax] = pion ? [.78, .95] : [1.2, 1.48], t = podpis(f);
    let d, pw, ph, foto, tekst;
    if (gdzie !== 'd') { // podpis obok
      ph = Math.min(k.h, k.w * (pion ? .6 : .66) / aMin); pw = Math.min(k.w * (pion ? .6 : .66), ph * aMax);
      const cw = Math.min(k.w - pw - 16, M.pismo * 9);
      d = cw > 84 && dopasuj(t, cw, ph * .8, M.pismo, M.pismoMin, { sila: false });
      if (d) {
        const y = (k.h - ph) * r(.2, .8), x = gdzie === 'p' ? Math.min(ax, .2) * (k.w - pw - cw - 16) : k.w - pw;
        foto = { x, y, w: pw, h: ph };
        tekst = { x: gdzie === 'p' ? x + pw + 14 : x - 14 - cw, y: y + (ph - d.wys) * r(.3, .8), w: cw, h: d.wys };
      }
    }
    if (!d) {
      d = dopasuj(t, k.w - 4, Math.min(k.h * .36, M.pismoMin * 4.6), M.pismo, M.pismoMin);
      const wolne = k.h - d.wys - 9; pw = Math.min(k.w, wolne * aMax); pw = Math.max(pw, Math.min(k.w, 134)); ph = Math.min(wolne, pw / aMin);
      const y = (wolne - ph) * r(.1, .6), x = (k.w - pw) * ax, cw = Math.min(k.w, Math.max(pw, d.szer + 24));
      foto = { x, y, w: pw, h: ph }; tekst = { x: miedzy(0, x + (pw - cw) * ax, k.w - cw), y: y + ph + 9, w: cw, h: d.wys };
    }
    // przycisk obejmuje dokładnie odbitkę i podpis
    const x0 = Math.min(foto.x, tekst.x), y0 = Math.min(foto.y, tekst.y), x1 = Math.max(foto.x + foto.w, tekst.x + tekst.w), y1 = Math.max(foto.y + foto.h, tekst.y + tekst.h);
    const w = (o) => naStrone({ x: o.x - x0, y: o.y - y0, w: o.w, h: o.h }), abs = (o) => ({ x: k.x + o.x, y: k.y + o.y, w: o.w, h: o.h });
    const kat = r(.4, 1.5) * (r() < .5 ? -1 : 1), skos = gdzie !== 'd' && d.linie.length > 1 ? r(-5, -2) : r(-1.6, .4);
    return {
      zajete: [abs(foto), abs(tekst)], foto: abs(foto),
      html: `<button type="button" class="foto" data-film="${f.id}" style="${naStrone(abs({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }))}" aria-label="Odtwórz film ${f.tytul}${f.czas ? `, ${f.czas}` : ''}"><span class="odbitka" style="${w(foto)};--o:${kat.toFixed(2)}deg">${mini(f)}<span class="odtworz">${IKONY.graj}</span></span><span class="podpis" style="${w(tekst)};font-size:${d.w}px;--o:${skos.toFixed(2)}deg">${pisz(d, tekst.w - 2, r)}</span></button>`
    };
  }
  const KOPERTA = `<svg viewBox="0 0 120 84" preserveAspectRatio="none" aria-hidden="true"><path d="M16 4l80-3 3 40H18z" fill="#fff" stroke="#c9c4ba" stroke-width=".8"/><path d="M21 8l70-2.500 2 28H22z" fill="#8fbccb"/><path d="M22 34l18-15 14 10 16-16 23 21z" fill="#5f9a4c"/><path d="M2 24h116v58H2z" fill="#e9efc2" stroke="#b7c27a" stroke-width="1"/><path d="M2 24l58 27 58-27" fill="#dfe8ad" stroke="#b7c27a" stroke-width="1.200"/></svg>`;
  const koperta = (a, r, duza) => `<a class="bilet" href="${a.zdjecia}" target="_blank" rel="noopener noreferrer" draggable="false" data-nic style="${naStrone(r)}" aria-label="Zdjęcia z tego albumu, otwórz w nowej karcie">${KOPERTA}<b${duza ? ' class="duza"' : ''}>${duza ? 'Otwórz zdjęcia' : 'Zdjęcia'}</b></a>`;

  // „Narty! Narty! Narty!” po skosie, tylko przy krótkich nazwach
  const krotka = (a) => a.surowaNazwa.length <= 11 && !/[^\p{L} ]/u.test(a.surowaNazwa);
  const szerO = (a, w) => szerokosc(`${a.surowaNazwa} !`, w, 0) + w * 2;
  const okrzyk = (a, m, w) => `<div class="okrzyk" style="${naStrone(m)};font-size:${w}px" aria-hidden="true">${[0, .5, 1.1].map((o) => `<span style="margin-left:${px(o * w)}px">${a.nazwa} !</span>`).join('')}</div>`;

  function zloz(a, filmy, sz, u, nr, strona_) {
    const stol = u.tryb === 'stol', r = los(`${a.surowaNazwa}|${a.rok}|${nr}`), zajete = [];
    // margines przy grzbiecie jest większy
    const grz = stol ? u.W * .075 : 28, zew = stol ? u.W * .055 : 15, gora = u.poziomo ? 12 : stol ? u.H * .05 : 16;
    const P = { x: strona_ === 'l' ? zew : grz, y: gora, w: u.W - grz - zew, h: u.H - gora * (stol ? 2 : 1.7) };
    const pole = ([x, y, w, h]) => ({ x: P.x + x * P.w, y: P.y + y * P.h, w: w * P.w, h: h * P.h });
    const M = { pismo: px(stol ? miedzy(26, u.W * .046, 33) : miedzy(27, u.W * .074, 34)), pismoMin: stol ? 22 : 23 };
    const wolne = (o, m = 6) => o.x >= P.x - 2 && o.y >= P.y - 2 && o.x + o.w <= P.x + P.w + 2 && o.y + o.h <= P.y + P.h + 2 && !zajete.some((z) => o.x < z.x + z.w + m && z.x < o.x + o.w + m && o.y < z.y + z.h + m && z.y < o.y + o.h + m);
    // pierwsze wolne miejsce, zaczynając od wskazanego punktu
    const znajdz = (w, h, cx, cy, m) => { let naj = null; for (let y = P.y; y <= P.y + P.h - h; y += 8) for (let x = P.x; x <= P.x + P.w - w; x += 8) { const o = { x, y, w, h }, d = Math.hypot(x + w / 2 - cx, y + h / 2 - cy); if ((!naj || d < naj.d) && wolne(o, m)) naj = { ...o, d }; } return naj; };
    let html = '', srodek = null;
    const same = !filmy.length, kw = same ? Math.min(P.w * .74, P.h * (u.poziomo ? .5 : .72), 380) : stol ? miedzy(92, u.W * .19, 128) : 104, kh = kw * .7, nazwa = a.surowaNazwa.toUpperCase();
    if (sz.h && (sz.h[2] < 1 || u.poziomo) && !same) { // długa nazwa nie mieści się obok zdjęcia: nagłówek idzie na całą szerokość
      const h = pole(sz.h), d = !u.poziomo && dopasuj(nazwa, h.w - 4, h.h - (a.zdjecia ? kh + 12 : 0) - 66, 46, 27, { odstep: .05, sila: false });
      if (!d) {
        const e = dopasuj(nazwa, P.w - (a.zdjecia ? kw + 14 : 4), P.h * .2, u.poziomo ? 36 : stol ? 54 : 42, 26, { odstep: .05 }), H = (e.wys + (stol ? 46 : 38)) / P.h, zb = DALSZE[filmy.length];
        sz = { h: [0, 0, 1, H], f: zb[skrot(nazwa) % zb.length].f.map(([x, y, w, k, ...n]) => [x, H + .015 + y * (.985 - H), w, k * (.985 - H), ...n]) };
      }
    }
    const zdj = filmy.map((f, i) => { const [x, y, w, h, o, g, ax] = sz.f[i]; const z = zdjecie(f, pole([x, y, w, h]), o, g, ax, r, M); zajete.push(...z.zajete); return z; });
    if (sz.h) {
      const h = pole(sz.h), szeroki = sz.h[2] === 1;
      let drugie = px(miedzy(24, Math.min(h.w * .17, h.h * .24), stol ? 40 : 32)), trzecie = px(M.pismo * .86);
      const nizej = szeroki ? drugie * 1.15 : drugie * 1.15 + trzecie * 1.25; // na szerokim rok i liczba filmów w jednej linii
      const opisIle = same ? 'zdjęcia' : ileFilmow(a.filmy.length), linia = () => szerokosc(a.data, drugie, .04) + 16 + szerokosc(opisIle, trzecie, 0);
      if (szeroki) for (const hs = a.zdjecia && !same ? h.w - kw - 18 : h.w - 4; linia() > hs && drugie > 20;) { drugie--; trzecie = Math.max(19, trzecie - 1); } // data z miesiącem jest dłuższa
      const zapas = szeroki || same || !a.zdjecia || h.h < kh + nizej + 50 ? 0 : kh + 12;
      const hw = szeroki && a.zdjecia && !same ? h.w - kw - 14 : h.w - 4;
      const d = dopasuj(nazwa, hw, h.h - zapas - nizej - 4, u.poziomo ? 36 : stol ? 58 : 46, 24, { odstep: .05 }); d.odstep = .05;
      const naj = Math.max(...d.linie.map((l) => szerokosc(l, d.w, .05))), wys = d.wys + nizej + 4, sr = szerokosc(a.data, drugie, .04), ile = opisIle, si = szerokosc(ile, trzecie, 0), dol = szeroki ? sr + 16 + si : Math.max(sr, si), odsun = miedzy(0, naj * .22, Math.max(0, hw - dol - 2));
      const ramka = { x: h.x + (szeroki ? 4 : r(0, Math.max(0, hw - naj) * .6)), y: h.y, w: Math.min(hw, Math.max(naj, odsun + dol) + 4), h: wys };
      if (ramka.x + ramka.w > h.x + h.w) ramka.x = h.x + h.w - ramka.w;
      zajete.push(ramka); srodek = [ramka.x + ramka.w * .6, ramka.y + ramka.h + 50];
      html += `<div class="t-album" style="${naStrone(ramka)};--o:${r(-2.4, -.6).toFixed(1)}deg" data-naglowek tabindex="-1"><h2 class="tytul" style="font-size:${d.w}px">${pisz(d, ramka.w - 2, r)}</h2><p class="podtytul${szeroki ? ' obok' : ''}"><span class="rok" style="font-size:${drugie}px;margin-left:${px(odsun)}px">${a.miesiac ? `<span aria-hidden="true">${a.data}</span><span class="ukryte">${a.dataSlownie}</span>` : a.rok}</span> <span class="ile" style="font-size:${trzecie}px;margin-left:${px(szeroki ? 14 : odsun * .6)}px">${ile}</span></p></div>`;
      if (a.zdjecia) {
        let k; for (const m of [1, .85, .72]) if ((k = same ? znajdz(kw * m, kh * m, P.x + P.w * .5, P.y + P.h * (u.poziomo ? .7 : .58), 4) : szeroki ? znajdz(kw * m, kh * m, P.x + P.w, P.y, 4) : znajdz(kw * m, kh * m, h.x + h.w * .55, ramka.y + ramka.h + kh * .6, 4))) break;
        k = k || { x: h.x + h.w - kw, y: h.y + h.h - kh, w: kw, h: kh };
        zajete.push(k); html += koperta(a, k, same);
      }
    }
    html += zdj.map((z) => z.html).join('');
    // jedna naklejka, potem rzędy kółek przy zdjęciach
    const n0 = stol ? u.W * .13 : 62, cel = srodek || [r() < .5 ? P.x : P.x + P.w, r() < .5 ? P.y + P.h * .5 : P.y + P.h];
    if (sz.h || nr % 2) for (const s of [n0, n0 * .78]) { const m = znajdz(s, s, ...cel, 8); if (m) { zajete.push(m); html += `<i class="naklejka" style="${naStrone(m)};--o:${r(-12, 12).toFixed(0)}deg" aria-hidden="true">${naklejka(a, nr)}</i>`; break; } }
    if (filmy.length === 1 && a.filmy.length < 3 && !stol && krotka(a)) {
      const w = 30, m = znajdz(szerO(a, w), w * 4.6, P.x + P.w * (sz.h && sz.h[0] > .3 ? 1 : .2), P.y + P.h, 8);
      if (m) { zajete.push(m); html += okrzyk(a, m, w); }
    }
    const k = stol ? 24 : 17, krok = k * 1.75; let rzedow = 0;
    const rzad = (o) => { zajete.push(o); rzedow++; html += `<i class="kolka" style="${naStrone(o)};--o:${r(-2, 2).toFixed(1)}deg" aria-hidden="true">${kolka(r, k, o.h)}</i>`; };
    for (const { foto: z } of zdj.slice().sort(() => r() - .5)) for (const x of r() < .5 ? [z.x - k - 10, z.x + z.w + 10] : [z.x + z.w + 10, z.x - k - 10]) {
      if (rzedow >= (stol ? 3 : 2)) break;
      let naj = null; // najdłuższy wolny odcinek obok zdjęcia
      for (let y = z.y + 6; y < z.y + z.h - krok * 4; y += krok / 2) for (let h = z.y + z.h - 6 - y; h >= krok * 4; h -= krok / 2) { const o = { x, y, w: k, h }; if (naj && h <= naj.h) break; if (wolne(o, 6)) { naj = o; break; } }
      if (naj) rzad(naj);
    }
    if (!rzedow) { const m = znajdz(k + 6, krok * 5, r() < .5 ? P.x : P.x + P.w, P.y + P.h, 6); if (m) rzad({ ...m, w: k }); }
    return strona(html, filmy);
  }

  const strona = (tresc, filmy = []) => ({ el: wezel(`<section class="strona" data-akcja="nastepna">${tresc}</section>`), filmy: filmy.map((f) => f.id) });
  function stronyAlbumu(a, u) {
    const strony = [], start = skrot(a.surowaNazwa + a.rok) % 6; let i = 0;
    rozloz(a.filmy.length, u).forEach((ile, nr) => {
      const zb = (nr ? DALSZE : PIERWSZE)[ile];
      strony.push(zloz(a, a.filmy.slice(i, i += ile), zb[(start + nr) % zb.length], u, nr, u.tryb === 'stol' ? (nr % 2 ? 'p' : 'l') : ''));
    });
    return { rodzaj: 'album', album: a, strony };
  }
  // pusta kartka po prawej: naklejka i kółka, żeby nie wyglądała na niedokończoną
  function pusta(r, u) {
    if (!r.album) { const l = los('spis'), s = u.W * .16, k = (x) => `<i class="kolka" style="${naStrone({ x: u.W * x, y: u.H * .3, w: 24, h: u.H * .34 })}" aria-hidden="true">${kolka(l, 24, u.H * .34)}</i>`; return strona(`${k(.3)}${k(.68)}<i class="naklejka" style="${naStrone({ x: u.W * .43, y: u.H * .38, w: s, h: s })};--o:7deg" aria-hidden="true">${naklejka(D.albumy[0], 0)}</i>`); }
    const a = r.album, l = los(a.surowaNazwa), w = u.W, s = Math.min(w, u.H) * .17, g = u.H * .28, tekst = krotka(a), wo = Math.min(64, u.H * .085, w * .5 / (szerO(a, 10) / 10)), so = szerO(a, wo);
    const kolo = (x, h) => `<i class="kolka" style="${naStrone({ x, y: g, w: 24, h })}" aria-hidden="true">${kolka(l, 24, h)}</i>`;
    return strona(`${tekst ? okrzyk(a, { x: (w - so) / 2, y: g, w: so, h: wo * 4.2 }, wo) : ''}<i class="naklejka" style="${naStrone({ x: w * .43, y: tekst ? g + wo * 4.7 : u.H * .38, w: s, h: s })};--o:-8deg" aria-hidden="true">${naklejka(a, 1)}</i>${kolo(w * .14, u.H * .4)}${kolo(w * .84, u.H * .4)}`);
  }

  // ---------- spis i przełącznik Wszystko / Filmy / Zdjęcia (widoczny, gdy są jakieś zdjęcia) ----------
  let filtr = 'wszystko';
  const zeZdjeciami = D.albumy.some((a) => a.zdjecia) && D.albumy.some((a) => a.filmy.length);
  const wSpisie = () => D.albumy.filter((a) => filtr === 'wszystko' || (filtr === 'filmy' ? a.filmy.length : a.zdjecia));
  const przelacznik = () => (zeZdjeciami ? `<div class="filtr" role="group" aria-label="Co pokazać">${[['wszystko', 'Wszystko'], ['filmy', 'Filmy'], ['zdjecia', 'Zdjęcia']].map(([k, n]) => `<button type="button" data-akcja="filtr-${k}" aria-pressed="${k === filtr}">${n}</button>`).join('')}</div>` : '');
  const wpis = (a, kl) => (filtr === 'zdjecia' ? `a class="${kl}" href="${a.zdjecia}" target="_blank" rel="noopener noreferrer" draggable="false" data-nic` : `button type="button" class="${kl}" data-idz="${a.id}"`);
  function spisy(u) { // zwarta lista: jeden wiersz na album, bez zdjęć, bo albumów będzie dużo
    const stol = u.tryb === 'stol', L = wSpisie(), dod = zeZdjeciami ? (u.poziomo ? 52 : 60) : 0;
    const tyt0 = u.poziomo ? 58 : stol ? 100 : 80, tyt = tyt0 + dod, wys = stol ? 54 : 52, miejsce = u.H - tyt - (u.poziomo ? 8 : stol ? 34 : 18);
    const ile = Math.max(1, Math.floor(miejsce / wys)), strony = [], duze = stol ? 31 : 29, mal = u.poziomo ? 20 : stol ? 24 : u.W < 365 ? 19 : 22, sIle = Math.max(...L.map((a) => szerokosc(a.filmy.length ? ileFilmow(a.filmy.length) : 'zdjęcia', mal, 0))) + 5;
    const sRok = Math.max(...L.map((a) => szerokosc(a.data, mal, 0))) + 6;
    const pole = (u.W - (stol ? u.W * .13 : 43)) - sRok - sIle - 28 - (zeZdjeciami ? 28 : 0);
    for (let i = 0, nr = 0; i < L.length; i += ile, nr++) {
      const cz = L.slice(i, i + ile), r = los('spis' + nr);
      const wpisy = cz.map((a) => {
        const d = dopasuj(a.surowaNazwa, pole, wys - 2, duze, u.poziomo ? 18 : u.W < 365 ? 17 : 21);
        return `<li><${wpis(a, 'wpis')}><span class="nazwa" style="font-size:${d.w}px">${pisz(d, pole, () => 0)}</span> <span class="rok" style="width:${px(sRok)}px">${a.miesiac ? `<span aria-hidden="true">${a.data}</span><span class="ukryte">${a.dataSlownie}</span>` : a.rok}</span> <span class="ile" style="width:${px(sIle)}px">${a.filmy.length && filtr !== 'zdjecia' ? ileFilmow(a.filmy.length) : 'zdjęcia'}</span>${zeZdjeciami ? `<span class="ma-zdjecia">${a.zdjecia && a.filmy.length && filtr === 'wszystko' ? `${IKONY.zdjecia}<span class="ukryte">i zdjęcia</span>` : ''}</span>` : ''}</${filtr === 'zdjecia' ? 'a' : 'button'}></li>`;
      }).join('');
      const zajete = tyt + wys * cz.length, wolne = u.H - zajete, s = Math.min(stol ? 96 : 76, wolne - 40);
      strony.push(strona(`<div class="spis" style="--wys:${wys}px;--mal:${mal}px;--tyt:${tyt0}px;--dod:${dod}px">${nr === 0 ? '<h2 class="tytul" data-naglowek tabindex="-1">Spis treści</h2>' + przelacznik() : ''}<ul>${wpisy}</ul></div>${s > 50 ? `<i class="naklejka" style="${naStrone({ x: u.W * .68, y: u.H - s - 26 - Math.max(0, wolne - 160) * .4, w: s, h: s })};--o:8deg" aria-hidden="true">${naklejka(L[0], 1)}</i>` : ''}`));
    }
    return { rodzaj: 'spis', strony };
  }

  // ---------- scena ----------
  const okladka = () => wezel(`<div class="okladka" data-akcja="otworz"><div class="okl-w"><img class="obrazek" src="grafika/mis.webp" alt="" draggable="false" decoding="sync"><div class="etykieta">Album rodzinny</div>${zakres ? `<p class="okl-lata">${zakres}</p>` : ''}</div></div>`);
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
      p.style.cssText = `left:${i ? w : 0}px;width:${w + (i < N - 1 ? .6 : 0)}px`; // włos zakładki, żeby między paskami nie było szpar
      const [pt, pm, tt, tm] = p.querySelectorAll('.tu, .mrok');
      pt.style.cssText = `left:${-i * w}px`; tt.style.cssText = `left:${-(N - 1 - i) * w}px`;
      rodzic.append(p); rodzic = p; paski.push({ p, pt, pm, tt, tm });
    }
    const kopia = (s) => { if (!s) return []; const k = s.el.cloneNode(true); k.querySelectorAll('img').forEach((o) => { o.decoding = 'sync'; }); return [k]; };
    return {
      wloz(przod, tyl) { for (const q of paski) { q.pt.replaceChildren(...kopia(przod)); q.tt.replaceChildren(...kopia(tyl)); } },
      pokaz(tak) { el.classList.toggle('widac', tak); if (!tak) el.style.opacity = ''; },
      katy(a) { // kąt każdego paska względem stołu, w stopniach
        for (let i = 0; i < N; i++) {
          const q = paski[i], m = Math.sin(a[i] * Math.PI / 180);
          q.p.style.transform = `rotateY(${-(a[i] - (i ? a[i - 1] : 0))}deg)`;
          q.pm.style.opacity = m * .2; q.tm.style.opacity = m * .16;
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

  function ustaw(w, widoki) {
    const gdzie = w.nr / Math.max(1, widoki.length - 1), warstw = (x) => (1 + 3 * x).toFixed(2);
    S.ksiega.style.setProperty('--kP', warstw(1 - gdzie)); S.ksiega.style.setProperty('--kL', warstw(gdzie));
    const zam = w.rodzaj === 'okladka', stol = tryb.tryb === 'stol';
    for (const c of [S.cL, S.cP]) c.style.opacity = 0;
    S.karta.pokaz(false); S.perg.pokaz(false);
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

  Silnik.uruchom({
    filtruj(co) { filtr = co; },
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
