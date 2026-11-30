// Ekranları yenileme ve değişiklikleri kaydetme (geri alma desteğiyle)
import { S, save, snapshot, restore, applySnapshot } from './store.js';
import { snack } from './ui.js';
import { renderHeader, renderHome, renderLoadError } from './home.js';
import { renderBudget } from './budget.js';
import { renderAnalytics } from './analytics.js';
import { renderSettings } from './settings.js';
import { renderHoldings } from './holdings.js';

export function refresh() {
  renderHeader();
  renderLoadError();
  if (S.tab === 'home') renderHome();
  if (S.tab === 'budget') renderBudget();
  if (S.tab === 'analytics') renderAnalytics();
  if (S.tab === 'settings') renderSettings();
  if (S.tab === 'assets') renderHoldings();
}

// mutator kayıtları değiştirir; kaydetme başarısız olursa değişiklik geri alınır.
export async function commit(mutator, { message, undo = false, duration } = {}) {
  const snap = snapshot();
  const result = mutator();
  try {
    await save();
  } catch (e) {
    applySnapshot(snap);
    refresh();
    snack(e.message || 'Kaydedilemedi', { type: 'err', duration: 5000 });
    return undefined;
  }
  refresh();
  const msg = typeof message === 'function' ? message(result) : message;
  if (msg) {
    snack(msg, undo ? {
      action: 'Geri al',
      duration,
      onAction: async () => {
        try {
          await restore(snap);
          S.selection.clear();
          refresh();
          snack('Geri alındı');
        } catch (e) {
          snack(e.message || 'Geri alınamadı', { type: 'err' });
        }
      },
    } : {});
  }
  return result;
}
