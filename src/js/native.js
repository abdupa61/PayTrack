// Android (Capacitor) ile tarayıcı arasındaki farkları saklayan ince katman.
// Tarayıcıda açıldığında da çalışır: Preferences web'de localStorage kullanır.
import { Capacitor, SystemBars, SystemBarsStyle, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { App } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const isNative = Capacitor.isNativePlatform();

export const storage = {
  async get(key) {
    const { value } = await Preferences.get({ key });
    return value;
  },
  async set(key, value) {
    await Preferences.set({ key, value });
  },
};

// Yedek dosyasını dışa aktarır. Android'de paylaşım menüsü açılır
// (Dosyalar'a kaydet, Drive, WhatsApp vb.). Dönüş: 'shared' | 'cancelled' | 'downloaded'
export async function exportTextFile(fileName, text) {
  if (isNative) {
    const res = await Filesystem.writeFile({
      path: fileName,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    try {
      await Share.share({ title: 'PayTrack yedeği', url: res.uri, dialogTitle: 'Yedeği kaydet veya paylaş' });
      return 'shared';
    } catch (e) {
      if (/cancel/i.test(e?.message || '')) return 'cancelled';
      throw e;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return 'downloaded';
}

export function onBackButton(handler) {
  if (isNative) App.addListener('backButton', handler);
}

export function exitApp() {
  if (isNative) App.exitApp();
}

// Uygulamaya özel yerel eklenti (android/app/src/main/java/.../ThemeBridgePlugin.java)
const ThemeBridge = registerPlugin('ThemeBridge');

export function openNotificationSettings() {
  if (isNative) ThemeBridge.openNotificationSettings().catch(() => {});
}

// Sistem çubuğu simgelerini ve çubukların arkasındaki pencere rengini temaya uydurur
export function setSystemBars(dark, topColor, bottomColor) {
  if (!isNative) return;
  SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  ThemeBridge.setWindowColors({ top: topColor, bottom: bottomColor }).catch(() => {});
}

// ── Telefon kilidiyle doğrulama (parmak izi / yüz / ekran kilidi PIN'i) ──
export async function deviceAuthAvailable() {
  if (!isNative) return false;
  try {
    const { available } = await ThemeBridge.biometricStatus();
    return !!available;
  } catch {
    return false;
  }
}

// Başarılıysa true, iptal/başarısızsa false döner
export async function deviceAuth(title, subtitle) {
  if (!isNative) return false;
  try {
    await ThemeBridge.authenticate({ title, subtitle });
    return true;
  } catch {
    return false;
  }
}

// ── Ana ekran widget'ı ──
export function updateWidget() {
  if (isNative) ThemeBridge.updateWidget().catch(() => {});
}

// ── Otomatik yerel yedek: Belgeler/PayTrack klasörü (uygulama kaldırılsa da kalır) ──
export const BACKUP_DIR = 'PayTrack';

export async function writeBackupFile(name, text) {
  if (!isNative) throw new Error('Yalnızca Android uygulamasında çalışır');
  await Filesystem.writeFile({
    path: `${BACKUP_DIR}/${name}`, data: text, directory: Directory.Documents,
    encoding: Encoding.UTF8, recursive: true,
  });
}

export async function listBackupFiles() {
  if (!isNative) return [];
  try {
    const { files } = await Filesystem.readdir({ path: BACKUP_DIR, directory: Directory.Documents });
    return files.map(f => (typeof f === 'string' ? f : f.name));
  } catch {
    return [];
  }
}

export async function deleteBackupFile(name) {
  await Filesystem.deleteFile({ path: `${BACKUP_DIR}/${name}`, directory: Directory.Documents }).catch(() => {});
}
