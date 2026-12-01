// PayTrack — giriş noktası: başlatma, olay yönetimi, sekmeler, geri tuşu
import {
  S, load, saveNakit, saveTheme, saveNotif, saveTipsSeen, onSaved, replaceAll, parseBackup, backupObject,
  snapshot, restore, inPeriod, findRecord, generateRecurring, save, markPaid,
} from './store.js';
import { icon, closeTop, confirmDialog, snack, hasOpenSheet } from './ui.js';
import { refresh, commit } from './actions.js';
import { renderBudgetResult, onBudgetOptChange, openIncomeForm } from './budget.js';
import {
  openForm, openDetail, openPeriodPicker, openSortSheet, deleteWithUndo, togglePaidWithUndo,
} from './sheets.js';
import { onBackButton, exitApp, exportTextFile, setSystemBars, openNotificationSettings } from './native.js';
import { openHoldingForm } from './holdings.js';
import { loadCachedRates, refreshRates } from './rates.js';
import {
  initNotifications, scheduleSync, refreshPermission, requestPermission, sendTestNotification,
} from './notify.js';
import { openRulesSheet } from './settings.js';
import { LOCK, loadLock, showLock, isLocked, onVisibility, setupLock, disableLock, setDeviceUnlock } from './lock.js';
import { loadAutoBackup, runAutoBackup, setAutoBackup, markManualBackup, AB } from './backup.js';
import { pushWidget } from './widget.js';
import { shiftPeriod, todayISO } from './util.js';

const $ = id => document.getElementById(id);

// ── Tema ──────────────────────────────────────────────
const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'system' && darkMQ.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=color-scheme]').content = dark ? 'dark' : 'light';
  const css = getComputedStyle(document.documentElement);
  setSystemBars(dark, css.getPropertyValue('--bg').trim(), css.getPropertyValue('--surface').trim());
}
darkMQ.addEventListener('change', () => { if (S.theme === 'system') { applyTheme(); refresh(); } });

// ── Sekmeler ve seçim modu ────────────────────────────
function setTab(tab) {
  if (S.selecting) exitSelect();
  S.tab = tab;
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('hidden', v.id !== `view-${tab}`));
  document.querySelectorAll('#bottomNav button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  updateFab();
  window.scrollTo(0, 0);
  refresh();
  if (tab === 'assets') updateRates(false);
}

function updateFab() {
  $('fab').classList.toggle('hidden', !['home', 'assets'].includes(S.tab) || S.selecting);
  $('fab').querySelector('span').textContent = S.tab === 'assets' ? 'Ekle' : 'Borç ekle';
  $('fab').setAttribute('aria-label', S.tab === 'assets' ? 'Altın veya döviz ekle' : 'Yeni borç ekle');
}

// ── Kurlar ────────────────────────────────────────────
async function updateRates(force) {
  const p = refreshRates({ force });
  if (S.tab === 'assets') refresh();     // yükleniyor durumunu göster
  try {
    await p;
  } catch (e) {
    console.warn('Kurlar alınamadı', e);
    if (force) snack('Kurlar güncellenemedi. İnternet bağlantınızı kontrol edin.', { type: 'err' });
  }
  if (S.tab === 'assets') refresh();
}

function enterSelect(id) {
  S.selecting = true;
  S.selection.clear();
  if (id != null) S.selection.add(id);
  document.body.classList.add('selecting');
  updateFab();
  refresh();
}
function exitSelect() {
  S.selecting = false;
  S.selection.clear();
  document.body.classList.remove('selecting');
  updateFab();
  refresh();
}
function toggleSelection(id) {
  if (S.selection.has(id)) S.selection.delete(id); else S.selection.add(id);
  if (!S.selection.size) exitSelect(); else refresh();
}

function closeSearch() {
  S.query = '';
  $('searchInput').value = '';
  $('searchBox').classList.add('hidden');
  refresh();
}

