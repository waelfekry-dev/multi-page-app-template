import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers/dom.mjs';
import { parseCsv, toObjects, mapProducts, mapCategories, loadSheetData, SHEET_SHAPE, SheetError } from '../assets/js/data/sheet.js';
import { prepareData, dataSourceState, sheetOrders, applySheetData, clearCache } from '../assets/js/data/live.js';
import { ITEMS } from '../assets/js/data/items.js';
import { CATEGORIES } from '../assets/js/data/categories.js';
import { readOrders } from '../assets/js/store.js';

const template = (name) => readFileSync(path.join(ROOT, 'data', 'sheet-template', `${name}.csv`), 'utf8');
const docs = readFileSync(path.join(ROOT, 'docs', 'DATA.md'), 'utf8');

const DEMO_ITEMS = ITEMS.map((item) => ({ ...item }));
const DEMO_CATEGORIES = CATEGORIES.map((category) => ({ ...category }));

function restoreDemo() {
  applySheetData({ items: DEMO_ITEMS, categories: DEMO_CATEGORIES, orders: [] });
}

function fakeFetcher(map) {
  const calls = [];
  const fetcher = async (url) => {
    calls.push(url);
    const body = map[url];
    if (body === undefined) return { ok: false, status: 404, text: async () => '' };
    return { ok: true, status: 200, text: async () => body };
  };
  fetcher.calls = calls;
  return fetcher;
}

const URLS = {
  categories: 'https://example.test/categories.csv',
  products: 'https://example.test/products.csv',
  orders: 'https://example.test/orders.csv',
};

test('قالب الأوراق فيه كل الأعمدة المطلوبة بالضبط', () => {
  Object.entries(SHEET_SHAPE).forEach(([kind, columns]) => {
    const { objects } = toObjects(kind, parseCsv(template(kind)));
    assert.ok(objects.length > 0, `${kind}: القالب بلا صفوف`);
    const header = parseCsv(template(kind))[0].map((value) => value.trim());
    columns.forEach((column) => assert.ok(header.includes(column), `${kind}: عمود ناقص ${column}`));
  });
});

test('الوثيقة docs/DATA.md تشرح كل عمود في كل ورقة', () => {
  Object.entries(SHEET_SHAPE).forEach(([kind, columns]) => {
    assert.match(docs, new RegExp(kind), `الوثيقة لا تذكر ورقة ${kind}`);
    columns.forEach((column) => {
      assert.ok(docs.includes(column), `الوثيقة لا تشرح العمود ${column}`);
    });
  });
});

test('تحليل CSV: علامات تنصيص وفاصلة داخل الخلية و BOM', () => {
  const rows = parseCsv('\uFEFFid,name\r\n1,"ساعة, صغيرة"\r\n2,"بها ""علامات"""\r\n');
  assert.deepEqual(rows[0], ['id', 'name']);
  assert.deepEqual(rows[1], ['1', 'ساعة, صغيرة']);
  assert.deepEqual(rows[2], ['2', 'بها "علامات"']);
});

test('تغيير شكل الورقة (عمود ناقص) يوقف التحميل برسالة واضحة', () => {
  const broken = 'id,name,category,old_price,rating,description\np-01,اسم,clothes,,4.5,وصف\n';
  assert.throws(() => toObjects('products', parseCsv(broken)), (error) => {
    assert.ok(error instanceof SheetError);
    assert.equal(error.kind, 'products');
    assert.match(error.message, /price/);
    return true;
  });
});

test('ورقة العناصر: تصنيف غير معروف أو سعر غير رقمي يفشل التحميل', () => {
  const categories = mapCategories(toObjects('categories', parseCsv(template('categories'))).objects);
  const unknownCategory = toObjects('products', parseCsv(template('products'))).objects;
  unknownCategory[0].category = 'ghost';
  assert.throws(() => mapProducts(unknownCategory, categories), /تصنيف غير معروف/);

  const badPrice = toObjects('products', parseCsv(template('products'))).objects;
  badPrice[0].price = 'مجاناً';
  assert.throws(() => mapProducts(badPrice, categories), /غير رقمية/);
});

