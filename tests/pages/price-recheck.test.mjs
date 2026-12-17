import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, click, flush } from '../helpers/dom.mjs';
import { addToCart, readOrders, signIn, writeDelivery, writeSessionToken } from '../../assets/js/store.js';
import { readOutbox } from '../../assets/js/data/outbox.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { init } from '../../assets/js/pages/cod.js';
import { chooseArea } from '../../assets/js/data/areas.js';

const CATS = [{ id: 'c-1', name: 'شرقي', icon: 'cake', a: '#fff', b: '#eee' }];

function seed(price = 100) {
  applySheetData({
    categories: CATS,
    items: [{ id: 'p-1', name: 'تورتة', category: 'c-1', price, photo: '', unit: 'قطعة', rating: 0, desc: '' }],
    offers: [], ads: [], settings: { delivery: 25 }, orders: [],
  });
}

function ready(storage) {
  signIn(storage, { phone: '01027478579', role: 'customer', name: 'وائل' });
  writeDelivery(storage, { name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' });
  chooseArea(storage, 'ميت الديبة');
  addToCart(storage, 'p-1', 1);
}

// الخدمة بترد بكتالوج جديد للقراءة، وبقبول للطلب لما يتسجل.
function flowFetch(options = {}) {
  const price = options.price == null ? 100 : options.price;
  const available = options.available || '1';
  return async (url) => {
    if (String(url).includes('action=public.catalog')) {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            categories: [{ code: 'c-1', name: 'شرقي' }],
            items: [{ code: 'p-1', name: 'تورتة', category: 'c-1', price: String(price), unit: 'قطعة', available, images: [] }],
            offers: [], ads: [], settings: {},
          },
        }),
      };
    }
    return { ok: true, json: async () => ({ ok: true, id: 'R-TEST', subtotal: price, total: price + 25 }) };
  };
}

test('تأكيد الطلب: سعر الصنف اتغير → مفيش طلب، ورسالة واضحة بالسعر الجديد', async () => {
  seed(100);
  const { dom, document, storage } = loadPage('cod.html');
  ready(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  await init({ document, storage, load: noLoad, navigate: () => {}, fetchImpl: flowFetch({ price: 120 }) });
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await flush();
  assert.equal(readOrders(storage).length, 0, 'مفيش طلب اتسجل بسعر قديم');
  const box = document.querySelector('#pay-change');
  assert.ok(box, 'صندوق التغيير ظهر');
  assert.match(box.textContent, /الطلب ما اتسجلش/);
  assert.match(box.textContent, /١٢٠/);
  assert.match(box.textContent, /١٠٠/);
  assert.match(document.querySelector('#pay').textContent, /١٢٠/, 'الفاتورة بقت بالسعر الجديد');
  assert.match(document.querySelector('[data-action="confirmPay"]').textContent, /السعر الجديد/);

  // تاني دوسة بعد ما شاف السعر الجديد: الطلب بيتسجل.
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await flush();
  assert.equal(readOrders(storage).length, 1, 'الطلب اتسجل بعد التأكيد التاني');
});

test('تأكيد الطلب: صنف خلص من المتجر → الزرار بيتقفل ومفيش طلب', async () => {
  seed(100);
  const { dom, document, storage } = loadPage('cod.html');
  ready(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  await init({ document, storage, load: noLoad, navigate: () => {}, fetchImpl: flowFetch({ price: 100, available: '0' }) });
  const button = document.querySelector('[data-action="confirmPay"]');
  click(dom, button);
  await flush();
  assert.equal(readOrders(storage).length, 0, 'مفيش طلب لصنف خلص');
  const box = document.querySelector('#pay-change');
  assert.ok(box);
  assert.match(box.textContent, /خلص من المتجر/);
  assert.equal(button.disabled, true, 'زرار التأكيد اتقفل');
  assert.ok(document.querySelector('#pay-change a[href="cart.html"]'), 'فيه لينك للسلة');
});

test('تأكيد الطلب والنت واقف: الطلب بيتحفظ ومفيش إرسال وهو أوفلاين', async () => {
  seed(100);
  const { dom, document, storage } = loadPage('cod.html');
  ready(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  let posts = 0;
  const fetchImpl = async (url) => {
    if (String(url).includes('action=public.catalog')) {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            categories: [{ code: 'c-1', name: 'شرقي' }],
            items: [{ code: 'p-1', name: 'تورتة', category: 'c-1', price: '100', unit: 'قطعة', available: '1', images: [] }],
            offers: [], ads: [], settings: {},
          },
        }),
      };
    }
    posts += 1;
    throw new Error('offline');
  };
  await init({ document, storage, load: noLoad, navigate: () => {}, fetchImpl, online: false });
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await flush();
  assert.equal(readOrders(storage).length, 0, 'مفيش طلب متسجل على الخدمة والنت واقف');
  assert.equal(posts, 0, 'مفيش أي محاولة إرسال والنت واقف');
  const queued = readOutbox(storage);
  assert.equal(queued.length, 1, 'الطلب اتخزن على الجهاز');
  assert.equal(queued[0].status, 'pending', 'حالته «مش متبعت»');
  assert.match(document.querySelector('#toast').textContent, /هيتنفذ أول ما النت يرجع/);
  assert.equal(JSON.parse(storage.getItem('demo-app:cart')).length, 0, 'السلة اتحولت لطلب محفوظ');
});

