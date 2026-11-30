// Altınkaynak'tan güncel altın/döviz fiyatları.
// Kaynak: https://static.altinkaynak.com/public/Gold ve /public/Currency
// (altinkaynak.com'un kendi sitesinde "Altın Servisi / Döviz Servisi" olarak yayınladığı açık JSON).
// Servis CORS başlığı göndermediği için istek WebView yerine Android tarafından (CapacitorHttp) atılır.
// Yalnızca bu iki adrese istek gider; kullanıcının hiçbir verisi gönderilmez.
import { CapacitorHttp } from '@capacitor/core';
import { storage, isNative } from './native.js';
import { ASSETS } from './assets.js';
import { S } from './store.js';

const BASE = 'https://static.altinkaynak.com/public/';
const CACHE_KEY = 'paytrack_rates';
const STALE_MS = 2 * 60 * 1000;

// Türkçe sayı biçimi: "6.007" → 6007, "50,610" → 50.61, "3.644,63" → 3644.63
export function parseTrNumber(str) {
  const s = String(str ?? '').trim();
  if (!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(s)) return NaN;
  return Number(s.replace(/\./g, '').replace(',', '.'));
}

// "30.11.2026 16:04:44" → Date
function parseFeedTime(str) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(str || '').trim());
  if (!m) return null;
  return new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0)).getTime();
}

async function getJson(path) {
  const opts = { url: BASE + path, connectTimeout: 10000, readTimeout: 10000, headers: { Accept: 'application/json' } };
  let data;
  if (isNative) {
    const res = await CapacitorHttp.get(opts);
    if (res.status < 200 || res.status >= 300) throw new Error(`Sunucu yanıtı: ${res.status}`);
    data = res.data;
  } else {
    const res = await fetch(opts.url);   // tarayıcıda CORS nedeniyle başarısız olabilir
    if (!res.ok) throw new Error(`Sunucu yanıtı: ${res.status}`);
    data = await res.json();
  }
  if (typeof data === 'string') data = JSON.parse(data);
  if (!Array.isArray(data)) throw new Error('Beklenmeyen kur verisi');
  return data;
}

// Geçerli satırları önceki kurların üzerine yazar; sıfır/bozuk satırlar eski değeri korur.
export function mergeRates(prev, gold, currency) {
  const items = { ...(prev?.items || {}) };
  let latest = 0;
  let updated = 0;
  const byCode = new Map();
  [...gold, ...currency].forEach(r => byCode.set(r.Kod, r));
  ASSETS.forEach(a => {
    const row = byCode.get(a.kod);
    if (!row) return;
    const alis = parseTrNumber(row.Alis);
    const satis = parseTrNumber(row.Satis);
    if (!(alis > 0) || !(satis > 0)) return;
    const t = parseFeedTime(row.GuncellenmeZamani);
    items[a.kod] = { alis, satis, t };
    if (t && t > latest) latest = t;
    updated++;
  });
  if (!updated) throw new Error('Kur verisi okunamadı');
  return { items, sourceTime: latest || Date.now(), fetchedAt: Date.now() };
}

export async function loadCachedRates() {
  try {
    const raw = await storage.get(CACHE_KEY);
    if (raw) S.rates = JSON.parse(raw);
  } catch {
    S.rates = null;
  }
}

let inflight = null;

// force: süresine bakmadan yenile. Dönüş: true (güncellendi) / false (gerek yoktu). Hata fırlatabilir.
export function refreshRates({ force = false } = {}) {
  if (!force && S.rates && Date.now() - S.rates.fetchedAt < STALE_MS) return Promise.resolve(false);
  if (inflight) return inflight;
  S.ratesState = 'loading';
  inflight = (async () => {
    try {
      const [gold, currency] = await Promise.all([getJson('Gold'), getJson('Currency')]);
      S.rates = mergeRates(S.rates, gold, currency);
      S.ratesState = 'idle';
      await storage.set(CACHE_KEY, JSON.stringify(S.rates));
      return true;
    } catch (e) {
      S.ratesState = 'error';
      throw e;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
