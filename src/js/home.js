// Borçlar ekranı ve üst çubuk
import { S, periodRecords, totals, visibleRows, urgentDebts, isSearching, partialSum, remainingOf } from './store.js';
import { icon } from './ui.js';
import {
  escH, fmtTL, fmtDateShort, daysUntil, periodLabel, relativeDayLabel, MONTHS_SHORT,
} from './util.js';

const $ = id => document.getElementById(id);

export function renderHeader() {
  const periodTab = S.tab === 'home' || S.tab === 'budget';
  $('appbarSelect').classList.toggle('hidden', !S.selecting);
  $('appbarPeriod').classList.toggle('hidden', S.selecting || !periodTab);
  $('appbarPlain').classList.toggle('hidden', S.selecting || periodTab);
  $('plainTitle').textContent = { analytics: 'Analizler', settings: 'Ayarlar', assets: 'Varlıklar' }[S.tab] || 'PayTrack';
  $('selectCount').textContent = `${S.selection.size} seçildi`;

  $('periodLabel').textContent = S.period ? periodLabel(S.period.ay, S.period.yil) : 'Tüm Dönemler';
  const t = totals(periodRecords());
  $('periodSub').textContent = t.adet
    ? `${t.adet} borç · ${t.bekleyenAdet ? t.bekleyenAdet + ' bekleyen' : 'hepsi ödendi'}`
    : 'Kayıt yok';
}

export function statusOf(r) {
  if (r.odendi) return { state: 'paid', chip: '<span class="chip chip-paid">Ödendi</span>' };
  const d = daysUntil(r.tarih);
  if (d < 0) return { state: 'overdue', chip: `<span class="chip chip-overdue">${-d} gün gecikti</span>` };
  if (d === 0) return { state: 'today', chip: '<span class="chip chip-today">Bugün</span>' };
  if (d <= 7) return { state: 'soon', chip: `<span class="chip chip-soon">${d} gün kaldı</span>` };
  return { state: '', chip: '' };
}

function debtCard(r, showDate) {
  const { state, chip } = statusOf(r);
  const sel = S.selection.has(r.id);
  const [ty, tm] = r.tarih.split('-').map(Number);
  const otherPeriod = (r.donem_ay !== tm || r.donem_yil !== ty)
    ? `<span class="meta-muted">${MONTHS_SHORT[r.donem_ay]} ${r.donem_yil} dönemi</span>` : '';
  const date = showDate ? `<span class="meta-muted">${fmtDateShort(r.tarih)}${isSearching() && r.donem_yil !== new Date().getFullYear() ? ` ${r.donem_yil}` : ''}</span>` : '';
  const partial = !r.odendi && partialSum(r) > 0 ? `<span class="chip chip-soon">Kalan ${fmtTL(remainingOf(r))}</span>` : '';
  const checkCls = S.selecting ? (sel ? 'sel on' : 'sel') : (r.odendi ? 'on' : '');
  const checkAction = S.selecting ? 'select-toggle' : 'toggle-paid';
  const label = S.selecting ? 'Seç' : (r.odendi ? 'Ödenmedi olarak işaretle' : 'Ödendi olarak işaretle');
  return `
    <div class="debt ${state} ${sel ? 'selected' : ''}" data-action="open-detail" data-id="${r.id}">
      <button class="debt-check ${checkCls}" data-action="${checkAction}" data-id="${r.id}" aria-label="${label}">${icon('check')}</button>
      <div class="debt-main">
        <div class="debt-title"><span>${escH(r.kalem)}</span>${r.tekrar != null ? icon('repeat', 'note-ic') : ''}${r.notlar.trim() ? icon('note', 'note-ic') : ''}</div>
        ${(chip || partial || date || otherPeriod) ? `<div class="debt-meta">${chip}${partial}${date}${otherPeriod}</div>` : ''}
      </div>
      <div class="debt-amount">${fmtTL(r.tutar)}</div>
    </div>`;
}

function emptyState({ ic, title, text, actions = '' }) {
  return `<div class="empty">
    <div class="empty-ic">${icon(ic)}</div>
    <div class="empty-title">${title}</div>
    <div class="empty-text">${text}</div>
    ${actions ? `<div class="empty-actions">${actions}</div>` : ''}
  </div>`;
}

function renderSummary() {
  const t = totals(periodRecords());
  $('sumBekleyen').textContent = fmtTL(t.bekleyen);
  $('sumOdenen').textContent = fmtTL(t.odenen);
  $('sumToplam').textContent = fmtTL(t.toplam);
  $('sumOran').textContent = `%${Math.round(t.oran)}`;
  $('sumRing').style.setProperty('--p', t.oran.toFixed(1));
  $('sumBar').style.width = `${t.oran}%`;
}

