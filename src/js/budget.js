// Bütçe ekranı: elimdeki parayla seçili dönemin bekleyen borçlarını karşılaştırır
import { S, periodRecords } from './store.js';
import { icon } from './ui.js';
import { escH, fmtTL, fmtDateShort, periodLabel, parseAmount, daysUntil } from './util.js';

const $ = id => document.getElementById(id);

export function renderBudget() {
  const input = $('nakitInput');
  if (document.activeElement !== input) input.value = S.nakit || '';
  renderBudgetResult();
}

export function renderBudgetResult() {
  const scope = S.period ? `${periodLabel(S.period.ay, S.period.yil)} dönemindeki` : 'Tüm dönemlerdeki';
  $('budgetHint').textContent = `${scope} bekleyen borçlarla karşılaştırılır. Dönemi üstten değiştirebilirsiniz.`;

  const nakit = Math.max(0, parseAmount(S.nakit) || 0);
  const bekleyenler = periodRecords().filter(r => !r.odendi)
    .sort((a, b) => a.tarih.localeCompare(b.tarih) || a.id - b.id);
  const toplam = bekleyenler.reduce((s, r) => s + r.tutar, 0);

  // Vade sırasıyla öde; yetmeyen borcu atlayıp sonrakileri dene
  let kalan = nakit, kapanan = 0, adet = 0;
  const plan = bekleyenler.map(r => {
    const ok = kalan >= r.tutar;
    if (ok) { kalan -= r.tutar; kapanan += r.tutar; adet++; }
    return { r, ok };
  });

  const res = $('budgetResult');
  const planBox = $('budgetPlan');

  if (!bekleyenler.length) {
    res.innerHTML = `<div class="card budget-status surplus">
      <div class="bs-ic">${icon('check')}</div>
      <div><strong>Bekleyen borç yok</strong><span>Bu dönemdeki tüm borçlar ödenmiş.</span></div>
    </div>`;
    planBox.innerHTML = '';
    return;
  }

  const fark = nakit - toplam;
  const cover = toplam > 0 ? Math.min(100, nakit / toplam * 100) : 0;
  let status;
  if (nakit <= 0) {
    status = `<div class="card budget-status neutral">
      <div class="bs-ic">${icon('wallet')}</div>
      <div><strong>${fmtTL(toplam)} bekleyen borç</strong><span>Hangi borçları ödeyebileceğinizi görmek için elinizdeki tutarı girin.</span></div>
    </div>`;
  } else if (fark >= 0) {
    status = `<div class="card budget-status surplus">
      <div class="bs-ic">${icon('check')}</div>
      <div><strong>Tüm borçlar ödenebilir</strong><span>Ödemelerden sonra <b>${fmtTL(fark)}</b> artıyor.</span></div>
    </div>`;
  } else {
    status = `<div class="card budget-status deficit">
      <div class="bs-ic">${icon('alert')}</div>
      <div><strong>${fmtTL(-fark)} eksik</strong><span>${bekleyenler.length} borçtan ${adet} tanesi ödenebiliyor.</span></div>
    </div>`;
  }

  res.innerHTML = `${status}
    <div class="card stats-grid">
      <div><span>Bekleyen borç</span><strong class="c-rose">${fmtTL(toplam)}</strong></div>
      <div><span>Elimdeki para</span><strong>${nakit > 0 ? fmtTL(nakit) : '—'}</strong></div>
      <div><span>Ödenebilir</span><strong class="c-green">${nakit > 0 ? fmtTL(kapanan) : '—'}</strong></div>
      <div><span>Kalan</span><strong>${nakit > 0 ? fmtTL(kalan) : '—'}</strong></div>
      ${nakit > 0 ? `<div class="span-2">
        <div class="cover-label"><span>Karşılama oranı</span><b>%${Math.round(cover)}</b></div>
        <div class="progress"><div class="progress-fill ${cover >= 100 ? 'ok' : ''}" style="width:${cover}%"></div></div>
      </div>` : ''}
    </div>`;

  planBox.innerHTML = `<div class="card">
    <div class="card-title">Ödeme planı <small>vade sırasına göre</small></div>
    <div class="plan-list">
      ${plan.map(({ r, ok }) => {
        const d = daysUntil(r.tarih);
        return `<button class="plan-item ${nakit > 0 ? (ok ? 'ok' : 'no') : ''}" data-action="open-detail" data-id="${r.id}">
          <span class="plan-dot"></span>
          <span class="plan-text"><strong>${escH(r.kalem)}</strong>
            <small>${fmtDateShort(r.tarih)}${d < 0 ? ` · ${-d} gün gecikti` : d === 0 ? ' · bugün' : ''}</small></span>
          <span class="plan-right"><strong>${fmtTL(r.tutar)}</strong>
            ${nakit > 0 ? `<small>${ok ? 'Ödenebilir' : 'Yetersiz'}</small>` : ''}</span>
        </button>`;
      }).join('')}
    </div>
  </div>`;
}
