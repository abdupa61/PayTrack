// Ödeme hatırlatma bildirimleri (Android yerel bildirimleri, internetsiz).
// Strateji: kayıtlar veya ayarlar her değiştiğinde bekleyen tüm bildirimler iptal edilip
// ödenmemiş borçlar için yeniden planlanır. Aynı anda düşen hatırlatmalar tek bildirimde toplanır.
import { LocalNotifications } from '@capacitor/local-notifications';
import { S, remainingOf } from './store.js';
import { isNative } from './native.js';
import { fmtTL, dateFromIso, MONTHS } from './util.js';

const CHANNEL_ID = 'odemeler';
const TEST_ID = 999999;
const MAX_SCHEDULED = 60;   // Android'in uygulama başına alarm sınırının çok altında kalır
const ACTION_TYPE = 'odeme';
// Gecikince hatırlatma: vadeden 1, 3 ve 7 gün sonra (negatif ofset)
export const OVERDUE_OFFSETS = [-1, -3, -7];

export const notificationsSupported = isNative;

function whenLabel(offset) {
  if (offset < 0) return `${-offset} gün gecikti`;
  if (offset === 0) return 'Bugün';
  if (offset === 1) return 'Yarın';
  return `${offset} gün sonra`;
}

// Saf fonksiyon: hangi anda hangi borçlar için bildirim gideceğini hesaplar.
export function planNotifications(records, cfg, now = new Date()) {
  const groups = new Map();
  const offsets = [...cfg.offsets, ...(cfg.overdue ? OVERDUE_OFFSETS : [])];
  records.filter(r => !r.odendi).forEach(r => {
    const due = dateFromIso(r.tarih);
    offsets.forEach(offset => {
      const at = new Date(due.getFullYear(), due.getMonth(), due.getDate() - offset, cfg.hour, cfg.minute);
      if (at <= now) return;
      const k = at.getTime();
      if (!groups.has(k)) groups.set(k, { at, items: [] });
      groups.get(k).items.push({ r, offset });
    });
  });
  return [...groups.values()]
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_SCHEDULED)
    .map(g => {
      g.items.sort((a, b) => a.offset - b.offset || a.r.tarih.localeCompare(b.r.tarih) || b.r.tutar - a.r.tutar);
      return g;
    });
}

export function buildContent(items) {
  const amt = r => remainingOf(r);
  const total = items.reduce((s, x) => s + amt(x.r), 0);
  if (items.length === 1) {
    const { r, offset } = items[0];
    let body = `${fmtTL(amt(r))} ödemeniz var`;
    if (offset === 0) body = `${fmtTL(amt(r))} ödemenizin son günü`;
    if (offset < 0) body = `${fmtTL(amt(r))} ödemeniz gecikti. Ödediyseniz "Ödendi"ye dokunun.`;
    return { title: `${whenLabel(offset)}: ${r.kalem}`, body };
  }
  const counts = new Map();
  items.forEach(x => counts.set(x.offset, (counts.get(x.offset) || 0) + 1));
  const title = [...counts.entries()]
    .map(([o, c], i) => `${i === 0 ? whenLabel(o) : whenLabel(o).toLocaleLowerCase('tr')} ${c} ödeme`)
    .join(', ');
  const lines = items.map(x => `${whenLabel(x.offset)} · ${x.r.kalem} – ${fmtTL(amt(x.r))}`);
  return { title, body: `Toplam ${fmtTL(total)}`, largeBody: lines.join('\n') };
}

export function describeNext() {
  const next = planNotifications(S.records, S.notif)[0];
  if (!next) return 'Planlanmış hatırlatma yok';
  const d = next.at;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `Sonraki: ${d.getDate()} ${MONTHS[d.getMonth() + 1]} ${hh}:${mm} · ${next.items.length} ödeme`;
}

// ── Senkronizasyon ───────────────────────────────────
let timer = null;
let running = Promise.resolve();

