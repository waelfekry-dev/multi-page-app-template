import test from 'node:test';
import assert from 'node:assert/strict';
import { mapCatalog, catalogSettings } from '../assets/js/data/sheet.js';
import { prepareData, dataSourceState, sheetOrders, clearCache, applySheetData, pendingRefresh } from '../assets/js/data/live.js';
import { ITEMS } from '../assets/js/data/catalog.js';
import { CATEGORIES } from '../assets/js/data/catalog.js';
import { DATA } from '../assets/js/config.js';

const PAYLOAD = {
  ok: true,
  data: {
    items: [
      { code: '31', name: 'كنافة مكسرات', category: '3', price: '', oldPrice: '', rating: '', description: '', unit: 'كيلو', imageUrl: 'https://img/31.jpg' },
      { code: '72', name: 'كورنيه', category: '8', price: '25', oldPrice: '30', rating: '4.5', description: 'شيكولاتة', unit: 'قطعة', imageUrl: 'https://img/72.jpg' },
    ],
    categories: [
      { code: '3', name: 'قسم الكنافة', icon: 'box', color1: '#fde68a', color2: '#fff' },
      { code: '8', name: 'شيكولاتة', icon: 'heart', color1: '#eee', color2: '#fff' },
    ],
    offers: [
      { code: '1', name: 'خصم الكنافه', type: 'نسبة', value: '10', scope: 'كل المتجر', target: 'الكل', start: '2026-12-14', end: '2099-12-18', status: 'مفعّل', description: '', imageUrl: '' },
      { code: '2', name: 'عرض الجمعه', type: 'سعر', value: '20', scope: 'صنف', target: '72', start: '', end: '', status: 'مفعّل', description: '', imageUrl: '' },
    ],
    ads: [{ code: '1', text: 'أهلاً بيكم', imageUrl: '', link: '', order: '1', start: '', end: '', status: 'مفعّل' }],
    settings: { welcomeText: 'أهلاً', shopPhone: '01013983753' },
  },
};

const CATALOG_URL = 'https://example.test/api/exec';

function fakeCatalog(payload, calls = []) {
  const fetcher = async (url) => { calls.push(url); return { json: async () => payload }; };
  fetcher.calls = calls;
  return fetcher;
}

const restore = () => applySheetData({ items: [], categories: [], orders: [], settings: {} });

test('الكتالوج: بيتحوّل لنفس شكل بيانات الورقة (كود نص، سعر رقم أو null)', () => {
  const data = mapCatalog(PAYLOAD);
  assert.equal(data.categories.length, 2);
  assert.equal(data.categories[0].id, '3');
  assert.equal(data.categories[0].name, 'قسم الكنافة');
  assert.equal(data.items.length, 2);
  assert.equal(data.items[0].id, '31');
  assert.equal(data.items[0].price, null, 'صنف من غير سعر يبقى null مش صفر');
  assert.equal(data.items[0].photo, 'https://img/31.jpg');
  assert.equal(data.items[1].price, 25);
  assert.equal(data.items[1].oldPrice, 30);
  assert.equal(data.offers.length, 2);
  assert.equal(data.offers[0].kind, 'percent');
  assert.equal(data.offers[0].value, 10);
  assert.equal(data.offers[1].kind, 'price');
  assert.equal(data.ads.length, 1);
  assert.equal(data.ads[0].text, 'أهلاً بيكم');
  assert.equal(data.settings.shop_phone, '01013983753');
  assert.deepEqual(data.orders, [], 'مفيش طلبات من الشيت خالص');
});

test('الكتالوج: إعدادات المتجر بتتقري من الـAPI', () => {
  const settings = catalogSettings({ welcomeText: 'أهلاً', shopPhone: '0101', storeName: 'روز', delivery: '40', instagram: 'https://instagram.com/x' });
  assert.equal(settings.welcome_text, 'أهلاً');
  assert.equal(settings.shop_phone, '0101');
  assert.equal(settings.shop_name, 'روز');
  assert.equal(settings.delivery_fee, '40');
  assert.equal(settings.instagram, 'https://instagram.com/x');
});

