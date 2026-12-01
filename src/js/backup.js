// Otomatik yerel yedek: haftada bir Belgeler/PayTrack klasörüne JSON yedeği yazar (internet kullanmaz).
// Klasör uygulama kaldırılsa da telefonda kalır; geri yüklemek için Ayarlar → Yedekten geri yükle.
import { S, backupObject } from './store.js';
import { storage, isNative, writeBackupFile, listBackupFiles, deleteBackupFile } from './native.js';
import { todayISO } from './util.js';

const KEY = 'paytrack_autobackup';
const WEEK = 7 * 24 * 3600 * 1000;
const KEEP = 4;
const PREFIX = 'paytrack_otomatik_';

export const AB = { enabled: true, last: null, error: null, lastManual: null };

export async function loadAutoBackup() {
  try {
    const d = JSON.parse((await storage.get(KEY)) || '{}');
    if (typeof d.enabled === 'boolean') AB.enabled = d.enabled;
    AB.last = d.last || null;
    AB.error = d.error || null;
    AB.lastManual = d.lastManual || null;
  } catch { /* varsayılanlar */ }
}

const persist = () => storage.set(KEY, JSON.stringify(AB));

export async function setAutoBackup(on) {
  AB.enabled = on;
  await persist();
  if (on) await runAutoBackup({ force: !AB.last });
}

export async function markManualBackup() {
  AB.lastManual = Date.now();
  await persist();
}

export const autoBackupSupported = isNative;

// force: süresine bakmadan yedekle. Dönüş: true (yazıldı) / false (gerek yoktu). Hata fırlatmaz, AB.error'a yazar.
export async function runAutoBackup({ force = false } = {}) {
  if (!isNative || !AB.enabled || S.loadError) return false;
  if (!S.records.length && !S.holdings.length) return false;
  if (!force && AB.last && Date.now() - AB.last < WEEK) return false;
  try {
    const name = `${PREFIX}${todayISO()}.json`;
    await writeBackupFile(name, JSON.stringify(backupObject(), null, 2));
    // En yeni KEEP dosya kalsın
    const old = (await listBackupFiles()).filter(f => f.startsWith(PREFIX) && f !== name).sort().reverse().slice(KEEP - 1);
    for (const f of old) await deleteBackupFile(f);
    AB.last = Date.now();
    AB.error = null;
    await persist();
    return true;
  } catch (e) {
    console.warn('Otomatik yedek yazılamadı', e);
    AB.error = String(e?.message || e);
    await persist();
    return false;
  }
}