function renderAlert() {
  const box = $('alertCard');
  const { overdue, today } = urgentDebts();
  const all = [...overdue, ...today];
  if (S.alertDismissed || !all.length || S.selecting) { box.innerHTML = ''; return; }
  const parts = [];
  if (overdue.length) parts.push(`${overdue.length} gecikmiş`);
  if (today.length) parts.push(`${today.length} bugün`);
  const sum = all.reduce((s, r) => s + r.tutar, 0);
  const shown = all.slice(0, 3);
  box.innerHTML = `
    <div class="alert-card ${overdue.length ? 'is-overdue' : 'is-today'}">
      <div class="alert-head">
        <div class="alert-ic">${icon(overdue.length ? 'alert' : 'clock')}</div>
        <div class="alert-text">
          <strong>${parts.join(', ')} ödeme</strong>
          <span>Toplam ${fmtTL(sum)} · tüm dönemler</span>
        </div>
        <button class="icon-btn" data-action="dismiss-alert" aria-label="Uyarıyı kapat">${icon('x')}</button>
      </div>
      <div class="alert-list">
        ${shown.map(r => {
          const d = daysUntil(r.tarih);
          return `<button class="alert-row" data-action="open-detail" data-id="${r.id}">
            <span class="alert-kalem">${escH(r.kalem)}</span>
            <span class="alert-when">${d < 0 ? `${-d} gün gecikti` : 'Bugün'}</span>
            <span class="alert-amt">${fmtTL(r.tutar)}</span>
          </button>`;
        }).join('')}
        ${all.length > shown.length ? `<button class="alert-more" data-action="show-overdue">+${all.length - shown.length} ödeme daha · Bekleyenleri göster</button>` : ''}
      </div>
    </div>`;
}

export function renderHome() {
  renderSummary();
  renderAlert();

  const pr = periodRecords();
  $('cntAll').textContent = pr.length;
  $('cntPending').textContent = pr.filter(r => !r.odendi).length;
  $('cntPaid').textContent = pr.filter(r => r.odendi).length;
  document.querySelectorAll('#filterSeg button').forEach(b =>
    b.classList.toggle('active', b.dataset.filter === S.filter));

  const list = $('debtList');
  const footer = $('listFooter');
  const rows = visibleRows();
  renderTips();
  $('searchScope').classList.toggle('hidden', !isSearching() || !S.period);

  if (!S.records.length) {
    list.innerHTML = emptyState({
      ic: 'inbox', title: 'Henüz borç eklemediniz',
      text: 'İlk borcunuzu ekleyin ya da önceki sürümden aldığınız yedeği geri yükleyin.',
      actions: `<button class="btn btn-primary" data-action="add">${icon('plus')} Borç ekle</button>
                <button class="btn btn-tonal" data-action="import">${icon('upload')} Yedekten yükle</button>`,
    });
    footer.textContent = '';
    return;
  }
  if (!pr.length && !isSearching()) {
    list.innerHTML = emptyState({
      ic: 'calendar', title: 'Bu dönemde borç yok',
      text: `${periodLabel(S.period.ay, S.period.yil)} için kayıt bulunmuyor.`,
      actions: `<button class="btn btn-primary" data-action="add">${icon('plus')} Borç ekle</button>
                <button class="btn btn-tonal" data-action="all-periods">${icon('layers')} Tüm dönemler</button>`,
    });
    footer.textContent = '';
    return;
  }
  if (!rows.length) {
    list.innerHTML = emptyState({
      ic: 'search', title: 'Sonuç bulunamadı',
      text: S.query ? `"${escH(S.query)}" ile eşleşen kayıt yok (tüm dönemlerde arandı).` : 'Bu filtrede gösterilecek kayıt yok.',
    });
    footer.textContent = '';
    return;
  }

  if (S.sort.col === 'tarih') {
    // Vade tarihine göre gruplanmış liste
    const groups = [];
    rows.forEach(r => {
      const g = groups[groups.length - 1];
      if (g && g.tarih === r.tarih) g.rows.push(r);
      else groups.push({ tarih: r.tarih, rows: [r] });
    });
    list.innerHTML = groups.map(g => {
      const d = daysUntil(g.tarih);
      const sum = g.rows.reduce((s, r) => s + r.tutar, 0);
      return `<div class="group">
        <div class="group-head ${d === 0 ? 'is-today' : ''}">
          <span>${relativeDayLabel(g.tarih)}</span>
          ${g.rows.length > 1 ? `<span>${fmtTL(sum)}</span>` : ''}
        </div>
        <div class="group-items">${g.rows.map(r => debtCard(r, false)).join('')}</div>
      </div>`;
    }).join('');
  } else {
    list.innerHTML = `<div class="group"><div class="group-items">${rows.map(r => debtCard(r, true)).join('')}</div></div>`;
  }

  const t = totals(rows);
  const label = { all: 'Toplam', pending: 'Bekleyen', paid: 'Ödenen' }[S.filter];
  footer.innerHTML = `<span>${rows.length} kayıt</span><span>${label}: <strong>${fmtTL(t.toplam)}</strong></span>`;
}

// İlk kullanımda gizli hareketleri tanıtan, bir kez kapatılan ipucu kartı
function renderTips() {
  const box = $('tipsCard');
  if (S.tipsSeen || !S.records.length || S.selecting) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="card tips-card">
    <div class="tips-head">${icon('bulb')}<strong>Kısayollar</strong></div>
    <ul>
      <li><b>Sağa kaydır:</b> borcu ödendi olarak işaretle</li>
      <li><b>Uzun bas:</b> birden fazla borcu seçip birlikte sil</li>
      <li><b>Üstteki ay adını veya özet kartını yana kaydır:</b> önceki/sonraki ay</li>
      <li><b>Arama</b> tüm aylarda arar; analizlerdeki kaleme dokunmak da arar</li>
    </ul>
    <button class="btn btn-tonal btn-block" data-action="tips-done">Anladım</button>
  </div>`;
}

export function renderLoadError() {
  $('loadErrorBanner').innerHTML = S.loadError ? `
    <div class="banner-error">
      ${icon('alert')}
      <div><strong>Kayıtlar okunamadı</strong>
      <span>Verilerinizi korumak için değişiklikler kaydedilmiyor. Ayarlar'dan bir yedeği geri yükleyebilirsiniz.</span></div>
    </div>` : '';
}
