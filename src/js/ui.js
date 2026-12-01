// Ortak arayüz parçaları: ikonlar, alt sayfalar (bottom sheet), onay penceresi, snackbar
import { escH } from './util.js';

const ICONS = {
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  chart: '<path d="M3 3v18h18"/><path d="M8 17v-6M13 17V7M18 17v-3"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>',
  chevR: '<path d="m9 18 6-6-6-6"/>',
  chevD: '<path d="m6 9 6 6 6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  sort: '<path d="m3 16 4 4 4-4M7 20V4M21 8l-4-4-4 4M17 4v16"/>',
  edit: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  selectAll: '<path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1Z"/>',
  coin: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4M16.71 13.88l.7.71-2.82 2.82"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  bank: '<path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3"/>',
  bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/>',
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 22V12h6v10"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
  landmark: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  dots: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  fingerprint: '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4M14 13.12c0 2.38 0 6.38-1 8.88M17.29 21.02c.12-.6.43-2.3.5-3.02M2 12a10 10 0 0 1 18-6M2 16h.01M21.8 16c.2-2 .131-5.354 0-6M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2M8.65 22c.21-.66.45-1.32.57-2M9 6.8a6 6 0 0 1 9 5.2v2"/>',
  hand: '<path d="M11 14h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16"/><path d="m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9M2 15l6 6"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2Z"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  income: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  backspace: '<path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Z"/><path d="m18 9-6 6M12 9l6 6"/>',
  tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z"/><circle cx="7.5" cy="7.5" r=".5"/>',
};

export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

// ── Alt sayfalar ──────────────────────────────────────
const stack = [];
let scrim;

function updateScrim() {
  if (!scrim) {
    scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.addEventListener('click', () => closeTop());
    document.body.appendChild(scrim);
  }
  scrim.classList.toggle('show', stack.length > 0);
  document.body.classList.toggle('no-scroll', stack.length > 0);
}

export function openSheet({ title = '', body = '', className = '', onMount, onClose } = {}) {
  const el = document.createElement('div');
  el.className = `sheet ${className}`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `
    ${className.includes('dialog') ? '' : '<div class="sheet-handle"></div>'}
    ${title ? `<div class="sheet-header"><h2>${title}</h2>
      <button class="icon-btn" data-sheet-close aria-label="Kapat">${icon('x')}</button></div>` : ''}
    <div class="sheet-body">${body}</div>`;
  const entry = { el, onClose };
  el.addEventListener('click', e => { if (e.target.closest('[data-sheet-close]')) closeSheet(entry); });
  stack.push(entry);
  updateScrim();
  document.body.appendChild(el);
  el.style.zIndex = 100 + stack.length * 2;
  scrim.style.zIndex = 99 + stack.length * 2;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
  // Klavye açılınca odaklanan alan görünür kalsın
  el.addEventListener('focusin', e => {
    if (!e.target.matches('input, textarea, select')) return;
    setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
  });
  onMount?.(el);
  return { el, close: () => closeSheet(entry) };
}

export function closeSheet(entry) {
  const i = stack.indexOf(entry);
  if (i === -1) return;
  stack.splice(i, 1);
  const { el } = entry;
  el.classList.remove('open');
  const remove = () => el.remove();
  el.addEventListener('transitionend', remove, { once: true });
  setTimeout(remove, 400);
  if (scrim) scrim.style.zIndex = 99 + stack.length * 2;
  updateScrim();
  if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur();
  entry.onClose?.();
}

export function closeTop() {
  if (!stack.length) return false;
  closeSheet(stack[stack.length - 1]);
  return true;
}
export const hasOpenSheet = () => stack.length > 0;

export function confirmDialog({ title, message, confirmText = 'Tamam', cancelText = 'Vazgeç', danger = false }) {
  return new Promise(resolve => {
    let ok = false;
    const s = openSheet({
      className: 'dialog',
      body: `
        <h2 class="dialog-title">${escH(title)}</h2>
        ${message ? `<p class="dialog-msg">${message}</p>` : ''}
        <div class="dialog-actions">
          <button class="btn btn-text" data-sheet-close>${cancelText}</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${confirmText}</button>
        </div>`,
      onClose: () => resolve(ok),
    });
    s.el.querySelector('[data-confirm]').addEventListener('click', () => { ok = true; s.close(); });
  });
}

// Birden fazla seçenekli pencere. Dönüş: seçilen value veya null (vazgeç)
export function choiceDialog({ title, message = '', options, cancelText = 'Vazgeç' }) {
  return new Promise(resolve => {
    let val = null;
    const s = openSheet({
      className: 'dialog',
      body: `
        <h2 class="dialog-title">${escH(title)}</h2>
        ${message ? `<p class="dialog-msg">${message}</p>` : ''}
        <div class="choice-list">
          ${options.map((o, i) => `<button class="choice ${o.danger ? 'danger' : ''}" data-i="${i}">
            <strong>${escH(o.label)}</strong>${o.sub ? `<small>${escH(o.sub)}</small>` : ''}</button>`).join('')}
        </div>
        <div class="dialog-actions"><button class="btn btn-text" data-sheet-close>${cancelText}</button></div>`,
      onClose: () => resolve(val),
    });
    s.el.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => {
      val = options[+b.dataset.i].value;
      s.close();
    }));
  });
}

// Tek alanlı giriş penceresi. validate(value) hata metni ya da '' döndürür. Dönüş: değer veya null
export function inputDialog({ title, message = '', value = '', placeholder = '', suffix = '', inputmode = 'decimal', confirmText = 'Kaydet', validate }) {
  return new Promise(resolve => {
    let val = null;
    const s = openSheet({
      className: 'dialog',
      body: `
        <h2 class="dialog-title">${escH(title)}</h2>
        ${message ? `<p class="dialog-msg">${message}</p>` : ''}
        <form class="form dialog-form" novalidate autocomplete="off">
          <div class="money-input sm"><input id="dlgInput" inputmode="${inputmode}" placeholder="${escH(placeholder)}" value="${escH(value)}">${suffix ? `<span>${escH(suffix)}</span>` : ''}</div>
          <div class="field-error" id="dlgErr"></div>
          <div class="dialog-actions">
            <button type="button" class="btn btn-text" data-sheet-close>Vazgeç</button>
            <button type="submit" class="btn btn-primary">${confirmText}</button>
          </div>
        </form>`,
      onClose: () => resolve(val),
    });
    const input = s.el.querySelector('#dlgInput');
    s.el.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      const err = validate ? validate(input.value) : '';
      if (err) { s.el.querySelector('#dlgErr').textContent = err; input.focus(); return; }
      val = input.value;
      s.close();
    });
    setTimeout(() => input.focus(), 250);
  });
}

// ── Snackbar ──────────────────────────────────────────
let snackTimer;
export function snack(msg, { action, onAction, type = 'info', duration } = {}) {
  const box = document.getElementById('snackbar');
  box.innerHTML = `<span class="snack-msg">${escH(msg)}</span>
    ${action ? `<button class="snack-action">${escH(action)}</button>` : ''}`;
  box.className = `snackbar show snack-${type}`;
  document.body.classList.add('has-snack');
  if (action) {
    box.querySelector('.snack-action').addEventListener('click', () => { hideSnack(); onAction?.(); });
  }
  clearTimeout(snackTimer);
  snackTimer = setTimeout(hideSnack, duration || (action ? 5000 : 3000));
}
export function hideSnack() {
  document.getElementById('snackbar').classList.remove('show');
  document.body.classList.remove('has-snack');
}
