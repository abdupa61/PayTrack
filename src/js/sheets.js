// Alt sayfalar: borç formu, borç detayı, dönem seçici, sıralama
import {
  S, findRecord, addRecord, updateRecord, deleteRecords, togglePaid, copyToNextMonth,
  periods, kalemSuggestions,
} from './store.js';
import { openSheet, icon } from './ui.js';
import { commit, refresh } from './actions.js';
import { statusOf } from './home.js';
import {
  MONTHS, escH, fmtTL, fmtDateLong, periodLabel, parseAmount, amountToInput,
  todayISO, isoFromDate, shiftPeriod,
} from './util.js';

// ── Borç formu ────────────────────────────────────────
function defaultDate() {
  const now = new Date();
  if (!S.period || (S.period.ay === now.getMonth() + 1 && S.period.yil === now.getFullYear())) return todayISO();
  const maxDay = new Date(S.period.yil, S.period.ay, 0).getDate();
  return isoFromDate(new Date(S.period.yil, S.period.ay - 1, Math.min(now.getDate(), maxDay)));
}

export function openForm(id = null) {
  const r = id ? findRecord(id) : null;
  if (id && !r) return;
  const tarih = r?.tarih || defaultDate();

  const body = `
    <form class="form" id="debtForm" novalidate autocomplete="off">
      <div class="field">
        <label for="fKalem">Kalem</label>
        <input id="fKalem" placeholder="Örn: Axess kredi kartı" value="${escH(r?.kalem || '')}" enterkeyhint="next" autocapitalize="words">
        <div class="suggest" id="kalemSuggest"></div>
        <div class="field-error" data-err="kalem"></div>
      </div>
      <div class="field">
        <label for="fTutar">Tutar</label>
        <div class="money-input sm">
          <input id="fTutar" inputmode="decimal" placeholder="0,00" value="${amountToInput(r?.tutar)}" enterkeyhint="done">
          <span>₺</span>
        </div>
        ${r ? '' : '<div class="field-hint">Taksitli borçlarda toplam tutarı girin</div>'}
        <div class="field-error" data-err="tutar"></div>
      </div>
      <div class="field">
        <label for="fTarih">Vade tarihi</label>
        <input type="date" id="fTarih" value="${tarih}">
        <div class="field-hint" id="periodHint"></div>
        <div class="field-error" data-err="tarih"></div>
      </div>
      ${r ? '' : `
      <div class="field">
        <label for="fTaksit">Taksit sayısı</label>
        <div class="stepper">
          <button type="button" data-step="-1" aria-label="Azalt">−</button>
          <input id="fTaksit" inputmode="numeric" value="1">
          <button type="button" data-step="1" aria-label="Artır">+</button>
        </div>
        <div class="field-hint" id="taksitHint"></div>
      </div>`}
      <label class="switch-row">
        <span><strong>Ödendi</strong><small>Bu borç ödendiyse işaretleyin</small></span>
        <input type="checkbox" id="fOdendi" class="switch" ${r?.odendi ? 'checked' : ''}>
      </label>
      <div class="field">
        <label for="fNotlar">Not <small>(isteğe bağlı)</small></label>
        <textarea id="fNotlar" rows="2" placeholder="Ek bilgi">${escH(r?.notlar || '')}</textarea>
      </div>
      <div class="form-actions">
        ${r ? `<button type="button" class="btn btn-tonal danger" id="fDelete">${icon('trash')} Sil</button>` : ''}
        <button type="submit" class="btn btn-primary grow">${r ? 'Değişiklikleri kaydet' : 'Borcu ekle'}</button>
      </div>
    </form>`;

  const sheet = openSheet({ title: r ? 'Borcu düzenle' : 'Yeni borç', body, className: 'tall' });
  const el = sheet.el;
  const q = sel => el.querySelector(sel);
  const fTarih = q('#fTarih'), fTutar = q('#fTutar'), fTaksit = q('#fTaksit');

  const taksitVal = () => Math.min(120, Math.max(1, parseInt(fTaksit?.value) || 1));

  // Dönem her zaman vade tarihinin ayıdır
  const periodOf = iso => {
    const [y, m] = iso.split('-').map(Number);
    return { ay: m, yil: y };
  };
  const validDate = () => /^\d{4}-\d{2}-\d{2}$/.test(fTarih.value);

  function updateHints() {
    const tutar = parseAmount(fTutar.value);
    const n = fTaksit ? taksitVal() : 1;
    const start = validDate() ? periodOf(fTarih.value) : null;
    q('#periodHint').textContent = start ? `${periodLabel(start.ay, start.yil)} dönemine eklenir` : '';
    if (!fTaksit) return;
    const th = q('#taksitHint');
    if (n <= 1) { th.textContent = 'Taksitsiz, tek ödeme'; return; }
    if (!start) { th.textContent = `${n} taksit`; return; }
    const end = shiftPeriod(start.ay, start.yil, n - 1);
    const aylik = Number.isFinite(tutar) && tutar > 0 ? `aylık ${fmtTL(Math.round(tutar / n * 100) / 100)} · ` : '';
    th.textContent = `${n} taksit · ${aylik}${periodLabel(start.ay, start.yil)} – ${periodLabel(end.ay, end.yil)}`;
  }

  fTarih.addEventListener('change', updateHints);
  fTarih.addEventListener('input', updateHints);
  fTutar.addEventListener('input', updateHints);
  fTaksit?.addEventListener('input', updateHints);
  el.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => {
    fTaksit.value = Math.min(120, Math.max(1, taksitVal() + +b.dataset.step));
    updateHints();
  }));
  q('#fKalem').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fTutar.focus(); } });

  // Daha önce kullanılan kalem adlarından öneriler (yazdıkça süzülür, dokununca doldurulur)
  const allKalem = kalemSuggestions();
  const fKalem = q('#fKalem');
  const sugBox = q('#kalemSuggest');
  function renderSuggest() {
    const v = fKalem.value.trim().toLocaleLowerCase('tr');
    const list = allKalem
      .filter(k => { const l = k.toLocaleLowerCase('tr'); return l !== v && (!v || l.includes(v)); })
      .sort((a, b) => (b.toLocaleLowerCase('tr').startsWith(v) ? 1 : 0) - (a.toLocaleLowerCase('tr').startsWith(v) ? 1 : 0))
      .slice(0, 8);
    sugBox.innerHTML = list.map(k => `<button type="button" class="sug-chip" data-k="${escH(k)}">${escH(k)}</button>`).join('');
  }
  sugBox.addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    fKalem.value = b.dataset.k;
    renderSuggest();
    fTutar.focus();
  });
  fKalem.addEventListener('input', renderSuggest);
  if (!r) renderSuggest();
  updateHints();

  q('#fDelete')?.addEventListener('click', () => {
    sheet.close();
    deleteWithUndo([r.id]);
  });

  q('#debtForm').addEventListener('submit', async e => {
    e.preventDefault();
    el.querySelectorAll('[data-err]').forEach(x => { x.textContent = ''; });
    const data = {
      kalem: q('#fKalem').value.trim(),
      tutar: parseAmount(fTutar.value),
      tarih: fTarih.value,
      notlar: q('#fNotlar').value.trim(),
      odendi: q('#fOdendi').checked,
    };
    const errs = {};
    if (!data.kalem) errs.kalem = 'Kalem adı girin';
    if (!Number.isFinite(data.tutar) || data.tutar <= 0) errs.tutar = 'Geçerli bir tutar girin';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.tarih)) errs.tarih = 'Vade tarihi seçin';
    if (Object.keys(errs).length) {
      Object.entries(errs).forEach(([k, v]) => { q(`[data-err="${k}"]`).textContent = v; });
      const first = q(`[data-err="${Object.keys(errs)[0]}"]`);
      first?.closest('.field')?.querySelector('input,select')?.focus();
      return;
    }
    const p = periodOf(data.tarih);
    data.donem_ay = p.ay;
    data.donem_yil = p.yil;
    const taksit = fTaksit ? taksitVal() : 1;
    sheet.close();
    if (r) {
      await commit(() => updateRecord(r.id, data), { message: 'Borç güncellendi', undo: true });
    } else {
      await commit(() => addRecord(data, taksit), {
        message: n => n > 1 ? `${n} taksit eklendi` : 'Borç eklendi', undo: true,
      });
    }
  });

  if (!r) setTimeout(() => q('#fKalem').focus(), 320);
}

