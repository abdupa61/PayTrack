// Ayarlar ekranı
import { S, NOTIF_OFFSETS } from './store.js';
import { icon } from './ui.js';
import { notificationsSupported, describeNext } from './notify.js';

export const APP_VERSION = '2.2.0';

const OFFSET_LABELS = { 0: 'Vade günü', 1: '1 gün önce', 3: '3 gün önce' };

function notificationsSection() {
  if (!notificationsSupported) {
    return `<div class="settings-group">
      <div class="group-title">Bildirimler</div>
      <div class="setting-row static">
        <span class="sr-ic">${icon('bell')}</span>
        <span class="sr-text"><strong>Ödeme hatırlatmaları</strong><small>Yalnızca Android uygulamasında çalışır</small></span>
      </div>
    </div>`;
  }
  const n = S.notif;
  const blocked = S.notifPerm === 'denied';
  const on = n.enabled && !blocked;
  const time = `${String(n.hour).padStart(2, '0')}:${String(n.minute).padStart(2, '0')}`;
  let status;
  if (blocked) status = 'Bildirim izni kapalı. Açmak için dokunun.';
  else if (!n.enabled) status = 'Kapalı';
  else if (S.notifPerm !== 'granted') status = 'Açmak için bildirim izni verin';
  else status = describeNext();
  return `<div class="settings-group">
    <div class="group-title">Bildirimler</div>
    <label class="setting-row" ${blocked ? 'data-action="notif-open-settings"' : ''}>
      <span class="sr-ic ${on ? 'ok' : ''}">${icon('bell')}</span>
      <span class="sr-text"><strong>Ödeme hatırlatmaları</strong><small class="${blocked ? 'c-rose' : ''}">${status}</small></span>
      ${blocked ? `<span class="sr-chev">${icon('chevR')}</span>`
        : `<input type="checkbox" class="switch" id="notifEnabled" ${on ? 'checked' : ''}>`}
    </label>
    ${on ? `
    <div class="setting-row">
      <span class="sr-ic">${icon('clock')}</span>
      <span class="sr-text"><strong>Bildirim saati</strong><small>Her gün bu saatte hatırlatılır</small></span>
      <input type="time" class="time-input" id="notifTime" value="${time}">
    </div>
    <div class="setting-sub">Ne zaman hatırlatılsın?</div>
    <div class="chip-select">
      ${NOTIF_OFFSETS.map(o => `<button class="${n.offsets.includes(o) ? 'active' : ''}" data-action="notif-offset" data-offset="${o}">${n.offsets.includes(o) ? icon('check') : ''}${OFFSET_LABELS[o]}</button>`).join('')}
    </div>
    <button class="setting-row" data-action="notif-test">
      <span class="sr-ic">${icon('send')}</span>
      <span class="sr-text"><strong>Deneme bildirimi gönder</strong><small>Birkaç saniye içinde gelir</small></span>
    </button>` : ''}
  </div>`;
}

export function renderSettings() {
  const themeBtn = (v, label) =>
    `<button data-action="theme" data-value="${v}" class="${S.theme === v ? 'active' : ''}">${label}</button>`;
  document.getElementById('view-settings').innerHTML = `
    <div class="settings-group">
      <div class="group-title">Görünüm</div>
      <div class="setting-row">
        <span class="sr-ic">${icon('sun')}</span>
        <span class="sr-text"><strong>Tema</strong><small>Açık, koyu veya cihaz ayarı</small></span>
      </div>
      <div class="segmented full inset">${themeBtn('system', 'Sistem')}${themeBtn('light', 'Açık')}${themeBtn('dark', 'Koyu')}</div>
    </div>

    ${notificationsSection()}

    <div class="settings-group">
      <div class="group-title">Yedekleme</div>
      <button class="setting-row" data-action="export">
        <span class="sr-ic">${icon('download')}</span>
        <span class="sr-text"><strong>Yedeği dışa aktar</strong><small>JSON dosyası olarak kaydedin veya paylaşın</small></span>
        <span class="sr-chev">${icon('chevR')}</span>
      </button>
      <button class="setting-row" data-action="import">
        <span class="sr-ic">${icon('upload')}</span>
        <span class="sr-text"><strong>Yedekten geri yükle</strong><small>Eski sürümün yedekleri de desteklenir</small></span>
        <span class="sr-chev">${icon('chevR')}</span>
      </button>
    </div>

    <div class="settings-group">
      <div class="group-title">Veriler</div>
      <div class="setting-row static">
        <span class="sr-ic ok">${icon('shield')}</span>
        <span class="sr-text"><strong>Veriler yalnızca bu cihazda</strong>
          <small>${S.records.length} borç · ${S.holdings.length} altın/döviz kaydı. İnternet yalnızca güncel kurlar için (Altınkaynak) kullanılır; kayıtlarınız cihazdan çıkmaz. Uygulamayı kaldırmadan önce yedek alın.</small></span>
      </div>
      <button class="setting-row danger" data-action="wipe" ${S.records.length || S.holdings.length ? '' : 'disabled'}>
        <span class="sr-ic">${icon('trash')}</span>
        <span class="sr-text"><strong>Tüm verileri sil</strong><small>Bu cihazdaki bütün kayıtlar silinir</small></span>
      </button>
    </div>

    <div class="about">PayTrack ${APP_VERSION}<br>Borç ve bütçe takibi</div>`;
}
