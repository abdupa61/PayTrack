// Ana ekran widget'ı için özet: bu ayın bekleyen tutarı, gecikmişler ve sıradaki ödemeler.
// Özet Preferences'a (SharedPreferences "CapacitorStorage") yazılır; widget (PayTrackWidget.java) oradan okur.
import { S, remainingOf } from './store.js';
import { storage, isNative, updateWidget } from './native.js';
import { fmtTL, fmtDateShort, periodLabel, todayISO } from './util.js';

const KEY = 'paytrack_widget';

// hidden: uygulama kilidi açıkken ana ekranda tutar ve kalem adı gösterilmez
export function widgetSummary({ now = new Date(), hidden = false } = {}) {
  const ay = now.getMonth() + 1, yil = now.getFullYear();
  const t = todayISO();
  const unpaid = S.records.filter(r => !r.odendi && remainingOf(r) > 0);
  const month = unpaid.filter(r => r.donem_ay === ay && r.donem_yil === yil);
  const overdue = unpaid.filter(r => r.tarih < t);
  const next = [...unpaid].sort((a, b) => a.tarih.localeCompare(b.tarih)).slice(0, 3);
  if (hidden) {
    return {
      donem: periodLabel(ay, yil),
      bekleyen: month.length ? `${month.length} bekleyen ödeme` : 'Bekleyen ödeme yok',
      alt: overdue.length ? `${overdue.length} gecikmiş ödeme · ayrıntılar için açın` : 'Kilitli · ayrıntılar için açın',
      gecikmis: overdue.length,
      satirlar: [],
    };
  }
  return {
    donem: periodLabel(ay, yil),
    bekleyen: fmtTL(month.reduce((s, r) => s + remainingOf(r), 0)),
    alt: overdue.length
      ? `${overdue.length} gecikmiş · ${fmtTL(overdue.reduce((s, r) => s + remainingOf(r), 0))}`
      : month.length ? `${month.length} bekleyen ödeme` : 'Bu ay bekleyen ödeme yok',
    gecikmis: overdue.length,
    satirlar: next.map(r => ({
      kalem: r.kalem,
      iso: r.tarih,
      tarih: fmtDateShort(r.tarih),
      tutar: fmtTL(remainingOf(r)),
    })),
  };
}

let last = '';
export async function pushWidget({ hidden = false } = {}) {
  if (!isNative || S.loadError) return;
  const json = JSON.stringify(widgetSummary({ hidden }));
  if (json === last) return;
  last = json;
  await storage.set(KEY, json);
  updateWidget();
}
