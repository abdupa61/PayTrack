// Varlıklar ekranı: elimdeki altın-döviz-TL varlıkları, kişilerden alacaklarım ve altın-döviz-TL
// cinsinden borçlarım; Altınkaynak'ın güncel kurlarıyla TL karşılıkları ve kâr/zarar.
import { S, findHolding, addHolding, updateHolding, deleteHolding } from './store.js';
import { ASSETS, HEADLINE_CODES, assetOf, fmtQty, priceFor, valueOf, profitOf } from './assets.js';
import { icon, openSheet } from './ui.js';
import { commit } from './actions.js';
import { escH, fmtTL, fmtPct, parseAmount, amountToInput, todayISO, fmtDateShort, MONTHS_SHORT } from './util.js';

const nfRate = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const nfRateInt = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const fmtRate = (kod, v) => (assetOf(kod)?.grup === 'doviz' ? nfRate : nfRateInt).format(v) + ' ₺';
const signedTL = v => `${v >= 0 ? '+' : '−'}${fmtTL(Math.abs(v))}`;

const TABS = {
  varlik: { ad: 'Varlıklarım', bos: 'Henüz varlık eklemediniz', ekle: 'Varlık ekle', ic: 'coin',
    metin: 'Elinizdeki altın, döviz ve birikimi ekleyin; güncel kurla toplam değeri ve kâr/zararı görün.',
    not: 'Nerede duruyor? (örn: Kasada)' },
  alacak: { ad: 'Alacaklarım', bos: 'Alacak kaydı yok', ekle: 'Alacak ekle', ic: 'hand',
    metin: 'Birine borç verdiyseniz (TL, altın veya döviz) ekleyin; kimde ne kadar olduğunu unutmayın.',
    not: 'Kim borçlu? (örn: Ahmet)' },
  borc: { ad: 'Borçlarım', bos: 'Altın/döviz borcu yok', ekle: 'Borç ekle', ic: 'receipt',
    metin: 'Birine altın, döviz ya da vadesiz TL borcunuz varsa ekleyin; güncel kurla TL karşılığı hesaplanır.',
    not: 'Kime borçlusunuz? (örn: Ahmet)' },
};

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
  const list = S.holdings.filter(h => h.tur === tur);
  list.forEach(h => {
    const v = valueOf(S.rates, h);
    if (v == null) missing = true; else total += v;
  });
  return { total, missing, count: list.length };
}