// ── Yedekleme ─────────────────────────────────────────
async function doExport() {
  if (!S.records.length && !S.holdings.length) { snack('Dışa aktarılacak kayıt yok'); return; }
  try {
    const r = await exportTextFile(`paytrack_yedek_${todayISO()}.json`, JSON.stringify(backupObject(), null, 2));
    if (r === 'downloaded') snack('Yedek indirildi');
    if (r !== 'cancelled') { await markManualBackup(); refresh(); }
  } catch (e) {
    snack('Dışa aktarılamadı: ' + (e.message || e), { type: 'err' });
  }
}

async function onImportFile(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let records, holdings, rules, incomes;
  try {
    ({ records, holdings, rules, incomes } = parseBackup(await file.text()));
  } catch (err) {
    snack('Dosya okunamadı: ' + err.message, { type: 'err', duration: 5000 });
    return;
  }
  const replacing = S.records.length + (holdings ? S.holdings.length : 0);
  const inFile = `<b>${records.length}</b> borç${holdings ? ` ve <b>${holdings.length}</b> altın/döviz kaydı` : ''}`;
  const keepNote = !holdings && S.holdings.length
    ? `<br><br>Bu eski biçimli bir yedek; mevcut <b>${S.holdings.length}</b> altın/döviz kaydınız korunacak.` : '';
  const ok = await confirmDialog({
    title: 'Yedek geri yüklensin mi?',
    message: (replacing
      ? `Dosyada ${inFile} var. Mevcut kayıtlarınızın yerini alacak.`
      : `Dosyadaki ${inFile} yüklenecek.`) + keepNote,
    confirmText: 'Geri yükle',
  });
  if (!ok) return;
  const snap = S.loadError ? null : snapshot();
  try {
    await replaceAll(records, holdings, rules, incomes);
    if (generateRecurring()) await save();
  } catch (err) {
    snack('Kaydedilemedi: ' + err.message, { type: 'err' });
    return;
  }
  S.period = defaultPeriod();
  setTab('home');
  snack(`${records.length + (holdings ? holdings.length : 0)} kayıt yüklendi`, snap && replacing ? {
    action: 'Geri al',
    onAction: async () => { await restore(snap); S.period = defaultPeriod(); refresh(); snack('Geri alındı'); },
  } : {});
}

async function wipeAll() {
  const ok = await confirmDialog({
    title: 'Tüm veriler silinsin mi?',
    message: `${S.records.length} borç ve ${S.holdings.length} altın/döviz kaydı kalıcı olarak silinecek. Önce yedek almanız önerilir.`,
    confirmText: 'Hepsini sil', danger: true,
  });
  if (!ok) return;
  const snap = snapshot();
  try {
    await replaceAll([], []);
  } catch (err) {
    snack(err.message, { type: 'err' });
    return;
  }
  refresh();
  snack('Tüm veriler silindi', {
    action: 'Geri al',
    onAction: async () => { await restore(snap); refresh(); snack('Geri alındı'); },
  });
}

// ── Dönem ─────────────────────────────────────────────
function currentPeriod() {
  const d = new Date();
  return { ay: d.getMonth() + 1, yil: d.getFullYear() };
}
// Bu ay kayıt varsa bu ayı, yoksa tüm dönemleri göster
function defaultPeriod() {
  const cur = currentPeriod();
  return S.records.some(r => inPeriod(r, cur)) ? cur : null;
}
function stepPeriod(n) {
  S.period = S.period ? shiftPeriod(S.period.ay, S.period.yil, n) : currentPeriod();
  refresh();
}

// ── Bildirimler ───────────────────────────────────────
// Bildirimdeki "Ödendi" düğmesi
async function markPaidFromNotification(ids) {
  const valid = ids.filter(id => findRecord(id));
  if (!valid.length) return;
  await commit(() => markPaid(valid), {
    message: n => (n ? `${n === 1 ? `"${findRecord(valid[0]).kalem}"` : `${n} borç`} ödendi olarak işaretlendi` : 'Zaten ödenmiş'),
    undo: true,
  });
}

function notifChanged() {
  saveNotif();
  scheduleSync();
  refresh();
}

