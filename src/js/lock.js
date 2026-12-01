// Uygulama kilidi: 4–6 haneli PIN (cihazda tuzlu SHA-256 özeti saklanır) ve isteğe bağlı
// telefonun kilidiyle (parmak izi, yüz veya ekran kilidi) açma. Kilit ayarları yedeğe girmez.
import { storage, deviceAuth, deviceAuthAvailable } from './native.js';
import { icon, openSheet, snack } from './ui.js';

const KEY = 'paytrack_lock';
const RELOCK_MS = 30 * 1000;       // arka planda bu süreden uzun kalınca yeniden kilitlenir
const MAX_TRIES = 5;
const WAIT_MS = 30 * 1000;

export const LOCK = { enabled: false, salt: '', hash: '', len: 4, device: false, deviceAvailable: false };
let locked = false;
let hiddenAt = null;

export async function loadLock() {
  try {
    const d = JSON.parse((await storage.get(KEY)) || '{}');
    if (d.enabled && d.hash && d.salt) Object.assign(LOCK, { enabled: true, salt: d.salt, hash: d.hash, len: d.len || 4, device: !!d.device });
  } catch { /* kilit yok */ }
  LOCK.deviceAvailable = await deviceAuthAvailable();
}

const persist = () => storage.set(KEY, JSON.stringify(LOCK.enabled
  ? { enabled: true, salt: LOCK.salt, hash: LOCK.hash, len: LOCK.len, device: LOCK.device } : { enabled: false }));

async function digest(pin, salt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const newSalt = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
export const checkPin = async pin => (await digest(pin, LOCK.salt)) === LOCK.hash;

export const isLocked = () => locked;

// ── PIN tuş takımı ────────────────────────────────────
// opts: { title, sub, fixedLen, onPin(pin) → Promise<string|true>  (hata metni veya true), extra }
function mountPad(root, opts) {
  let pin = '';
  let busy = false;
  root.innerHTML = `
    <div class="pin">
      <div class="pin-ic">${icon('lock')}</div>
      <div class="pin-title">${opts.title}</div>
      <div class="pin-sub" data-sub>${opts.sub || ''}</div>
      <div class="pin-dots" data-dots></div>
      <div class="pin-pad">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join('')}
        ${opts.extra ? `<button type="button" data-k="extra" aria-label="${opts.extra.label}">${icon(opts.extra.icon)}</button>` : '<span></span>'}
        <button type="button" data-k="0">0</button>
        <button type="button" data-k="del" aria-label="Sil">${icon('backspace')}</button>
      </div>
      ${opts.fixedLen ? '' : '<button type="button" class="btn btn-primary pin-ok" data-k="ok" disabled>Devam</button>'}
      ${opts.footer || ''}
    </div>`;
  const dots = root.querySelector('[data-dots]');
  const sub = root.querySelector('[data-sub]');
  const okBtn = root.querySelector('[data-k="ok"]');
  const draw = () => {
    const n = opts.fixedLen || Math.max(4, pin.length);
    dots.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('');
    if (okBtn) okBtn.disabled = pin.length < 4;
  };
  const setSub = (txt, err) => { sub.textContent = txt; sub.classList.toggle('err', !!err); };
  async function submit() {
    if (busy) return;
    busy = true;
    const res = await opts.onPin(pin);
    busy = false;
    if (res !== true) {
      pin = '';
      draw();
      if (res) {
        setSub(res, true);
        dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake');
        if (navigator.vibrate) navigator.vibrate(60);
      }
    }
  }
  root.querySelector('.pin').addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (!b || busy) return;
    const k = b.dataset.k;
    if (k === 'del') pin = pin.slice(0, -1);
    else if (k === 'extra') { opts.extra.onTap(); return; }
    else if (k === 'ok') { if (pin.length >= 4) submit(); return; }
    else if (pin.length < 6) pin += k;
    draw();
    if (opts.fixedLen ? pin.length === opts.fixedLen : pin.length === 6) submit();
  });
  draw();
  return { setSub, reset: () => { pin = ''; draw(); } };
}

// ── Kilit ekranı ──────────────────────────────────────
let tries = 0;
let waitUntil = 0;