function totalProfit() {
  let kar = 0, maliyet = 0, n = 0;
  S.holdings.forEach(h => {
    const p = profitOf(S.rates, h);
    if (p) { kar += p.kar; maliyet += h.maliyet; n++; }
  });
  return n ? { kar, oran: kar / maliyet * 100, n } : null;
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

const holdIcon = a => (a.grup === 'altin' ? icon('coin') : a.birim);

export function renderHoldings() {
  const view = document.getElementById('view-assets');
  const v = sumTL('varlik');
  const al = sumTL('alacak');
  const b = sumTL('borc');
  const net = v.total + al.total - b.total;
  const anyMissing = v.missing || al.missing || b.missing;
  const tl = (x, miss) => fmtTL(x) + (miss ? '*' : '');
  const profit = totalProfit();

  const tab = S.holdingsTab in TABS ? S.holdingsTab : 'varlik';
  const T = TABS[tab];
  const rows = S.holdings.filter(h => h.tur === tab);
  const groups = ASSETS.map(a => ({ a, items: rows.filter(h => h.kod === a.kod) })).filter(g => g.items.length);
  const cnt = { varlik: v.count, alacak: al.count, borc: b.count };

  view.innerHTML = `
    <div class="summary assets-summary ${net < 0 ? 'neg' : ''}">
      <div class="summary-label">Net durum (varlık + alacak − borç)</div>
      <div class="summary-amount">${(net < 0 ? '−' : '') + fmtTL(Math.abs(net))}${anyMissing ? '*' : ''}</div>
      ${profit ? `<div class="profit-line">${icon('trend')} Kâr/zarar: <b>${signedTL(profit.kar)}</b> (${profit.kar >= 0 ? '+' : ''}${fmtPct(profit.oran)})</div>` : ''}
      <div class="summary-stats three">
        <div><span>Varlık</span><strong>${tl(v.total, v.missing)}</strong></div>
        <div><span>Alacak</span><strong>${tl(al.total, al.missing)}</strong></div>
        <div><span>Borç</span><strong>${tl(b.total, b.missing)}</strong></div>
      </div>
    </div>

    ${ratesCard()}

    <div class="segmented" id="holdSeg">
      ${Object.entries(TABS).map(([k, t]) => `<button data-action="hold-tab" data-tur="${k}" class="${tab === k ? 'active' : ''}">${t.ad.replace('larım', '')} <b>${cnt[k]}</b></button>`).join('')}
    </div>

    ${groups.length ? `<div class="debt-list">${groups.map(({ a, items }) => {
      const qty = items.reduce((s, h) => s + h.miktar, 0);
      const price = priceFor(S.rates, a.kod, tab);
      return `<div class="group">
        <div class="group-head"><span>${a.ad} · ${fmtQty(qty, a.kod)}</span><span>${price != null && a.grup !== 'tl' ? fmtTL(qty * price) : ''}</span></div>
        <div class="group-items">${items.map(h => {
          const val = valueOf(S.rates, h);
          const p = profitOf(S.rates, h);
          const meta = a.grup === 'tl'
            ? fmtDateShort(h.tarih)
            : `${fmtQty(h.miktar, h.kod)}${price != null ? ` × ${fmtRate(a.kod, price)}` : ''}`;
          return `<div class="debt hold-row" data-action="hold-edit" data-id="${h.id}">
            <div class="hold-ic ${a.grup}">${holdIcon(a)}</div>
            <div class="debt-main">
              <div class="debt-title"><span>${escH(h.not || a.ad)}</span></div>
              <div class="debt-meta"><span class="meta-muted">${meta}</span>
                ${p ? `<span class="chip ${p.kar >= 0 ? 'chip-paid' : 'chip-overdue'}">${signedTL(p.kar)} · ${p.kar >= 0 ? '+' : ''}${fmtPct(p.oran)}</span>` : ''}</div>
            </div>
            <div class="debt-amount ${tab === 'borc' ? 'c-rose' : ''}">${val != null ? fmtTL(val) : '—'}</div>
          </div>`;
        }).join('')}</div>
      </div>`;
    }).join('')}</div>` : `<div class="empty">
      <div class="empty-ic">${icon(T.ic)}</div>
      <div class="empty-title">${T.bos}</div>
      <div class="empty-text">${T.metin}</div>
      <div class="empty-actions"><button class="btn btn-primary" data-action="add">${icon('plus')} ${T.ekle}</button></div>
    </div>`}

    <p class="footnote">Varlık ve alacaklar Altınkaynak <b>alış</b>, borçlar <b>satış</b> fiyatıyla hesaplanır.${anyMissing ? ' * Bazı kalemlerin kuru alınamadı.' : ''}</p>`;
}

// ── Ekle / düzenle ───────────────────────────────────
export function openHoldingForm(id = null) {
  const h = id ? findHolding(id) : null;
  if (id && !h) return;
  let tur = h?.tur || (S.holdingsTab in TABS ? S.holdingsTab : 'varlik');
  let kod = h?.kod || (tur === 'varlik' ? 'GA' : 'TRY');

  const groupsHtml = [['tl', 'Para'], ['altin', 'Altın'], ['doviz', 'Döviz']].map(([g, label]) => `
    <div class="chip-group-label">${label}</div>
    <div class="asset-chips">${ASSETS.filter(a => a.grup === g).map(a => `<button type="button" data-kod="${a.kod}">
      <span class="ac-ic ${a.grup}">${a.grup === 'altin' ? '●' : a.birim}</span>${a.kisa}</button>`).join('')}</div>`).join('');

  const sheet = openSheet({
    title: h ? 'Kaydı düzenle' : 'Varlık / alacak / borç ekle',
    className: 'tall',
    body: `
      <form class="form" id="holdForm" novalidate autocomplete="off">
        <div class="segmented full" id="hTur">
          <button type="button" data-tur="varlik">Varlığım</button>
          <button type="button" data-tur="alacak">Alacağım</button>
          <button type="button" data-tur="borc">Borcum</button>
        </div>
        <div class="field" id="hKod">${groupsHtml}</div>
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
        <div class="field" id="hMaliyetField">
          <label for="hMaliyet">Toplam alış maliyeti <small>(isteğe bağlı, kâr/zarar için)</small></label>
          <div class="money-input sm"><input id="hMaliyet" inputmode="decimal" placeholder="0,00" value="${amountToInput(h?.maliyet)}"><span>₺</span></div>
          <div class="field-hint" id="hMaliyetHint"></div>
        </div>
        <div class="field">
          <label for="hNot">Not <small>(isteğe bağlı)</small></label>
          <input id="hNot" placeholder="" value="${escH(h?.not || '')}" autocapitalize="sentences">
        </div>
        <div class="field">
          <label for="hTarih" id="hTarihLabel">Tarih</label>
          <input type="date" id="hTarih" value="${h?.tarih || todayISO()}">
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
    const isTL = a.grup === 'tl';
    q('#hBirim').textContent = a.grup === 'doviz' || isTL ? a.birim : adet ? 'adet' : 'gr';
    q('#hMiktarLabel').textContent = isTL ? 'Tutar' : adet ? `Kaç ${a.kisa.toLocaleLowerCase('tr')}?` : a.birim === 'gr' ? 'Kaç gram?' : `Kaç ${a.ad.toLocaleLowerCase('tr')}?`;
    el.querySelectorAll('.qty-step').forEach(b => b.classList.toggle('hidden', !adet));
    fMiktar.setAttribute('inputmode', adet ? 'numeric' : 'decimal');
    q('#hNot').placeholder = TABS[tur].not;
    q('#hTarihLabel').textContent = tur === 'varlik' ? 'Alış tarihi' : tur === 'alacak' ? 'Verdiğim tarih' : 'Aldığım tarih';
    q('#hMaliyetField').classList.toggle('hidden', tur !== 'varlik' || isTL);
    const m = parseAmount(fMiktar.value);
    const p = priceFor(S.rates, kod, tur);
    const box = q('#hPreview');
    box.classList.toggle('hidden', isTL);
    if (isTL) { /* TL'nin karşılığı kendisidir */ } else if (p == null) {
      box.innerHTML = `<span>TL karşılığı</span><strong>—</strong><small>Kur bilgisi yok; internet bağlantısı gelince hesaplanır</small>`;
    } else {
      const kind = tur === 'borc' ? 'satış' : 'alış';
      box.innerHTML = `<span>TL karşılığı</span><strong>${m > 0 ? fmtTL(m * p) : '0,00 ₺'}</strong>
        <small>1 ${adet ? 'adet' : a.grup === 'doviz' ? a.birim : 'gr'} = ${fmtRate(kod, p)} (Altınkaynak ${kind})</small>`;
    }
    const mal = parseAmount(q('#hMaliyet').value);
    const hint = q('#hMaliyetHint');
    if (tur === 'varlik' && !isTL && mal > 0 && m > 0 && p != null) {
      const kar = m * p - mal;
      hint.innerHTML = `Şu an <b class="${kar >= 0 ? 'c-green' : 'c-rose'}">${signedTL(kar)}</b> (${kar >= 0 ? '+' : ''}${fmtPct(kar / mal * 100)})`;
    } else hint.textContent = '';
  }

  q('#hTur').addEventListener('click', e => { const b = e.target.closest('[data-tur]'); if (b) { tur = b.dataset.tur; update(); } });
  q('#hKod').addEventListener('click', e => { const b = e.target.closest('[data-kod]'); if (b) { kod = b.dataset.kod; update(); fMiktar.focus(); } });
  fMiktar.addEventListener('input', update);
  q('#hMaliyet').addEventListener('input', update);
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
      q('[data-err="miktar"]').textContent = kod === 'TRY' ? 'Geçerli bir tutar girin' : 'Geçerli bir miktar girin';
      fMiktar.focus();
      return;
    }
    const maliyet = parseAmount(q('#hMaliyet').value);
    const tarih = /^\d{4}-\d{2}-\d{2}$/.test(q('#hTarih').value) ? q('#hTarih').value : todayISO();
    const data = { tur, kod, miktar, not: q('#hNot').value.trim(), tarih };
    data.maliyet = tur === 'varlik' && kod !== 'TRY' && maliyet > 0 ? maliyet : undefined;
    sheet.close();
    S.holdingsTab = tur;
    const label = { varlik: assetOf(kod).ad, alacak: 'Alacak', borc: 'Borç' }[tur];
    if (h) await commit(() => updateHolding(h.id, data), { message: 'Kayıt güncellendi', undo: true });
    else await commit(() => addHolding(data), { message: `${label} eklendi`, undo: true });
  });
}
