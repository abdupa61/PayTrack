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
