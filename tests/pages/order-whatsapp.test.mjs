import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { addToCart, signIn, writeDelivery } from '../../assets/js/store.js';
import { init } from '../../assets/js/pages/order-whatsapp.js';
import { applySheetData } from '../../assets/js/data/live.js';

const seed = () => applySheetData({
  categories: [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }],
  items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
  offers: [], ads: [], settings: { delivery: 25, whatsapp: '201013983753' }, orders: [],
});

test('الطلب عبر واتساب: الرسالة جاهزة والزرار بيفتح واتساب المحل', async () => {
  seed();
  const { document, storage } = loadPage('order-whatsapp.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  writeDelivery(storage, { name: 'عميل', phone: '01000000001', city: 'ميت الديبة', address: 'بجوار المسجد' });
  addToCart(storage, 'p-1', 1);
  const state = await init({ document, storage, load: noLoad });
  assert.equal(state.complete, true);
  assert.match(document.querySelector('#ow-message').textContent, /طلبية جديدة/);
  assert.match(document.querySelector('#ow-message').textContent, /الاسم: عميل/);
  assert.match(document.querySelector('#ow-send').getAttribute('href'), /^https:\/\/wa\.me\/201013983753/);
});

test('الطلب عبر واتساب: من غير عنوان بيطلب تكميل البيانات', async () => {
  seed();
  const { document, storage } = loadPage('order-whatsapp.html');
  signIn(storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  addToCart(storage, 'p-1', 1);
  const state = await init({ document, storage, load: noLoad });
  assert.equal(state.complete, false);
  assert.equal(document.querySelector('#ow-gate').hidden, false);
  assert.equal(document.querySelector('#ow-body').hidden, true);
});
