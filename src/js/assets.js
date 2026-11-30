// Takip edilen altın ve döviz türleri. `kod` Altınkaynak servisindeki koddur.
export const ASSETS = [
  { kod: 'USD', ad: 'Dolar', kisa: 'Dolar', birim: '$', grup: 'doviz', kaynak: 'Currency' },
  { kod: 'EUR', ad: 'Euro', kisa: 'Euro', birim: '€', grup: 'doviz', kaynak: 'Currency' },
  { kod: 'GBP', ad: 'Sterlin', kisa: 'Sterlin', birim: '£', grup: 'doviz', kaynak: 'Currency' },
  { kod: 'GA', ad: 'Gram altın', kisa: 'Gram', birim: 'gr', grup: 'altin', kaynak: 'Gold' },
  { kod: 'C', ad: 'Çeyrek altın', kisa: 'Çeyrek', birim: 'adet', grup: 'altin', kaynak: 'Gold' },
  { kod: 'Y', ad: 'Yarım altın', kisa: 'Yarım', birim: 'adet', grup: 'altin', kaynak: 'Gold' },
  { kod: 'T', ad: 'Tam altın', kisa: 'Tam', birim: 'adet', grup: 'altin', kaynak: 'Gold' },
  { kod: 'A_T', ad: 'Cumhuriyet altını', kisa: 'Cumhuriyet', birim: 'adet', grup: 'altin', kaynak: 'Gold' },
  { kod: 'PB', ad: '22 ayar bilezik', kisa: 'Bilezik', birim: 'gr', grup: 'altin', kaynak: 'Gold' },
];

export const ASSET_CODES = ASSETS.map(a => a.kod);
export const assetOf = kod => ASSETS.find(a => a.kod === kod);

// Kur kartında gösterilen başlıca fiyatlar
export const HEADLINE_CODES = ['USD', 'EUR', 'GA', 'C'];

const nfQty = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function fmtQty(miktar, kod) {
  const a = assetOf(kod);
  const n = nfQty.format(miktar);
  if (!a) return n;
  if (a.grup === 'doviz') return `${n} ${a.birim}`;
  return a.birim === 'gr' ? `${n} gr` : `${n} adet`;
}

// Varlıklar Altınkaynak'ın ALIŞ fiyatıyla (elden çıkarınca alınacak tutar),
// borçlar SATIŞ fiyatıyla (o altını/dövizi alıp ödemenin maliyeti) değerlenir.
export function priceFor(rates, kod, tur) {
  const r = rates?.items?.[kod];
  if (!r) return null;
  return tur === 'borc' ? r.satis : r.alis;
}

export function valueOf(rates, h) {
  const p = priceFor(rates, h.kod, h.tur);
  return p == null ? null : h.miktar * p;
}
