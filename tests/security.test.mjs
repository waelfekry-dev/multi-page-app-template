import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from './helpers/dom.mjs';
import { DEFAULT_USERS } from '../assets/js/data/users.js';
import { addUser, setUserPassword, verifyLogin, nextOrderId, randomDigits, readUsers, readDelivery, signIn, signOut, writeDelivery } from '../assets/js/store.js';
import { hashPassword, passwordSalt } from '../assets/js/password.js';
import { renderCategoryStrip, renderOffers } from '../assets/js/pages/home.js';
import { applySheetData } from '../assets/js/data/live.js';
import * as sheet from '../assets/js/data/sheet.js';

const memStore = () => {
  const map = new Map();
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

test('الأمان: مفيش أي مستخدم أو كلمة سر جاهزة في النسخة المنشورة', () => {
  assert.deepEqual(DEFAULT_USERS, [], 'ممنوع حساب تجريبي بكلمة سر معروفة');
});

test('الأمان: كلمة السر بتتحفظ hash بملح، مفيش نص صريح على الجهاز', async () => {
  const storage = memStore();
  await addUser(storage, { phone: '01000000001', name: 'عميل', password: '12345678' });
  const raw = [...storage.map.values()].join(' ');
  assert.doesNotMatch(raw, /12345678/, 'كلمة السر ما تظهرش نص صريح في التخزين');
  const user = readUsers(storage).find((entry) => entry.phone === '01000000001');
  assert.equal(user.password, undefined, 'readUsers ما بترجّعش كلمة السر');
  assert.ok(user.hash && user.salt, 'محفوظ hash + ملح');
  assert.equal((await verifyLogin(storage, '01000000001', '12345678')).ok, true);
  assert.equal((await verifyLogin(storage, '01000000001', '87654321')).ok, false);
});

test('الأمان: نفس كلمة السر بملحين مختلفين بتطلع hash مختلف', async () => {
  const a = await hashPassword('12345678', passwordSalt());
  const b = await hashPassword('12345678', passwordSalt());
  assert.notEqual(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('الأمان: تغيير كلمة السر بيحفظ hash كمان', async () => {
  const storage = memStore();
  await addUser(storage, { phone: '01000000001', name: 'عميل', password: '12345678' });
  await setUserPassword(storage, '01000000001', 'abcdefgh');
  const raw = [...storage.map.values()].join(' ');
  assert.doesNotMatch(raw, /abcdefgh/);
  assert.equal((await verifyLogin(storage, '01000000001', 'abcdefgh')).ok, true);
});

test('الأمان: كلمة السر أقل من 8 حروف مرفوضة عند التسجيل', async () => {
  const storage = memStore();
  const result = await addUser(storage, { phone: '01000000001', name: 'عميل', password: '1234567' });
  assert.equal(result.ok, false);
  assert.match(result.error, /8/);
});

test('الأمان: كود الطلب بياخد أرقامه من crypto مش Math.random', () => {
  const storage = memStore();
  const id = nextOrderId(storage);
  assert.match(id, /^R-[0-9A-Z]+[0-9]{3}$/);
  assert.match(randomDigits(3), /^[0-9]{3}$/);
  // العشوائية الحقيقية بتتغير بين النداءات (٣ نداءات متطابقة احتمالها 1 من مليون).
  const tails = new Set([randomDigits(6), randomDigits(6), randomDigits(6)]);
  assert.ok(tails.size >= 2, 'العشوائية ثابتة؟');
});

test('الأمان: اسم تصنيف فيه HTML بيتعرض كنص مش كود', () => {
  const { document } = loadPage('categories.html');
  const box = document.createElement('div');
  renderCategoryStrip(document, box, [{ id: 'c-1', name: '<img src=x onerror=alert(1)>', icon: 'cake', a: '#fff', b: '#eee' }]);
  assert.equal(box.querySelectorAll('img[onerror]').length, 0, 'مفيش كود اتزرع');
  assert.match(box.textContent, /onerror/);
});

test('الأمان: اسم عرض فيه HTML بيتعرض كنص', () => {
  const { document } = loadPage('index.html');
  const box = document.createElement('div');
  renderOffers(document, box, [{ kind: 'percent', value: 10, name: '<b onmouseover=alert(1)>خصم</b>' }]);
  assert.equal(box.querySelectorAll('[onmouseover]').length, 0);
  assert.match(box.textContent, /خصم/);
});

test('الأمان: ألوان التصنيف من الشيت ما بتتزرعش كخصائص', () => {
  const { document } = loadPage('index.html');
  const box = document.createElement('div');
  renderCategoryStrip(document, box, [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: 'red" onmouseover="alert(1)', b: '#fff' }]);
  const span = box.querySelector('.rail-ico');
  assert.equal(span.hasAttribute('onmouseover'), false);
});

test('العروض: هدف مكتوب بالاسم بيلاقي القسم مع تطبيع النص', () => {
  const { offerForItem, offerTargetMatches } = sheet;
  const cats = [{ id: '1', name: 'التورته والجاتوهات' }, { id: '3', name: 'قسم الكنافة' }];
  const offers = [{ kind: 'percent', value: 1, scope: 'قسم', target: 'التورت', status: 'مفعّل' }];
  const item = { id: '5', name: 'تورتة شوكولاتة', category: '1', price: 100 };
  const found = offerForItem(item, offers, cats);
  assert.ok(found, 'العرض لازم يلاقي القسم «التورته والجاتوهات» من هدف «التورت»');
  assert.equal(offerTargetMatches('التورت', 'التورته والجاتوهات'), true);
  assert.equal(offerTargetMatches('الكنافه', 'قسم الكنافة'), true);
  assert.equal(offerTargetMatches('كورنيه', 'التورته والجاتوهات'), false);
});

test('الخروج بيفضّي عنوان التوصيل والمنطقة (مفيش وراثة بين حسابين)', () => {
  const storage = memStore();
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'أ' });
  writeDelivery(storage, { name: 'أ', phone: '01000000001', city: 'الطويله', address: 'شارع الجمهورية' });
  assert.equal(readDelivery(storage).address, 'شارع الجمهورية');
  signOut(storage);
  const after = readDelivery(storage);
  assert.equal(after.address, '');
  assert.equal(after.city, '');
});
