import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './helpers/dom.mjs';
import { parseCsv, toObjects, mapProducts, mapCategories, loadSheetData, SHEET_SHAPE, SheetError, canonicalHeader, unitOf, photoUrl } from '../assets/js/data/sheet.js';
import { prepareData, dataSourceState, sheetOrders, applySheetData, clearCache } from '../assets/js/data/live.js';
import { ITEMS } from '../assets/js/data/catalog.js';
import { CATEGORIES } from '../assets/js/data/catalog.js';
import { readOrders } from '../assets/js/store.js';
import { itemCard } from '../assets/js/ui.js';
import { price, stars, qtyLabel } from '../assets/js/ui.js';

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
  catalog: '',
  categories: 'https://example.test/categories.csv',
  products: 'https://example.test/products.csv',
  orders: 'https://example.test/orders.csv',
};

test('قالب الأوراق فيه كل الأعمدة المطلوبة بالضبط', () => {
  Object.entries(SHEET_SHAPE).forEach(([kind, columns]) => {
    const { objects } = toObjects(kind, parseCsv(template(kind)));
    assert.ok(objects.length > 0, `${kind}: القالب بلا صفوف`);
    const header = parseCsv(template(kind))[0].map(canonicalHeader);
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
  const broken = 'id,name,category,old_price,rating,description,unit,photo\np-01,اسم,clothes,,4.5,وصف,قطعة,\n';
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

test('فشل المصدر: مفيش منتج وهمي يظهر وحالته خطأ ظاهر', async () => {
  restoreDemo();
  clearCache();
  const fetcher = fakeFetcher({});
  const state = await prepareData({ fetch: fetcher, dataConfig: URLS });
  assert.equal(state.status, 'error');
  assert.ok(state.message.length > 0);
  assert.equal(ITEMS.length, 0, 'ممنوع تظهر منتجات العرض الوهمية للزبون عند فشل المصدر');
  assert.equal(CATEGORIES.length, 0, 'ولا تصنيفات وهمية');
  assert.equal(dataSourceState().status, 'error');
  restoreDemo();
});

test('تغيّر شكل الورقة في المصدر الحقيقي يُعامل كخطأ ولا يدخل بيانات ناقصة', async () => {
  restoreDemo();
  clearCache();
  const brokenProducts = template('products').replace('الكود,الاسم,التصنيف,السعر,', 'الكود,الاسم,التصنيف,');
  const fetcher = fakeFetcher({
    [URLS.categories]: template('categories'),
    [URLS.products]: brokenProducts,
    [URLS.orders]: template('orders'),
  });
  const state = await prepareData({ fetch: fetcher, dataConfig: URLS });
  assert.equal(state.status, 'error');
  assert.equal(ITEMS.length, 0, 'شكل ورقة غلط = مفيش أصناف معروضة');
  restoreDemo();
});

test('بلا روابط مضبوطة يعمل التطبيق ببيانات العرض بلا أي طلب شبكة', async () => {
  restoreDemo();
  const fetcher = fakeFetcher({});
  const state = await prepareData({ fetch: fetcher, dataConfig: { catalog: '', products: '', categories: '', orders: '' } });
  assert.equal(state.status, 'demo');
  assert.equal(fetcher.calls.length, 0);
  // وضع «بلا مصدر» مبقاش يعرض بيانات وهمية: القوايم فاضية والشاشة بتقول مفيش أصناف.
  assert.equal(ITEMS.length, 0);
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
  assert.ok(banner, 'مفيش رسالة تحميل في الصفحة');
  // فشل قبل أي داتا: رسالة تحميل عادية، مش «بيانات محفوظة» ولا تحذير.
  assert.match(banner.textContent, /بنجهّز المتجر/);
  assert.doesNotMatch(banner.textContent, /بيانات محفوظة/);
  assert.match(banner.textContent, /إعادة المحاولة/);
  restoreDemo();
});

test('أول تحميل بكاش فاضي: مفيش شريط «بيانات محفوظة» خالص', async () => {
  const { loadPage } = await import('./helpers/dom.mjs');
  const { init } = await import('../assets/js/pages/home.js');
  const { boot } = await import('../assets/js/ui.js');
  restoreDemo();
  clearCache();
  // نرجّع حالة المصدر لحالة «مفيش مصدر» عشان نبدأ زي أول فتح حقيقي.
  const { prepareData } = await import('../assets/js/data/live.js');
  await prepareData({ dataConfig: { catalog: '', products: '', categories: '' }, fetch: null });
  const { document, storage } = loadPage('index.html');
  // الرسم الأولي قبل ما أي بيانات توصل.
  boot(document, storage, 'home');
  assert.equal(document.querySelector('#data-source-banner'), null, 'ظهر شريط قبل التحميل');
  // ولو التحميل لسه جاري، برضه مفيش شريط.
  let release = null;
  const pending = new Promise((resolve) => { release = resolve; });
  const running = init({
    document,
    storage,
    load: async () => {},
    fetch: async () => { await pending; return { ok: false, status: 500, text: async () => '' }; },
    dataConfig: URLS,
  });
  await new Promise((r) => setTimeout(r, 20));
  const during = document.querySelector('#data-source-banner');
  assert.ok(!during || !/بيانات محفوظة/.test(during.textContent), 'شريط «بيانات محفوظة» ظهر أثناء التحميل');
  release();
  await running;
  const after = document.querySelector('#data-source-banner');
  assert.ok(after, 'مفيش رسالة بعد فشل التحميل');
  assert.match(after.textContent, /بنجهّز المتجر/);
  assert.doesNotMatch(document.body.textContent, /بيانات محفوظة من آخر تحميل/);
  restoreDemo();
});

test('الاختبارات لا تلمس الشبكة أبداً: بلا fetch صريح لا يوجد أي طلب', async () => {
  restoreDemo();
  const state = await prepareData({});
  assert.equal(state.status, 'demo');
  assert.equal(ITEMS.length, 0);
});

test('القالب في المستودع صف عناوينه بالعربي', () => {
  assert.deepEqual(parseCsv(template('categories'))[0], ['الكود', 'الاسم', 'الأيقونة', 'اللون الأول', 'اللون الثاني']);
  assert.deepEqual(parseCsv(template('products'))[0], ['الكود', 'الاسم', 'التصنيف', 'السعر', 'السعر القديم', 'التقييم', 'الوصف', 'الوحدة', 'رابط الصورة']);
  assert.equal(parseCsv(template('orders'))[0].length, 13);
});

test('العناوين العربية تُقرأ كما الإنجليزية: نفس العناصر ونفس الأسعار', async () => {
  const arabic = {
    categories: 'الكود,الاسم,الأيقونة,اللون الأول,اللون الثاني\nclothes,ملابس,shirt,#c7d2fe,#a5b4fc\nshoes,أحذية,shoe,#bfdbfe,#93c5fd\n',
    products: 'الكود,الاسم,التصنيف,السعر,السعر القديم,التقييم,الوصف,الوحدة,رابط الصورة\np-01,قميص قطن كلاسيكي,clothes,320,400,4.6,وصف,قطعة,\np-02,تيشيرت أساسي,clothes,180,,4.4,وصف,قطعة,\n',
    orders: 'الكود,التاريخ,اسم العميل,هاتف العميل,المدينة,العنوان,الدفع,الحالة,كود الصنف,اسم الصنف,سعر الصنف,الكمية,هاتف المندوب\nDEMO-1,2026-12-14T09:20:00.000Z,اسم تجريبي,01000000000,مدينة تجريبية,شارع تجريبي 12,cash,new,p-01,قميص قطن كلاسيكي,320,2,\n',
  };
  const data = await loadSheetData(fakeFetcher({
    [URLS.categories]: arabic.categories,
    [URLS.products]: arabic.products,
    [URLS.orders]: arabic.orders,
  }), URLS);
  assert.equal(data.categories.length, 2);
  assert.equal(data.categories[0].name, 'ملابس');
  assert.equal(data.items.length, 2);
  assert.equal(data.items[0].name, 'قميص قطن كلاسيكي');
  assert.equal(data.items[0].price, 320);
  assert.equal(data.items[0].oldPrice, 400);
  assert.equal(data.items[0].rating, 4.6);
  assert.equal(data.orders.length, 1);
  assert.equal(data.orders[0].address.name, 'اسم تجريبي');
  assert.equal(data.orders[0].address.phone, '01000000000');
  assert.equal(data.orders[0].items[0].qty, 2);
  assert.equal(data.orders[0].total, 320 * 2 + 25);
});

test('أسماء بديلة أقصر (اسم، السعر، الصنف) مقبولة أيضاً', () => {
  const short = 'id,اسم,التصنيف,السعر,old_price,rating,description,الوحدة,رابط الصورة\np-01,عنصر,clothes,100,,4,وصف,كيلو,\n';
  const { objects } = toObjects('products', parseCsv(short));
  assert.equal(objects[0].name, 'عنصر');
  assert.equal(objects[0].price, '100');
});

test('عمود مكرر (عربي وإنجليزي معاً) يُرفض بدل قراءة عمود خطأ', () => {
  const dup = 'id,الكود,name,category,price,old_price,rating,description,unit,photo\np-01,p-01,اسم,clothes,320,,4.5,وصف,قطعة,\n';
  assert.throws(() => toObjects('products', parseCsv(dup)), /مكرّرة/);
});

test('رسالة العمود الناقص بالعربي ومعه اسم العمود الإنجليزي', () => {
  const broken = 'الكود,الاسم,التصنيف,السعر القديم,التقييم,الوصف,الوحدة,رابط الصورة\np-01,اسم,clothes,,4.5,وصف,قطعة,\n';
  assert.throws(() => toObjects('products', parseCsv(broken)), (error) => {
    assert.match(error.message, /السعر/);
    assert.match(error.message, /price/);
    return true;
  });
});

test('صنف بلا سعر يُقرأ عادي ويظهر «السعر عند الطلب»', () => {
  const csv = 'الكود,الاسم,التصنيف,السعر,السعر القديم,التقييم,الوصف,الوحدة,رابط الصورة\n1,تورتة,1,,,,,قطعة,\n';
  const categories = mapCategories(toObjects('categories', parseCsv('الكود,الاسم,الأيقونة,اللون الأول,اللون الثاني\n1,تورتات,box,,\n')).objects);
  const items = mapProducts(toObjects('products', parseCsv(csv)).objects, categories);
  assert.equal(items.length, 1);
  assert.equal(items[0].price, null);
  assert.equal(price(items[0].price), 'السعر عند الطلب');
  assert.equal(price(0), '٠ ج.م');
  assert.equal(price(320), '٣٢٠ ج.م');
});

test('بلا تقييم: لا نجمة ولا صفر، والرئيسية بلا كلام تجريبي', () => {
  assert.equal(stars(0), '');
  assert.equal(stars(null), '');
  assert.equal(stars(''), '');
  assert.match(stars(4.6), /٤\.٦/);
  const home = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!home.includes('تجريب'), 'الرئيسية لسه فيها كلام تجريبي');
  assert.ok(home.includes('توصيل للمنازل'), 'الرئيسية بلا نص التوصيل');
  assert.ok(home.includes('home-items'), 'الرئيسية بلا شبكة منتجات');
});

test('الوحدة: تُقرأ من الشيت، وأي قيمة فيها «كيلو» تبقى كيلو وإلا قطعة', () => {
  assert.equal(unitOf('كيلو'), 'كيلو');
  assert.equal(unitOf('للكيلو'), 'كيلو');
  assert.equal(unitOf('قطعة'), 'قطعة');
  assert.equal(unitOf(''), 'قطعة');
  const categories = mapCategories(toObjects('categories', parseCsv('الكود,الاسم,الأيقونة,اللون الأول,اللون الثاني\n1,تورتات,box,,\n')).objects);
  const csv = 'الكود,الاسم,التصنيف,السعر,السعر القديم,التقييم,الوصف,الوحدة,رابط الصورة\n1,تشكيلة شرقي,1,,,,,للكيلو,\n2,إكلير,1,,,,,قطعة,\n';
  const items = mapProducts(toObjects('products', parseCsv(csv)).objects, categories);
  assert.equal(items[0].unit, 'كيلو');
  assert.equal(items[1].unit, 'قطعة');
});

test('نص كيلو في السلة: صيغة الكمية وخطوة نصف كيلو', () => {
  assert.equal(qtyLabel(0.5, 'كيلو'), 'نص كيلو');
  assert.equal(qtyLabel(1, 'كيلو'), 'كيلو');
  assert.equal(qtyLabel(1.5, 'كيلو'), 'كيلو ونصف'.replace('ونصف','ونص'));
  assert.equal(qtyLabel(2, 'قطعة'), '٢');
});

test('رابط الصورة: يقبل Drive ويحوّله لصورة مباشرة، وأي رابط مباشر كما هو', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUv';
  assert.equal(photoUrl(`https://drive.google.com/file/d/${id}/view?usp=sharing`), `https://drive.google.com/thumbnail?id=${id}&sz=w1000`);
  assert.equal(photoUrl(`https://drive.google.com/open?id=${id}`), `https://drive.google.com/thumbnail?id=${id}&sz=w1000`);
  assert.equal(photoUrl('https://example.com/cake.jpg'), 'https://example.com/cake.jpg');
  assert.equal(photoUrl(''), '');
  assert.equal(photoUrl('مش رابط'), '');
});

test('الصورة تُقرأ من عمود «رابط الصورة» وتظهر في البطاقة', async () => {
  const csv = 'الكود,الاسم,التصنيف,السعر,السعر القديم,التقييم,الوصف,الوحدة,رابط الصورة\n1,تورتة,1,,,,,قطعة,https://drive.google.com/thumbnail?id=torta&sz=w400\n';
  const categories = mapCategories(toObjects('categories', parseCsv('الكود,الاسم,الأيقونة,اللون الأول,اللون الثاني\n1,تورتات,box,,\n')).objects);
  const items = mapProducts(toObjects('products', parseCsv(csv)).objects, categories);
  assert.equal(items[0].photo, 'https://drive.google.com/thumbnail?id=torta&sz=w400');
  const { loadPage } = await import('./helpers/dom.mjs');
  const { document } = loadPage('items.html');
  const card = itemCard(document, items[0], categories[0], { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const img = card.querySelector('.thumb-img');
  assert.ok(img, 'لا توجد صورة في البطاقة');
  assert.equal(img.getAttribute('src'), 'https://drive.google.com/thumbnail?id=torta&sz=w400');
});