async function setNotificationsEnabled(on) {
  if (on && S.notifPerm !== 'granted') {
    const p = await requestPermission();
    if (p !== 'granted') {
      S.notif.enabled = true;   // tercih açık kalır; izin verilince çalışır
      saveNotif();
      refresh();
      snack('Bildirim izni verilmedi', { action: 'Ayarlar', onAction: openNotificationSettings });
      return;
    }
  }
  S.notif.enabled = on;
  notifChanged();
  if (on) snack('Ödeme hatırlatmaları açık');
}

// Bildirime dokunulunca: tek borçsa detayını, birden fazlaysa o ayın bekleyenlerini göster
function openFromNotification(extra) {
  if (!extra || extra.test) return;
  closeTop();
  const ids = (extra.ids || []).filter(id => findRecord(id));
  if (ids.length === 1) {
    const r = findRecord(ids[0]);
    S.period = { ay: r.donem_ay, yil: r.donem_yil };
    setTab('home');
    openDetail(r.id);
    return;
  }
  if (extra.tarih) {
    const [y, m] = String(extra.tarih).split('-').map(Number);
    if (y && m) S.period = { ay: m, yil: y };
  }
  S.filter = 'pending';
  setTab('home');
}

document.addEventListener('change', async e => {
  const id = e.target.id;
  if (id === 'notifEnabled') setNotificationsEnabled(e.target.checked);
  if (id === 'notifOverdue') { S.notif.overdue = e.target.checked; notifChanged(); }
  if (id === 'optGecikmis' || id === 'optVarlik') onBudgetOptChange(id, e.target.checked);
  if (id === 'lockEnabled') {
    e.target.checked = LOCK.enabled;   // sonuç PIN akışından sonra belli olur
    const done = () => { pushWidget({ hidden: LOCK.enabled }); refresh(); };
    if (LOCK.enabled) disableLock(done); else setupLock(done);
  }
  if (id === 'lockDevice') {
    if (!(await setDeviceUnlock(e.target.checked))) snack('Doğrulanamadı');
    refresh();
  }
  if (id === 'autoBackup') {
    await setAutoBackup(e.target.checked);
    refresh();
    if (e.target.checked && AB.error) snack('Otomatik yedek yazılamadı: ' + AB.error, { type: 'err', duration: 6000 });
  }
  if (e.target.id === 'notifTime' && e.target.value) {
    const [h, m] = e.target.value.split(':').map(Number);
    if (Number.isInteger(h) && Number.isInteger(m)) {
      S.notif.hour = h;
      S.notif.minute = m;
      notifChanged();
    }
  }
});