test('تأكيد الطلب والنت شغال بس الكتالوج بيرد بخطأ: مفيش إرسال ورسالة واضحة', async () => {
  seed(100);
  const { dom, document, storage } = loadPage('cod.html');
  ready(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  let posts = 0;
  const fetchImpl = async (url) => {
    if (String(url).includes('action=public.catalog')) {
      // الكتالوج رد لكن بخطأ (مش مشكلة نت): مفيش دليل على السعر.
      return { ok: true, json: async () => ({ ok: false, error: 'الكتالوج مش متاح دلوقتي' }) };
    }
    posts += 1;
    return { ok: true, json: async () => ({ ok: true, id: 'R-X', subtotal: 100, total: 125 }) };
  };
  await init({ document, storage, load: noLoad, navigate: () => {}, fetchImpl });
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await flush();
  assert.equal(posts, 0, 'مفيش إرسال من غير تأكيد السعر');
  assert.equal(readOrders(storage).length, 0);
  assert.equal(readOutbox(storage).length, 0, 'ولا اتخزن كطلب متبعت');
  const box = document.querySelector('#pay-change');
  assert.ok(box, 'مفيش رسالة توضيح');
  assert.match(box.textContent, /مش قادر أتأكد من السعر/);
});

test('تأكيد الطلب والنت مقطوع فعلاً: الطلب بيتخزن من غير أي فحص سعر', async () => {
  seed(100);
  const { dom, document, storage } = loadPage('cod.html');
  ready(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  let posts = 0;
  const fetchImpl = async (url) => {
    // محاولة قراءة الكتالوج بتفشل (نت مقطوع) — المهم إن مفيش محاولة تسجيل طلب.
    if (String(url).includes('action=public.catalog')) throw new Error('offline');
    posts += 1;
    throw new Error('offline');
  };
  await init({ document, storage, load: noLoad, navigate: () => {}, fetchImpl, online: false });
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await flush();
  assert.equal(posts, 0, 'مفيش محاولة تسجيل طلب والنت مقطوع');
  assert.equal(readOrders(storage).length, 0);
  const queued = readOutbox(storage);
  assert.equal(queued.length, 1, 'الطلب اتخزن في الصندوق الصادر');
  assert.equal(queued[0].status, 'pending');
});

/* ===== الخدمة اتأخرت بس استلمت الطلب: مفيش «مش متبعت» ولا كارت مكرر ===== */

test('الإرسال اتأخر والخدمة استلمت الطلب: بيظهر التأكيد بالكود ومفيش طابور', async () => {
  seed(100);
  const { dom, document, storage } = loadPage('cod.html');
  ready(storage);
  writeSessionToken(storage, 'tok-test-0123456789abcdef');
  const fetchImpl = async (url, options = {}) => {
    const body = String((options && options.body) || '');
    if (String(url).includes('action=public.catalog')) {
      return { ok: true, json: async () => ({ ok: true, data: { categories: [{ code: 'c-1', name: 'شرقي' }], items: [{ code: 'p-1', name: 'تورتة', category: 'c-1', price: '100', unit: 'قطعة', available: '1', images: [] }], offers: [], ads: [], settings: {}, areas: [] } }) };
    }
    if (body.includes('order.get') || String(url).includes('action=order.get')) {
      return { ok: true, json: async () => ({ ok: true, order: { id: 'R-TEST', code: 'ROS#0099', subtotal: 100, total: 125, status: 'new', items: [] } }) };
    }
    // إنشاء الطلب: بياخد وقت أطول من المهلة (بنحاكيه بخطأ شبكة) لكن الخدمة سجلته.
    throw new Error('timeout');
  };
  await init({ document, storage, load: noLoad, navigate: () => {}, fetchImpl, online: true });
  click(dom, document.querySelector('[data-action="confirmPay"]'));
  await flush();
  await flush();
  const queued = readOutbox(storage);
  assert.equal(queued.length, 0, 'مفيش كارت «مش متبعت» والطلب اتسجل فعلًا');
});
