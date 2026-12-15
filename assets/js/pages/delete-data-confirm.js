// صفحة «تأكيد حذف البيانات»: بتشيل الحساب والسلة والمفضلة والجلسة من الجهاز.
import { clearCart, clearFavorites, deleteUser, readSession, signOut } from '../store.js';
import { clearCache } from '../data/live.js';
import { boot } from '../ui.js';

export function confirmDelete(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const session = readSession(storage);
  if (session) deleteUser(storage, session.phone);
  signOut(storage);
  clearCart(storage);
  clearFavorites(storage);
  clearCache();
  const wrap = doc.querySelector('#dd-wrap');
  const done = doc.querySelector('#dd-done');
  if (wrap) wrap.hidden = true;
  if (done) done.hidden = false;
  return { ok: true };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  boot(doc, storage, 'delete-data-confirm');
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'confirmDelete') confirmDelete({ document: doc, storage });
  });
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'delete-data-confirm') init();
