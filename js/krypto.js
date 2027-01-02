/* Zapasowe odczytywanie dane.json bez pomocy przeglądarki: PBKDF2-SHA256 i AES-256 w trybie CTR.
   brama.js wczytuje ten plik tylko wtedy, gdy wbudowane crypto.subtle zawiedzie, na przykład na starym tablecie. */
window.Zapas = (() => {
  const K = new Uint32Array(64), H0 = new Uint32Array(8);
  { // stałe SHA-256: ułamki pierwiastków z liczb pierwszych
    const ulamek = (x) => ((x - Math.floor(x)) * 4294967296) | 0; let n = 0;
    for (let p = 2; n < 64; p++) { let pierwsza = true; for (let d = 2; d * d <= p; d++) if (p % d === 0) { pierwsza = false; break; } if (pierwsza) { if (n < 8) H0[n] = ulamek(Math.pow(p, 1 / 2)); K[n++] = ulamek(Math.pow(p, 1 / 3)); } }
  }
  const W = new Int32Array(64);
  function blok(h, m) { // m: 16 słów
    for (let i = 0; i < 16; i++) W[i] = m[i];
    for (let i = 16; i < 64; i++) { const x = W[i - 15], y = W[i - 2]; W[i] = (W[i - 16] + W[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3)) + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10))) | 0; }
    let a = h[0] | 0, b = h[1] | 0, c = h[2] | 0, d = h[3] | 0, e = h[4] | 0, f = h[5] | 0, g = h[6] | 0, k = h[7] | 0;
    for (let i = 0; i < 64; i++) {
      const t = (k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const u = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
    return h;
  }
  function sha(stan, bajty, przed) { // przed: ile bajtów już przeszło przez stan
    const n = bajty.length, d = new Uint8Array(((n + 72) >> 6) << 6), m = new Uint32Array(16), h = stan.slice(); d.set(bajty); d[n] = 128;
    const v = new DataView(d.buffer), bity = (przed + n) * 8; v.setUint32(d.length - 8, Math.floor(bity / 4294967296)); v.setUint32(d.length - 4, bity >>> 0);
    for (let i = 0; i < d.length; i += 64) { for (let j = 0; j < 16; j++) m[j] = v.getUint32(i + j * 4); blok(h, m); }
    return h;
  }
  const naBajty = (s) => { const b = new Uint8Array(s.length * 4), v = new DataView(b.buffer); s.forEach((x, i) => v.setUint32(i * 4, x)); return b; };
  const utf8 = (t) => Uint8Array.from(unescape(encodeURIComponent(t)), (z) => z.charCodeAt(0));

  function klucz(haslo, sol, iteracje) {
    let h = utf8(haslo.normalize('NFC')); if (h.length > 64) h = naBajty(sha(H0, h, 0));
    const opaska = (x) => { const m = new Uint32Array(16), b = new Uint8Array(64); b.set(h); const v = new DataView(b.buffer); for (let i = 0; i < 16; i++) m[i] = v.getUint32(i * 4) ^ x; return blok(H0.slice(), m); };
    const wew = opaska(0x36363636), zew = opaska(0x5c5c5c5c), start = new Uint8Array(sol.length + 4); start.set(sol); start[sol.length + 3] = 1;
    let u = sha(zew, naBajty(sha(wew, start, 64)), 64); const w = u.slice(), m = new Uint32Array(16); m[8] = 0x80000000; m[15] = 768;
    for (let i = 1; i < iteracje; i++) { m.set(u); const s = blok(wew.slice(), m); m.set(s); u = blok(zew.slice(), m); for (let j = 0; j < 8; j++) w[j] ^= u[j]; }
    return naBajty(w);
  }

  const S = new Uint8Array(256);
  { let p = 1, q = 1; do { p ^= (p << 1) ^ (p & 128 ? 0x11b : 0); p &= 255; q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; const r = (n) => (q << n | q >> (8 - n)) & 255; S[p] = q ^ r(1) ^ r(2) ^ r(3) ^ r(4) ^ 99; } while (p !== 1); S[0] = 99; }
  const x2 = (a) => ((a << 1) ^ (a & 128 ? 27 : 0)) & 255;
  function rozwin(k) {
    const w = new Uint8Array(240); w.set(k); let rc = 1;
    for (let i = 32; i < 240; i += 4) {
      let t = [w[i - 4], w[i - 3], w[i - 2], w[i - 1]];
      if (i % 32 === 0) { t = [S[t[1]] ^ rc, S[t[2]], S[t[3]], S[t[0]]]; rc = x2(rc); } else if (i % 32 === 16) t = t.map((x) => S[x]);
      for (let j = 0; j < 4; j++) w[i + j] = w[i + j - 32] ^ t[j];
    }
    return w;
  }
  function aes(w, we) {
    let s = we.map((x, i) => x ^ w[i]);
    for (let r = 1; r < 15; r++) {
      const t = new Uint8Array(16); for (let i = 0; i < 16; i++) t[i] = S[s[(i * 5) % 16]];
      if (r < 14) for (let c = 0; c < 16; c += 4) { const a = t[c], b = t[c + 1], d = t[c + 2], e = t[c + 3], z = a ^ b ^ d ^ e; t[c] = a ^ z ^ x2(a ^ b); t[c + 1] = b ^ z ^ x2(b ^ d); t[c + 2] = d ^ z ^ x2(d ^ e); t[c + 3] = e ^ z ^ x2(e ^ a); }
      s = t.map((x, i) => x ^ w[r * 16 + i]);
    }
    return s;
  }
  function bajty(k, iv, dane) {
    const w = rozwin(k), licznik = new Uint8Array(16), n = dane.length - 16, wy = new Uint8Array(n); licznik.set(iv);
    for (let i = 0, nr = 2; i < n; i += 16, nr++) { new DataView(licznik.buffer).setUint32(12, nr); const g = aes(w, licznik); for (let j = 0; j < 16 && i + j < n; j++) wy[i + j] = dane[i + j] ^ g[j]; }
    return wy;
  }
  // Zwraca obiekt z dane.json; przy złym haśle powstaje bełkot, na którym zatrzyma się JSON.parse.
  function odszyfruj(k, iv, dane) {
    const wy = bajty(k, iv, dane), n = wy.length;
    let t = ''; for (let i = 0; i < n; i++) t += String.fromCharCode(wy[i]);
    return JSON.parse(decodeURIComponent(escape(t)));
  }
  return { klucz, odszyfruj, bajty };
})();