// ── Olaylar ───────────────────────────────────────────
const actions = {
  'tab': el => setTab(el.dataset.tab),
  'add': () => (S.tab === 'assets' ? openHoldingForm() : openForm()),
  'hold-tab': el => { S.holdingsTab = el.dataset.tur; refresh(); },
  'hold-edit': el => openHoldingForm(+el.dataset.id),
  'rates-refresh': () => updateRates(true),
  'open-detail': el => {
    const id = +el.dataset.id;
    if (S.selecting && el.classList.contains('debt')) toggleSelection(id);
    else openDetail(id);
  },
  'toggle-paid': el => togglePaidWithUndo(+el.dataset.id),
  'select-toggle': el => toggleSelection(+el.dataset.id),
  'exit-select': () => exitSelect(),
  'select-all': () => {
    const ids = [...document.querySelectorAll('#debtList .debt')].map(d => +d.dataset.id);
    const all = ids.every(id => S.selection.has(id));
    ids.forEach(id => (all ? S.selection.delete(id) : S.selection.add(id)));
    if (!S.selection.size) exitSelect(); else refresh();
  },
  'delete-selected': async () => {
    const ids = [...S.selection];
    if (!ids.length) return;
    const ok = await confirmDialog({
      title: `${ids.length} kayıt silinsin mi?`,
      message: 'Silme işlemini hemen ardından geri alabilirsiniz.',
      confirmText: 'Sil', danger: true,
    });
    if (!ok) return;
    exitSelect();
    deleteWithUndo(ids);
  },
  'filter': el => { S.filter = el.dataset.filter; refresh(); },
  'toggle-search': () => {
    const box = $('searchBox');
    if (box.classList.contains('hidden')) {
      box.classList.remove('hidden');
      $('searchInput').focus();
    } else closeSearch();
  },
  'clear-search': () => closeSearch(),
  'open-sort': () => openSortSheet(),
  'open-periods': () => openPeriodPicker(),
  'prev-period': () => stepPeriod(-1),
  'next-period': () => stepPeriod(1),
  'all-periods': () => { S.period = null; refresh(); },
  'goto-period': el => { S.period = { ay: +el.dataset.ay, yil: +el.dataset.yil }; setTab('home'); },
  'dismiss-alert': () => { S.alertDismissed = true; refresh(); },
  'show-overdue': () => { S.period = null; S.filter = 'pending'; S.sort = { col: 'tarih', dir: 'asc' }; refresh(); },
  'analytics-tab': el => { S.analyticsTab = el.dataset.atab; refresh(); },
  'theme': el => { S.theme = el.dataset.value; saveTheme(); applyTheme(); refresh(); },
  'export': () => doExport(),
  'notif-offset': el => {
    const o = +el.dataset.offset;
    const set = new Set(S.notif.offsets);
    if (set.has(o)) {
      if (set.size === 1) { snack('En az bir hatırlatma zamanı seçili olmalı'); return; }
      set.delete(o);
    } else set.add(o);
    S.notif.offsets = [...set].sort((a, b) => b - a);
    notifChanged();
  },
  'notif-test': async () => {
    try {
      await sendTestNotification();
      snack('Deneme bildirimi birkaç saniye içinde gelecek');
    } catch (e) {
      snack('Bildirim gönderilemedi: ' + (e.message || e), { type: 'err' });
    }
  },
  'notif-open-settings': () => openNotificationSettings(),
  'tips-done': () => { S.tipsSeen = true; saveTipsSeen(); refresh(); },
  'tips-reset': () => { S.tipsSeen = false; saveTipsSeen(); setTab('home'); snack('Kısayollar Borçlar ekranında'); },
  'search-kalem': el => {
    S.query = el.dataset.k;
    S.filter = 'all';
    setTab('home');
    $('searchBox').classList.remove('hidden');
    $('searchInput').value = S.query;
    refresh();
  },
  'income-add': () => openIncomeForm(),
  'income-edit': el => openIncomeForm(+el.dataset.id),
  'open-rules': () => openRulesSheet(),
  'backup-now': async () => {
    const ok = await runAutoBackup({ force: true });
    refresh();
    if (ok) snack('Yedek Belgeler/PayTrack klasörüne yazıldı');
    else snack(AB.error ? 'Yedek yazılamadı: ' + AB.error : 'Yedeklenecek kayıt yok', { type: AB.error ? 'err' : 'info', duration: 6000 });
  },
  'import': () => $('importFile').click(),
  'wipe': () => wipeAll(),
};

let suppressClick = false;
document.addEventListener('click', e => {
  if (suppressClick) { suppressClick = false; e.preventDefault(); e.stopPropagation(); return; }
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (fn) { e.preventDefault(); fn(el, e); }
}, true);

// Uzun basınca seçim modu
let pressTimer = null, pressStart = null;
document.addEventListener('pointerdown', e => {
  const card = e.target.closest('.debt');
  if (!card || S.selecting || S.tab !== 'home') return;
  pressStart = { x: e.clientX, y: e.clientY };
  pressTimer = setTimeout(() => {
    pressTimer = null;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 600);
    if (navigator.vibrate) navigator.vibrate(15);
    enterSelect(+card.dataset.id);
  }, 480);
});
const cancelPress = () => { clearTimeout(pressTimer); pressTimer = null; };
document.addEventListener('pointerup', cancelPress);
document.addEventListener('pointercancel', cancelPress);
document.addEventListener('pointermove', e => {
  if (pressTimer && pressStart && Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 10) cancelPress();
});
document.addEventListener('contextmenu', e => { if (e.target.closest('.debt')) e.preventDefault(); });

