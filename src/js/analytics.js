// Analiz ekranı: aylık trend, kalem özeti, yıllık özet (tüm dönemler)
import {
  Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend,
} from 'chart.js';
import { S } from './store.js';
import { icon } from './ui.js';
import { escH, fmtTL, fmtCompact, fmtPct, MONTHS_SHORT, MONTHS, baseKalem } from './util.js';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

let chart = null;
const $ = id => document.getElementById(id);
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

export function renderAnalytics() {
  document.querySelectorAll('#analyticsSeg button').forEach(b =>
    b.classList.toggle('active', b.dataset.atab === S.analyticsTab));
  const body = $('analyticsBody');
  if (chart) { chart.destroy(); chart = null; }
  if (!S.records.length) {
    body.innerHTML = `<div class="empty"><div class="empty-ic">${icon('chart')}</div>
      <div class="empty-title">Henüz veri yok</div>
      <div class="empty-text">Borç ekledikçe analizler burada görünecek.</div></div>`;
    return;
  }
  if (S.analyticsTab === 'trend') renderTrend(body);
  if (S.analyticsTab === 'kalem') renderKalem(body);
  if (S.analyticsTab === 'yillik') renderYillik(body);
}

function monthly() {
  const map = new Map();
  S.records.forEach(r => {
    const k = r.donem_yil * 100 + r.donem_ay;
    if (!map.has(k)) map.set(k, { ay: r.donem_ay, yil: r.donem_yil, odenen: 0, bekleyen: 0 });
    const m = map.get(k);
    if (r.odendi) m.odenen += r.tutar; else m.bekleyen += r.tutar;
  });
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

function renderTrend(body) {
  const months = monthly();
  const max = Math.max(...months.map(m => m.odenen + m.bekleyen), 1);
  body.innerHTML = `
    <div class="card chart-card">
      <div class="card-title">Aylık ödemeler</div>
      <div class="legend"><span class="lg lg-paid">Ödenen</span><span class="lg lg-pend">Bekleyen</span></div>
      <div class="chart-scroll" id="chartScroll"><div class="chart-box" style="${months.length > 8 ? `width:${months.length * 44}px` : ''}"><canvas id="trendChart"></canvas></div></div>
    </div>
    <div class="card">
      <div class="card-title">Aylara göre</div>
      <div class="rank-list">
        ${[...months].reverse().map(m => {
          const top = m.odenen + m.bekleyen;
          return `<button class="rank-row" data-action="goto-period" data-ay="${m.ay}" data-yil="${m.yil}">
            <div class="rank-top"><strong>${MONTHS[m.ay]} ${m.yil}</strong><span>${fmtTL(top)}</span></div>
            <div class="bar-track"><div class="split-bar" style="width:${(top / max * 100).toFixed(1)}%">
              <i class="sb-paid" style="flex:${m.odenen}"></i><i class="sb-pend" style="flex:${m.bekleyen}"></i>
            </div></div>
            <div class="rank-sub"><span class="c-green">${fmtTL(m.odenen)} ödendi</span>${m.bekleyen ? `<span class="c-rose">${fmtTL(m.bekleyen)} bekliyor</span>` : ''}</div>
          </button>`;
        }).join('')}
      </div>
    </div>`;

  const text2 = cssVar('--text-2');
  const line = cssVar('--line');
  chart = new Chart($('trendChart'), {
    type: 'bar',
    data: {
      labels: months.map(m => `${MONTHS_SHORT[m.ay]} ${String(m.yil).slice(2)}`),
      datasets: [
        { label: 'Ödenen', data: months.map(m => m.odenen), backgroundColor: cssVar('--green'), borderRadius: 6, maxBarThickness: 28 },
        { label: 'Bekleyen', data: months.map(m => m.bekleyen), backgroundColor: cssVar('--rose'), borderRadius: 6, maxBarThickness: 28 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtTL(c.parsed.y)}` } },
      },
      scales: {
        x: { stacked: true, grid: { display: false }, ticks: { color: text2, font: { size: 11 } } },
        y: {
          stacked: true, grid: { color: line }, border: { display: false },
          ticks: { color: text2, font: { size: 11 }, callback: v => fmtCompact(v), maxTicksLimit: 6 },
        },
      },
    },
  });
  const sc = $('chartScroll');
  sc.scrollLeft = sc.scrollWidth;
}

function renderKalem(body) {
  // Taksitler ("X (2/6)") ve büyük/küçük harf farkları aynı kalemde toplanır
  const map = new Map();
  S.records.forEach(r => {
    const name = baseKalem(r.kalem);
    const k = name.toLocaleLowerCase('tr');
    if (!map.has(k)) map.set(k, { name, toplam: 0, odenen: 0, adet: 0 });
    const g = map.get(k);
    g.toplam += r.tutar; g.adet++;
    if (r.odendi) g.odenen += r.tutar;
  });
  const list = [...map.values()].sort((a, b) => b.toplam - a.toplam);
  const max = list[0]?.toplam || 1;
  const sum = list.reduce((s, g) => s + g.toplam, 0);
  body.innerHTML = `<div class="card">
    <div class="card-title">Kalemlere göre <small>${list.length} kalem · ${fmtTL(sum)}</small></div>
    <div class="rank-list">
      ${list.map(g => `<div class="rank-row">
        <div class="rank-top"><strong>${escH(g.name)}</strong><span>${fmtTL(g.toplam)}</span></div>
        <div class="bar-track"><div class="split-bar" style="width:${(g.toplam / max * 100).toFixed(1)}%">
          <i class="sb-paid" style="flex:${g.odenen}"></i><i class="sb-pend" style="flex:${g.toplam - g.odenen}"></i>
        </div></div>
        <div class="rank-sub"><span>${g.adet} kayıt · ${fmtPct(g.toplam / sum * 100)}</span>${g.toplam - g.odenen > 0 ? `<span class="c-rose">${fmtTL(g.toplam - g.odenen)} bekliyor</span>` : '<span class="c-green">Tamamı ödendi</span>'}</div>
      </div>`).join('')}
    </div>
  </div>`;
}

function renderYillik(body) {
  const map = new Map();
  S.records.forEach(r => {
    if (!map.has(r.donem_yil)) map.set(r.donem_yil, { odenen: 0, bekleyen: 0, adet: 0 });
    const y = map.get(r.donem_yil);
    y.adet++;
    if (r.odendi) y.odenen += r.tutar; else y.bekleyen += r.tutar;
  });
  const years = [...map.entries()].sort((a, b) => b[0] - a[0]);
  body.innerHTML = years.map(([yil, d]) => {
    const top = d.odenen + d.bekleyen;
    const p = top > 0 ? d.odenen / top * 100 : 0;
    return `<div class="card year-card">
      <div class="year-head"><strong>${yil}</strong><span>${d.adet} kayıt</span></div>
      <div class="year-total">${fmtTL(top)}</div>
      <div class="progress"><div class="progress-fill ok" style="width:${p}%"></div></div>
      <div class="year-stats">
        <div><span>Ödenen</span><strong class="c-green">${fmtTL(d.odenen)}</strong></div>
        <div><span>Bekleyen</span><strong class="c-rose">${fmtTL(d.bekleyen)}</strong></div>
        <div><span>Oran</span><strong>${fmtPct(p)}</strong></div>
      </div>
    </div>`;
  }).join('');
}
