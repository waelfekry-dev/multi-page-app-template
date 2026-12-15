// صفحة «تأكيد حذف البيانات»: بتشيل الحساب والسلة والمفضلة والجلسة من الجهاز.
import { clearCart, clearFavorites, deleteUser, readOrders, readSession, signOut } from '../store.js';
import { clearCache } from '../data/live.js';
import { boot } from '../ui.js';

// الطلبات اللي لسه شغّالة (مش اتسلّمت ومش ملغية) — لو موجودة بنحذّر العميل قبل الحذف.
export const ACTIVE_STATUSES = ['new', 'confirmed', 'out'];

export function activeOrders(storage) {
  return readOrders(storage).filter((order) => order && ACTIVE_STATUSES.includes(String(order.status || '')));
}

export function warnActiveOrders(doc, orders) {
  const box = doc.querySelector('#dd-active');
  const text = doc.querySelector('#dd-active-text');
  if (!box) return 0;
  if (!orders.length) {
    box.hidden = true;
    const old = doc.querySelector('#dd-active-codes');
    if (old) old.remove();
    return 0;
  }
  const count = orders.length;
  // عربي سليم: طلب واحد / طلبتين / ٣ طلبات.
  const label = count === 1
    ? 'طلب واحد لسه شغّال'
    : count === 2 ? 'طلبتين لسه شغّالين' : `${count} طلبات لسه شغّالة`;
  if (text) {
    text.textContent = 'حذف البيانات بيشيل حسابك من الجهاز بس، ومش بيلغي الطلب. '
      + `عندك ${label}، وهيفضل عند المحل ويتسلّم عادي.`;
  }
  // أكواد الطلبات في سطر لوحدها باتجاه لاتيني عشان ما تتقطعش في نص الكود.
  const codes = orders.map((order) => order && order.id).filter(Boolean);
  let line = doc.querySelector('#dd-active-codes');
  if (codes.length) {
    if (!line) {
      line = doc.createElement('p');
      line.id = 'dd-active-codes';
      line.className = 'muted small';
      line.setAttribute('dir', 'ltr');
      line.style.cssText = 'margin:4px 0 0;font-weight:700;letter-spacing:.4px';
      box.appendChild(line);
    }
    line.textContent = codes.join(' · ');
  } else if (line) {
    line.remove();
  }
  box.hidden = false;
  return count;
}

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
  const pending = activeOrders(storage);
  warnActiveOrders(doc, pending);
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action !== 'confirmDelete') return;
    // لو فيه طلب جاري: أول دوسة بتظهر التحذير وتطلب تأكيد تاني، والتانية بتحذف فعلاً.
    if (pending.length && button.dataset.ack !== '1') {
      warnActiveOrders(doc, pending);
      button.dataset.ack = '1';
      button.textContent = 'أنا فاهم، احذف بياناتي';
      const box = doc.querySelector('#dd-active');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
      return;
    }
    confirmDelete({ document: doc, storage });
  });
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'delete-data-confirm') init();