export function showLock() {
  if (!LOCK.enabled || locked) return Promise.resolve();
  locked = true;
  const el = document.getElementById('lockScreen');
  el.classList.remove('hidden');
  document.body.classList.add('locked');
  return new Promise(resolve => {
    const unlock = () => {
      locked = false;
      tries = 0;
      el.classList.add('hidden');
      el.innerHTML = '';
      document.body.classList.remove('locked');
      resolve();
    };
    const tryDevice = async () => {
      if (await deviceAuth('PayTrack kilidini aç', 'Parmak izi, yüz veya ekran kilidi')) unlock();
    };
    const useDevice = LOCK.device && LOCK.deviceAvailable;
    const pad = mountPad(el, {
      title: 'PayTrack kilitli',
      sub: `${LOCK.len} haneli PIN'inizi girin`,
      fixedLen: LOCK.len,
      extra: useDevice ? { icon: 'fingerprint', label: 'Telefon kilidiyle aç', onTap: tryDevice } : null,
      footer: `<button type="button" class="btn btn-text pin-forgot" data-forgot>PIN'i unuttum</button>`,
      onPin: async pin => {
        if (Date.now() < waitUntil) return `Çok fazla yanlış deneme. ${Math.ceil((waitUntil - Date.now()) / 1000)} sn bekleyin.`;
        if (await checkPin(pin)) { unlock(); return true; }
        tries++;
        if (tries >= MAX_TRIES) { waitUntil = Date.now() + WAIT_MS; tries = 0; return 'Çok fazla yanlış deneme. 30 sn bekleyin.'; }
        return `Yanlış PIN · ${MAX_TRIES - tries} deneme hakkı kaldı`;
      },
    });
    el.querySelector('[data-forgot]').addEventListener('click', () => {
      pad.setSub(useDevice
        ? 'Parmak izi düğmesiyle telefonunuzun kilidini kullanarak açabilirsiniz.'
        : 'PIN kurtarılamaz. Telefon kilidiyle açma kapalıysa tek yol uygulama verilerini silmektir; bu yüzden düzenli yedek alın.', !useDevice);
    });
    if (useDevice) setTimeout(tryDevice, 350);
  });
}

// Arka plandan dönüşte yeniden kilitle
export function onVisibility(hidden) {
  if (!LOCK.enabled) return;
  if (hidden) { hiddenAt = Date.now(); return; }
  if (hiddenAt && Date.now() - hiddenAt > RELOCK_MS) showLock();
  hiddenAt = null;
}

// ── Ayarlardan kurma / kapatma ────────────────────────
function pinSheet(title, opts) {
  const sheet = openSheet({ title, className: 'tall', body: '<div class="pin-host"></div>' });
  const pad = mountPad(sheet.el.querySelector('.pin-host'), { ...opts, title: opts.heading || title });
  return { sheet, pad };
}

export function setupLock(onDone) {
  let first = null;
  const { sheet, pad } = pinSheet('Uygulama kilidi', {
    heading: 'Yeni PIN belirleyin',
    sub: '4 ile 6 hane arasında bir PIN girin',
    onPin: async pin => {
      if (!first) {
        first = pin;
        pad.setSub('Onaylamak için PIN\'i tekrar girin');
        sheet.el.querySelector('.pin-title').textContent = 'PIN\'i tekrar girin';
        return '';
      }
      if (pin !== first) {
        first = null;
        sheet.el.querySelector('.pin-title').textContent = 'Yeni PIN belirleyin';
        return 'PIN\'ler eşleşmedi, baştan girin';
      }
      LOCK.salt = newSalt();
      LOCK.hash = await digest(pin, LOCK.salt);
      LOCK.len = pin.length;
      LOCK.enabled = true;
      LOCK.device = LOCK.deviceAvailable;
      await persist();
      sheet.close();
      snack(LOCK.device ? 'Kilit açık · parmak izi/telefon kilidiyle de açılabilir' : 'Uygulama kilidi açıldı');
      onDone?.();
      return true;
    },
  });
}

export function disableLock(onDone) {
  const { sheet } = pinSheet('Kilidi kapat', {
    heading: 'Mevcut PIN\'i girin',
    sub: 'Kilidi kapatmak için doğrulayın',
    fixedLen: LOCK.len,
    onPin: async pin => {
      if (!(await checkPin(pin))) return 'Yanlış PIN';
      Object.assign(LOCK, { enabled: false, salt: '', hash: '', device: false });
      await persist();
      sheet.close();
      snack('Uygulama kilidi kapatıldı');
      onDone?.();
      return true;
    },
  });
}

export async function setDeviceUnlock(on) {
  if (on && !(await deviceAuth('Telefon kilidiyle açmayı etkinleştir', 'Kimliğinizi doğrulayın'))) return false;
  LOCK.device = on;
  await persist();
  return true;
}
