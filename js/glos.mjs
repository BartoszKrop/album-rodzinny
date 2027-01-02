/* Nagrania głosu przy zdjęciach. Plik glosy/<id>.json jest zaszyfrowany własnym losowym kluczem, który stoi
   w danych albumu (a.glosy), dzięki temu nagranie działa też w linku do jednego albumu.
   Plik pobieramy dopiero po dotknięciu „Posłuchaj” i trzymamy w pamięci do zamknięcia karty. */
import { Blad, token, b64, zB64, b64u, zB64u, losoweId, zamknij, otworz, czytajPlik, wyslijPlik, usunPlik, powtarzaj } from './zapis.mjs?v=58';

const S = window.Silnik, LIMIT = 60;
const sciezka = (id) => `glosy/${id}.json`;
const pamiec = new Map(), niewyslane = new Map(); // id → adres dźwięku; zdjęcie → nagranie, którego nie udało się wysłać
export const czas = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function odszyfrowane(klucz, p) {
  try { return await otworz(klucz, p); } catch (b) {
    // starszy tablet bez crypto.subtle
    if (!window.Zapas) await new Promise((ok, zle) => { const s = document.createElement('script'); s.src = 'js/krypto.js?v=58'; s.onload = ok; s.onerror = zle; document.body.append(s); });
    return window.Zapas.odszyfruj(klucz, zB64(p.iv), zB64(p.dane));
  }
}
// rozszyfrowany plik dźwięku (też dla kopii zapasowej)
export async function bajtyNagrania(g) {
  if (!/^[\w-]+$/.test(g.id)) throw new Blad('Nie ma takiego nagrania.');
  let p = null;
  const o = await fetch(sciezka(g.id), { cache: 'no-cache' }).catch(() => null);
  if (o && o.ok) p = await o.json();
  // zaraz po nagraniu strona jeszcze nie ma pliku, ale urządzenie z kluczem weźmie go z repozytorium
  else if (token() && window.ALBUM.mozeZmieniac()) p = ((await czytajPlik(sciezka(g.id)).catch(() => null)) || {}).p;
  if (!p) throw new Blad(o ? 'Nagranie pojawi się za chwilę.' : 'Nie udało się pobrać nagrania. Sprawdź internet.');
  const { a } = await odszyfrowane(zB64u(g.k), p);
  return zB64(a);
}
async function pobierz(g) {
  if (pamiec.has(g.id)) return pamiec.get(g.id);
  const adres = URL.createObjectURL(new Blob([await bajtyNagrania(g)], { type: String(g.typ || '') }));
  pamiec.set(g.id, adres);
  return adres;
}

// ---------- słuchanie ----------
let granie = 0; // numer ostatniego żądania: po zmianie zdjęcia spóźnione pobranie nie może zacząć grać
export function stop(audio) { granie++; audio.pause(); audio.onended = audio.ontimeupdate = audio.onpause = audio.onplay = null; audio.dataset.id = ''; }
export async function graj(pudlo, audio, g) {
  const b = pudlo.querySelector('.lu-sluchaj'), napis = b.querySelector('span'), pasek = pudlo.querySelector('.lu-postep i'), stan = pudlo.querySelector('.lu-glos-stan');
  if (audio.dataset.id === g.id) { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); return; }
  if (g.typ && !audio.canPlayType(g.typ)) { stan.textContent = 'To urządzenie nie potrafi odtworzyć tego nagrania.'; return; }
  const nr = ++granie;
  stan.textContent = ''; napis.textContent = 'Pobieram…';
  const opisz = () => { b.classList.toggle('gra', !audio.paused); napis.textContent = `${audio.paused ? 'Posłuchaj' : 'Pauza'} ${czas(g.s)}`; };
  let adres;
  try { adres = await pobierz(g); } catch (e) {
    if (nr !== granie) return;
    napis.textContent = `Posłuchaj ${czas(g.s)}`; stan.textContent = e instanceof Blad ? e.message : 'Nie udało się otworzyć nagrania.'; return;
  }
  if (nr !== granie) return;
  audio.onplay = audio.onpause = opisz;
  audio.ontimeupdate = () => { pasek.style.transform = `scaleX(${Math.min(1, audio.currentTime / (g.s || 1))})`; };
  audio.onended = () => { pasek.style.transform = 'scaleX(0)'; audio.currentTime = 0; opisz(); };
  audio.onerror = () => { if (audio.dataset.id === g.id) stan.textContent = 'To urządzenie nie potrafi odtworzyć tego nagrania.'; };
  audio.dataset.id = g.id; audio.src = adres;
  audio.play().then(opisz, () => { opisz(); stan.textContent = 'Dotknij jeszcze raz, żeby zagrać.'; });
}

// ---------- zapis i usuwanie ----------
function wpisz(a, f, g) {
  const z = { ...a.glosy };
  if (g) z[f.klucz] = g; else delete z[f.klucz];
  a.glosy = z;
}
// operacja idzie kolejką jak inne zmiany; stary plik kasujemy dopiero, gdy nowe dane naprawdę są w repozytorium
async function zmien(f, g, stare) {
  await window.ALBUM.zmien({ co: 'glos', album: f.album.adres, zdjecie: f.klucz, g }, window.__album.powiedz);
  let czeka = true; try { czeka = !!localStorage.getItem('album-kolejka'); } catch { /* tryb prywatny */ }
  if (stare && !czeka) await usunPlik(sciezka(stare.id)).catch(() => {});
}

