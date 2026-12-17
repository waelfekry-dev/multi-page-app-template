import test from 'node:test';
import assert from 'node:assert/strict';
import { signIn, signOut, readDelivery, writeDelivery, readCart, writeCart, addToCart } from '../assets/js/store.js';
import { readChosenArea, chooseArea } from '../assets/js/data/areas.js';

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    _map: map,
  };
}

test('جهاز مستعمل: عنوان حساب قديم ما يظهرش لحساب جديد', () => {
  const storage = makeStorage();
  signIn(storage, { phone: '01000000099', name: 'عميل قديم' });
  writeDelivery(storage, { name: 'عميل قديم', phone: '01000000099', city: 'الطويله', address: 'شارع ١' });
  assert.equal(readDelivery(storage).city, 'الطويله');

  // نفس المتصفح، حساب جديد
  signIn(storage, { phone: '01000000088', name: 'عميل جديد' });
  const fresh = readDelivery(storage);
  assert.equal(fresh.city, '');
  assert.equal(fresh.address, '');
  assert.equal(fresh.phone, '01000000088');
  assert.equal(fresh.name, 'عميل جديد');
});

test('جهاز مستعمل: سلة ومنطقة حساب قديم ما يتعرضوش لحساب جديد', () => {
  const storage = makeStorage();
  signIn(storage, { phone: '01000000099', name: 'عميل قديم' });
  writeCart(storage, [{ id: 'p-05', qty: 2 }]);
  chooseArea(storage, 'الطويله');

  signIn(storage, { phone: '01000000088', name: 'عميل جديد' });
  assert.deepEqual(readCart(storage), []);
  assert.equal(readChosenArea(storage), null);
});

test('سلة الضيف بتتحوّل لحسابه أول ما يسجل، وما بتضيعش', () => {
  const storage = makeStorage();
  writeCart(storage, [{ id: 'p-05', qty: 1 }]);
  assert.equal(readCart(storage).length, 1);

  signIn(storage, { phone: '01000000088', name: 'عميل' });
  const lines = readCart(storage);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].id, 'p-05');

  // بعد الخروج مفيش حساب: السلة ما بتتعرضش، لكن محفوظة لصاحبها
  signOut(storage);
  assert.deepEqual(readCart(storage), []);
  signIn(storage, { phone: '01000000088', name: 'عميل' });
  assert.equal(readCart(storage).length, 1);
  // وحساب تاني ما يشوفهاش
  signIn(storage, { phone: '01000000077', name: 'تاني' });
  assert.deepEqual(readCart(storage), []);
});

test('الخروج بيفضّي بيانات إتمام الطلب', () => {
  const storage = makeStorage();
  signIn(storage, { phone: '01000000099', name: 'عميل' });
  writeDelivery(storage, { name: 'عميل', phone: '01000000099', city: 'الطويله', address: 'شارع ١' });
  signOut(storage);
  const after = readDelivery(storage);
  assert.equal(after.city, '');
  assert.equal(after.address, '');
});

test('إضافة للسلة بتسجّل صاحبها', () => {
  const storage = makeStorage();
  signIn(storage, { phone: '01000000099', name: 'عميل' });
  addToCart(storage, 'p-05', 1);
  assert.equal(storage.getItem('demo-app:cart-owner'), '01000000099');
});
