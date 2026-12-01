// Bütçe ekranı: elimdeki para (+ isteğe bağlı altın/döviz varlıkları) ve dönem içinde gelecek
// gelirlerle, seçili dönemin (ve önceki aylardan kalan gecikmiş) bekleyen borçlarını karşılaştırır.
import { S, planBudget, saveBudgetOpts, saveIncome, deleteIncome } from './store.js';
import { valueOf } from './assets.js';
import { icon, openSheet } from './ui.js';
import { commit } from './actions.js';
import { escH, fmtTL, fmtDateShort, periodLabel, parseAmount, amountToInput, daysUntil } from './util.js';

const $ = id => document.getElementById(id);

export function holdingsValue() {
  let total = 0;
  let missing = false;
  S.holdings.filter(h => h.tur === 'varlik').forEach(h => {
    const v = valueOf(S.rates, h);
    if (v == null) missing = true; else total += v;
  });
  return { total, missing, count: S.holdings.filter(h => h.tur === 'varlik').length };
}

export function renderBudget() {
  const input = $('nakitInput');
  if (document.activeElement !== input) input.value = S.nakit || '';
  renderBudgetResult();
}

function optRow(id, title, sub, on) {
  return `<label class="opt-row"><span><strong>${title}</strong><small>${sub}</small></span>
    <input type="checkbox" class="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
}

function renderOpts() {
  const hv = holdingsValue();
  const rows = [];
  if (S.period) {
    rows.push(optRow('optGecikmis', 'Gecikmiş borçları dahil et', 'Önceki aylardan kalan, vadesi geçmiş ödemeler', S.budget.gecikmis));
  }
  if (hv.count) {
    rows.push(optRow('optVarlik', 'Altın/döviz varlıklarımı dahil et',
      S.rates || S.holdings.every(h => h.kod === 'TRY')
        ? `Bugünkü alış fiyatıyla ${fmtTL(hv.total)}${hv.missing ? ' (bazı kurlar eksik)' : ''}` : 'Kurlar alınınca hesaplanır',
      S.budget.varlik));
  }
  $('budgetOpts').innerHTML = rows.length ? `<div class="opt-list">${rows.join('')}</div>` : '';
}

function renderIncomes() {
  const list = [...S.incomes].sort((a, b) => a.gun - b.gun);
  $('budgetIncomes').innerHTML = `<div class="card">
    <div class="card-title">Aylık gelirler <small>maaş, kira geliri vb.</small></div>
    ${list.length ? `<div class="plan-list">${list.map(x => `
      <button class="plan-item" data-action="income-edit" data-id="${x.id}">
        <span class="inc-ic">${icon('income')}</span>
        <span class="plan-text"><strong>${escH(x.ad)}</strong><small>Her ayın ${x.gun}. günü</small></span>
        <span class="plan-right"><strong class="c-green">+${fmtTL(x.tutar)}</strong></span>
      </button>`).join('')}</div>` : '<p class="hint" style="margin-top:0">Gelirlerinizi ekleyin; bütçe, maaş gününe göre hangi borcu ne zaman ödeyebileceğinizi gösterir.</p>'}
    <button class="btn btn-tonal btn-block" data-action="income-add" style="margin-top:10px">${icon('plus')} Gelir ekle</button>
  </div>`;
}

export function renderBudgetResult() {
  const scope = S.period ? `${periodLabel(S.period.ay, S.period.yil)} dönemindeki` : 'Tüm dönemlerdeki';
  $('budgetHint').textContent = `${scope} bekleyen borçlarla karşılaştırılır. Dönemi üstten değiştirebilirsiniz.`;
  renderOpts();
  renderIncomes();

  const nakit = Math.max(0, parseAmount(S.nakit) || 0);
  const hv = holdingsValue();
  const extra = S.budget.varlik ? hv.total : 0;
  const cash = nakit + extra;
  const plan = planBudget({
    records: S.records, period: S.period, cash, incomes: S.incomes, includeOverdue: S.budget.gecikmis,
  });
  const hasMoney = cash > 0 || plan.gelir > 0;

  const res = $('budgetResult');
  const planBox = $('budgetPlan');

  if (!plan.items.length) {
    res.innerHTML = `<div class="card budget-status surplus">
      <div class="bs-ic">${icon('check')}</div>
      <div><strong>Bekleyen borç yok</strong><span>Bu dönemdeki tüm borçlar ödenmiş.</span></div>
    </div>`;
    planBox.innerHTML = '';
    return;
  }

  const cover = plan.toplam > 0 ? Math.min(100, (cash + plan.gelir) / plan.toplam * 100) : 0;
  let status;
  if (!hasMoney) {
    status = `<div class="card budget-status neutral">
      <div class="bs-ic">${icon('wallet')}</div>
      <div><strong>${fmtTL(plan.toplam)} bekleyen borç</strong><span>Hangi borçları ödeyebileceğinizi görmek için elinizdeki tutarı girin veya gelir ekleyin.</span></div>
    </div>`;
  } else if (plan.adet === plan.items.length) {
    status = `<div class="card budget-status surplus">
      <div class="bs-ic">${icon('check')}</div>
      <div><strong>Tüm borçlar ödenebilir</strong><span>Ödemelerden sonra <b>${fmtTL(plan.kalan)}</b> kalıyor${plan.gelir ? ' (gelirler dahil)' : ''}.</span></div>
    </div>`;
  } else if (plan.fark < 0) {
    status = `<div class="card budget-status deficit">
      <div class="bs-ic">${icon('alert')}</div>
      <div><strong>${fmtTL(-plan.fark)} eksik</strong><span>${plan.items.length} borçtan ${plan.adet} tanesi ödenebiliyor.</span></div>
    </div>`;
  } else {
    // Toplam para yetiyor ama bazı borçların vadesi gelirden önce geliyor
    const late = plan.items.filter(x => !x.ok).length;
    status = `<div class="card budget-status warn">
      <div class="bs-ic">${icon('clock')}</div>
      <div><strong>Para yetiyor, zamanlama yetmiyor</strong><span>${late} borcun vadesi gelir yatmadan geliyor. Bunlar için önceden para ayırın veya ödeme gününü konuşun.</span></div>
    </div>`;
  }

  const next = plan.nextIncome
    ? `<div class="span-2 next-income">${icon('clock')}<span><b>${fmtDateShort(plan.nextIncome.tarih)}</b> (${escH(plan.nextIncome.inc.ad)}) tarihine kadar
        ${plan.beforeNext.adet ? `<b>${plan.beforeNext.adet}</b> ödeme · <b>${fmtTL(plan.beforeNext.toplam)}</b>` : 'ödenecek borç yok'}
        ${plan.beforeNext.adet && plan.beforeNext.toplam > cash ? `<em class="c-rose"> · elinizdeki ${fmtTL(plan.beforeNext.toplam - cash)} yetmiyor</em>` : ''}</span></div>` : '';

  res.innerHTML = `${status}
    <div class="card stats-grid">
      <div><span>Bekleyen borç${plan.overdueCount ? ` <small>(${plan.overdueCount} gecikmiş dahil)</small>` : ''}</span><strong class="c-rose">${fmtTL(plan.toplam)}</strong></div>
      <div><span>Elimdeki para${extra ? ' + varlık' : ''}</span><strong>${cash > 0 ? fmtTL(cash) : '—'}</strong></div>
      ${plan.gelir ? `<div><span>Beklenen gelir</span><strong class="c-green">+${fmtTL(plan.gelir)}</strong></div>` : ''}
      <div><span>Ödenebilir</span><strong class="c-green">${hasMoney ? fmtTL(plan.kapanan) : '—'}</strong></div>
      <div><span>Dönem sonu kalan${plan.items.some(x => x.late) ? ' <small>(gecikmeliler ödenince)</small>' : ''}</span><strong>${hasMoney ? fmtTL(plan.kalan) : '—'}</strong></div>
      ${next}
      ${hasMoney ? `<div class="span-2">
        <div class="cover-label"><span>Karşılama oranı</span><b>%${Math.round(cover)}</b></div>
        <div class="progress"><div class="progress-fill ${cover >= 100 ? 'ok' : ''}" style="width:${cover}%"></div></div>
      </div>` : ''}
    </div>`;

  planBox.innerHTML = `<div class="card">
    <div class="card-title">Ödeme planı <small>vade sırasına göre</small></div>
    <div class="plan-list">
      ${plan.items.map(({ r, ok, need, afterIncome, late }) => {
        const d = daysUntil(r.tarih);
        const label = !hasMoney ? '' : ok ? (afterIncome ? `${escH(afterIncome.inc.ad)} sonrası` : 'Ödenebilir') : late ? 'Gelirden sonra (gecikmeli)' : 'Yetersiz';
        return `<button class="plan-item ${hasMoney ? (ok ? 'ok' : 'no') : ''}" data-action="open-detail" data-id="${r.id}">
          <span class="plan-dot"></span>
          <span class="plan-text"><strong>${escH(r.kalem)}</strong>
            <small>${fmtDateShort(r.tarih)}${d < 0 ? ` · ${-d} gün gecikti` : d === 0 ? ' · bugün' : ''}${need < r.tutar ? ` · kalan` : ''}</small></span>
          <span class="plan-right"><strong>${fmtTL(need)}</strong>
            ${label ? `<small>${label}</small>` : ''}</span>
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

export function onBudgetOptChange(id, checked) {
  if (id === 'optGecikmis') S.budget.gecikmis = checked;
  if (id === 'optVarlik') S.budget.varlik = checked;
  saveBudgetOpts();
  renderBudgetResult();
}

// ── Gelir ekle / düzenle ─────────────────────────────
export function openIncomeForm(id = null) {
  const x = id != null ? S.incomes.find(i => i.id === id) : null;
  const sheet = openSheet({
    title: x ? 'Geliri düzenle' : 'Gelir ekle',
    body: `<form class="form" id="incForm" novalidate autocomplete="off">
      <div class="field"><label for="iAd">Ad</label>
        <input id="iAd" placeholder="Örn: Maaş" value="${escH(x?.ad || '')}" autocapitalize="sentences">
        <div class="suggest">${['Maaş', 'Kira geliri', 'Ek iş', 'Emekli maaşı', 'Burs'].map(s => `<button type="button" class="sug-chip" data-k="${s}">${s}</button>`).join('')}</div>
      </div>
      <div class="field"><label for="iTutar">Aylık tutar</label>
        <div class="money-input sm"><input id="iTutar" inputmode="decimal" placeholder="0,00" value="${amountToInput(x?.tutar)}"><span>₺</span></div>
        <div class="field-error" data-err="tutar"></div>
      </div>
      <div class="field"><label for="iGun">Ayın kaçında yatıyor?</label>
        <div class="stepper">
          <button type="button" data-step="-1" aria-label="Azalt">−</button>
          <input id="iGun" inputmode="numeric" value="${x?.gun || 15}">
          <button type="button" data-step="1" aria-label="Artır">+</button>
        </div>
        <div class="field-hint">Ay bu günden kısaysa son gün sayılır</div>
      </div>
      <div class="form-actions">
        ${x ? `<button type="button" class="btn btn-tonal danger" id="iDelete">${icon('trash')} Sil</button>` : ''}
        <button type="submit" class="btn btn-primary grow">${x ? 'Kaydet' : 'Ekle'}</button>
      </div>
    </form>`,
  });
  const el = sheet.el;
  const q = s => el.querySelector(s);
  const gunVal = () => Math.min(31, Math.max(1, parseInt(q('#iGun').value) || 1));
  el.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => { q('#iGun').value = Math.min(31, Math.max(1, gunVal() + +b.dataset.step)); }));
  el.querySelector('.suggest').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { q('#iAd').value = b.dataset.k; q('#iTutar').focus(); } });
  q('#iDelete')?.addEventListener('click', () => { sheet.close(); commit(() => deleteIncome(x.id), { message: 'Gelir silindi', undo: true }); });
  q('#incForm').addEventListener('submit', e => {
    e.preventDefault();
    const tutar = parseAmount(q('#iTutar').value);
    if (!(tutar > 0)) { q('[data-err="tutar"]').textContent = 'Geçerli bir tutar girin'; q('#iTutar').focus(); return; }
    const data = { ad: q('#iAd').value.trim() || 'Gelir', tutar, gun: gunVal() };
    sheet.close();
    commit(() => saveIncome(data, x?.id ?? null), { message: x ? 'Gelir güncellendi' : 'Gelir eklendi', undo: true });
  });
}
