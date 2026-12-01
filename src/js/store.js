// Uygulama durumu ve veri işlemleri. Veriler yalnızca cihazda saklanır.
// Borç kaydı biçimi eski sürümle uyumludur:
//   { id, odendi, tarih:"YYYY-MM-DD", kalem, tutar, donem_ay, donem_yil, notlar }
// İsteğe bağlı ek alanlar (eski sürümler bunları yok sayar):
//   kategori: "kart"|"fatura"|...   grup: taksit grubu kimliği   tekrar: düzenli borç kuralı kimliği
//   odeme_tarihi: "YYYY-MM-DD" (tamamı ödendiğinde)   odemeler: [{tarih, tutar}] (kısmi ödemeler)
// Altın/döviz/TL kaydı (ayrı anahtarda):
//   { id, tur:"varlik"|"alacak"|"borc", kod:"USD"|"GA"|"TRY"|..., miktar, not, tarih, maliyet? }
// Düzenli borç kuralı: { id, kalem, tutar, gun, kategori, notlar, bas:"YYYY-MM", son:"YYYY-MM", bitis:"YYYY-MM"|null }
// Gelir: { id, ad, tutar, gun }
import { storage } from './native.js';
import { addMonthsISO, shiftPeriod, todayISO, baseKalem } from './util.js';
import { ASSET_CODES, HOLDING_TYPES } from './assets.js';
import { CATEGORY_KEYS } from './categories.js';

const KEYS = {
  records: 'paytrack_debts', holdings: 'paytrack_holdings', rules: 'paytrack_recurring', incomes: 'paytrack_income',
  nakit: 'paytrack_nakit', theme: 'paytrack_theme', notif: 'paytrack_notif', budget: 'paytrack_budget',
  tips: 'paytrack_tips',
};

// Bildirim ayarları: saat, vadeden kaç gün önce hatırlatılacağı (0 = vade günü) ve gecikince hatırlatma
export const NOTIF_DEFAULTS = { enabled: true, hour: 10, minute: 0, offsets: [1, 0], overdue: true };
export const NOTIF_OFFSETS = [0, 1, 3];
export const BUDGET_DEFAULTS = { gecikmis: true, varlik: false };

export const S = {
  records: [],
  loadError: null,      // Kayıtlar okunamadıysa, üzerine yazmamak için kaydetme engellenir
  holdings: [],         // Altın/döviz/TL varlık, alacak ve borçları
  rules: [],            // Düzenli (her ay tekrarlanan) borçlar
  incomes: [],          // Aylık gelirler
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
  budget: { ...BUDGET_DEFAULTS },
  theme: 'system',      // system | light | dark
  notif: { ...NOTIF_DEFAULTS },
  notifPerm: 'prompt',  // granted | denied | prompt (yalnızca Android'de anlamlı)
  alertDismissed: false,
  tipsSeen: false,
  analyticsTab: 'trend',
};

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const YM_RE = /^\d{4}-\d{2}$/;
const round2 = n => Math.round(n * 100) / 100;

// ── Kalıcılık ─────────────────────────────────────────
export function normalizeRecord(r, fallbackId) {
  if (!r || typeof r !== 'object') throw new Error('Geçersiz kayıt');
  const tutar = Number(r.tutar);
  const tarih = String(r.tarih || '');
  if (!ISO_RE.test(tarih)) throw new Error(`Geçersiz tarih: ${tarih || '(boş)'}`);
  if (!Number.isFinite(tutar)) throw new Error(`Geçersiz tutar: ${r.tutar}`);
  const [y, m] = tarih.split('-').map(Number);
  const out = {
    id: Number.isFinite(+r.id) ? +r.id : fallbackId,
    odendi: !!r.odendi,
    tarih,
    kalem: String(r.kalem ?? '').trim() || 'İsimsiz',
    tutar,
    donem_ay: parseInt(r.donem_ay) || m,
    donem_yil: parseInt(r.donem_yil) || y,
    notlar: String(r.notlar ?? ''),
  };
  if (CATEGORY_KEYS.includes(r.kategori)) out.kategori = r.kategori;
  if (Number.isFinite(+r.grup) && r.grup !== null && r.grup !== '') out.grup = +r.grup;
  if (Number.isFinite(+r.tekrar) && r.tekrar !== null && r.tekrar !== '') out.tekrar = +r.tekrar;
  if (ISO_RE.test(r.odeme_tarihi || '')) out.odeme_tarihi = r.odeme_tarihi;
  if (Array.isArray(r.odemeler)) {
    const list = r.odemeler
      .filter(p => p && ISO_RE.test(p.tarih || '') && Number(p.tutar) > 0)
      .map(p => ({ tarih: p.tarih, tutar: round2(Number(p.tutar)) }));
    if (list.length) out.odemeler = list;
  }
  return out;
}

