// تسخين كاش الصفحات المتوقعة: بعد ما الصفحة الحالية تخلص رسم، بنجيب الإشعارات والطلبات
// مرة واحدة في الخلفية ونحفظهم في الكاش قصير الأجل، فأول ما العميل يدخل الصفحتين
// بيفتحوا فورًا من المحفوظ وبعدها بيتحدّثوا. من غير ما نعطّل رسم أي حاجة.
import { loadCustomerNotifications, loadCustomerOrders, readSessionToken } from '../store.js';
import { currentAccount } from './account-scope.js';
import { readStale, writeStale } from './stale.js';

const idleRun = (fn) => {
  const idle = globalThis.requestIdleCallback;
  if (typeof idle === 'function') return idle(fn, { timeout: 2500 });
  return setTimeout(fn, 1200);
};

export function warmAccountCache(storage, options = {}) {
  try {
    if (!storage || !readSessionToken(storage)) return Promise.resolve(false);
  } catch (error) {
    return Promise.resolve(false);
  }
  const account = currentAccount(storage);
  return new Promise((resolve) => {
    idleRun(async () => {
      try {
        if (!readStale('notifications', account, storage)) {
          const notifications = await loadCustomerNotifications(storage, { fetchImpl: options.fetchImpl });
          if (notifications.ok) writeStale('notifications', account, storage, notifications.notifications || []);
        }
        if (!readStale('orders', account, storage)) {
          const orders = await loadCustomerOrders(storage, { fetchImpl: options.fetchImpl });
          if (orders.ok) writeStale('orders', account, storage, orders.orders || []);
        }
        resolve(true);
      } catch (error) {
        resolve(false);
      }
    });
  });
}
