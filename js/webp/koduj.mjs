/* Zapis WebP dla przeglądarek, które same go nie umieją (Safari na iPhonie i Macu). Pracuje w tle, żeby strona nie stawała.
   webp_enc_simd.* to libwebp 1.6.0 z paczki @jsquash/webp 2.1.0 (licencja Apache 2.0, plik LICENSE), bez zmian. */
import fabryka from './webp_enc_simd.js';
const modul = fabryka({ noInitialRun: true });
// zwykłe ustawienia libwebp; zmieniamy tylko jakość
const OPCJE = { quality: 75, target_size: 0, target_PSNR: 0, method: 4, sns_strength: 50, filter_strength: 60, filter_sharpness: 0, filter_type: 1, partitions: 0, segments: 4, pass: 1, show_compressed: 0, preprocessing: 0, autofilter: 0, partition_limit: 0, alpha_compression: 1, alpha_filtering: 1, alpha_quality: 100, lossless: 0, exact: 0, image_hint: 0, emulate_jpeg_size: 0, thread_level: 0, low_memory: 0, near_lossless: 100, use_delta_palette: 0, use_sharp_yuv: 0, qmin: 0, qmax: 100 };
onmessage = async ({ data: { nr, piksele, w, h, jakosc } }) => {
  try {
    const wynik = (await modul).encode(new Uint8Array(piksele), w, h, { ...OPCJE, quality: jakosc }); if (!wynik) throw new Error('pusty wynik');
    const b = new Uint8Array(wynik); postMessage({ nr, b }, [b.buffer]);
  } catch (e) { postMessage({ nr, blad: String(e) }); }
};
