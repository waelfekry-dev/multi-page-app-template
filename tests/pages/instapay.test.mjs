import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click } from '../helpers/dom.mjs';
import { addToCart, readOrders, signIn, writeDelivery } from '../../assets/js/store.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { init } from '../../assets/js/pages/instapay.js';

const CATS = [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }];

function seed() {
  applySheetData({
    categories: CATS,
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price: 100, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery: 25 }, orders: [],
  });
}

function ready(storage) {
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  addToCart(storage, 'p-1', 1);
}

test('انستا باي: الصفحة فيها رقم التحويل ورفع الإيصال والفاتورة', async () => {
  seed();
  const { document, storage } = loadPage('instapay.html');
  ready(storage);
  const state = await init({ document, storage, load: noLoad, navigate: () => {} });
  assert.equal(state.method, 'instapay');
  const box = document.querySelector('#pay').textContent;
  assert.match(box, /انستا باي/);
  assert.match(box, /تورتة/);
  assert.ok(document.querySelector('#pay-number'));
  assert.match(document.querySelector('#pay-receipt').closest('.field').textContent, /وضع فاتورة التحويل/);
});
