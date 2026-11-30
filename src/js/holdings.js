// Altın/Döviz ekranı: elimdeki altın-döviz varlıkları ve altın-döviz cinsinden borçlar,
// Altınkaynak'ın güncel kurlarıyla TL karşılıkları.
import { S, findHolding, addHolding, updateHolding, deleteHolding } from './store.js';
import { ASSETS, HEADLINE_CODES, assetOf, fmtQty, priceFor, valueOf } from './assets.js';
import { icon, openSheet } from './ui.js';
import { commit } from './actions.js';
import { escH, fmtTL, parseAmount, amountToInput, MONTHS_SHORT } from './util.js';

const nfRate = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const nfRateInt = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const fmtRate = (kod, v) => (assetOf(kod)?.grup === 'doviz' ? nfRate : nfRateInt).format(v) + ' ₺';

function fmtTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return `bugün ${hm}`;
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth() + 1]} ${hm}`;
}

function sumTL(tur) {
  let total = 0;
  let missing = false;
  S.holdings.filter(h => h.tur === tur).forEach(h => {
    const v = valueOf(S.rates, h);
    if (v == null) missing = true; else total += v;
  });
  return { total, missing, count: S.holdings.filter(h => h.tur === tur).length };
}

function ratesCard() {
  const r = S.rates;
  const loading = S.ratesState === 'loading';
  let status;
  if (loading && !r) status = 'Kurlar alınıyor…';
  else if (!r) status = S.ratesState === 'error' ? 'Kurlar alınamadı · internet bağlantısını kontrol edin' : 'Kurlar henüz alınmadı';
  else if (S.ratesState === 'error') status = `Güncellenemedi · son kur ${fmtTime(r.sourceTime)}`;
  else status = `Altınkaynak · ${fmtTime(r.sourceTime)}`;
  return `<div class="card rates-card">
    <div class="rates-head">
      <div><strong>Güncel kurlar</strong><small class="${S.ratesState === 'error' ? 'c-rose' : ''}">${status}</small></div>
      <button class="icon-btn ${loading ? 'spin' : ''}" data-action="rates-refresh" aria-label="Kurları yenile">${icon('refresh')}</button>
    </div>
    ${r ? `<div class="rates-grid">${HEADLINE_CODES.map(k => {
      const it = r.items[k];
      if (!it) return '';
      return `<div class="rate"><span class="rate-name">${assetOf(k).kisa}</span>
        <div class="rate-vals"><div><small>Alış</small><strong>${fmtRate(k, it.alis)}</strong></div>
        <div><small>Satış</small><strong>${fmtRate(k, it.satis)}</strong></div></div></div>`;
    }).join('')}</div>` : ''}
  </div>`;
}

export function renderHoldings() {
  const view = document.getElementById('view-assets');
  const v = sumTL('varlik');
  const b = sumTL('borc');
  const hasRates = !!S.rates;
  const net = v.total - b.total;
  const tl = (x, miss) => (hasRates ? fmtTL(x) + (miss ? '*' : '') : '—');

  const tab = S.holdingsTab;
  const rows = S.holdings.filter(h => h.tur === tab);
  const groups = ASSETS.map(a => ({ a, items: rows.filter(h => h.kod === a.kod) })).filter(g => g.items.length);

  view.innerHTML = `
    <div class="summary assets-summary ${net < 0 ? 'neg' : ''}">
      <div class="summary-label">Net durum (altın + döviz)</div>
      <div class="summary-amount">${hasRates ? (net < 0 ? '−' : '') + fmtTL(Math.abs(net)) : '—'}</div>
      <div class="summary-stats">
        <div><span>Varlıklarım</span><strong>${tl(v.total, v.missing)}</strong></div>
        <div><span>Borçlarım</span><strong>${tl(b.total, b.missing)}</strong></div>
      </div>
    </div>

    ${ratesCard()}

    <div class="segmented" id="holdSeg">
      <button data-action="hold-tab" data-tur="varlik" class="${tab === 'varlik' ? 'active' : ''}">Varlıklarım <b>${v.count}</b></button>
      <button data-action="hold-tab" data-tur="borc" class="${tab === 'borc' ? 'active' : ''}">Borçlarım <b>${b.count}</b></button>
    </div>

    ${groups.length ? `<div class="debt-list">${groups.map(({ a, items }) => {
      const qty = items.reduce((s, h) => s + h.miktar, 0);
      const price = priceFor(S.rates, a.kod, tab);
      return `<div class="group">
        <div class="group-head"><span>${a.ad} · ${fmtQty(qty, a.kod)}</span><span>${price != null ? fmtTL(qty * price) : ''}</span></div>
        <div class="group-items">${items.map(h => {
          const val = valueOf(S.rates, h);
          return `<div class="debt hold-row" data-action="hold-edit" data-id="${h.id}">
            <div class="hold-ic ${a.grup}">${a.grup === 'doviz' ? a.birim : icon('coin')}</div>
            <div class="debt-main">
              <div class="debt-title"><span>${escH(h.not || a.ad)}</span></div>
              <div class="debt-meta"><span class="meta-muted">${fmtQty(h.miktar, h.kod)}${price != null ? ` × ${fmtRate(a.kod, price)}` : ''}</span></div>
            </div>
            <div class="debt-amount ${tab === 'borc' ? 'c-rose' : ''}">${val != null ? fmtTL(val) : '—'}</div>
          </div>`;
        }).join('')}</div>
      </div>`;
    }).join('')}</div>` : `<div class="empty">
      <div class="empty-ic">${icon(tab === 'borc' ? 'receipt' : 'coin')}</div>
      <div class="empty-title">${tab === 'borc' ? 'Altın/döviz borcu yok' : 'Henüz varlık eklemediniz'}</div>
      <div class="empty-text">${tab === 'borc'
        ? 'Birine altın veya döviz olarak borcunuz varsa ekleyin; güncel kurla TL karşılığı hesaplanır.'
        : 'Elinizdeki altın ve dövizi ekleyin; güncel kurla toplam değeri görün.'}</div>
      <div class="empty-actions"><button class="btn btn-primary" data-action="add">${icon('plus')} ${tab === 'borc' ? 'Borç ekle' : 'Varlık ekle'}</button></div>
    </div>`}

    <p class="footnote">Varlıklar Altınkaynak <b>alış</b>, borçlar <b>satış</b> fiyatıyla hesaplanır.${(v.missing || b.missing) && hasRates ? ' * Bazı kalemlerin kuru alınamadı.' : ''}</p>`;
}

// ── Ekle / düzenle ───────────────────────────────────
export function openHoldingForm(id = null) {
  const h = id ? findHolding(id) : null;
  if (id && !h) return;
  let tur = h?.tur || S.holdingsTab;
  let kod = h?.kod || 'GA';

  const sheet = openSheet({
    title: h ? 'Kaydı düzenle' : 'Altın / döviz ekle',
    className: 'tall',
    body: `
      <form class="form" id="holdForm" novalidate autocomplete="off">
        <div class="segmented full" id="hTur">
          <button type="button" data-tur="varlik">Varlığım</button>
          <button type="button" data-tur="borc">Borcum</button>
        </div>
        <div class="field" id="hKod">
          ${[['altin', 'Altın'], ['doviz', 'Döviz']].map(([g, label]) => `
            <div class="chip-group-label">${label}</div>
            <div class="asset-chips">${ASSETS.filter(a => a.grup === g).map(a => `<button type="button" data-kod="${a.kod}">
              <span class="ac-ic ${a.grup}">${a.grup === 'doviz' ? a.birim : '●'}</span>${a.kisa}</button>`).join('')}</div>`).join('')}
        </div>
        <div class="field">
          <label for="hMiktar" id="hMiktarLabel">Miktar</label>
          <div class="qty-row">
            <button type="button" class="qty-step" data-step="-1" aria-label="Azalt">−</button>
            <div class="money-input sm">
              <input id="hMiktar" inputmode="decimal" placeholder="0" value="${amountToInput(h?.miktar)}">
              <span id="hBirim"></span>
            </div>
            <button type="button" class="qty-step" data-step="1" aria-label="Artır">+</button>
          </div>
          <div class="field-error" data-err="miktar"></div>
          <div class="preview-box" id="hPreview"></div>
        </div>
        <div class="field">
          <label for="hNot">Not <small>(isteğe bağlı)</small></label>
          <input id="hNot" placeholder="" value="${escH(h?.not || '')}" autocapitalize="sentences">
        </div>
        <div class="form-actions">
          ${h ? `<button type="button" class="btn btn-tonal danger" id="hDelete">${icon('trash')} Sil</button>` : ''}
          <button type="submit" class="btn btn-primary grow">${h ? 'Kaydet' : 'Ekle'}</button>
        </div>
      </form>`,
  });
  const el = sheet.el;
  const q = s => el.querySelector(s);
  const fMiktar = q('#hMiktar');

  function update() {
    el.querySelectorAll('#hTur button').forEach(b => b.classList.toggle('active', b.dataset.tur === tur));
    el.querySelectorAll('#hKod button').forEach(b => b.classList.toggle('active', b.dataset.kod === kod));
    const a = assetOf(kod);
    const adet = a.birim === 'adet';
    q('#hBirim').textContent = a.grup === 'doviz' ? a.birim : adet ? 'adet' : 'gr';
    q('#hMiktarLabel').textContent = adet ? `Kaç ${a.kisa.toLocaleLowerCase('tr')}?` : a.birim === 'gr' ? 'Kaç gram?' : `Kaç ${a.ad.toLocaleLowerCase('tr')}?`;
    el.querySelectorAll('.qty-step').forEach(b => b.classList.toggle('hidden', !adet));
    fMiktar.setAttribute('inputmode', adet ? 'numeric' : 'decimal');
    q('#hNot').placeholder = tur === 'borc' ? 'Kime borçlusunuz? (örn: Ahmet)' : 'Nerede duruyor? (örn: Kasada)';
    const m = parseAmount(fMiktar.value);
    const p = priceFor(S.rates, kod, tur);
    const kind = tur === 'borc' ? 'satış' : 'alış';
    const box = q('#hPreview');
    if (p == null) {
      box.innerHTML = `<span>TL karşılığı</span><strong>—</strong><small>Kur bilgisi yok; internet bağlantısı gelince hesaplanır</small>`;
    } else {
      box.innerHTML = `<span>TL karşılığı</span><strong>${m > 0 ? fmtTL(m * p) : '0,00 ₺'}</strong>
        <small>1 ${adet ? 'adet' : a.grup === 'doviz' ? a.birim : 'gr'} = ${fmtRate(kod, p)} (Altınkaynak ${kind})</small>`;
    }
  }

  q('#hTur').addEventListener('click', e => { const b = e.target.closest('[data-tur]'); if (b) { tur = b.dataset.tur; update(); } });
  q('#hKod').addEventListener('click', e => { const b = e.target.closest('[data-kod]'); if (b) { kod = b.dataset.kod; update(); fMiktar.focus(); } });
  fMiktar.addEventListener('input', update);
  el.querySelectorAll('.qty-step').forEach(b => b.addEventListener('click', () => {
    const cur = parseAmount(fMiktar.value) || 0;
    fMiktar.value = amountToInput(Math.max(0, Math.round(cur) + +b.dataset.step)) || '';
    update();
  }));
  update();

  q('#hDelete')?.addEventListener('click', () => {
    sheet.close();
    commit(() => deleteHolding(h.id), { message: 'Kayıt silindi', undo: true, duration: 8000 });
  });

  q('#holdForm').addEventListener('submit', async e => {
    e.preventDefault();
    const miktar = parseAmount(fMiktar.value);
    q('[data-err="miktar"]').textContent = '';
    if (!(miktar > 0)) {
      q('[data-err="miktar"]').textContent = 'Geçerli bir miktar girin';
      fMiktar.focus();
      return;
    }
    const data = { tur, kod, miktar, not: q('#hNot').value.trim() };
    sheet.close();
    S.holdingsTab = tur;
    if (h) await commit(() => updateHolding(h.id, data), { message: 'Kayıt güncellendi', undo: true });
    else await commit(() => addHolding(data), { message: `${assetOf(kod).ad} eklendi`, undo: true });
  });

}
