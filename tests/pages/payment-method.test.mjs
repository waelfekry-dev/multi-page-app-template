import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click } from '../helpers/dom.mjs';
import { addToCart, readOrders, signIn, writeDelivery } from '../../assets/js/store.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { init } from '../../assets/js/pages/payment-method.js';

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

test('طرق الدفع: الصفحة فيها التلات خيارات بالترتيب الصح', async () => {
  seed();
  const { document, storage } = loadPage('payment-method.html');
  const state = await init({ document, storage, load: noLoad });
  assert.equal(state.count, 3);
  const links = [...document.querySelectorAll('main .list a')];
  assert.deepEqual(links.map((a) => a.getAttribute('href')), ['vodafone-cash.html?method=vodafone', 'instapay.html?method=instapay', 'cod.html?method=cod']);
  assert.match(links[0].textContent, /فودافون كاش/);
  assert.match(links[1].textContent, /انستا باي/);
  assert.match(links[2].textContent, /الدفع عند الاستلام/);
});
