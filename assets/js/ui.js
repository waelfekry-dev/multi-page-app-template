import { cartCount, readSettings } from './store.js';

export function setActiveNav(doc, pageId) {
  doc.querySelectorAll('[data-nav]').forEach((link) => {
    link.classList.toggle('is-active', link.dataset.page === pageId);
  });
}

export function renderCartBadge(doc, storage) {
  const badge = doc.querySelector('[data-cart-badge]');
  if (!badge) return 0;
  const count = cartCount(storage);
  badge.textContent = String(count);
  badge.hidden = count === 0;
  return count;
}

export function applyTheme(doc, storage) {
  const settings = readSettings(storage);
  doc.body.classList.toggle('dark', settings.dark);
  doc.body.classList.toggle('compact', settings.compact);
  return settings;
}

export function toast(doc, message) {
  const box = doc.querySelector('#toast');
  if (!box) return false;
  box.textContent = message;
  box.classList.add('show');
  if (box._hideTimer) clearTimeout(box._hideTimer);
  box._hideTimer = setTimeout(() => box.classList.remove('show'), 1500);
  return true;
}

export function formatPrice(value) {
  return `${Number(value).toFixed(2)} $`;
}
