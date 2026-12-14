import { readOrders } from '../store.js';
import { boot, escapeHtml, guardRole, icon, loadDelay, price, showSkeleton, hideSkeleton } from '../ui.js';
import { prepareData } from '../data/live.js';

export function stats(env = {}) {
  const storage = env.storage ?? globalThis.localStorage;
  const orders = readOrders(storage);
  return { orders: orders.length, revenue: orders.reduce((sum, order) => sum + order.total, 0), items: 24 };
}

export function renderDashboard(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const numbers = stats(env);
  doc.querySelector('#stat-orders').textContent = String(numbers.orders);
  doc.querySelector('#stat-revenue').textContent = price(numbers.revenue);
  doc.querySelector('#stat-items').textContent = String(numbers.items);
  const list = doc.querySelector('#owner-recent');
  list.innerHTML = '';
  readOrders(storage).slice(0, 3).forEach((order) => {
    const row = doc.createElement('a');
    row.className = 'list-row';
    row.href = 'owner-orders.html';
    row.dataset.nav = '';
    row.dataset.page = 'owner-orders';
    row.innerHTML = `<span class="cat-ico">${icon('box')}</span><span class="grow"><span class="title">${escapeHtml(order.id)}</span><span class="muted small" style="display:block">${price(order.total)}</span></span><span class="pill ok">جديد</span>`;
    list.appendChild(row);
  });
  return numbers;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'owner-dashboard');
  const gate = guardRole(doc, storage, 'owner', 'صاحب المحل');
  if (!gate.allowed) return { allowed: false };
  const skeleton = doc.querySelector('#owner-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  hideSkeleton(skeleton);
  return { allowed: true, ...renderDashboard({ document: doc, storage }) };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
