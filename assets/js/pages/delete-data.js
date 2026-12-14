import { clearCart, clearFavorites, deleteUser, readSession, signOut } from '../store.js';
import { clearCache } from '../data/live.js';
import { boot, toast } from '../ui.js';

function toggle(doc, rowId, confirmId, show) {
  const row = doc.querySelector(rowId);
  const confirm = doc.querySelector(confirmId);
  if (row) row.hidden = show;
  if (confirm) confirm.hidden = !show;
  return true;
}

// الخطوة الأولى: إظهار التأكيد بدل الزرار.
export function askDelete(doc) { return toggle(doc, '#row-delete', '#confirm-delete', true); }
export function cancelDelete(doc) { return toggle(doc, '#row-delete', '#confirm-delete', false); }
export function askCache(doc) { return toggle(doc, '#row-cache', '#confirm-cache', true); }
export function cancelCache(doc) { return toggle(doc, '#row-cache', '#confirm-cache', false); }

// حذف بيانات المستخدم من الجهاز: الحساب والسلة والمفضلة والجلسة وذاكرة التخزين المؤقت.
export function confirmDelete(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const session = readSession(storage);
  if (session) deleteUser(storage, session.phone);
  signOut(storage);
  clearCart(storage);
  clearFavorites(storage);
  clearCache();
  toast(doc, 'تم حذف بياناتك من الجهاز');
  navigate('index.html');
  return { ok: true };
}

export function confirmCache(env = {}) {
  const doc = env.document ?? globalThis.document;
  clearCache();
  toast(doc, 'تم مسح ذاكرة التخزين المؤقت');
  return { ok: true };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  boot(doc, storage, 'delete-data');
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'askDelete') askDelete(doc);
    else if (action === 'cancelDelete') cancelDelete(doc);
    else if (action === 'confirmDelete') confirmDelete({ document: doc, storage, navigate: env.navigate });
    else if (action === 'askCache') askCache(doc);
    else if (action === 'cancelCache') cancelCache(doc);
    else if (action === 'confirmCache') confirmCache({ document: doc });
  });
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
