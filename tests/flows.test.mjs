import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad, fillCheckout, flush, serviceReply } from './helpers/dom.mjs';
import { chooseArea } from '../assets/js/data/areas.js';
import { addUser, readCart, readFavorites, readOrders, readSession, signIn, writeDelivery, writeSessionToken } from '../assets/js/store.js';
import { init as initItems } from '../assets/js/pages/items.js';
import { init as initCart } from '../assets/js/pages/cart.js';
import { init as initCheckout } from '../assets/js/pages/checkout.js';
import { init as initPlaceOrder } from '../assets/js/pages/place-order.js';
import { init as initConfirmation } from '../assets/js/pages/order-confirmation.js';
import { init as initCod } from '../assets/js/pages/cod.js';
import { init as initLogin } from '../assets/js/pages/login.js';
import { init as initAccount } from '../assets/js/pages/account.js';
import { init as initSearch } from '../assets/js/pages/search.js';
import { init as initItem } from '../assets/js/pages/item.js';
import { init as initHome } from '../assets/js/pages/home.js';
import { init as initFavorites } from '../assets/js/pages/favorites.js';

// يحاكي انتقال نفس تخزين المتصفح بين صفحتين
function carry(from, to) {
  for (let index = 0; index < from.length; index += 1) {
    const key = from.key(index);
    to.setItem(key, from.getItem(key));
  }
  return to;
}

test('تدفق الشراء: إضافة من القائمة ← السلة ← الشيك أوت ← طريقة الدفع ← طلباتي', async () => {
  const items = loadPage('items.html');
  await initItems({ document: items.document, storage: items.storage, load: noLoad });

  const card = items.document.querySelector('#items .card[data-item-id="p-05"]');
  click(items.dom, card.querySelector('[data-action="addToCartFromCard"]'));
  await flush();
  click(items.dom, card.querySelector('[data-action="addToCartFromCard"]'));
  await flush();
  assert.deepEqual(readCart(items.storage), [{ id: 'p-05', qty: 2 }]);

  const cart = loadPage('cart.html');
  carry(items.storage, cart.storage);
  const lines = await initCart({ document: cart.document, storage: cart.storage, load: noLoad });
  assert.equal(lines, 1);
  assert.equal(cart.document.querySelector('#sum-subtotal').textContent, '١٤٤٠ ج.م');
  assert.equal(cart.document.querySelector('#sum-total').textContent, '١٤٦٥ ج.م');

  // تسجيل دخول + عنوان محفوظ قبل الشيك أوت
  signIn(cart.storage, { phone: '01000000001', role: 'customer', name: 'عميل' });
  writeDelivery(cart.storage, { name: 'عميل', phone: '01000000001', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  // منطقة التوصيل بقت كتابة حرة وإجبارية
  chooseArea(cart.storage, 'ميت الديبة بجوار المدرسة');

  const checkout = loadPage('checkout.html');
  carry(cart.storage, checkout.storage);
  const navigations = [];
  await initCheckout({ document: checkout.document, storage: checkout.storage, load: noLoad, navigate: (url) => navigations.push(url), search: '?method=cod' });
  click(checkout.dom, checkout.document.querySelector('[data-action="confirmAddress"]'));
  const place = loadPage('place-order.html');
  carry(checkout.storage, place.storage);
  const placeNav = [];
  await initPlaceOrder({ document: place.document, storage: place.storage, load: noLoad, navigate: (url) => placeNav.push(url) });
  click(place.dom, place.document.querySelector('[data-action="confirmOrder"]'));
  assert.deepEqual(placeNav, ['cod.html']);

  // صفحة الدفع عند الاستلام: تأكيد الدفع بينشئ الطلب وبيوصل لطلباتي
  const cod = loadPage('cod.html');
  carry(checkout.storage, cod.storage);
  const payNav = [];
  writeSessionToken(cod.storage, 'tok-test-0123456789abcdef');
  await initCod({
    document: cod.document, storage: cod.storage, load: noLoad, navigate: (url) => payNav.push(url),
    fetchImpl: serviceReply({ ok: true, id: 'R-TEST', subtotal: 1440, total: 1465 }),
  });
  click(cod.dom, cod.document.querySelector('[data-action="confirmPay"]'));
  await flush();

  const orders = readOrders(cod.storage);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].total, 1465);
  assert.equal(orders[0].payment, 'cod');
  assert.equal(readCart(cod.storage).length, 0);
  assert.match(payNav[0], /^order-confirmation\.html\?order=/);
});

