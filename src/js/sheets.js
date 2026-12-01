// Alt sayfalar: borç formu, borç detayı, dönem seçici, sıralama
import {
  S, findRecord, findRule, addRecord, updateRecord, deleteRecords, togglePaid, copyToNextMonth,
  periods, kalemSuggestions, lastCategoryFor, groupMembers, groupTargets, updateGroup,
  updateRuleFrom, stopRule, addPayment, removePayment, paidOf, remainingOf, partialSum,
} from './store.js';
import { openSheet, icon, choiceDialog, inputDialog, confirmDialog } from './ui.js';
import { commit, refresh } from './actions.js';
import { statusOf } from './home.js';
import { CATEGORIES, categoryOf, catKeyOf, guessCategory } from './categories.js';
import {
  MONTHS, escH, fmtTL, fmtDateLong, fmtDateShort, periodLabel, parseAmount, amountToInput,
  todayISO, isoFromDate, shiftPeriod, baseKalem,
} from './util.js';

// ── Borç formu ────────────────────────────────────────
function defaultDate() {
  const now = new Date();
  if (!S.period || (S.period.ay === now.getMonth() + 1 && S.period.yil === now.getFullYear())) return todayISO();
  const maxDay = new Date(S.period.yil, S.period.ay, 0).getDate();
  return isoFromDate(new Date(S.period.yil, S.period.ay - 1, Math.min(now.getDate(), maxDay)));
}

const catChips = sel => CATEGORIES.map(c =>
  `<button type="button" class="cat-chip ${c.key === sel ? 'active' : ''}" data-cat="${c.key}" style="--c:${c.renk}">${icon(c.ic)}<span>${c.ad}</span></button>`).join('');

