// Genel yardımcılar: biçimlendirme, tarih ve tutar işlemleri

export const MONTHS = ['', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const MONTHS_SHORT = ['', 'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
  'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nfCompact = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 });

export const fmtTL = v => nf.format(v || 0) + ' ₺';
export const fmtNum = v => nf.format(v || 0);
export const fmtCompact = v => nfCompact.format(v || 0) + ' ₺';
export const fmtPct = (v, d = 1) =>
  '%' + (v || 0).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

export function escH(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ── Tarih ─────────────────────────────────────────────
// Tüm tarihler yerel saatle "YYYY-MM-DD" olarak tutulur (UTC kayması olmasın diye).
export function isoFromDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function dateFromIso(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export const todayISO = () => isoFromDate(new Date());

export function daysUntil(iso) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((dateFromIso(iso) - t) / 86400000);
}

// Ay ekler, ayın günü hedef ayda yoksa son güne sabitler (31 Ocak + 1 ay = 28/29 Şubat)
export function addMonthsISO(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const first = new Date(y, m - 1 + n, 1);
  const maxDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(d, maxDay));
  return isoFromDate(first);
}

export function shiftPeriod(ay, yil, n) {
  const idx = yil * 12 + (ay - 1) + n;
  return { ay: (idx % 12) + 1, yil: Math.floor(idx / 12) };
}

export function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
export function fmtDateShort(iso) {
  const d = dateFromIso(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth() + 1]}`;
}
export function fmtDateLong(iso) {
  const d = dateFromIso(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth() + 1]} ${d.getFullYear()}, ${DAYS[d.getDay()]}`;
}
export function relativeDayLabel(iso) {
  const diff = daysUntil(iso);
  const d = dateFromIso(iso);
  const base = `${d.getDate()} ${MONTHS[d.getMonth() + 1]}`;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const full = sameYear ? base : `${base} ${d.getFullYear()}`;
  if (diff === 0) return `Bugün · ${full}`;
  if (diff === 1) return `Yarın · ${full}`;
  if (diff === -1) return `Dün · ${full}`;
  return `${full} · ${DAYS[d.getDay()]}`;
}

export const periodLabel = (ay, yil) => `${MONTHS[ay]} ${yil}`;

// ── Tutar ────────────────────────────────────────────
// "1.234,56", "1234,56", "1234.56", "1 234" gibi girişleri sayıya çevirir.
export function parseAmount(str) {
  let s = String(str ?? '').trim().replace(/\s|₺|TL/gi, '');
  if (!s) return NaN;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    const parts = s.split('.');
    // Tek nokta ve en fazla 2 ondalık hane → ondalık ayırıcı; aksi halde binlik ayırıcı
    if (!(parts.length === 2 && parts[1].length <= 2)) s = parts.join('');
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

// Input alanında görünecek biçim (ör. 1234.5 → "1234,50")
export function amountToInput(n) {
  if (n === null || n === undefined || n === '' || Number.isNaN(+n)) return '';
  return (+n).toFixed(2).replace('.', ',').replace(/,00$/, '');
}

// "Kalem (2/6)" → "Kalem"  (analizlerde taksitleri aynı kalemde toplamak için)
export const baseKalem = k => String(k).replace(/\s*\(\d+\/\d+\)\s*$/, '').trim();