export function usun(f, poZmianie) {
  const stare = (f.album.glosy || {})[f.klucz];
  if (!stare || S.$('.pytanie')) return;
  const el = S.wezel(`<div class="okno pytanie" role="alertdialog" aria-modal="true" aria-label="Usunąć nagranie?"><div class="tlo"></div><div class="karta-szukaj">
    <h2>Usunąć nagranie?</h2><p>Zniknie u wszystkich. Zdjęcie zostanie.</p>
    <div class="przyciski"><button type="button" class="guzik nie">Zostaw</button><button type="button" class="guzik tak">Usuń</button></div></div></div>`);
  el.querySelector('.tlo').addEventListener('click', () => S.zamknijOkno());
  el.querySelector('.nie').addEventListener('click', () => S.zamknijOkno());
  el.querySelector('.tak').addEventListener('click', () => {
    S.zamknijOkno();
    wpisz(f.album, f, null); poZmianie();
    zmien(f, null, stare);
  });
  S.otworzOkno(el, () => {});
  el.querySelector('.nie').focus({ preventScroll: true });
}

// ---------- nagrywanie ----------
// mp4/AAC najpierw: zagra wszędzie, a webm/opus starsze Safari nie zna
const TYPY = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];

export function nagraj(f, poZmianie) {
  if (S.$('.nagrywanie')) return;
  const el = S.wezel(`<div class="okno nagrywanie" role="dialog" aria-modal="true" aria-label="Nagraj głos"><div class="tlo"></div><div class="karta-szukaj">
    <h2>Nagraj głos</h2><p class="na-stan" role="status"></p>
    <p class="na-czas" hidden></p><div class="na-glosnosc" hidden aria-hidden="true"><i></i></div>
    <audio class="na-audio" controls hidden></audio>
    <div class="na-guziki"></div></div></div>`);
  const $ = (s) => el.querySelector(s), stan = $('.na-stan'), licznik = $('.na-czas'), miernik = $('.na-glosnosc'), slupek = $('.na-glosnosc i'), odsluch = $('.na-audio'), guziki = $('.na-guziki');
  const guzik = (napis, klik, klasa = 'guzik') => Object.assign(document.createElement('button'), { type: 'button', className: klasa, textContent: napis, onclick: klik });
  const pokaz = (...b) => { guziki.textContent = ''; guziki.append(...b); if (b[0]) b[0].focus({ preventScroll: true }); };
  const anuluj = () => guzik('Anuluj', () => { niewyslane.delete(f.id); S.zamknijOkno(); }, 'guzik drugi');
  let strumien = null, rejestrator = null, kontekst = null, klatka = 0, zegar = 0, zamkniete = false, podglad = '', nagranie = null;

  // mikrofon puszczamy zawsze: po zatrzymaniu, po błędzie i przy zamknięciu okna
  function pusc() {
    clearInterval(zegar); cancelAnimationFrame(klatka);
    if (rejestrator && rejestrator.state !== 'inactive') try { rejestrator.stop(); } catch { /* już stoi */ }
    if (strumien) strumien.getTracks().forEach((t) => t.stop());
    if (kontekst) kontekst.close().catch(() => {});
    strumien = kontekst = null;
  }
  function blad(tekst) {
    pusc(); licznik.hidden = miernik.hidden = true; stan.textContent = tekst;
    pokaz(guzik('Spróbuj jeszcze raz', start), anuluj());
  }
  function glosnosc() {
    const K = window.AudioContext || window.webkitAudioContext;
    if (!K) return;
    try {
      kontekst = new K(); if (kontekst.resume) kontekst.resume().catch(() => {});
      const a = kontekst.createAnalyser(); a.fftSize = 512; kontekst.createMediaStreamSource(strumien).connect(a);
      const probki = new Uint8Array(a.fftSize);
      const krok = () => {
        a.getByteTimeDomainData(probki);
        let s = 0; for (const x of probki) s += (x - 128) * (x - 128);
        slupek.style.transform = `scaleX(${Math.min(1, Math.sqrt(s / probki.length) / 40)})`;
        klatka = requestAnimationFrame(krok);
      };
      krok();
    } catch { miernik.hidden = true; }
  }
  async function start() {
    pusc(); nagranie = null; odsluch.pause(); odsluch.hidden = true;
    if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { stan.textContent = 'Ta przeglądarka nie potrafi nagrywać. Spróbuj na telefonie albo w nowszej przeglądarce.'; pokaz(anuluj()); return; }
    stan.textContent = 'Jeśli przeglądarka zapyta o mikrofon, wybierz „Zezwól”.'; pokaz(anuluj());
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); }
    catch (b) {
      if (zamkniete) return;
      return blad(b.name === 'NotAllowedError' || b.name === 'SecurityError' ? 'Nie ma zgody na mikrofon. Włącz ją w ustawieniach przeglądarki dla tej strony.' : b.name === 'NotFoundError' ? 'Nie widzę mikrofonu. Podłącz go i spróbuj jeszcze raz.' : 'Mikrofon nie działa. Może używa go inny program.');
    }
    if (zamkniete) { s.getTracks().forEach((t) => t.stop()); return; }
    strumien = s;
    const typ = TYPY.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    const kawalki = [];
    try { rejestrator = new MediaRecorder(s, { ...(typ && { mimeType: typ }), audioBitsPerSecond: 32000 }); } catch { return blad('Ta przeglądarka nie potrafi nagrywać.'); }
    const r = rejestrator, od = Date.now();
    let sekund = 0;
    r.ondataavailable = (e) => { if (e.data.size) kawalki.push(e.data); };
    r.onstop = () => {
      if (zamkniete || r !== rejestrator || !strumien) return;
      sekund = Math.min(LIMIT, Math.max(1, Math.round((Date.now() - od) / 1000)));
      pusc();
      const blob = new Blob(kawalki, { type: r.mimeType || typ || 'audio/webm' });
      if (!blob.size) return blad('Nic się nie nagrało. Spróbuj jeszcze raz.');
      gotowe({ blob, s: sekund, typ: blob.type });
    };
    try { r.start(); } catch { return blad('Nie udało się zacząć nagrywania.'); }
    stan.textContent = 'Nagrywam. Mów śmiało, najdłużej minutę.';
    licznik.hidden = miernik.hidden = false; licznik.textContent = `0:00 / ${czas(LIMIT)}`;
    const zatrzymaj = () => { clearInterval(zegar); if (r.state !== 'inactive') r.stop(); };
    zegar = setInterval(() => { const t = (Date.now() - od) / 1000; licznik.textContent = `${czas(Math.min(LIMIT, t))} / ${czas(LIMIT)}`; if (t >= LIMIT) zatrzymaj(); }, 250);
    pokaz(guzik('Zatrzymaj', zatrzymaj, 'guzik czerwony'), anuluj());
    glosnosc();
  }
  function gotowe(n) {
    nagranie = n; licznik.hidden = miernik.hidden = true;
    if (podglad) URL.revokeObjectURL(podglad);
    podglad = URL.createObjectURL(n.blob); odsluch.src = podglad; odsluch.hidden = false;
    stan.textContent = `Nagrane: ${czas(n.s)}. Odsłuchaj i zapisz.`;
    pokaz(guzik('Zapisz', zapisz), guzik('Nagraj jeszcze raz', () => { niewyslane.delete(f.id); start(); }, 'guzik drugi'), anuluj());
  }
  async function zapisz() {
    const n = nagranie; if (!n) return;
    odsluch.pause(); stan.textContent = 'Wysyłam…';
    guziki.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      const klucz = crypto.getRandomValues(new Uint8Array(32)), id = losoweId();
      const p = { v: 1, ...await zamknij(klucz, { a: b64(await new Response(n.blob).arrayBuffer()) }) };
      await powtarzaj(() => wyslijPlik(sciezka(id), p));
      const g = { id, k: b64u(klucz), s: n.s, typ: n.typ }, stare = (f.album.glosy || {})[f.klucz];
      pamiec.set(id, URL.createObjectURL(n.blob)); // tu gra od razu, zanim strona opublikuje plik
      niewyslane.delete(f.id);
      wpisz(f.album, f, g); poZmianie();
      if (!zamkniete) S.zamknijOkno();
      window.__album.powiedz('Nagranie zapisane. Inni usłyszą je za kilka minut.');
      await zmien(f, g, stare);
    } catch (b) {
      niewyslane.set(f.id, n); // zostaje, dopóki karta jest otwarta
      if (zamkniete) { window.__album.powiedz('Nagranie nie zostało wysłane. Otwórz „Nagraj głos”, żeby spróbować jeszcze raz.'); return; }
      stan.textContent = `${b instanceof Blad ? b.message : 'Nie udało się wysłać.'} Nagranie czeka tutaj.`;
      guziki.querySelectorAll('button').forEach((x) => { x.disabled = false; });
      guziki.firstChild.textContent = 'Spróbuj jeszcze raz';
      guziki.firstChild.focus(); // wyłączone przyciski gubią fokus, a bez niego Escape nie zamknie okna
    }
  }
  const wroc = document.activeElement;
  $('.tlo').addEventListener('click', () => { if (!nagranie && !(rejestrator && rejestrator.state === 'recording')) S.zamknijOkno(); }); // przypadkowe dotknięcie tła nie kasuje nagrania
  const wyjscie = () => pusc();
  addEventListener('pagehide', wyjscie);
  S.otworzOkno(el, () => { zamkniete = true; pusc(); removeEventListener('pagehide', wyjscie); odsluch.pause(); if (podglad) URL.revokeObjectURL(podglad); if (wroc && wroc.isConnected) wroc.focus({ preventScroll: true }); });
  const czekajace = niewyslane.get(f.id);
  if (czekajace) gotowe(czekajace); else start();
}