test('الكتالوج: المتجر بيحمّل من الـAPI ومن غير أي طلبات من الشيت', async () => {
  restore();
  clearCache();
  const fetcher = fakeCatalog(PAYLOAD);
  const state = await prepareData({ fetch: fetcher, seed: false, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 0 } });
  assert.equal(state.status, 'live');
  assert.equal(fetcher.calls.length, 1);
  assert.match(fetcher.calls[0], /\?action=public\.catalog$/, 'لازم يطلب public.catalog');
  assert.equal(ITEMS.length, 2);
  assert.equal(CATEGORIES.length, 2);
  assert.equal(sheetOrders().length, 0, 'مفيش قراءة لتبويب الطلبات');
  assert.equal(ITEMS[0].name, 'كنافة مكسرات');
  restore();
});

test('الكتالوج: لو الـAPI وقع مفيش منتجات وهمية وحالة خطأ ظاهرة', async () => {
  restore();
  clearCache();
  const fetcher = async () => { throw new Error('offline'); };
  const state = await prepareData({ fetch: fetcher, seed: false, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 0 } });
  assert.equal(state.status, 'error');
  assert.equal(ITEMS.length, 0);
  assert.equal(CATEGORIES.length, 0);
  assert.equal(dataSourceState().status, 'error');
});

test('الكتالوج: رد فيه ok=false بيتعامل كخطأ', async () => {
  restore();
  clearCache();
  const fetcher = fakeCatalog({ ok: false, error: 'ممنوع' });
  const state = await prepareData({ fetch: fetcher, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 0 } });
  assert.equal(state.status, 'error');
  assert.match(state.message, /ممنوع/);
  restore();
});

test('الإعدادات: المتجر مربوط بكتالوج الـAPI ومش بيقرا تبويب الطلبات', () => {
  assert.match(DATA.catalog, /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/);
  assert.equal(DATA.orders, undefined, 'ممنوع يفضل رابط تبويب الطلبات');
  assert.equal(DATA.products, undefined, 'المنتجات بقت من الـAPI');
});

test('الكتالوج: صور الصنف بتوصل بالترتيب وبحد أقصى ٤ صور', () => {
  const payload = {
    ok: true,
    data: {
      items: [
        { code: '5', name: 'تورتة', category: '3', price: '100', imageUrl: 'https://img/a.jpg', images: ['https://img/a.jpg', 'https://img/b.jpg', 'https://img/c.jpg'] },
        { code: '6', name: 'بسكويت', category: '3', price: '50', imageUrl: 'https://img/one.jpg', images: [] },
        { code: '7', name: 'كحك', category: '3', price: '70', imageUrl: '', images: ['https://img/1.jpg', 'https://img/2.jpg', 'https://img/3.jpg', 'https://img/4.jpg', 'https://img/5.jpg'] },
      ],
      categories: [{ code: '3', name: 'حلويات', icon: 'box', color1: '#fde68a', color2: '#fff' }],
      offers: [], ads: [], settings: {},
    },
  };
  const data = mapCatalog(payload);
  const cake = data.items.find((item) => item.id === '5');
  assert.equal(cake.photo, 'https://img/a.jpg', 'الصورة الأساسية هي أول صورة');
  assert.deepEqual(cake.photos, ['https://img/a.jpg', 'https://img/b.jpg', 'https://img/c.jpg']);
  const biscuit = data.items.find((item) => item.id === '6');
  assert.equal(biscuit.photo, 'https://img/one.jpg');
  assert.equal(biscuit.photos, undefined, 'صنف بصورة واحدة زي الأول');
  const kahk = data.items.find((item) => item.id === '7');
  assert.equal(kahk.photos.length, 4, 'بحد أقصى ٤ صور');
  assert.equal(kahk.photo, 'https://img/1.jpg');
});

