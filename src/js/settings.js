// Ayarlar ekranı ve düzenli borç yönetimi
import { S, NOTIF_OFFSETS, ruleActive, stopRule, resumeRule, deleteRule } from './store.js';
import { icon, openSheet, choiceDialog } from './ui.js';
import { commit } from './actions.js';
import { notificationsSupported, describeNext } from './notify.js';
import { LOCK } from './lock.js';
import { AB, autoBackupSupported } from './backup.js';
import { categoryOf, guessCategory } from './categories.js';
import { escH, fmtTL, MONTHS } from './util.js';

export const APP_VERSION = '2.3.0';

const OFFSET_LABELS = { 0: 'Vade günü', 1: '1 gün önce', 3: '3 gün önce' };

function fmtStamp(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS[d.getMonth() + 1]} ${d.getFullYear()}`;
}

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
    <label class="setting-row">
      <span class="sr-ic">${icon('alert')}</span>
      <span class="sr-text"><strong>Gecikince de hatırlat</strong><small>Ödenmemiş borç için vadeden 1, 3 ve 7 gün sonra</small></span>
      <input type="checkbox" class="switch" id="notifOverdue" ${n.overdue ? 'checked' : ''}>
    </label>
    <button class="setting-row" data-action="notif-test">
      <span class="sr-ic">${icon('send')}</span>
      <span class="sr-text"><strong>Deneme bildirimi gönder</strong><small>Birkaç saniye içinde gelir</small></span>
    </button>` : ''}
  </div>`;
}

function securitySection() {
  if (!notificationsSupported) return '';   // yalnızca Android'de
  return `<div class="settings-group">
    <div class="group-title">Güvenlik</div>
    <label class="setting-row">
      <span class="sr-ic ${LOCK.enabled ? 'ok' : ''}">${icon('lock')}</span>
      <span class="sr-text"><strong>Uygulama kilidi</strong><small>${LOCK.enabled ? `${LOCK.len} haneli PIN ile açılır` : 'Açılışta PIN sorulsun'}</small></span>
      <input type="checkbox" class="switch" id="lockEnabled" ${LOCK.enabled ? 'checked' : ''}>
    </label>
    ${LOCK.enabled && LOCK.deviceAvailable ? `
    <label class="setting-row">
      <span class="sr-ic">${icon('fingerprint')}</span>
      <span class="sr-text"><strong>Telefon kilidiyle aç</strong><small>Parmak izi, yüz veya telefonun ekran kilidi. PIN'i unutursanız da bu yolla açabilirsiniz.</small></span>
      <input type="checkbox" class="switch" id="lockDevice" ${LOCK.device ? 'checked' : ''}>
    </label>` : ''}
  </div>`;
}

function backupSection() {
  let autoSub;
  if (!AB.enabled) autoSub = 'Kapalı';
  else if (AB.error) autoSub = `Yazılamadı: ${escH(AB.error)}`;
  else if (AB.last) autoSub = `Son: ${fmtStamp(AB.last)} · Belgeler/PayTrack klasörü`;
  else autoSub = 'Haftada bir Belgeler/PayTrack klasörüne yazılır';
  return `<div class="settings-group">
    <div class="group-title">Yedekleme</div>
    ${autoBackupSupported ? `
    <label class="setting-row">
      <span class="sr-ic ${AB.enabled && !AB.error ? 'ok' : ''}">${icon('folder')}</span>
      <span class="sr-text"><strong>Otomatik yedek</strong><small class="${AB.error && AB.enabled ? 'c-rose' : ''}">${autoSub}</small></span>
      <input type="checkbox" class="switch" id="autoBackup" ${AB.enabled ? 'checked' : ''}>
    </label>
    ${AB.enabled ? `<button class="setting-row" data-action="backup-now">
      <span class="sr-ic">${icon('refresh')}</span>
      <span class="sr-text"><strong>Şimdi yedekle</strong><small>Son 4 otomatik yedek saklanır; uygulama silinse de klasör kalır</small></span>
    </button>` : ''}` : ''}
    <button class="setting-row" data-action="export">
      <span class="sr-ic">${icon('download')}</span>
      <span class="sr-text"><strong>Yedeği dışa aktar</strong><small>${AB.lastManual ? `Son: ${fmtStamp(AB.lastManual)} · ` : ''}Drive, e-posta veya Dosyalar'a kaydedin</small></span>
      <span class="sr-chev">${icon('chevR')}</span>
    </button>
    <button class="setting-row" data-action="import">
      <span class="sr-ic">${icon('upload')}</span>
      <span class="sr-text"><strong>Yedekten geri yükle</strong><small>Otomatik yedekler ve eski sürümün yedekleri de desteklenir</small></span>
      <span class="sr-chev">${icon('chevR')}</span>
    </button>
  </div>`;
}

export function renderSettings() {
  const themeBtn = (v, label) =>
    `<button data-action="theme" data-value="${v}" class="${S.theme === v ? 'active' : ''}">${label}</button>`;
  const activeRules = S.rules.filter(x => ruleActive(x)).length;
  document.getElementById('view-settings').innerHTML = `
    <div class="settings-group">
      <div class="group-title">Görünüm</div>
      <div class="setting-row">
        <span class="sr-ic">${icon('sun')}</span>
        <span class="sr-text"><strong>Tema</strong><small>Açık, koyu veya cihaz ayarı</small></span>
      </div>
      <div class="segmented full inset">${themeBtn('system', 'Sistem')}${themeBtn('light', 'Açık')}${themeBtn('dark', 'Koyu')}</div>
    </div>

    <div class="settings-group">
      <div class="group-title">Borçlar</div>
      <button class="setting-row" data-action="open-rules">
        <span class="sr-ic">${icon('repeat')}</span>
        <span class="sr-text"><strong>Düzenli borçlar</strong><small>${S.rules.length ? `${activeRules} aktif${S.rules.length > activeRules ? ` · ${S.rules.length - activeRules} durdurulmuş` : ''}` : 'Borç eklerken "Her ay tekrarla"yı açın'}</small></span>
        <span class="sr-chev">${icon('chevR')}</span>
      </button>
      <button class="setting-row" data-action="tips-reset">
        <span class="sr-ic">${icon('bulb')}</span>
        <span class="sr-text"><strong>Kısayolları tekrar göster</strong><small>Kaydırma ve uzun basma ipuçları</small></span>
      </button>
    </div>

    ${notificationsSection()}
    ${securitySection()}
    ${backupSection()}

    <div class="settings-group">
      <div class="group-title">Veriler</div>
      <div class="setting-row static">
        <span class="sr-ic ok">${icon('shield')}</span>
        <span class="sr-text"><strong>Veriler yalnızca bu cihazda</strong>
          <small>${S.records.length} borç · ${S.holdings.length} varlık/alacak kaydı. İnternet yalnızca güncel kurlar için (Altınkaynak) kullanılır; kayıtlarınız Google yedeği dahil hiçbir yere gönderilmez. Telefon değiştirirken veya uygulamayı kaldırmadan önce yedeği dışa aktarın.</small></span>
      </div>
      <button class="setting-row danger" data-action="wipe" ${S.records.length || S.holdings.length ? '' : 'disabled'}>
        <span class="sr-ic">${icon('trash')}</span>
        <span class="sr-text"><strong>Tüm verileri sil</strong><small>Bu cihazdaki bütün kayıtlar silinir</small></span>
      </button>
    </div>

    <div class="about">PayTrack ${APP_VERSION}<br>Borç ve bütçe takibi</div>`;
}

// ── Düzenli borçlar listesi ───────────────────────────
export function openRulesSheet() {
  const sheet = openSheet({ title: 'Düzenli borçlar', className: 'tall', body: '<div id="rulesBody"></div>' });
  const draw = () => {
    const list = [...S.rules].sort((a, b) => (ruleActive(b) - ruleActive(a)) || a.gun - b.gun);
    const total = list.filter(x => ruleActive(x)).reduce((s, x) => s + x.tutar, 0);
    sheet.el.querySelector('#rulesBody').innerHTML = list.length ? `
      <p class="hint" style="margin:0 0 12px">Her ay kendiliğinden eklenir (bu ay ve gelecek ay). Aktiflerin aylık toplamı <b>${fmtTL(total)}</b>.</p>
      <div class="list">${list.map(x => {
        const on = ruleActive(x);
        const cat = categoryOf(x.kategori || guessCategory(x.kalem));
        return `<button class="list-item ${on ? '' : 'muted'}" data-rule="${x.id}">
          <span class="cat-dot" style="--c:${cat.renk}">${icon(cat.ic)}</span>
          <span class="li-text"><strong>${escH(x.kalem)}</strong><small>Her ayın ${x.gun}. günü${on ? '' : ' · durduruldu'}</small></span>
          <span class="li-right">${fmtTL(x.tutar)}</span>
        </button>`;
      }).join('')}</div>` : `<div class="empty">
        <div class="empty-ic">${icon('repeat')}</div>
        <div class="empty-title">Düzenli borç yok</div>
        <div class="empty-text">Kira, aidat, fatura veya abonelik eklerken "Her ay tekrarla"yı açın; her ay kendiliğinden eklenir.</div>
      </div>`;
  };
  draw();
  sheet.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-rule]');
    if (!b) return;
    const rule = S.rules.find(x => x.id === +b.dataset.rule);
    if (!rule) return;
    const on = ruleActive(rule);
    const act = await choiceDialog({
      title: rule.kalem,
      message: `${fmtTL(rule.tutar)} · her ayın ${rule.gun}. günü. Tutarı değiştirmek için bu borcun herhangi bir ayını düzenleyip "Sonraki aylara da uygula"yı açın.`,
      options: [
        on ? { value: 'stop', label: 'Durdur', sub: 'Gelecek aylara eklenmiş ödenmemiş kayıtlar silinir' }
          : { value: 'resume', label: 'Devam ettir', sub: 'Bu aydan itibaren tekrar eklenir' },
        { value: 'delete', label: 'Kuralı sil', sub: 'Eklenmiş kayıtlar kalır, yenileri eklenmez', danger: true },
      ],
    });
    if (act === 'stop') await commit(() => stopRule(rule.id), { message: 'Düzenli borç durduruldu', undo: true });
    if (act === 'resume') await commit(() => resumeRule(rule.id), { message: n => (n ? `Devam ediyor · ${n} kayıt eklendi` : 'Devam ediyor'), undo: true });
    if (act === 'delete') {
      const later = S.records.filter(x => x.tekrar === rule.id).length;
      await commit(() => { stopRule(rule.id); deleteRule(rule.id); }, { message: `Kural silindi${later ? '' : ''}`, undo: true });
    }
    draw();
  });
}