test('قراءة القالب: ٦ تصنيفات و١٢ عنصراً وطلبان', async () => {
  const fetcher = fakeFetcher({
    [URLS.categories]: template('categories'),
    [URLS.products]: template('products'),
    [URLS.orders]: template('orders'),
  });
  const data = await loadSheetData(fetcher, URLS);
  assert.equal(data.categories.length, 6);
  assert.equal(data.items.length, 12);
  assert.equal(data.orders.length, 2);
  assert.equal(data.orders[0].id, 'DEMO-1001');
  assert.equal(data.orders[0].total, 1350 + 25);
  assert.equal(data.orders[1].items.length, 2);
  assert.equal(data.orders[1].total, 380 * 2 + 540 + 25);
});

test('بيانات المصدر تحل مكان بيانات العرض في الصفحات', async () => {
  restoreDemo();
  const fetcher = fakeFetcher({
    [URLS.categories]: template('categories'),
    [URLS.products]: template('products'),
    [URLS.orders]: template('orders'),
  });
  const state = await prepareData({ fetch: fetcher, dataConfig: URLS });
  assert.equal(state.status, 'live');
  assert.equal(ITEMS.length, 12);
  assert.equal(ITEMS[0].name, 'قميص قطن كلاسيكي');
  assert.equal(CATEGORIES.length, 6);
  assert.equal(sheetOrders().length, 2);
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  assert.equal(readOrders(storage).length, 2, 'طلبات الورقة لا تظهر في قائمة الطلبات');
  restoreDemo();
});

test('فشل المصدر: التطبيق يكمل ببيانات العرض وحالته خطأ ظاهر', async () => {
  restoreDemo();
  clearCache();
  const fetcher = fakeFetcher({});
  const state = await prepareData({ fetch: fetcher, dataConfig: URLS });
  assert.equal(state.status, 'error');
  assert.ok(state.message.length > 0);
  assert.equal(ITEMS.length, 24, 'بيانات العرض يجب أن تبقى عند فشل المصدر');
  assert.equal(dataSourceState().status, 'error');
});

test('تغيّر شكل الورقة في المصدر الحقيقي يُعامل كخطأ ولا يدخل بيانات ناقصة', async () => {
  restoreDemo();
  clearCache();
  const brokenProducts = template('products').replace('id,name,category,price,', 'id,name,category,');
  const fetcher = fakeFetcher({
    [URLS.categories]: template('categories'),
    [URLS.products]: brokenProducts,
    [URLS.orders]: template('orders'),
  });
  const state = await prepareData({ fetch: fetcher, dataConfig: URLS });
  assert.equal(state.status, 'error');
  assert.equal(ITEMS.length, 24);
});

test('بلا روابط مضبوطة يعمل التطبيق ببيانات العرض بلا أي طلب شبكة', async () => {
  restoreDemo();
  const fetcher = fakeFetcher({});
  const state = await prepareData({ fetch: fetcher, dataConfig: { products: '', categories: '', orders: '' } });
  assert.equal(state.status, 'demo');
  assert.equal(fetcher.calls.length, 0);
  assert.equal(ITEMS.length, 24);
});

test('الصفحة تعرض شريط خطأ ظاهر عندما يفشل المصدر', async () => {
  const { loadPage } = await import('./helpers/dom.mjs');
  const { init } = await import('../assets/js/pages/home.js');
  restoreDemo();
  clearCache();
  const { document, storage } = loadPage('index.html');
  await init({
    document,
    storage,
    load: async () => {},
    fetch: async () => ({ ok: false, status: 500, text: async () => '' }),
    dataConfig: URLS,
  });
  const banner = document.querySelector('#data-source-banner');
  assert.ok(banner, 'لا يوجد شريط خطأ في الصفحة');
  assert.match(banner.textContent, /تعذر تحميل بيانات المتجر/);
  assert.match(banner.textContent, /إعادة المحاولة/);
  restoreDemo();
});

test('الاختبارات لا تلمس الشبكة أبداً: بلا fetch صريح لا يوجد أي طلب', async () => {
  restoreDemo();
  const state = await prepareData({});
  assert.equal(state.status, 'demo');
  assert.equal(ITEMS.length, 24);
});
