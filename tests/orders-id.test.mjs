import test from 'node:test';
import assert from 'node:assert/strict';
import { nextOrderId, addOrder, readOrders } from '../assets/js/store.js';

function storage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('كود الطلب فريد لكل عميل وبيبدأ بـ R-', () => {
  const store = storage();
  const id = nextOrderId(store);
  assert.match(id, /^R-[0-9A-Z]{6,}[0-9]{3}$/, id);
});

test('كود الطلب ما بيتكررش حتى لو الوقت واحد', () => {
  const store = storage();
  const now = 1765000000000;
  const a = nextOrderId(store, now, () => 0.111);
  addOrder(store, { id: a, total: 1 });
  const b = nextOrderId(store, now, () => 0.111);
  assert.notEqual(a, b, 'نفس الوقت ونفس العشوائي لازم يطلع كود تاني');
  addOrder(store, { id: b, total: 1 });
  assert.equal(new Set(readOrders(store).map((o) => o.id)).size, 2);
});

test('كود الطلب بيتغير مع الوقت', () => {
  const store = storage();
  const a = nextOrderId(store, 1765000000000, () => 0.5);
  const b = nextOrderId(store, 1765000005000, () => 0.5);
  assert.notEqual(a, b);
});

test('مفيش أي كود طلب فيه DEMO', () => {
  const store = storage();
  for (let i = 0; i < 50; i += 1) {
    const id = nextOrderId(store, 1765000000000 + i * 1000);
    assert.doesNotMatch(id, /DEMO/i);
    addOrder(store, { id, total: 1 });
  }
  assert.equal(readOrders(store).length, 50);
  assert.equal(new Set(readOrders(store).map((o) => o.id)).size, 50);
});