// ── Borç kartını sağa kaydırarak ödendi/ödenmedi işaretleme ─────
function setupCardSwipe() {
  const list = $('debtList');
  let card = null, bg = null, start = null, dx = 0, locked = null;
  const reset = animate => {
    if (!card) return;
    const c = card, b = bg;
    c.style.transition = animate ? 'transform .2s ease' : 'none';
    c.style.transform = '';
    setTimeout(() => { c.classList.remove('swiping'); b?.remove(); }, animate ? 200 : 0);
    card = null; bg = null;
  };
  list.addEventListener('touchstart', e => {
    if (S.selecting || e.touches.length !== 1) return;
    const c = e.target.closest('.debt');
    if (!c || e.target.closest('.debt-check')) return;
    card = c;
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    dx = 0;
    locked = null;
  }, { passive: true });
  list.addEventListener('touchmove', e => {
    if (!card) return;
    const mx = e.touches[0].clientX - start.x;
    const my = e.touches[0].clientY - start.y;
    if (locked === null && Math.hypot(mx, my) > 10) locked = mx > 0 && Math.abs(mx) > Math.abs(my) * 1.3 ? 'x' : 'y';
    if (locked !== 'x') { if (locked === 'y') { card = null; } return; }
    if (e.cancelable) e.preventDefault();
    clearTimeout(pressTimer); pressTimer = null;   // uzun basma iptal
    if (!bg) {
      const paid = findRecord(+card.dataset.id)?.odendi;
      bg = document.createElement('div');
      bg.className = `swipe-bg ${paid ? 'undo' : ''}`;
      bg.innerHTML = `${icon(paid ? 'undo' : 'check')}<span>${paid ? 'Ödenmedi' : 'Ödendi'}</span>`;
      bg.style.top = `${card.offsetTop}px`;
      bg.style.height = `${card.offsetHeight}px`;
      card.parentElement.insertBefore(bg, card);
      card.classList.add('swiping');
    }
    dx = Math.max(0, mx);
    card.style.transition = 'none';
    card.style.transform = `translateX(${dx}px)`;
    bg.classList.toggle('armed', dx > 90);
  }, { passive: false });
  const end = () => {
    if (!card) return;
    if (locked !== 'x') { card = null; return; }
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 350);
    const id = +card.dataset.id;
    const go = dx > 90;
    reset(true);
    if (go) {
      if (navigator.vibrate) navigator.vibrate(12);
      setTimeout(() => togglePaidWithUndo(id), 180);
    }
  };
  list.addEventListener('touchend', end);
  list.addEventListener('touchcancel', () => reset(true));
}

// ── Kaydırarak ay değiştirme (üst başlık ve özet kartı) ─────────
// Sola kaydır → sonraki ay, sağa kaydır → önceki ay. İçerik parmağı takip eder.
function setupPeriodSwipe() {
  const zones = [$('appbarPeriod'), document.querySelector('#view-home .summary')];
  const movers = () => [document.querySelector('.period-btn'), document.querySelector('#view-home .summary')];
  const setX = (x, animate) => movers().forEach(el => {
    el.style.transition = animate ? 'transform .18s ease, opacity .18s ease' : 'none';
    el.style.transform = x ? `translateX(${x}px)` : '';
    el.style.opacity = x ? String(Math.max(0.3, 1 - Math.abs(x) / 260)) : '';
  });

  let start = null, dx = 0, locked = null, busy = false;
  const onStart = e => {
    if (busy || S.selecting || e.touches.length !== 1) return;
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    dx = 0;
    locked = null;
  };
  const onMove = e => {
    if (!start) return;
    const mx = e.touches[0].clientX - start.x;
    const my = e.touches[0].clientY - start.y;
    if (locked === null && Math.hypot(mx, my) > 8) locked = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : 'y';
    if (locked !== 'x') return;
    if (e.cancelable) e.preventDefault();
    dx = mx;
    setX(dx * 0.6, false);
  };
  const onEnd = () => {
    if (!start) return;
    const wasX = locked === 'x';
    start = null;
    if (!wasX) return;
    // Kaydırma bir dokunuş sayılmasın (dönem seçici açılmasın)
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 350);
    if (Math.abs(dx) < 60) { setX(0, true); return; }
    const dir = dx < 0 ? 1 : -1;
    busy = true;
    setX(-dir * 120, true);
    setTimeout(() => {
      stepPeriod(dir);
      if (navigator.vibrate) navigator.vibrate(8);
      setX(dir * 120, false);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        setX(0, true);
        setTimeout(() => { busy = false; }, 200);
      }));
    }, 160);
  };
  zones.forEach(z => {
    z.addEventListener('touchstart', onStart, { passive: true });
    z.addEventListener('touchmove', onMove, { passive: false });
    z.addEventListener('touchend', onEnd);
    z.addEventListener('touchcancel', onEnd);
  });
}