// ── Silme (geri alınabilir) ───────────────────────────
export function deleteWithUndo(ids) {
  const one = ids.length === 1 ? findRecord(ids[0]) : null;
  return commit(() => deleteRecords(ids), {
    message: one ? `"${one.kalem}" silindi` : `${ids.length} kayıt silindi`,
    undo: true,
    duration: 8000,
  });
}

export function togglePaidWithUndo(id) {
  return commit(() => togglePaid(id), {
    message: r => r?.odendi ? 'Ödendi olarak işaretlendi' : 'Ödenmedi olarak işaretlendi',
    undo: true,
  });
}

// ── Borç detayı ───────────────────────────────────────
export function openDetail(id) {
  const r = findRecord(id);
  if (!r) return;
  const { chip } = statusOf(r);
  const sheet = openSheet({
    body: `
      <div class="detail">
        <div class="detail-head">
          <div class="detail-title">${escH(r.kalem)}</div>
          <div class="detail-amount">${fmtTL(r.tutar)}</div>
          <div class="detail-chips">${chip || '<span class="chip">Bekliyor</span>'}</div>
        </div>
        <div class="detail-rows">
          <div class="drow">${icon('calendar')}<span>Vade</span><strong>${fmtDateLong(r.tarih)}</strong></div>
          ${r.tarih.startsWith(`${r.donem_yil}-${String(r.donem_ay).padStart(2, '0')}`) ? '' : `<div class="drow">${icon('layers')}<span>Dönem</span><strong>${periodLabel(r.donem_ay, r.donem_yil)}</strong></div>`}
          ${r.notlar.trim() ? `<div class="drow drow-note">${icon('note')}<span>Not</span><p>${escH(r.notlar)}</p></div>` : ''}
        </div>
        <button class="btn ${r.odendi ? 'btn-tonal' : 'btn-success'} btn-block" data-d="toggle">
          ${icon(r.odendi ? 'undo' : 'check')} ${r.odendi ? 'Ödenmedi olarak işaretle' : 'Ödendi olarak işaretle'}
        </button>
        <div class="detail-actions">
          <button data-d="edit">${icon('edit')}<span>Düzenle</span></button>
          <button data-d="copy">${icon('copy')}<span>Sonraki aya kopyala</span></button>
          <button data-d="delete" class="danger">${icon('trash')}<span>Sil</span></button>
        </div>
      </div>`,
  });
  sheet.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-d]');
    if (!b) return;
    const act = b.dataset.d;
    sheet.close();
    if (act === 'toggle') togglePaidWithUndo(id);
    if (act === 'edit') setTimeout(() => openForm(id), 120);
    if (act === 'delete') deleteWithUndo([id]);
    if (act === 'copy') {
      commit(() => copyToNextMonth(id), {
        message: k => k ? `${periodLabel(k.donem_ay, k.donem_yil)} dönemine kopyalandı` : '', undo: true,
      });
    }
  });
}