test('الكتالوج: أول فتح بيرسم من نسخة النشر فورًا وبيحدّث في الخلفية', async () => {
  restore();
  clearCache();
  const calls = [];
  const fetcher = async (url) => {
    calls.push(String(url));
    if (String(url).includes('catalog-seed')) {
      return { ok: true, json: async () => PAYLOAD };
    }
    return { ok: true, json: async () => PAYLOAD };
  };
  const state = await prepareData({ fetch: fetcher, seed: true, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 10 } });
  // نسخة النشر بترسم فورًا من غير أي شريط تحذير، والحالة «بيتحمّل» لحد ما التحديث يخلص.
  assert.equal(state.status, 'loading');
  assert.equal(calls[0], 'assets/data/catalog-seed.json', 'أول طلب لازم يكون نسخة النشر المحفوظة');
  assert.equal(ITEMS.length, 2, 'المنتجات ظهرت من النسخة المحفوظة');
  await pendingRefresh();
  assert.ok(calls.length >= 2, 'وبعدين بيطلب الكتالوج الحقيقي في الخلفية');
  assert.equal(dataSourceState().status, 'live', 'بعد نجاح التحديث بتبقى حية');
  restore();
});

test('أول فتح بكاش فاضي وفيه أصناف معروضة: مفيش أي تحذير على الشاشة', async () => {
  const { loadPage } = await import('./helpers/dom.mjs');
  const { init } = await import('../assets/js/pages/home.js');
  const { prepareData } = await import('../assets/js/data/live.js');
  restore();
  clearCache();
  await prepareData({ dataConfig: { catalog: '', products: '', categories: '' }, fetch: null });
  const { document, storage } = loadPage('index.html');
  await init({
    document,
    storage,
    load: async () => {},
    fetch: async (url) => {
      if (String(url).includes('catalog-seed')) return { ok: true, json: async () => PAYLOAD };
      return { ok: false, status: 500, text: async () => '' };
    },
    dataConfig: { catalog: CATALOG_URL, cacheMinutes: 10 },
  });
  await new Promise((r) => setTimeout(r, 80));
  const cards = document.querySelectorAll('.card, .item-card, .grid > *').length;
  assert.ok(cards > 0, 'مفيش أصناف معروضة');
  const text = document.body.textContent;
  assert.doesNotMatch(text, /تعذر/, 'فيه «تعذر» على الشاشة مع إن الأصناف ظاهرة');
  assert.doesNotMatch(text, /مفيش أصناف/, 'بيقول مفيش أصناف وفي أصناف ظاهرة');
  assert.equal(document.querySelector('#data-source-banner'), null, 'شريط التحذير ظاهر مع أصناف معروضة');
  restore();
});

test('الكتالوج: الطلب POST بجسم public.catalog (الخدمة بترفض GET)', async () => {
  restore();
  clearCache();
  const seen = [];
  const fetcher = async (url, init) => {
    seen.push({ url: String(url), init: init || {} });
    return { ok: true, json: async () => PAYLOAD };
  };
  await prepareData({ fetch: fetcher, seed: false, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 0 } });
  assert.equal(seen.length >= 1, true);
  assert.equal(seen[0].init.method, 'POST', 'لازم POST لأن doGet بيرفض');
  assert.equal(JSON.parse(seen[0].init.body).action, 'public.catalog');
  assert.match(String(seen[0].init.headers['Content-Type']), /text\/plain/, 'text/plain عشان مفيش preflight');
  assert.equal(ITEMS.length, 2, 'الأصناف وصلت من الخدمة');
  restore();
});

test('نصوص الشريط: الرموز اللي بتطلع مربع فاضي بتتشال والكلام بيفضل زي ما هو', async () => {
  const { plainStripText, mapAds } = await import('../assets/js/data/sheet.js');
  const withEmoji = 'يشرفنا تواصلك 🌹 للحجز والاستعلام على 01013983753 🍰 يومك جميل 🤍';
  const clean = plainStripText(withEmoji);
  assert.equal(clean, 'يشرفنا تواصلك للحجز والاستعلام على 01013983753 يومك جميل');
  assert.equal(/[\u{1F000}-\u{1FAFF}\u2190-\u2BFF]/u.test(clean), false, 'مفيش أي رمز فاضل');
  const ads = mapAds([{ id: '1', text: 'بكم ✦ نورتوا', order: '1' }]);
  assert.equal(ads[0].text, 'بكم نورتوا');
});
