import test from 'node:test';
import assert from 'node:assert/strict';
import { readOutbox, queueOrder, sendEntry, checkOutbox, pendingCount, acceptNewPrice } from '../assets/js/data/outbox.js';
import { orderFingerprint, readIdempotencyKey, readOrders } from '../assets/js/store.js';
import { safeNext } from '../assets/js/pages/login.js';
import { safeImageUrl } from '../assets/js/ui.js';

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    _map: map,
  };
}

const order = {
  id: 'R-TEST12345',
  items: [{ id: 'p-1', name: 'تورتة', price: 100, qty: 1 }],
  subtotal: 100,
  delivery: 25,
  total: 125,
  payment: 'cod',
  address: { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' },
};
const payload = { id: order.id, items: JSON.stringify(order.items), idempotency_key: 'abcdef1234567890', payment: 'cod' };

// كتالوج الخدمة: نفس الصنف بسعر قابل للتغيير.
function catalogFetch(price = 100) {
  const calls = { catalog: 0, order: 0 };
  const fetchImpl = async (url, options = {}) => {
    if (String(url).includes('action=public.catalog')) {
      calls.catalog += 1;
      return {
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            categories: [{ code: 'c-1', name: 'شرقي' }],
            items: [{ code: 'p-1', name: 'تورتة', category: 'c-1', price: String(price), unit: 'قطعة', available: '1', images: [] }],
            offers: [], ads: [], settings: {},
          },
        }),
      };
    }
    calls.order += 1;
    if (options.__fail) throw new Error('offline');
    return { ok: true, json: async () => ({ ok: true, id: order.id, subtotal: 100, total: 125 }) };
  };
  return { fetchImpl, calls };
}

test('الصندوق الصادر: نفس المفتاح مايتكررش في الطابور', () => {
  const storage = makeStorage();
  const first = queueOrder(storage, { order, payload });
  const again = queueOrder(storage, { order, payload });
  assert.equal(first.ok, true);
  assert.equal(again.existing, true);
  assert.equal(readOutbox(storage).length, 1);
  assert.equal(pendingCount(storage), 1);
});

test('الصندوق الصادر: مراجعة الأسعار ما بتبعتش أي طلب', async () => {
  const storage = makeStorage();
  queueOrder(storage, { order, payload });
  const { fetchImpl, calls } = catalogFetch(120);
  const result = await checkOutbox({ storage, fetch: fetchImpl });
  assert.equal(result.price, 1);
  assert.equal(calls.order, 0, 'مفيش إرسال أثناء المراجعة');
  assert.equal(readOutbox(storage)[0].status, 'price');
});

test('الصندوق الصادر: السعر اتغير = مفيش إرسال غير بعد موافقة العميل', async () => {
  const storage = makeStorage();
  queueOrder(storage, { order, payload });
  const { fetchImpl, calls } = catalogFetch(120);
  const blocked = await sendEntry(storage, payload.idempotency_key, { fetch: fetchImpl, fetchImpl });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.needConfirm, true);
  assert.match(blocked.message, /120/);
  assert.equal(calls.order, 0);

  const confirmed = await sendEntry(storage, payload.idempotency_key, { fetch: fetchImpl, fetchImpl, confirmed: true });
  assert.equal(confirmed.ok, true);
  assert.equal(calls.order, 1);
  assert.equal(readOutbox(storage).length, 0, 'الطلب خرج من الطابور بعد الإرسال');
  assert.equal(readOrders(storage).length, 1, 'الطلب اتسجل محلياً');
});

test('الصندوق الصادر: النت واقع = الطلب يفضل متخزن ومحاولة واحدة', async () => {
  const storage = makeStorage();
  queueOrder(storage, { order, payload });
  const fetchImpl = async (url) => {
    if (String(url).includes('action=public.catalog')) {
      return { ok: true, json: async () => ({ ok: true, data: { categories: [{ code: 'c-1', name: 'شرقي' }], items: [{ code: 'p-1', name: 'تورتة', category: 'c-1', price: '100', unit: 'قطعة', available: '1', images: [] }], offers: [], ads: [], settings: {} } }) };
    }
    throw new Error('offline');
  };
  const result = await sendEntry(storage, payload.idempotency_key, { fetch: fetchImpl, fetchImpl });
  assert.equal(result.ok, false);
  assert.equal(result.retry, true);
  const entry = readOutbox(storage)[0];
  assert.equal(entry.status, 'pending');
  assert.equal(entry.attempts, 1);
  assert.equal(readOrders(storage).length, 0);
});

test('مفتاح التكرار: مربوط ببصمة المحاولة مش بالجهاز', () => {
  const storage = makeStorage();
  const fp = orderFingerprint(order);
  const first = readIdempotencyKey(storage, fp);
  const again = readIdempotencyKey(storage, fp);
  assert.equal(first, again, 'نفس المحاولة = نفس المفتاح');
  const changedCart = { ...order, items: [{ id: 'p-1', name: 'تورتة', price: 100, qty: 2 }], total: 225 };
  const other = readIdempotencyKey(storage, orderFingerprint(changedCart));
  assert.notEqual(other, first, 'سلة مختلفة = مفتاح جديد');
  const otherAddress = { ...order, address: { ...order.address, address: 'شارع تاني' } };
  const third = readIdempotencyKey(storage, orderFingerprint(otherAddress));
  assert.notEqual(third, first, 'عنوان مختلف = مفتاح جديد');
});

test('رجوع الدخول: صفحات محددة بس ومفيش استعلامات زيادة', () => {
  assert.equal(safeNext('cart.html'), 'cart.html');
  assert.equal(safeNext('account.html?x=1'), 'account.html');
  assert.equal(safeNext('order.html?id=R-ABC123'), 'order.html?id=R-ABC123');
  assert.equal(safeNext('https://evil.example/x.html'), '');
  assert.equal(safeNext('javascript:alert(1)'), '');
  assert.equal(safeNext('admin.html'), '');
});

test('روابط الصور: http/https أو data:image بس', () => {
  assert.equal(safeImageUrl('https://cdn.example/a.jpg'), 'https://cdn.example/a.jpg');
  assert.equal(safeImageUrl('javascript:alert(1)'), '');
  assert.equal(safeImageUrl('data:text/html;base64,PHNjcmlwdD4='), '');
  assert.match(safeImageUrl('data:image/png;base64,iVBORw0KGgo='), /^data:image\/png/);
});
