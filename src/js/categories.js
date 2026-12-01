// Borç kategorileri. Kayıtta `kategori` alanı yoksa kalem adından tahmin edilir.
export const CATEGORIES = [
  { key: 'kart', ad: 'Kredi kartı', ic: 'card', renk: '#4f46e5' },
  { key: 'kredi', ad: 'Kredi', ic: 'bank', renk: '#0e7490' },
  { key: 'fatura', ad: 'Fatura', ic: 'bolt', renk: '#d97706' },
  { key: 'kira', ad: 'Kira / Aidat', ic: 'home', renk: '#7c3aed' },
  { key: 'abonelik', ad: 'Abonelik', ic: 'repeat', renk: '#db2777' },
  { key: 'alisveris', ad: 'Alışveriş / Taksit', ic: 'bag', renk: '#059669' },
  { key: 'vergi', ad: 'Vergi / Harç', ic: 'landmark', renk: '#64748b' },
  { key: 'kisi', ad: 'Kişiye borç', ic: 'user', renk: '#e11d48' },
  { key: 'diger', ad: 'Diğer', ic: 'dots', renk: '#94a3b8' },
];

export const CATEGORY_KEYS = CATEGORIES.map(c => c.key);
export const categoryOf = key => CATEGORIES.find(c => c.key === key) || CATEGORIES[CATEGORIES.length - 1];

// Sıra önemli: "kredi kartı" önce karta, "telefon taksidi" faturadan önce alışverişe düşmeli.
const RULES = [
  ['kart', /kart|axess|bonus|world|maximum|paraf|cardfinans|advantage|bankkart|miles|wings|shop&fly/],
  ['alisveris', /taksit|taksid|alışveriş|alisveris|trendyol|hepsiburada|amazon(?! prime)|n11|mağaza/],
  ['kredi', /kredi|ihtiyaç|ihtiyac|konut|taşıt|tasit|kmh|ek hesap|borçlanma/],
  ['abonelik', /netflix|spotify|youtube|abonelik|disney|prime|icloud|exxen|blutv|gain|tod |apple|google one|chatgpt|spor salonu|gym/],
  ['fatura', /fatura|elektrik|doğalgaz|dogalgaz|igdaş|igdas|enerjisa|su faturası|^su$|\bsu\b|internet|turkcell|vodafone|telekom|türk telekom|superonline|telefon|gsm|ck enerji|başkent/],
  ['kira', /kira|aidat|site/],
  ['vergi', /vergi|harç|harc|mtv|sgk|bağ-kur|bagkur|ceza|e-devlet|tapu|kasko|sigorta|trafik/],
];

export function guessCategory(kalem) {
  const k = String(kalem || '').toLocaleLowerCase('tr');
  for (const [key, re] of RULES) if (re.test(k)) return key;
  return 'diger';
}

// Kaydın etkin kategorisi
export const catKeyOf = r => (CATEGORY_KEYS.includes(r.kategori) ? r.kategori : guessCategory(r.kalem));