test('تدفق الدخول: تسجيل الدخول ثم ظهور الحساب والطلبات', async () => {
  const login = loadPage('login.html');
  const navigations = [];
  await addUser(login.storage, { phone: '01000000001', name: 'عميل', password: '12345678' });
  await initLogin({ document: login.document, storage: login.storage, load: noLoad, navigate: (url) => navigations.push(url), search: '', fetchImpl: null });
  login.document.querySelector('#f-phone').value = '01000000001';
  login.document.querySelector('#f-password').value = '12345678';
  click(login.dom, login.document.querySelector('[data-action="submitLogin"]'));
  await flush();

  assert.equal(readSession(login.storage).phone, '01000000001');
  assert.deepEqual(navigations, ['account.html']);

  const account = loadPage('account.html');
  carry(login.storage, account.storage);
  await initAccount({ document: account.document, storage: account.storage, load: noLoad });
  assert.equal(account.document.querySelector('#profile').hidden, false);
  assert.match(account.document.querySelector('#profile').textContent, /01000000001/);
});

test('تدفق البحث: كتابة كلمة ثم فتح النتيجة', async () => {
  const search = loadPage('search.html');
  await initSearch({ document: search.document, storage: search.storage, load: noLoad });
  const input = search.document.querySelector('#q');
  input.value = 'ساعة';
  input.dispatchEvent(new search.dom.window.Event('input', { bubbles: true }));

  const firstLink = search.document.querySelector('#results .card a.card-link');
  assert.ok(firstLink, 'لا نتائج للبحث');
  const href = firstLink.getAttribute('href');

  const item = loadPage('item.html');
  const id = href.split('id=')[1];
  const result = await initItem({ document: item.document, storage: item.storage, load: noLoad, search: `?id=${id}` });
  assert.equal(result.item, id);
  assert.equal(item.document.querySelector('#item').dataset.state, 'found');
});

test('تدفق المفضلة: القلب على البطاقة ثم ظهورها في المفضلة', async () => {
  const home = loadPage('index.html');
  await initHome({ document: home.document, storage: home.storage, load: noLoad });
  const card = home.document.querySelector('#home-items .card');
  const id = card.dataset.itemId;
  click(home.dom, card.querySelector('[data-action="toggleFavoriteFromCard"]'));
  await flush();
  assert.deepEqual(readFavorites(home.storage), [id]);

  const favorites = loadPage('favorites.html');
  carry(home.storage, favorites.storage);
  const count = await initFavorites({ document: favorites.document, storage: favorites.storage, load: noLoad });
  assert.equal(count, 1);
  assert.equal(favorites.document.querySelector('#favorites .card').dataset.itemId, id);
});

test('تدفق السلة: حساب المجموع والتوصيل', async () => {
  const cart = loadPage('cart.html');
  cart.storage.setItem('demo-app:cart', JSON.stringify([{ id: 'p-02', qty: 3 }]));
  await initCart({ document: cart.document, storage: cart.storage, load: noLoad });
  assert.equal(cart.document.querySelector('#sum-subtotal').textContent, '٥٤٠ ج.م');
  assert.equal(cart.document.querySelector('#sum-delivery').textContent, '٢٥ ج.م');
  assert.equal(cart.document.querySelector('#sum-total').textContent, '٥٦٥ ج.م');
});