function fixDuplicateIds(out) {
  const seen = new Set();
  let max = out.reduce((mx, r) => Math.max(mx, r.id || 0), 0);
  out.forEach(r => { if (seen.has(r.id)) r.id = ++max; seen.add(r.id); });
  return out;
}

// Taksit grubu olmayan eski taksitleri ("Kalem (2/6)") gruplar. Aynı ad ve taksit sayısında
// her sıra numarası yalnızca bir kez geçiyorsa grup kesindir; belirsiz durumlara dokunulmaz.
export function inferGroups(records) {
  const buckets = new Map();
  records.forEach(r => {
    if (r.grup != null) return;
    const m = /^(.*?)\s*\((\d+)\/(\d+)\)\s*$/.exec(r.kalem);
    if (!m || +m[3] < 2) return;
    const k = `${m[1].trim().toLocaleLowerCase('tr')}|${m[3]}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push({ r, i: +m[2] });
  });
  buckets.forEach(list => {
    const idx = list.map(x => x.i);
    if (new Set(idx).size !== idx.length || list.length < 2) return;
    const gid = Math.min(...list.map(x => x.r.id));
    list.forEach(x => { x.r.grup = gid; });
  });
  return records;
}

export function parseRecords(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!Array.isArray(data)) throw new Error('Dosya bir kayıt listesi içermiyor');
  return inferGroups(fixDuplicateIds(data.map((r, i) => normalizeRecord(r, i + 1))));
}

export function normalizeHolding(h, fallbackId) {
  if (!h || typeof h !== 'object') throw new Error('Geçersiz varlık kaydı');
  const miktar = Number(h.miktar);
  if (!ASSET_CODES.includes(h.kod)) throw new Error(`Bilinmeyen varlık türü: ${h.kod}`);
  if (!Number.isFinite(miktar) || miktar <= 0) throw new Error(`Geçersiz miktar: ${h.miktar}`);
  const out = {
    id: Number.isFinite(+h.id) ? +h.id : fallbackId,
    tur: HOLDING_TYPES.includes(h.tur) ? h.tur : 'varlik',
    kod: h.kod,
    miktar,
    not: String(h.not ?? ''),
    tarih: ISO_RE.test(h.tarih) ? h.tarih : todayISO(),
  };
  if (Number(h.maliyet) > 0) out.maliyet = round2(Number(h.maliyet));
  return out;
}

export function parseHoldings(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!Array.isArray(data)) throw new Error('Altın/döviz listesi okunamadı');
  return fixDuplicateIds(data.map((h, i) => normalizeHolding(h, i + 1)));
}

export function normalizeRule(x, fallbackId) {
  if (!x || typeof x !== 'object') throw new Error('Geçersiz düzenli borç');
  const tutar = Number(x.tutar);
  const gun = parseInt(x.gun);
  if (!(tutar > 0)) throw new Error(`Geçersiz düzenli borç tutarı: ${x.tutar}`);
  if (!(gun >= 1 && gun <= 31)) throw new Error(`Geçersiz gün: ${x.gun}`);
  if (!YM_RE.test(x.bas || '') || !YM_RE.test(x.son || '')) throw new Error('Geçersiz düzenli borç dönemi');
  return {
    id: Number.isFinite(+x.id) ? +x.id : fallbackId,
    kalem: String(x.kalem ?? '').trim() || 'İsimsiz',
    tutar: round2(tutar),
    gun,
    kategori: CATEGORY_KEYS.includes(x.kategori) ? x.kategori : undefined,
    notlar: String(x.notlar ?? ''),
    bas: x.bas,
    son: x.son,
    bitis: YM_RE.test(x.bitis || '') ? x.bitis : null,
  };
}

export function normalizeIncome(x, fallbackId) {
  if (!x || typeof x !== 'object') throw new Error('Geçersiz gelir');
  const tutar = Number(x.tutar);
  const gun = parseInt(x.gun);
  if (!(tutar > 0)) throw new Error(`Geçersiz gelir tutarı: ${x.tutar}`);
  if (!(gun >= 1 && gun <= 31)) throw new Error(`Geçersiz gün: ${x.gun}`);
  return {
    id: Number.isFinite(+x.id) ? +x.id : fallbackId,
    ad: String(x.ad ?? '').trim() || 'Gelir',
    tutar: round2(tutar),
    gun,
  };
}

const parseList = (json, fn) => {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!Array.isArray(data)) throw new Error('Liste okunamadı');
  return fixDuplicateIds(data.map((x, i) => fn(x, i + 1)));
};
export const parseRules = json => parseList(json, normalizeRule);
export const parseIncomes = json => parseList(json, normalizeIncome);

// Yedek dosyası: eski sürüm düz borç listesi, yeni sürüm { borclar, varliklar, tekrarlar, gelirler } nesnesi.
// Dönüş: { records, holdings, rules, incomes }  (null → dosyada o bölüm yok, mevcut kayıtlar korunur)
export function parseBackup(json) {
  const data = JSON.parse(json);
  if (Array.isArray(data)) return { records: parseRecords(data), holdings: null, rules: null, incomes: null };
  if (data && typeof data === 'object' && Array.isArray(data.borclar)) {
    return {
      records: parseRecords(data.borclar),
      holdings: Array.isArray(data.varliklar) ? parseHoldings(data.varliklar) : null,
      rules: Array.isArray(data.tekrarlar) ? parseRules(data.tekrarlar) : null,
      incomes: Array.isArray(data.gelirler) ? parseIncomes(data.gelirler) : null,
    };
  }
  throw new Error('Dosya bir PayTrack yedeği değil');
}

export function backupObject() {
  return {
    uygulama: 'PayTrack', surum: 2, borclar: S.records, varliklar: S.holdings,
    tekrarlar: S.rules, gelirler: S.incomes,
  };
}

function parseNotif(notif) {
  try {
    const n = notif ? JSON.parse(notif) : {};
    const out = {
      enabled: typeof n.enabled === 'boolean' ? n.enabled : NOTIF_DEFAULTS.enabled,
      hour: Number.isInteger(n.hour) && n.hour >= 0 && n.hour < 24 ? n.hour : NOTIF_DEFAULTS.hour,
      minute: Number.isInteger(n.minute) && n.minute >= 0 && n.minute < 60 ? n.minute : NOTIF_DEFAULTS.minute,
      offsets: Array.isArray(n.offsets) && n.offsets.length
        ? n.offsets.filter(o => NOTIF_OFFSETS.includes(o)) : [...NOTIF_DEFAULTS.offsets],
      overdue: typeof n.overdue === 'boolean' ? n.overdue : NOTIF_DEFAULTS.overdue,
    };
    if (!out.offsets.length) out.offsets = [...NOTIF_DEFAULTS.offsets];
    return out;
  } catch {
    return { ...NOTIF_DEFAULTS };
  }
}

export async function load() {
  const [raw, nakit, theme, notif, holdings, rules, incomes, budget, tips] = await Promise.all([
    storage.get(KEYS.records), storage.get(KEYS.nakit), storage.get(KEYS.theme), storage.get(KEYS.notif),
    storage.get(KEYS.holdings), storage.get(KEYS.rules), storage.get(KEYS.incomes), storage.get(KEYS.budget),
    storage.get(KEYS.tips),
  ]);
  const tryParse = (txt, fn, label) => {
    if (!txt) return [];
    try {
      return fn(txt);
    } catch (e) {
      console.error(`${label} okunamadı`, e);
      S.loadError = S.loadError || e;
      return [];
    }
  };
  S.holdings = tryParse(holdings, parseHoldings, 'Altın/döviz kayıtları');
  S.rules = tryParse(rules, parseRules, 'Düzenli borçlar');
  S.incomes = tryParse(incomes, parseIncomes, 'Gelirler');
  S.notif = parseNotif(notif);
  try {
    const b = budget ? JSON.parse(budget) : {};
    S.budget = {
      gecikmis: typeof b.gecikmis === 'boolean' ? b.gecikmis : BUDGET_DEFAULTS.gecikmis,
      varlik: typeof b.varlik === 'boolean' ? b.varlik : BUDGET_DEFAULTS.varlik,
    };
  } catch { S.budget = { ...BUDGET_DEFAULTS }; }
  S.tipsSeen = tips === '1';
  S.nakit = nakit || '';
  S.theme = ['light', 'dark', 'system'].includes(theme) ? theme : 'system';
  S.records = tryParse(raw, parseRecords, 'Kayıtlar');
}

// Kayıtlar her kaydedildiğinde çalışacak dinleyiciler (ör. bildirimleri yeniden planlama)
const savedListeners = [];
export const onSaved = fn => savedListeners.push(fn);

export async function save() {
  if (S.loadError) throw new Error('Kayıtlı veriler okunamadığı için değişiklik kaydedilmedi');
  await storage.set(KEYS.records, JSON.stringify(S.records));
  await storage.set(KEYS.holdings, JSON.stringify(S.holdings));
  await storage.set(KEYS.rules, JSON.stringify(S.rules));
  await storage.set(KEYS.incomes, JSON.stringify(S.incomes));
  savedListeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
}

export const saveNakit = () => storage.set(KEYS.nakit, S.nakit);
export const saveTheme = () => storage.set(KEYS.theme, S.theme);
export const saveNotif = () => storage.set(KEYS.notif, JSON.stringify(S.notif));
export const saveBudgetOpts = () => storage.set(KEYS.budget, JSON.stringify(S.budget));
export const saveTipsSeen = () => storage.set(KEYS.tips, S.tipsSeen ? '1' : '0');

// İçe aktarma kullanıcının bilinçli tercihi olduğu için okuma hatasını temizler.
// null verilen bölümler (eski biçimli yedek) mevcut kayıtlarıyla korunur.
export async function replaceAll(records, holdings = null, rules = null, incomes = null) {
  S.records = records;
  if (holdings) S.holdings = holdings;
  if (rules) S.rules = rules;
  if (incomes) S.incomes = incomes;
  S.loadError = null;
  S.selection.clear();
  await save();
}

// ── Geri al ───────────────────────────────────────────
export const snapshot = () => JSON.stringify({ records: S.records, holdings: S.holdings, rules: S.rules, incomes: S.incomes });
export function applySnapshot(snap) {
  const d = JSON.parse(snap);
  S.records = d.records;
  S.holdings = d.holdings;
  S.rules = d.rules || [];
  S.incomes = d.incomes || [];
}
export async function restore(snap) {
  applySnapshot(snap);
  await save();
}

// ── Tutar yardımcıları (kısmi ödeme) ──────────────────
export const partialSum = r => round2((r.odemeler || []).reduce((s, p) => s + p.tutar, 0));
export const paidOf = r => (r.odendi ? r.tutar : Math.min(r.tutar, partialSum(r)));
export const remainingOf = r => round2(r.tutar - paidOf(r));

// ── Sorgular ──────────────────────────────────────────
export const findRecord = id => S.records.find(r => r.id === id);
export const findHolding = id => S.holdings.find(h => h.id === id);
export const findRule = id => S.rules.find(x => x.id === id);
const nextIdOf = list => list.reduce((m, x) => Math.max(m, x.id), 0) + 1;
export const nextHoldingId = () => nextIdOf(S.holdings);
export const nextId = () => nextIdOf(S.records);

export function addHolding(data) {
  const h = { id: nextHoldingId(), tarih: todayISO(), ...data };
  if (!(h.maliyet > 0)) delete h.maliyet;
  S.holdings.push(h);
  return h;
}
export function updateHolding(id, data) {
  const i = S.holdings.findIndex(h => h.id === id);
  if (i > -1) {
    S.holdings[i] = { ...S.holdings[i], ...data };
    if (!(S.holdings[i].maliyet > 0) || S.holdings[i].tur !== 'varlik') delete S.holdings[i].maliyet;
  }
}
export function deleteHolding(id) {
  S.holdings = S.holdings.filter(h => h.id !== id);
}

export function inPeriod(r, p = S.period) {
  return !p || (r.donem_ay === p.ay && r.donem_yil === p.yil);
}
export const periodRecords = () => S.records.filter(r => inPeriod(r));

export function totals(rows) {
  const toplam = round2(rows.reduce((s, r) => s + r.tutar, 0));
  const odenen = round2(rows.reduce((s, r) => s + paidOf(r), 0));
  return {
    toplam, odenen, bekleyen: round2(toplam - odenen),
    adet: rows.length, bekleyenAdet: rows.filter(r => !r.odendi).length,
    oran: toplam > 0 ? odenen / toplam * 100 : 0,
  };
}

// Arama yapılırken dönem filtresi uygulanmaz: tüm dönemlerde aranır.
export const isSearching = () => !!S.query.trim();

export function visibleRows() {
  let rows = isSearching() ? [...S.records] : periodRecords();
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
  [...S.records].sort((a, b) => b.id - a.id).forEach(r => {
    const k = baseKalem(r.kalem);
    if (k && !seen.has(k.toLocaleLowerCase('tr'))) seen.set(k.toLocaleLowerCase('tr'), k);
  });
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'tr'));
}

// Aynı adlı en son kaydın kategorisi (formda kalem seçilince kategoriyi hatırlamak için)
export function lastCategoryFor(kalem) {
  const k = baseKalem(kalem).toLocaleLowerCase('tr');
  const r = [...S.records].sort((a, b) => b.id - a.id)
    .find(x => x.kategori && baseKalem(x.kalem).toLocaleLowerCase('tr') === k);
  return r?.kategori || null;
}

// ── Değişiklikler ─────────────────────────────────────
const periodOfIso = iso => { const [y, m] = iso.split('-').map(Number); return { ay: m, yil: y }; };
const ymOf = p => `${p.yil}-${String(p.ay).padStart(2, '0')}`;
const ymToPeriod = ym => { const [y, m] = ym.split('-').map(Number); return { ay: m, yil: y }; };
const isoFor = (p, gun) => {
  const max = new Date(p.yil, p.ay, 0).getDate();
  return `${ymOf(p)}-${String(Math.min(gun, max)).padStart(2, '0')}`;
};

// Taksit > 1 ise toplam tutar aylara bölünür; kuruş farkı son taksite yansıtılır.
// opts.tekrar: true ise her ay tekrarlanan bir düzenli borç kuralı da oluşturulur.
export function addRecord(data, taksit = 1, opts = {}) {
  let id = nextId();
  const clean = { ...data };
  if (!clean.kategori) delete clean.kategori;
  if (taksit <= 1) {
    const rec = { id, ...clean };
    if (rec.odendi) rec.odeme_tarihi = todayISO();
    if (opts.tekrar) {
      const p = periodOfIso(rec.tarih);
      const rule = {
        id: nextIdOf(S.rules), kalem: rec.kalem, tutar: rec.tutar, gun: +rec.tarih.slice(8, 10),
        kategori: rec.kategori, notlar: rec.notlar || '', bas: ymOf(p), son: ymOf(p), bitis: null,
      };
      S.rules.push(rule);
      rec.tekrar = rule.id;
    }
    S.records.push(rec);
    if (opts.tekrar) generateRecurring();
    return 1;
  }
  const grup = id;
  const aylik = round2(clean.tutar / taksit);
  for (let i = 0; i < taksit; i++) {
    const p = shiftPeriod(clean.donem_ay, clean.donem_yil, i);
    const tutar = i === taksit - 1 ? round2(clean.tutar - aylik * (taksit - 1)) : aylik;
    const rec = {
      ...clean,
      id: id++,
      kalem: `${clean.kalem} (${i + 1}/${taksit})`,
      tutar,
      tarih: addMonthsISO(clean.tarih, i),
      donem_ay: p.ay,
      donem_yil: p.yil,
      grup,
    };
    if (rec.odendi) rec.odeme_tarihi = todayISO();
    S.records.push(rec);
  }
  return taksit;
}

export function updateRecord(id, data) {
  const i = S.records.findIndex(r => r.id === id);
  if (i < 0) return;
  const prev = S.records[i];
  const next = { ...prev, ...data };
  if (!next.kategori) delete next.kategori;
  if (next.odendi && !prev.odendi) next.odeme_tarihi = todayISO();
  if (!next.odendi) delete next.odeme_tarihi;
  S.records[i] = next;
}

// ── Taksit grupları ───────────────────────────────────
export const groupMembers = r => (r.grup == null ? [r]
  : S.records.filter(x => x.grup === r.grup).sort((a, b) => a.tarih.localeCompare(b.tarih) || a.id - b.id));

// scope: 'one' | 'next' | 'all'
export function groupTargets(r, scope) {
  const members = groupMembers(r);
  if (scope === 'all') return members;
  if (scope === 'next') return members.filter(x => x.tarih >= r.tarih);
  return [r];
}

const suffixOf = kalem => (/\s*\(\d+\/\d+\)\s*$/.exec(kalem) || [''])[0];

// Tarih değişikliğini başka kayıtlara uygular: aynı ay kayması ve yeni ayın günü
function shiftedDate(oldRef, newRef, iso) {
  const [oy, om] = oldRef.split('-').map(Number);
  const [ny, nm, nd] = newRef.split('-').map(Number);
  const delta = (ny * 12 + nm) - (oy * 12 + om);
  const p = shiftPeriod(+iso.slice(5, 7), +iso.slice(0, 4), delta);
  return isoFor(p, nd);
}

// Taksitli borcun düzenlenmesi: tutar/ad/not/kategori/gün hedef taksitlere uygulanır,
// "ödendi" durumu yalnızca düzenlenen taksitte değişir.
export function updateGroup(r, data, scope) {
  const targets = groupTargets(r, scope);
  const base = baseKalem(data.kalem);
  const dateChanged = data.tarih !== r.tarih;
  const amountChanged = data.tutar !== r.tutar;
  targets.forEach(x => {
    const patch = {
      kalem: `${base}${suffixOf(x.kalem)}`,
      notlar: data.notlar,
      kategori: data.kategori,
    };
    if (amountChanged) patch.tutar = data.tutar;
    if (x.id === r.id) {
      patch.tarih = data.tarih;
      patch.odendi = data.odendi;
    } else if (dateChanged) {
      patch.tarih = shiftedDate(r.tarih, data.tarih, x.tarih);
    }
    if (patch.tarih) { const p = periodOfIso(patch.tarih); patch.donem_ay = p.ay; patch.donem_yil = p.yil; }
    updateRecord(x.id, patch);
  });
  return targets.length;
}

export function deleteRecords(ids) {
  const set = new Set(ids);
  S.records = S.records.filter(r => !set.has(r.id));
  ids.forEach(id => S.selection.delete(id));
}

export function togglePaid(id) {
  const r = findRecord(id);
  if (!r) return r;
  r.odendi = !r.odendi;
  if (r.odendi) r.odeme_tarihi = todayISO(); else delete r.odeme_tarihi;
  return r;
}

export function markPaid(ids) {
  let n = 0;
  ids.forEach(id => {
    const r = findRecord(id);
    if (r && !r.odendi) { r.odendi = true; r.odeme_tarihi = todayISO(); n++; }
  });
  return n;
}

// Kısmi ödeme ekler; toplam tutara ulaşılırsa borç ödendi sayılır.
export function addPayment(id, tutar) {
  const r = findRecord(id);
  if (!r || !(tutar > 0)) return null;
  r.odemeler = [...(r.odemeler || []), { tarih: todayISO(), tutar: round2(tutar) }];
  if (partialSum(r) >= r.tutar - 0.005) { r.odendi = true; r.odeme_tarihi = todayISO(); }
  return r;
}

export function removePayment(id, index) {
  const r = findRecord(id);
  if (!r?.odemeler) return null;
  const wasFullByPartials = partialSum(r) >= r.tutar - 0.005;
  r.odemeler = r.odemeler.filter((_, i) => i !== index);
  if (!r.odemeler.length) delete r.odemeler;
  // Borç kısmi ödemelerle kapanmıştı; ödeme silinince tekrar açılır
  if (r.odendi && wasFullByPartials) { r.odendi = false; delete r.odeme_tarihi; }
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
  if (r.kategori) kopya.kategori = r.kategori;
  S.records.push(kopya);
  return kopya;
}

// ── Düzenli borçlar ───────────────────────────────────
// Her kural için son oluşturulan aydan sonraki ayları, bu ay + 1'e kadar oluşturur.
// Kullanıcının sildiği aylar yeniden oluşturulmaz (kural "son" ayı hatırlar).
export function generateRecurring(now = new Date()) {
  const horizon = ymOf(shiftPeriod(now.getMonth() + 1, now.getFullYear(), 1));
  let added = 0;
  S.rules.forEach(rule => {
    const last = ymToPeriod(rule.son);
    let p = shiftPeriod(last.ay, last.yil, 1);
    while (ymOf(p) <= horizon && (!rule.bitis || ymOf(p) <= rule.bitis)) {
      const rec = {
        id: nextId(), odendi: false, tarih: isoFor(p, rule.gun), kalem: rule.kalem, tutar: rule.tutar,
        donem_ay: p.ay, donem_yil: p.yil, notlar: rule.notlar || '', tekrar: rule.id,
      };
      if (rule.kategori) rec.kategori = rule.kategori;
      S.records.push(rec);
      rule.son = ymOf(p);
      added++;
      p = shiftPeriod(p.ay, p.yil, 1);
    }
  });
  return added;
}

export const ruleActive = (rule, now = new Date()) =>
  !rule.bitis || rule.bitis >= ymOf({ ay: now.getMonth() + 1, yil: now.getFullYear() });

// Düzenli borcu ve (isteğe bağlı) sonraki aylarda oluşmuş ödenmemiş kayıtlarını günceller
export function updateRuleFrom(r, data) {
  const rule = findRule(r.tekrar);
  if (!rule) return 0;
  rule.kalem = data.kalem;
  rule.tutar = data.tutar;
  rule.gun = +data.tarih.slice(8, 10);
  rule.notlar = data.notlar;
  rule.kategori = data.kategori || undefined;
  let n = 0;
  S.records.filter(x => x.tekrar === rule.id && x.id !== r.id && x.tarih > r.tarih && !x.odendi).forEach(x => {
    const tarih = isoFor({ ay: x.donem_ay, yil: x.donem_yil }, rule.gun);
    updateRecord(x.id, { kalem: rule.kalem, tutar: rule.tutar, notlar: rule.notlar, kategori: rule.kategori, tarih });
    n++;
  });
  return n;
}

// Tekrarı durdurur: kural bu kaydın ayında biter, sonraki aylarda oluşmuş ödenmemiş kayıtlar silinir.
export function stopRule(ruleId, afterIso = null) {
  const rule = findRule(ruleId);
  if (!rule) return 0;
  const now = new Date();
  const endP = afterIso ? periodOfIso(afterIso) : { ay: now.getMonth() + 1, yil: now.getFullYear() };
  rule.bitis = ymOf(endP);
  const removed = S.records.filter(x => x.tekrar === ruleId && !x.odendi
    && ymOf({ ay: x.donem_ay, yil: x.donem_yil }) > rule.bitis).map(x => x.id);
  deleteRecords(removed);
  return removed.length;
}

export function resumeRule(ruleId) {
  const rule = findRule(ruleId);
  if (!rule) return 0;
  rule.bitis = null;
  const now = new Date();
  const cur = ymOf({ ay: now.getMonth() + 1, yil: now.getFullYear() });
  // Duraklatılmış aylar geriye dönük oluşturulmaz; bu aydan devam eder.
  if (rule.son < cur) rule.son = ymOf(shiftPeriod(now.getMonth() + 1, now.getFullYear(), -1));
  return generateRecurring(now);
}

export function deleteRule(ruleId) {
  S.rules = S.rules.filter(x => x.id !== ruleId);
  S.records.forEach(x => { if (x.tekrar === ruleId) delete x.tekrar; });
}

// ── Gelirler ──────────────────────────────────────────
export function saveIncome(data, id = null) {
  if (id != null) {
    const i = S.incomes.findIndex(x => x.id === id);
    if (i > -1) S.incomes[i] = { ...S.incomes[i], ...data };
    return S.incomes[i];
  }
  const x = { id: nextIdOf(S.incomes), ...data };
  S.incomes.push(x);
  return x;
}
export function deleteIncome(id) {
  S.incomes = S.incomes.filter(x => x.id !== id);
}

// ── Bütçe planı (saf fonksiyon, testlerde de kullanılır) ──
// Elimdeki para (+ isteğe bağlı varlıklar) ve dönem içinde gelecek gelirlerle, bekleyen borçları
// vade sırasıyla öder. Yetmeyen borç atlanır, sonrakiler denenir.
export function planBudget({ records, period, cash, incomes = [], includeOverdue = true, today = todayISO() }) {
  const pending = records.filter(r => !r.odendi && remainingOf(r) > 0);
  const pYm = period ? ymOf(period) : null;
  const debts = pending.filter(r => {
    if (!period) return true;
    const ym = ymOf({ ay: r.donem_ay, yil: r.donem_yil });
    if (ym === pYm) return true;
    return includeOverdue && ym < pYm && r.tarih < today;
  }).sort((a, b) => a.tarih.localeCompare(b.tarih) || a.id - b.id);

  // Gelirler: bugünden sonra, dönem sonuna (tüm dönemlerde son borcun vadesine) kadar
  let end = null;
  if (period) end = isoFor(period, 31);
  else if (debts.length) end = debts[debts.length - 1].tarih;
  const events = [];
  if (end && incomes.length) {
    const t = periodOfIso(today);
    const endP = periodOfIso(end);
    for (let p = t; ymOf(p) <= ymOf(endP); p = shiftPeriod(p.ay, p.yil, 1)) {
      incomes.forEach(inc => {
        const d = isoFor(p, inc.gun);
        if (d > today && d <= end) events.push({ tarih: d, inc });
      });
    }
    events.sort((a, b) => a.tarih.localeCompare(b.tarih));
  }
  const nextIncome = events[0] || null;

  let money = cash;
  let base = cash;            // başlangıç parasından kalan
  let lastIncome = null;
  let kapanan = 0;
  let adet = 0;
  let ei = 0;
  const items = debts.map(r => {
    while (ei < events.length && events[ei].tarih <= r.tarih) {
      money += events[ei].inc.tutar;
      lastIncome = events[ei];
      ei++;
    }
    const need = remainingOf(r);
    const ok = money >= need - 0.005;
    let afterIncome = null;
    if (ok) {
      const fromBase = Math.min(base, need);
      base -= fromBase;
      if (fromBase < need - 0.005) afterIncome = lastIncome;
      money -= need;
      kapanan += need;
      adet++;
    }
    return { r, need, ok, afterIncome };
  });
  // Kalan gelirler de eklenir (dönem sonu bakiyesi)
  while (ei < events.length) { money += events[ei].inc.tutar; ei++; }
  // Vaktinde ödenemeyenler: dönem içindeki gelirlerle gecikmeli ödenebiliyor mu?
  items.forEach(x => {
    if (x.ok) return;
    x.late = money >= x.need - 0.005;
    if (x.late) money -= x.need;
  });

  const toplam = round2(debts.reduce((s, r) => s + remainingOf(r), 0));
  const gelir = round2(events.reduce((s, e) => s + e.inc.tutar, 0));
  const beforeNext = nextIncome ? debts.filter(r => r.tarih < nextIncome.tarih) : [];
  return {
    items, toplam, gelir, kapanan: round2(kapanan), adet, kalan: round2(money),
    fark: round2(cash + gelir - toplam),
    nextIncome,
    beforeNext: { adet: beforeNext.length, toplam: round2(beforeNext.reduce((s, r) => s + remainingOf(r), 0)) },
    overdueCount: period ? debts.filter(r => ymOf({ ay: r.donem_ay, yil: r.donem_yil }) < pYm).length : 0,
  };
}
