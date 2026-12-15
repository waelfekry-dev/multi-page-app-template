// صفحة «تفريغ السلة»: بتعرض اللي هيتشال وبتأكد قبل التنفيذ.
import { clearCart, readCart } from '../store.js';
import { boot, loadDelay, renderBadges, showSkeleton, hideSkeleton } from '../ui.js';
import { prepareData } from '../data/live.js';

export function renderEmptyCart(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const count = readCart(storage).reduce((sum, line) => sum + line.qty, 0);
  const box = doc.querySelector('#ec-count');
  if (box) box.textContent = String(count);
  // صياغة عربية سليمة: صنف واحد / صنفين / أصناف.
  const label = doc.querySelector('#ec-count-label');
  if (label) label.textContent = count === 1 ? 'صنف واحد' : count === 2 ? 'صنفين' : `${count} أصناف`;
  renderBadges(doc, storage);
  return count;
}

export function confirmEmpty(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  clearCart(storage);
  const wrap = doc.querySelector('#ec-wrap');
  const done = doc.querySelector('#ec-done');
  if (wrap) wrap.hidden = true;
  if (done) done.hidden = false;
  renderBadges(doc, storage);
  return { ok: true };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'empty-cart');
  const skeleton = doc.querySelector('#ec-skeleton');
  if (skeleton) { showSkeleton(doc, skeleton, { cards: 1, lines: 1 }); await load(); hideSkeleton(skeleton); }
  renderEmptyCart({ document: doc, storage });
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'confirmEmpty') confirmEmpty({ document: doc, storage });
  });
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'empty-cart') init();