// Android geri tuşu: açık pencereyi kapat → seçimi bırak → aramayı kapat → ana sekmeye dön → çık
function handleBack() {
  if (isLocked()) { exitApp(); return; }
  if (closeTop()) return;
  if (S.selecting) { exitSelect(); return; }
  if (!$('searchBox').classList.contains('hidden')) { closeSearch(); return; }
  if (S.tab !== 'home') { setTab('home'); return; }
  exitApp();
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') handleBack();
});

// ── Başlat ────────────────────────────────────────────
// Ay değişince düzenli borçları ekle, haftalık yedeği ve widget'ı güncelle
async function dailyMaintenance() {
  if (!S.loadError && generateRecurring()) {
    try { await save(); } catch (e) { console.error(e); }
  }
  await runAutoBackup();
  pushWidget({ hidden: LOCK.enabled });
}

async function init() {
  document.querySelectorAll('i[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });

  await load();
  await Promise.all([loadCachedRates(), loadLock(), loadAutoBackup()]);
  applyTheme();
  const lockPromise = showLock();   // kilit ekranı veriler görünmeden önce açılır
  if (!S.loadError && generateRecurring()) {
    try { await save(); } catch (e) { console.error(e); }
  }
  S.period = defaultPeriod();

  $('searchInput').addEventListener('input', e => { S.query = e.target.value; refresh(); });
  $('nakitInput').addEventListener('input', e => {
    S.nakit = e.target.value.trim();
    saveNakit();
    renderBudgetResult();
  });
  $('importFile').addEventListener('change', onImportFile);
  onBackButton(handleBack);
  setupPeriodSwipe();
  setupCardSwipe();

  // Gün değişince (uygulama arka plandan dönünce) vade durumlarını yenile
  document.addEventListener('visibilitychange', async () => {
    onVisibility(document.hidden);
    if (document.hidden) return;
    dailyMaintenance();
    // Kullanıcı sistem ayarlarından izni değiştirmiş olabilir
    const before = S.notifPerm;
    await refreshPermission();
    if (before !== S.notifPerm) scheduleSync();
    if (!hasOpenSheet()) refresh();
    if (S.tab === 'assets') updateRates(false);
  });

  setTab('home');
  document.body.classList.add('ready');
  updateRates(false);   // arka planda; kurlar sekme açılınca hazır olsun
  await lockPromise;

  // Bildirimler (arayüz göründükten sonra): kayıt değiştikçe yeniden planla; ilk açılışta izni iste
  onSaved(scheduleSync);
  onSaved(() => pushWidget({ hidden: LOCK.enabled }));
  dailyMaintenance();
  try {
    await initNotifications(openFromNotification, markPaidFromNotification);
    if (S.notif.enabled && S.notifPerm === 'prompt') await requestPermission();
  } catch (e) {
    console.error('Bildirimler başlatılamadı', e);
  }
  scheduleSync();
  refresh();
}

init().catch(err => {
  console.error(err);
  document.body.innerHTML = `<div style="padding:32px;font-family:sans-serif">Uygulama başlatılamadı: ${String(err.message || err)}</div>`;
});
