// Uygulama durumu ve veri işlemleri. Veriler yalnızca cihazda saklanır.
// Borç kaydı biçimi eski sürümle aynıdır:
// { id, odendi, tarih:"YYYY-MM-DD", kalem, tutar, donem_ay, donem_yil, notlar }
// Altın/döviz kaydı (ayrı anahtarda):
// { id, tur:"varlik"|"borc", kod:"USD"|"GA"|..., miktar, not, tarih:"YYYY-MM-DD" }
import { storage } from './native.js';
import { addMonthsISO, shiftPeriod, todayISO } from './util.js';
import { ASSET_CODES } from './assets.js';

const KEYS = {
  records: 'paytrack_debts', holdings: 'paytrack_holdings',
  nakit: 'paytrack_nakit', theme: 'paytrack_theme', notif: 'paytrack_notif',
};

// Bildirim ayarları: saat, ve vadeden kaç gün önce hatırlatılacağı (0 = vade günü)
export const NOTIF_DEFAULTS = { enabled: true, hour: 10, minute: 0, offsets: [1, 0] };
export const NOTIF_OFFSETS = [0, 1, 3];

export const S = {
  records: [],
  loadError: null,      // Kayıtlar okunamadıysa, üzerine yazmamak için kaydetme engellenir
  holdings: [],         // Altın/döviz varlık ve borçları
  holdingsTab: 'varlik',
  rates: null,          // Altınkaynak kurları (rates.js)
  ratesState: 'idle',   // idle | loading | error
  period: null,         // { ay, yil } veya null (tüm dönemler)
  filter: 'all',        // all | pending | paid
  sort: { col: 'tarih', dir: 'asc' },
  query: '',
  selecting: false,
  selection: new Set(),
  tab: 'home',
  nakit: '',
  theme: 'system',      // system | light | dark
  notif: { ...NOTIF_DEFAULTS },
  notifPerm: 'prompt',  // granted | denied | prompt (yalnızca Android'de anlamlı)
  alertDismissed: false,
  analyticsTab: 'trend',
};

// ── Kalıcılık ─────────────────────────────────────────
export function normalizeRecord(r, fallbackId) {
  if (!r || typeof r !== 'object') throw new Error('Geçersiz kayıt');
  const tutar = Number(r.tutar);
  const tarih = String(r.tarih || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) throw new Error(`Geçersiz tarih: ${tarih || '(boş)'}`);
  if (!Number.isFinite(tutar)) throw new Error(`Geçersiz tutar: ${r.tutar}`);
  const [y, m] = tarih.split('-').map(Number);
  return {
    id: Number.isFinite(+r.id) ? +r.id : fallbackId,
    odendi: !!r.odendi,
    tarih,
    kalem: String(r.kalem ?? '').trim() || 'İsimsiz',
    tutar,
    donem_ay: parseInt(r.donem_ay) || m,
    donem_yil: parseInt(r.donem_yil) || y,
    notlar: String(r.notlar ?? ''),
  };
}

export function parseRecords(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!Array.isArray(data)) throw new Error('Dosya bir kayıt listesi içermiyor');
  const out = data.map((r, i) => normalizeRecord(r, i + 1));
  // Tekrarlanan id'leri düzelt
  const seen = new Set();
  let max = out.reduce((mx, r) => Math.max(mx, r.id || 0), 0);
  out.forEach(r => { if (seen.has(r.id)) r.id = ++max; seen.add(r.id); });
  return out;
}

export function normalizeHolding(h, fallbackId) {
  if (!h || typeof h !== 'object') throw new Error('Geçersiz varlık kaydı');
  const miktar = Number(h.miktar);
  if (!ASSET_CODES.includes(h.kod)) throw new Error(`Bilinmeyen varlık türü: ${h.kod}`);
  if (!Number.isFinite(miktar) || miktar <= 0) throw new Error(`Geçersiz miktar: ${h.miktar}`);
  return {
    id: Number.isFinite(+h.id) ? +h.id : fallbackId,
    tur: h.tur === 'borc' ? 'borc' : 'varlik',
    kod: h.kod,
    miktar,
    not: String(h.not ?? ''),
    tarih: /^\d{4}-\d{2}-\d{2}$/.test(h.tarih) ? h.tarih : todayISO(),
  };
}

export function parseHoldings(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!Array.isArray(data)) throw new Error('Altın/döviz listesi okunamadı');
  const out = data.map((h, i) => normalizeHolding(h, i + 1));
  const seen = new Set();
  let max = out.reduce((mx, h) => Math.max(mx, h.id || 0), 0);
  out.forEach(h => { if (seen.has(h.id)) h.id = ++max; seen.add(h.id); });
  return out;
}