export function scheduleSync() {
  if (!isNative) return;
  clearTimeout(timer);
  timer = setTimeout(() => { running = running.then(syncNow).catch(e => console.error('Bildirim planlanamadı', e)); }, 400);
}

// Tam zamanlı alarm izni varsa bildirim tam saatinde gelir; yoksa Android ~1 saatlik pencere içinde gönderir.
// İzin yokken tam zamanlı istemek eklentinin kullanıcıyı ayar ekranına göndermesine yol açar, bu yüzden önce kontrol edilir.
async function canUseExact() {
  try {
    const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting();
    return exact_alarm === 'granted';
  } catch {
    return false;
  }
}

async function syncNow() {
  const pending = await LocalNotifications.getPending();
  const ids = pending.notifications.map(n => ({ id: n.id })).filter(n => n.id !== TEST_ID);
  if (ids.length) await LocalNotifications.cancel({ notifications: ids });
  if (!S.notif.enabled || S.notifPerm !== 'granted') return;
  const plan = planNotifications(S.records, S.notif);
  if (!plan.length) return;
  const exact = await canUseExact();
  await LocalNotifications.schedule({
    notifications: plan.map((g, i) => ({
      id: i + 1,
      ...buildContent(g.items),
      channelId: CHANNEL_ID,
      smallIcon: 'ic_stat_paytrack',
      iconColor: '#4F46E5',
      schedule: { at: g.at, allowWhileIdle: true },
      isExactNotification: exact,
      // Tek borçluk bildirimde "Ödendi" düğmesi (birden fazla borcu tek dokunuşla kapatmak riskli)
      ...(g.items.length === 1 ? { actionTypeId: ACTION_TYPE } : {}),
      extra: { ids: g.items.map(x => x.r.id), tarih: g.items[0].r.tarih },
    })),
  });
}

// ── İzin ─────────────────────────────────────────────
function normPerm(p) {
  return p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'prompt';
}

export async function refreshPermission() {
  if (!isNative) return S.notifPerm;
  const { display } = await LocalNotifications.checkPermissions();
  S.notifPerm = normPerm(display);
  return S.notifPerm;
}

export async function requestPermission() {
  if (!isNative) return 'denied';
  const { display } = await LocalNotifications.requestPermissions();
  S.notifPerm = normPerm(display);
  return S.notifPerm;
}

export async function sendTestNotification() {
  const exact = await canUseExact();
  await LocalNotifications.schedule({
    notifications: [{
      id: TEST_ID,
      title: 'PayTrack bildirimleri açık',
      body: `Ödeme hatırlatmaları saat ${String(S.notif.hour).padStart(2, '0')}:${String(S.notif.minute).padStart(2, '0')}'da gelecek.`,
      channelId: CHANNEL_ID,
      smallIcon: 'ic_stat_paytrack',
      iconColor: '#4F46E5',
      schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true },
      isExactNotification: exact,
      extra: { test: true },
    }],
  });
}

// ── Başlatma ─────────────────────────────────────────
// onOpen(extra): bildirime dokunulduğunda, onPaid(ids): "Ödendi" düğmesine basıldığında çağrılır
export async function initNotifications(onOpen, onPaid) {
  if (!isNative) return;
  LocalNotifications.addListener('localNotificationActionPerformed', a => {
    const extra = a.notification?.extra || {};
    if (a.actionId === 'paid' && onPaid) onPaid(extra.ids || []);
    else onOpen(extra);
  });
  await LocalNotifications.registerActionTypes({
    types: [{ id: ACTION_TYPE, actions: [{ id: 'paid', title: 'Ödendi' }] }],
  }).catch(e => console.warn('Bildirim düğmesi kaydedilemedi', e));
  await LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: 'Ödeme hatırlatmaları',
    description: 'Vadesi yaklaşan ve bugün ödenecek borçlar',
    importance: 4,
    visibility: 0,
    vibration: true,
  }).catch(() => {});
  await refreshPermission();
}