export function openForm(id = null) {
  const r = id ? findRecord(id) : null;
  if (id && !r) return;
  const tarih = r?.tarih || defaultDate();
  const members = r ? groupMembers(r) : [];
  const isGroup = members.length > 1;
  const rule = r?.tekrar != null ? findRule(r.tekrar) : null;
  let kategori = r ? catKeyOf(r) : null;   // yeni kayıtta kalem yazıldıkça tahmin edilir
  let catTouched = !!r?.kategori;
  let scope = 'one';

  const body = `
    <form class="form" id="debtForm" novalidate autocomplete="off">
      <div class="field">
        <label for="fKalem">Kalem</label>
        <input id="fKalem" placeholder="Örn: Axess kredi kartı" value="${escH(r?.kalem || '')}" enterkeyhint="next" autocapitalize="words">
        <div class="suggest" id="kalemSuggest"></div>
        <div class="field-error" data-err="kalem"></div>
      </div>
      <div class="field">
        <label for="fTutar">${isGroup ? 'Taksit tutarı' : 'Tutar'}</label>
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
      <div class="field">
        <label>Kategori</label>
        <div class="cat-chips" id="fKat">${catChips(kategori)}</div>
      </div>
      ${r ? '' : `
      <div class="field" id="taksitField">
        <label for="fTaksit">Taksit sayısı</label>
        <div class="stepper">
          <button type="button" data-step="-1" aria-label="Azalt">−</button>
          <input id="fTaksit" inputmode="numeric" value="1">
          <button type="button" data-step="1" aria-label="Artır">+</button>
        </div>
        <div class="field-hint" id="taksitHint"></div>
      </div>
      <label class="switch-row" id="tekrarRow">
        <span><strong>Her ay tekrarla</strong><small>Kira, aidat, abonelik gibi düzenli ödemeler her ay kendiliğinden eklenir</small></span>
        <input type="checkbox" id="fTekrar" class="switch">
      </label>`}
      ${isGroup ? `
      <div class="field">
        <label>Değişiklikler hangi taksitlere uygulansın?</label>
        <div class="segmented full" id="fScope">
          <button type="button" data-scope="one" class="active">Yalnız bu</button>
          <button type="button" data-scope="next">Bu ve sonrakiler</button>
          <button type="button" data-scope="all">Tümü (${members.length})</button>
        </div>
        <div class="field-hint">"Ödendi" durumu yalnızca bu taksitte değişir.</div>
      </div>` : ''}
      ${rule ? `
      <label class="switch-row">
        <span><strong>Sonraki aylara da uygula</strong><small>Düzenli borcun tutarı, adı ve günü bundan sonraki aylar için de değişir</small></span>
        <input type="checkbox" id="fRuleApply" class="switch" checked>
      </label>` : ''}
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
  const fTarih = q('#fTarih'), fTutar = q('#fTutar'), fTaksit = q('#fTaksit'), fTekrar = q('#fTekrar');
  const fKalem = q('#fKalem');

  const taksitVal = () => Math.min(120, Math.max(1, parseInt(fTaksit?.value) || 1));
  const periodOf = iso => { const [y, m] = iso.split('-').map(Number); return { ay: m, yil: y }; };
  const validDate = () => /^\d{4}-\d{2}-\d{2}$/.test(fTarih.value);

  function setCategory(key, touched) {
    kategori = key;
    if (touched) catTouched = true;
    el.querySelectorAll('#fKat [data-cat]').forEach(b => b.classList.toggle('active', b.dataset.cat === key));
  }
  q('#fKat').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (b) setCategory(b.dataset.cat, true);
  });
  function autoCategory() {
    if (catTouched || r) return;
    const v = fKalem.value.trim();
    setCategory(v ? (lastCategoryFor(v) || guessCategory(v)) : null, false);
  }

  function updateHints() {
    const tutar = parseAmount(fTutar.value);
    const n = fTaksit ? taksitVal() : 1;
    const start = validDate() ? periodOf(fTarih.value) : null;
    q('#periodHint').textContent = start ? `${periodLabel(start.ay, start.yil)} dönemine eklenir` : '';
    if (!fTaksit) return;
    q('#tekrarRow').classList.toggle('hidden', n > 1);
    q('#taksitField').classList.toggle('hidden', !!fTekrar?.checked);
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
  fTekrar?.addEventListener('change', updateHints);
  el.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => {
    fTaksit.value = Math.min(120, Math.max(1, taksitVal() + +b.dataset.step));
    updateHints();
  }));
  q('#fScope')?.addEventListener('click', e => {
    const b = e.target.closest('[data-scope]');
    if (!b) return;
    scope = b.dataset.scope;
    el.querySelectorAll('#fScope button').forEach(x => x.classList.toggle('active', x === b));
  });
  fKalem.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fTutar.focus(); } });

  // Daha önce kullanılan kalem adlarından öneriler (yazdıkça süzülür, dokununca doldurulur)
  const allKalem = kalemSuggestions();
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
    autoCategory();
    fTutar.focus();
  });
  fKalem.addEventListener('input', () => { renderSuggest(); autoCategory(); });
  if (!r) renderSuggest();
  updateHints();

  q('#fDelete')?.addEventListener('click', async () => {
    sheet.close();
    deleteRecordFlow(r.id);
  });

  q('#debtForm').addEventListener('submit', async e => {
    e.preventDefault();
    el.querySelectorAll('[data-err]').forEach(x => { x.textContent = ''; });
    const data = {
      kalem: fKalem.value.trim(),
      tutar: parseAmount(fTutar.value),
      tarih: fTarih.value,
      notlar: q('#fNotlar').value.trim(),
      odendi: q('#fOdendi').checked,
      kategori: kategori || undefined,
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
    const tekrar = !!fTekrar?.checked && taksit <= 1;
    const applyRule = !!q('#fRuleApply')?.checked;
    sheet.close();
    if (r && isGroup && scope !== 'one') {
      await commit(() => updateGroup(r, data, scope), { message: n => `${n} taksit güncellendi`, undo: true });
    } else if (r) {
      await commit(() => {
        updateRecord(r.id, data);
        return rule && applyRule ? updateRuleFrom(findRecord(r.id), data) : 0;
      }, { message: n => (n ? `Borç ve sonraki ${n} ay güncellendi` : 'Borç güncellendi'), undo: true });
    } else {
      await commit(() => addRecord(data, taksit, { tekrar }), {
        message: n => (n > 1 ? `${n} taksit eklendi` : tekrar ? 'Düzenli borç eklendi · her ay tekrarlanacak' : 'Borç eklendi'),
        undo: true,
      });
    }
  });

  if (!r) setTimeout(() => fKalem.focus(), 320);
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

// Taksitli borçta hangi taksitlerin silineceğini sorar
export async function deleteRecordFlow(id) {
  const r = findRecord(id);
  if (!r) return;
  const members = groupMembers(r);
  if (members.length > 1) {
    const next = groupTargets(r, 'next').length;
    const scope = await choiceDialog({
      title: 'Hangi taksitler silinsin?',
      message: `"${escH(baseKalem(r.kalem))}" ${members.length} taksitten oluşuyor.`,
      options: [
        { value: 'one', label: 'Yalnızca bu taksit', danger: true },
        ...(next > 1 && next < members.length ? [{ value: 'next', label: `Bu ve sonraki taksitler (${next})`, danger: true }] : []),
        { value: 'all', label: `Tüm taksitler (${members.length})`, danger: true },
      ],
    });
    if (!scope) return;
    deleteWithUndo(groupTargets(r, scope).map(x => x.id));
    return;
  }
  deleteWithUndo([id]);
}

export function togglePaidWithUndo(id) {
  return commit(() => togglePaid(id), {
    message: r => (r?.odendi ? 'Ödendi olarak işaretlendi' : 'Ödenmedi olarak işaretlendi'),
    undo: true,
  });
}

async function partialPaymentFlow(id) {
  const r = findRecord(id);
  if (!r) return;
  const kalan = remainingOf(r);
  const v = await inputDialog({
    title: 'Kısmi ödeme',
    message: `${escH(r.kalem)} · kalan <b>${fmtTL(kalan)}</b>`,
    placeholder: '0,00',
    suffix: '₺',
    confirmText: 'Ödemeyi ekle',
    validate: s => {
      const n = parseAmount(s);
      if (!(n > 0)) return 'Geçerli bir tutar girin';
      if (n > kalan + 0.005) return `En fazla ${fmtTL(kalan)} girebilirsiniz`;
      return '';
    },
  });
  if (v == null) return;
  const n = parseAmount(v);
  commit(() => addPayment(id, n), {
    message: x => (x?.odendi ? 'Borç tamamen ödendi' : `${fmtTL(n)} ödeme eklendi · kalan ${fmtTL(remainingOf(x))}`),
    undo: true,
  });
}

async function stopRuleFlow(r) {
  const later = S.records.filter(x => x.tekrar === r.tekrar && !x.odendi && x.tarih > r.tarih
    && (x.donem_yil * 12 + x.donem_ay) > (r.donem_yil * 12 + r.donem_ay)).length;
  const ok = await confirmDialog({
    title: 'Tekrar durdurulsun mu?',
    message: `"${escH(r.kalem)}" bundan sonra her ay eklenmeyecek.${later ? ` Sonraki aylara eklenmiş ödenmemiş <b>${later}</b> kayıt da silinecek.` : ''} Bu ayın kaydı kalır.`,
    confirmText: 'Durdur', danger: true,
  });
  if (!ok) return;
  commit(() => stopRule(r.tekrar, r.tarih), { message: 'Düzenli borç durduruldu', undo: true });
}

// ── Borç detayı ───────────────────────────────────────
export function openDetail(id) {
  const r = findRecord(id);
  if (!r) return;
  const { chip } = statusOf(r);
  const cat = categoryOf(catKeyOf(r));
  const members = groupMembers(r);
  const rule = r.tekrar != null ? findRule(r.tekrar) : null;
  const paid = paidOf(r);
  const partial = partialSum(r);
  const kalan = remainingOf(r);
  const groupInfo = members.length > 1 ? (() => {
    const idx = members.indexOf(r) + 1;
    const toplam = members.reduce((s, x) => s + x.tutar, 0);
    const odenen = members.reduce((s, x) => s + paidOf(x), 0);
    return `<div class="drow">${icon('layers')}<span>Taksit</span><strong>${idx}/${members.length} · kalan ${fmtTL(toplam - odenen)}</strong></div>`;
  })() : '';
  const payments = r.odemeler?.length ? `
    <div class="pay-list">
      <div class="pay-head"><span>Kısmi ödemeler</span><b>${fmtTL(partial)}</b></div>
      ${r.odemeler.map((p, i) => `<div class="pay-row"><span>${fmtDateShort(p.tarih)}</span><strong>${fmtTL(p.tutar)}</strong>
        <button class="icon-btn" data-d="rmpay" data-i="${i}" aria-label="Ödemeyi sil">${icon('x')}</button></div>`).join('')}
    </div>` : '';

  const sheet = openSheet({
    body: `
      <div class="detail">
        <div class="detail-head">
          <div class="detail-title">${escH(r.kalem)}</div>
          <div class="detail-amount">${fmtTL(r.tutar)}</div>
          <div class="detail-chips">${chip || '<span class="chip">Bekliyor</span>'}${!r.odendi && partial > 0 ? `<span class="chip chip-soon">Kalan ${fmtTL(kalan)}</span>` : ''}</div>
          ${!r.odendi && partial > 0 ? `<div class="progress detail-progress"><div class="progress-fill ok" style="width:${paid / r.tutar * 100}%"></div></div>` : ''}
        </div>
        <div class="detail-rows">
          <div class="drow">${icon('calendar')}<span>Vade</span><strong>${fmtDateLong(r.tarih)}</strong></div>
          ${r.tarih.startsWith(`${r.donem_yil}-${String(r.donem_ay).padStart(2, '0')}`) ? '' : `<div class="drow">${icon('layers')}<span>Dönem</span><strong>${periodLabel(r.donem_ay, r.donem_yil)}</strong></div>`}
          <div class="drow">${icon(cat.ic)}<span>Kategori</span><strong>${cat.ad}</strong></div>
          ${groupInfo}
          ${rule ? `<div class="drow">${icon('repeat')}<span>Tekrar</span><strong>Her ayın ${rule.gun}. günü${rule.bitis ? ' · durduruldu' : ''}</strong></div>` : ''}
          ${r.odendi && r.odeme_tarihi ? `<div class="drow">${icon('check')}<span>Ödeme tarihi</span><strong>${fmtDateLong(r.odeme_tarihi)}</strong></div>` : ''}
          ${r.notlar.trim() ? `<div class="drow drow-note">${icon('note')}<span>Not</span><p>${escH(r.notlar)}</p></div>` : ''}
        </div>
        ${payments}
        <button class="btn ${r.odendi ? 'btn-tonal' : 'btn-success'} btn-block" data-d="toggle">
          ${icon(r.odendi ? 'undo' : 'check')} ${r.odendi ? 'Ödenmedi olarak işaretle' : (partial > 0 ? 'Kalanı ödedim' : 'Ödendi olarak işaretle')}
        </button>
        ${r.odendi ? '' : `<button class="btn btn-tonal btn-block" data-d="partial">${icon('income')} Kısmi ödeme ekle</button>`}
        <div class="detail-actions">
          <button data-d="edit">${icon('edit')}<span>Düzenle</span></button>
          ${rule && !rule.bitis
            ? `<button data-d="stop">${icon('repeat')}<span>Tekrarı durdur</span></button>`
            : `<button data-d="copy">${icon('copy')}<span>Sonraki aya kopyala</span></button>`}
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
    if (act === 'partial') setTimeout(() => partialPaymentFlow(id), 120);
    if (act === 'rmpay') commit(() => removePayment(id, +b.dataset.i), { message: 'Ödeme silindi', undo: true });
    if (act === 'edit') setTimeout(() => openForm(id), 120);
    if (act === 'delete') deleteRecordFlow(id);
    if (act === 'stop') stopRuleFlow(r);
    if (act === 'copy') {
      commit(() => copyToNextMonth(id), {
        message: k => (k ? `${periodLabel(k.donem_ay, k.donem_yil)} dönemine kopyalandı` : ''), undo: true,
      });
    }
  });
}

// ── Dönem seçici ──────────────────────────────────────
export function openPeriodPicker() {
  const now = new Date();
  const cur = { ay: now.getMonth() + 1, yil: now.getFullYear() };
  const isSel = p => (p ? (S.period && S.period.ay === p.ay && S.period.yil === p.yil) : !S.period);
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