// Yedek dosyası: eski sürüm düz borç listesi, yeni sürüm { borclar, varliklar } nesnesi.
// Dönüş: { records, holdings }  (holdings === null → dosyada altın/döviz bölümü yok)
export function parseBackup(json) {
  const data = JSON.parse(json);
  if (Array.isArray(data)) return { records: parseRecords(data), holdings: null };
  if (data && typeof data === 'object' && Array.isArray(data.borclar)) {
    return {
      records: parseRecords(data.borclar),
      holdings: Array.isArray(data.varliklar) ? parseHoldings(data.varliklar) : null,
    };
  }
  throw new Error('Dosya bir PayTrack yedeği değil');
}

export function backupObject() {
  return { uygulama: 'PayTrack', surum: 2, borclar: S.records, varliklar: S.holdings };
}

export async function load() {
  const [raw, nakit, theme, notif, holdings] = await Promise.all([
    storage.get(KEYS.records), storage.get(KEYS.nakit), storage.get(KEYS.theme), storage.get(KEYS.notif),
    storage.get(KEYS.holdings),
  ]);
  if (holdings) {
    try {
      S.holdings = parseHoldings(holdings);
    } catch (e) {
      console.error('Altın/döviz kayıtları okunamadı', e);
      S.loadError = e;
      S.holdings = [];
    }
  }
  try {
    const n = notif ? JSON.parse(notif) : {};
    S.notif = {
      enabled: typeof n.enabled === 'boolean' ? n.enabled : NOTIF_DEFAULTS.enabled,
      hour: Number.isInteger(n.hour) && n.hour >= 0 && n.hour < 24 ? n.hour : NOTIF_DEFAULTS.hour,
      minute: Number.isInteger(n.minute) && n.minute >= 0 && n.minute < 60 ? n.minute : NOTIF_DEFAULTS.minute,
      offsets: Array.isArray(n.offsets) && n.offsets.length
        ? n.offsets.filter(o => NOTIF_OFFSETS.includes(o)) : [...NOTIF_DEFAULTS.offsets],
    };
    if (!S.notif.offsets.length) S.notif.offsets = [...NOTIF_DEFAULTS.offsets];
  } catch {
    S.notif = { ...NOTIF_DEFAULTS };
  }
  S.nakit = nakit || '';
  S.theme = ['light', 'dark', 'system'].includes(theme) ? theme : 'system';
  if (raw == null || raw === '') { S.records = []; return; }
  try {
    S.records = parseRecords(raw);
  } catch (e) {
    console.error('Kayıtlar okunamadı', e);
    S.loadError = S.loadError || e;
    S.records = [];
  }
}

// Kayıtlar her kaydedildiğinde çalışacak dinleyiciler (ör. bildirimleri yeniden planlama)
const savedListeners = [];
export const onSaved = fn => savedListeners.push(fn);

export async function save() {
  if (S.loadError) throw new Error('Kayıtlı veriler okunamadığı için değişiklik kaydedilmedi');
  await storage.set(KEYS.records, JSON.stringify(S.records));
  await storage.set(KEYS.holdings, JSON.stringify(S.holdings));
  savedListeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
}

export const saveNakit = () => storage.set(KEYS.nakit, S.nakit);
export const saveTheme = () => storage.set(KEYS.theme, S.theme);
export const saveNotif = () => storage.set(KEYS.notif, JSON.stringify(S.notif));

// İçe aktarma kullanıcının bilinçli tercihi olduğu için okuma hatasını temizler.
// holdings verilmezse (eski biçimli yedek) mevcut altın/döviz kayıtları korunur.
export async function replaceAll(records, holdings = null) {
  S.records = records;
  if (holdings) S.holdings = holdings;
  S.loadError = null;
  S.selection.clear();
  await save();
}

// ── Geri al ───────────────────────────────────────────
export const snapshot = () => JSON.stringify({ records: S.records, holdings: S.holdings });
export function applySnapshot(snap) {
  const d = JSON.parse(snap);
  S.records = d.records;
  S.holdings = d.holdings;
}
export async function restore(snap) {
  applySnapshot(snap);
  await save();
}

// ── Sorgular ──────────────────────────────────────────
export const findRecord = id => S.records.find(r => r.id === id);
export const findHolding = id => S.holdings.find(h => h.id === id);
export const nextHoldingId = () => S.holdings.reduce((m, h) => Math.max(m, h.id), 0) + 1;

export function addHolding(data) {
  const h = { id: nextHoldingId(), tarih: todayISO(), ...data };
  S.holdings.push(h);
  return h;
}
export function updateHolding(id, data) {
  const i = S.holdings.findIndex(h => h.id === id);
  if (i > -1) S.holdings[i] = { ...S.holdings[i], ...data };
}
export function deleteHolding(id) {
  S.holdings = S.holdings.filter(h => h.id !== id);
}
export const nextId = () => S.records.reduce((m, r) => Math.max(m, r.id), 0) + 1;