// ── Dönem seçici ──────────────────────────────────────
export function openPeriodPicker() {
  const now = new Date();
  const cur = { ay: now.getMonth() + 1, yil: now.getFullYear() };
  const isSel = p => p ? (S.period && S.period.ay === p.ay && S.period.yil === p.yil) : !S.period;
  const list = periods();
  const hasCur = list.some(p => p.ay === cur.ay && p.yil === cur.yil);

  const item = (p, title, sub, right, extraCls = '') => `
    <button class="list-item ${isSel(p) ? 'active' : ''} ${extraCls}" data-p="${p ? `${p.ay}-${p.yil}` : 'all'}">
      <span class="li-text"><strong>${title}</strong><small>${sub}</small></span>
      <span class="li-right">${right}</span>
    </button>`;

  let currentYear = null;
  const rows = list.map(p => {
    let head = '';
    if (p.yil !== currentYear) { currentYear = p.yil; head = `<div class="list-head">${p.yil}</div>`; }
    const isCur = p.ay === cur.ay && p.yil === cur.yil;
    return head + item(p, `${MONTHS[p.ay]}${isCur ? ' <em>bu ay</em>' : ''}`,
      `${p.adet} borç · ${p.bekleyenAdet ? p.bekleyenAdet + ' bekleyen' : 'tamamı ödendi'}`,
      p.bekleyen > 0 ? `<span class="amt-pending">${fmtTL(p.bekleyen)}</span>` : `<span class="amt-done">${icon('check')}</span>`);
  }).join('');

  const sheet = openSheet({
    title: 'Dönem seç',
    className: 'tall',
    body: `<div class="list">
      ${item(null, 'Tüm dönemler', `${S.records.length} kayıt`, icon('layers'))}
      ${hasCur ? '' : item(cur, `${periodLabel(cur.ay, cur.yil)} <em>bu ay</em>`, 'Henüz kayıt yok', '')}
      ${rows}
    </div>`,
  });
  sheet.el.addEventListener('click', e => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    if (b.dataset.p === 'all') S.period = null;
    else { const [ay, yil] = b.dataset.p.split('-').map(Number); S.period = { ay, yil }; }
    sheet.close();
    refresh();
  });
}

// ── Sıralama ──────────────────────────────────────────
const SORTS = [
  { col: 'tarih', dir: 'asc', label: 'Vade tarihi', sub: 'En yakından en uzağa' },
  { col: 'tarih', dir: 'desc', label: 'Vade tarihi', sub: 'En uzaktan en yakına' },
  { col: 'tutar', dir: 'desc', label: 'Tutar', sub: 'Yüksekten düşüğe' },
  { col: 'tutar', dir: 'asc', label: 'Tutar', sub: 'Düşükten yükseğe' },
  { col: 'kalem', dir: 'asc', label: 'Kalem adı', sub: 'A → Z' },
  { col: 'kalem', dir: 'desc', label: 'Kalem adı', sub: 'Z → A' },
];

export function openSortSheet() {
  const sheet = openSheet({
    title: 'Sırala',
    body: `<div class="list">${SORTS.map((s, i) => {
      const on = S.sort.col === s.col && S.sort.dir === s.dir;
      return `<button class="list-item ${on ? 'active' : ''}" data-sort="${i}">
        <span class="li-text"><strong>${s.label}</strong><small>${s.sub}</small></span>
        <span class="li-right">${on ? icon('check') : ''}</span>
      </button>`;
    }).join('')}</div>`,
  });
  sheet.el.addEventListener('click', e => {
    const b = e.target.closest('[data-sort]');
    if (!b) return;
    const s = SORTS[+b.dataset.sort];
    S.sort = { col: s.col, dir: s.dir };
    sheet.close();
    refresh();
  });
}
