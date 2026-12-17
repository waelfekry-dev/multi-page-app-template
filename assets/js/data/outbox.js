// صندوق صادر للطلبات اللي بتتعمل من غير نت (أو والنت واقع لحظتها).
// كل طلب بيتخزن بمفتاح تكرار خاص بيه، وحالته واضحة: منتظر / اتبعت / فشل / السعر اتغير.
// مفيش طلب بيتسجل بسعر قديم: لو السعر اتغيّر قبل الإرسال، بنوقفه ونطلب تأكيد العميل.
import { createOrderRequest } from './users-api.js';
import { catalogConfigured, freshCatalogItems } from './live.js';
import { addOrder, readSessionToken } from '../store.js';

const OUTBOX_KEY = 'demo-app:outbox';
export const MAX_ATTEMPTS = 5;
export const PRICE_EPSILON = 0.004;

export const OUTBOX_STATUS = {
  pending: 'مش متبعت',
  sent: 'اتبعت',
  failed: 'فشل',
  price: 'السعر اتغير',
};

export function readOutbox(storage) {
  try {
    const raw = JSON.parse(storage.getItem(OUTBOX_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((entry) => entry && entry.key) : [];
  } catch (error) {
    return [];
  }
}

function writeOutbox(storage, list) {
  try {
    storage.setItem(OUTBOX_KEY, JSON.stringify(list));
    return true;
  } catch (error) {
    return false;
  }
}

export function pendingCount(storage) {
  return readOutbox(storage).filter((entry) => entry.status === 'pending' || entry.status === 'price').length;
}

// order: نسخة العرض (بتظهر في «طلباتي»)، payload: نفس اللي بيتبعت للخدمة.
export function queueOrder(storage, { order, payload }) {
  if (!order || !payload) return { ok: false, error: 'طلب غير مكتمل.' };
  const list = readOutbox(storage);
  const key = String(payload.idempotency_key || '');
  if (!key) return { ok: false, error: 'مفتاح الطلب ناقص.' };
  if (list.some((entry) => entry.key === key)) return { ok: true, existing: true };
  // التوكن مش بيتخزن مع الطلب: بنحطه وقت الإرسال من الجلسة الحالية.
  const safePayload = { ...payload };
  delete safePayload.token;
  const entry = {
    key,
    orderId: String(order.id || ''),
    order,
    payload: safePayload,
    status: 'pending',
    attempts: 0,
    at: new Date().toISOString(),
    error: '',
    changes: [],
  };
  list.push(entry);
  if (!writeOutbox(storage, list)) return { ok: false, error: 'مساحة التخزين على الجهاز مليانة.' };
  return { ok: true, entry };
}

export function updateEntry(storage, key, patch) {
  const list = readOutbox(storage);
  const at = list.findIndex((entry) => entry.key === key);
  if (at < 0) return null;
  list[at] = { ...list[at], ...patch };
  writeOutbox(storage, list);
  return list[at];
}

export function removeEntry(storage, key) {
  const list = readOutbox(storage).filter((entry) => entry.key !== key);
  return writeOutbox(storage, list);
}

// مقارنة أسعار الطلب المتخزن بالكتالوج الحالي. بيرجّع الفروق واللي خلص من المتجر.
export function compareOrderWithFresh(order, freshItems = []) {
  const byId = new Map();
  (freshItems || []).forEach((item) => { if (item && item.id != null) byId.set(String(item.id), item); });
  const changed = [];
  const blocked = [];
  ((order && order.items) || []).forEach((line) => {
    const now = byId.get(String(line.id));
    const name = (now && now.name) || line.name || String(line.id);
    if (!now) { blocked.push({ id: line.id, name, why: 'gone' }); return; }
    if (now.unavailable) { blocked.push({ id: line.id, name, why: 'out' }); return; }
    const before = Number(line.price) || 0;
    const after = Number(now.price) || 0;
    if (Math.abs(before - after) > PRICE_EPSILON) changed.push({ id: line.id, name, old: before, new: after });
  });
  return { changed, blocked };
}

// نص واضح للعميل: السعر اتغير من كذا لكذا.
export function changeSummary(changes = [], blocked = []) {
  const rows = [];
  changes.forEach((row) => { rows.push(`سعر «${row.name}» بقى ${row.new} بدل ${row.old}`); });
  blocked.forEach((row) => { rows.push(row.why === 'out' ? `«${row.name}» خلص من المتجر` : `«${row.name}» بقى مش موجود`); });
  return rows.join(' · ');
}

function totalOf(order) {
  return ((order && order.items) || []).reduce((sum, line) => sum + (Number(line.price) || 0) * (Number(line.qty) || 0), 0);
}

// مراجعة الطلبات المتخزنة من غير إرسال: بتحدّث حالة السعر بس.
// مفيش أي طلب بيتبعت لوحده — الإرسال بيحصل بدوسة من العميل على «إرسال الطلب».
export async function checkOutbox(env = {}) {
  const storage = env.storage ?? globalThis.localStorage;
  const list = readOutbox(storage);
  const result = { ready: 0, price: 0, failed: 0, checked: list.length };
  if (!list.length) return result;

  let fresh = null;
  try {
    fresh = await freshCatalogItems({ fetch: env.fetch, wait: env.wait });
  } catch (error) {
    fresh = null;
  }

  list.forEach((entry) => {
    if (entry.status === 'failed') { result.failed += 1; return; }
    if (entry.status === 'sent') return;
    if (fresh) {
      const check = compareOrderWithFresh(entry.order, fresh);
      if (check.changed.length || check.blocked.length) {
        updateEntry(storage, entry.key, {
          status: 'price',
          changes: check.changed,
          blocked: check.blocked,
          error: changeSummary(check.changed, check.blocked),
        });
        result.price += 1;
        return;
      }
      if (entry.status === 'price') {
        updateEntry(storage, entry.key, { status: 'pending', changes: [], blocked: [], error: '' });
      }
    }
    result.ready += 1;
  });
  return result;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

// إرسال طلب واحد من الطابور بدوسة العميل. env.confirmed = العميل وافق على السعر الجديد.
export async function sendEntry(storage, key, env = {}) {
  const list = readOutbox(storage);
  let entry = list.find((row) => row.key === key);
  if (!entry) return { ok: false, error: 'الطلب مش موجود في الطابور.' };

  let fresh = null;
  let catalogFailed = false;
  try {
    fresh = await freshCatalogItems({ fetch: env.fetch, wait: env.wait });
  } catch (error) {
    catalogFailed = true;
  }
  if (!fresh) catalogFailed = true;
  // ممنوع إرسال من غير تأكيد السعر: لو الكتالوج ما اتقراش، بنوقف ونقولها للعميل.
  // (لو المتجر مش مضبوط على كتالوج، السيرفر هو اللي بيراجع السعر بنفسه.)
  if (catalogFailed && catalogConfigured()) {
    const offline = env.online === false
      || (env.online === undefined && globalThis.navigator && globalThis.navigator.onLine === false);
    return {
      ok: false,
      retry: true,
      message: offline
        ? 'مفيش نت دلوقتي. الطلب لسه متخزن، ابعتُه لما النت يرجع.'
        : 'مش قادر أتأكد من السعر دلوقتي. جرّب تاني.',
    };
  }

  if (fresh) {
    const check = compareOrderWithFresh(entry.order, fresh);
    if (check.blocked.length) {
      const message = changeSummary([], check.blocked);
      updateEntry(storage, key, { status: 'price', changes: check.changed, blocked: check.blocked, error: message });
      return { ok: false, blocked: true, message };
    }
    if (check.changed.length && !env.confirmed) {
      // مفيش إرسال بسعر قديم: بنوقف ونطلب تأكيد العميل.
      const message = changeSummary(check.changed, []);
      updateEntry(storage, key, { status: 'price', changes: check.changed, blocked: [], error: message });
      return { ok: false, needConfirm: true, changes: check.changed, message };
    }
    if (check.changed.length && env.confirmed) {
      acceptNewPrice(storage, key, fresh);
      entry = readOutbox(storage).find((row) => row.key === key) || entry;
    }
  }

  // التوكن الحالي وقت الإرسال، مش اللي كان متخزن.
  const token = readSessionToken(storage);
  if (!token) {
    return { ok: false, auth: true, message: 'لازم تسجّل الدخول تاني عشان نبعت الطلب.' };
  }
  const outbound = { ...entry.payload, token };

  let sent = null;
  try {
    sent = await withTimeout(
      createOrderRequest(outbound, { fetchImpl: env.fetchImpl }),
      env.timeoutMs || 12000,
    );
  } catch (error) {
    const attempts = Number(entry.attempts || 0) + 1;
    const dead = attempts >= MAX_ATTEMPTS;
    const message = dead
      ? 'الطلب ما اتبعتش بعد كذا محاولة. جرّب تبعته تاني بعد شوية.'
      : 'النت واقع دلوقتي. الطلب لسه متخزن، جرّب تبعته تاني.';
    updateEntry(storage, key, { attempts, status: dead ? 'failed' : 'pending', error: message });
    return { ok: false, retry: !dead, failed: dead, message };
  }

  if (sent && sent.ok === true) {
    const order = { ...entry.order };
    if (sent.code) order.code = String(sent.code);
    if (sent.subtotal !== undefined && sent.subtotal !== null) order.subtotal = Number(sent.subtotal);
    if (sent.total !== undefined && sent.total !== null) order.total = Number(sent.total);
    try { addOrder(storage, order); } catch (error) { /* لو التخزين اتملى، السيرفر عنده الطلب */ }
    removeEntry(storage, key);
    return { ok: true, order };
  }

  // مشكلة شبكة من جوه الخدمة (timeout/5xx/رد مقطوع): الطلب يفضل في الطابور ويتعاد إرساله.
  if (sent && sent.code === 'network') {
    const attempts = Number(entry.attempts || 0) + 1;
    const dead = attempts >= MAX_ATTEMPTS;
    const retryMessage = dead
      ? 'الطلب ما اتبعتش بعد كذا محاولة. جرّب تبعته تاني بعد شوية.'
      : 'النت واقع دلوقتي. الطلب لسه متخزن، جرّب تبعته تاني.';
    updateEntry(storage, key, { attempts, status: dead ? 'failed' : 'pending', error: retryMessage });
    return { ok: false, retry: !dead, failed: dead, message: retryMessage };
  }
  const message = (sent && (sent.error || (sent.sessionExpired ? 'انتهت جلستك. سجل الدخول وابعت الطلب تاني.' : ''))) || 'الخدمة رفضت الطلب.';
  updateEntry(storage, key, { status: 'failed', error: message });
  return { ok: false, failed: true, message };
}

// إرسال تلقائي للطلبات المتخزنة أول ما النت يرجع.
// الطلب اللي سعره اتغير أو صنفه خلص ما بيتبعتش لوحده: بيفضل مستني العميل يوافق.
export async function autoFlush(storage, env = {}) {
  const list = readOutbox(storage);
  const result = { sent: 0, kept: 0, failed: 0, total: list.length };
  if (!list.length) return result;
  const offline = env.online === false
    || (env.online === undefined && globalThis.navigator && globalThis.navigator.onLine === false);
  if (offline) {
    result.kept = list.filter((entry) => entry.status === 'pending').length;
    return result;
  }
  const wait = env.wait || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  await checkOutbox({ storage, fetch: env.fetch, wait: env.wait, online: env.online });
  // محاولتين: النت بيرجع وهو لسه بيفتح، فمحاولة واحدة كتير بتفشل وترجع الطلب للطابور.
  for (let pass = 0; pass < 2; pass += 1) {
    const pending = readOutbox(storage).filter((entry) => entry.status === 'pending');
    if (!pending.length) break;
    for (const entry of pending) {
      const outcome = await sendEntry(storage, entry.key, {
        storage,
        fetch: env.fetch,
        fetchImpl: env.fetchImpl || env.fetch,
        wait: env.wait,
        online: env.online,
        timeoutMs: env.timeoutMs,
        confirmed: false,
      });
      if (outcome && outcome.ok) result.sent += 1;
      else if (outcome && (outcome.needConfirm || outcome.blocked)) result.kept += 1;
      else result.failed += 1;
    }
    const stillPending = readOutbox(storage).some((entry) => entry.status === 'pending');
    if (pass === 0 && stillPending) await wait(2500);
  }
  return result;
}

// العميل أكد السعر الجديد: بنحدّث نسخة الطلب بأسعار الكتالوج الحالي وبنرجّعه للطابور.
export function acceptNewPrice(storage, key, freshItems = []) {
  const list = readOutbox(storage);
  const entry = list.find((row) => row.key === key);
  if (!entry) return { ok: false, error: 'الطلب مش موجود في الطابور.' };
  const byId = new Map();
  (freshItems || []).forEach((item) => { if (item && item.id != null) byId.set(String(item.id), item); });
  const items = (entry.order.items || []).map((line) => {
    const now = byId.get(String(line.id));
    return now ? { ...line, price: Number(now.price) || 0, name: now.name || line.name } : line;
  });
  const subtotal = items.reduce((sum, line) => sum + (Number(line.price) || 0) * (Number(line.qty) || 0), 0);
  const order = { ...entry.order, items, subtotal };
  const payload = { ...entry.payload, items: JSON.stringify(items) };
  updateEntry(storage, key, { order, payload, status: 'pending', changes: [], blocked: [], error: '', attempts: 0 });
  return { ok: true, total: subtotal };
}