export function inPeriod(r, p = S.period) {
  return !p || (r.donem_ay === p.ay && r.donem_yil === p.yil);
}
export const periodRecords = () => S.records.filter(r => inPeriod(r));

export function totals(rows) {
  const toplam = rows.reduce((s, r) => s + r.tutar, 0);
  const odenen = rows.filter(r => r.odendi).reduce((s, r) => s + r.tutar, 0);
  return {
    toplam, odenen, bekleyen: toplam - odenen,
    adet: rows.length, bekleyenAdet: rows.filter(r => !r.odendi).length,
    oran: toplam > 0 ? odenen / toplam * 100 : 0,
  };
}

export function visibleRows() {
  let rows = periodRecords();
  if (S.filter === 'paid') rows = rows.filter(r => r.odendi);
  if (S.filter === 'pending') rows = rows.filter(r => !r.odendi);
  const q = S.query.trim().toLocaleLowerCase('tr');
  if (q) rows = rows.filter(r =>
    r.kalem.toLocaleLowerCase('tr').includes(q) || r.notlar.toLocaleLowerCase('tr').includes(q));
  const { col, dir } = S.sort;
  const m = dir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    let c;
    if (col === 'tutar') c = a.tutar - b.tutar;
    else if (col === 'kalem') c = a.kalem.localeCompare(b.kalem, 'tr');
    else c = a.tarih.localeCompare(b.tarih);
    return c * m || a.id - b.id;
  });
  return rows;
}

export function periods() {
  const map = new Map();
  S.records.forEach(r => {
    const k = r.donem_yil * 100 + r.donem_ay;
    if (!map.has(k)) map.set(k, { ay: r.donem_ay, yil: r.donem_yil, rows: [] });
    map.get(k).rows.push(r);
  });
  return [...map.entries()].sort((a, b) => b[0] - a[0]).map(([, p]) => ({ ...p, ...totals(p.rows) }));
}

// Vadesi geçmiş ve bugün vadesi gelen ödenmemiş borçlar (tüm dönemler)
export function urgentDebts() {
  const t = todayISO();
  const unpaid = S.records.filter(r => !r.odendi);
  return {
    overdue: unpaid.filter(r => r.tarih < t).sort((a, b) => a.tarih.localeCompare(b.tarih)),
    today: unpaid.filter(r => r.tarih === t),
  };
}

export function kalemSuggestions() {
  const seen = new Map();
  S.records.forEach(r => {
    const k = r.kalem.replace(/\s*\(\d+\/\d+\)\s*$/, '').trim();
    if (k && !seen.has(k.toLocaleLowerCase('tr'))) seen.set(k.toLocaleLowerCase('tr'), k);
  });
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'tr'));
}

// ── Değişiklikler ─────────────────────────────────────
// Taksit > 1 ise toplam tutar aylara bölünür; kuruş farkı son taksite yansıtılır.
export function addRecord(data, taksit = 1) {
  let id = nextId();
  if (taksit <= 1) {
    S.records.push({ id, ...data });
    return 1;
  }
  const aylik = Math.round((data.tutar / taksit) * 100) / 100;
  for (let i = 0; i < taksit; i++) {
    const p = shiftPeriod(data.donem_ay, data.donem_yil, i);
    const tutar = i === taksit - 1 ? Math.round((data.tutar - aylik * (taksit - 1)) * 100) / 100 : aylik;
    S.records.push({
      ...data,
      id: id++,
      kalem: `${data.kalem} (${i + 1}/${taksit})`,
      tutar,
      tarih: addMonthsISO(data.tarih, i),
      donem_ay: p.ay,
      donem_yil: p.yil,
    });
  }
  return taksit;
}

export function updateRecord(id, data) {
  const i = S.records.findIndex(r => r.id === id);
  if (i > -1) S.records[i] = { ...S.records[i], ...data };
}

export function deleteRecords(ids) {
  const set = new Set(ids);
  S.records = S.records.filter(r => !set.has(r.id));
  ids.forEach(id => S.selection.delete(id));
}

export function togglePaid(id) {
  const r = findRecord(id);
  if (r) r.odendi = !r.odendi;
  return r;
}

export function copyToNextMonth(id) {
  const r = findRecord(id);
  if (!r) return null;
  const p = shiftPeriod(r.donem_ay, r.donem_yil, 1);
  const kopya = {
    id: nextId(), odendi: false, tarih: addMonthsISO(r.tarih, 1),
    kalem: r.kalem, tutar: r.tutar, donem_ay: p.ay, donem_yil: p.yil, notlar: r.notlar || '',
  };
  S.records.push(kopya);
  return kopya;
}
