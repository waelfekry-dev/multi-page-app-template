import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers/dom.mjs';
import { prepareData, pendingRefresh, isDemoPayload, clearCache, applySheetData } from '../assets/js/data/live.js';
import { ITEMS } from '../assets/js/data/catalog.js';
import { CATEGORIES } from '../assets/js/data/catalog.js';
import { renderItemGrid } from '../assets/js/ui.js';
import { renderStrip } from '../assets/js/pages/home.js';

const CATALOG_URL = 'https://example.test/api/exec';

const CATALOG = {
  ok: true,
  data: {
    items: [{ code: '31', name: 'كنافة مكسرات', category: '3', price: '', unit: 'كيلو', imageUrl: 'https://img/31.jpg' }],
    categories: [{ code: '3', name: 'قسم الكنافة', icon: 'box', color1: '#fff', color2: '#eee' }],
    offers: [],
    ads: [{ code: '1', text: 'إعلان أول', order: '2' }, { code: '2', text: 'إعلان تاني', order: '1' }],
    settings: { welcomeText: '', shopPhone: '' },
  },
};

const DEMO_PAYLOAD = {
  items: [{ id: 'p-01', name: 'قميص قطن كلاسيكي', category: 'clothes', price: 320 }],
  categories: [{ id: 'clothes', name: 'ملابس' }],
};

function memStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    keys: () => [...map.keys()],
  };
}

function withSession(store, run) {
  const previous = globalThis.sessionStorage;
  globalThis.sessionStorage = store;
  return Promise.resolve().then(run).finally(() => { globalThis.sessionStorage = previous; });
}

const empty = () => applySheetData({ items: [], categories: [], orders: [], settings: {} });

test('كاش قديم فيه بيانات القالب بيتشال وما بيتعرضش', async () => {
  empty();
  const store = memStore({ 'demo-app:sheet-cache': JSON.stringify({ at: Date.now(), data: DEMO_PAYLOAD }) });
  await withSession(store, async () => {
    const fetcher = async () => { throw new Error('offline'); };
    const state = await prepareData({ fetch: fetcher, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 10, attempts: 1 }, wait: async () => {} });
    assert.equal(state.status, 'error');
    assert.equal(ITEMS.length, 0, 'ممنوع تظهر منتجات القالب');
    assert.equal(store.getItem('demo-app:sheet-cache'), null, 'الكاش القديم لازم يتمسح');
  });
});

test('كاش جديد فيه بيانات القالب مرفوض', async () => {
  empty();
  const store = memStore({ 'demo-app:catalog-cache:v3': JSON.stringify({ v: 3, source: 'catalog', at: Date.now(), data: DEMO_PAYLOAD }) });
  await withSession(store, async () => {
    const fetcher = async () => { throw new Error('offline'); };
    const state = await prepareData({ fetch: fetcher, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 10, attempts: 1 }, wait: async () => {} });
    assert.equal(state.status, 'error');
    assert.equal(ITEMS.length, 0);
    assert.equal(store.getItem('demo-app:catalog-cache:v3'), null);
  });
});

test('كاش كتالوج صحيح بيرسم فورًا والتحديث بيحصل في الخلفية', async () => {
  empty();
  const good = { areas: [], items: [{ id: '31', name: 'كنافة مكسرات', category: '3', price: null }], categories: [{ id: '3', name: 'قسم الكنافة' }], offers: [], ads: [], settings: {}, orders: [] };
  const store = memStore({ 'demo-app:catalog-cache:v3': JSON.stringify({ v: 3, source: 'catalog', at: Date.now(), data: good }) });
  await withSession(store, async () => {
    let calls = 0;
    const fetcher = async () => { calls += 1; throw new Error('offline'); };
    const state = await prepareData({ fetch: fetcher, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 10, attempts: 1 }, wait: async () => {} });
    assert.equal(state.status, 'live', 'الكاش الطازة بيرسم على طول');
    assert.equal(ITEMS.length, 1);
    assert.equal(ITEMS[0].id, '31');
    await pendingRefresh();
    // كاش عمره أقل من دقيقة: مفيش طلب شبكة جديد (كان بيعمل طلب مع كل صفحة).
    assert.equal(calls, 0, 'مفيش نداء شبكة والكاش طازة');
    assert.equal(ITEMS.length, 1);
  });
  clearCache();
});

test('لو النداء فشل مرة وبعدين نجح، المتجر بيشتغل عادي (إعادة محاولة)', async () => {
  empty();
  const calls = [];
  const fetcher = async (url) => {
    calls.push(url);
    if (calls.length < 3) throw new Error('timeout');
    return { json: async () => CATALOG };
  };
  const state = await prepareData({ fetch: fetcher, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 0, attempts: 3 }, wait: async () => {} });
  assert.equal(calls.length, 3);
  assert.equal(state.status, 'live');
  assert.equal(ITEMS.length, 1);
  clearCache();
});

test('بيانات القالب بتتمسك من أي مصدر', () => {
  assert.equal(isDemoPayload(DEMO_PAYLOAD), true);
  assert.equal(isDemoPayload({ items: [{ id: '31' }], categories: [{ id: '3' }] }), false);
});

test('الشبكة ما بترسمش أي منتج بكود من بيانات القالب في وضع الكتالوج', async () => {
  empty();
  const fetcher = async () => ({ json: async () => CATALOG });
  await prepareData({ fetch: fetcher, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 0, attempts: 1 }, wait: async () => {} });
  const { document, storage } = loadPage('items.html');
  const grid = document.querySelector('#items');
  const cards = renderItemGrid(document, grid, [...ITEMS, { id: 'p-01', name: 'قميص قطن كلاسيكي', category: 'clothes', price: 320 }], CATEGORIES, storage);
  // الصنف اللي بكود من بيانات القالب القديمة مبقاش يتعرض.
  assert.doesNotMatch(grid.textContent, /قميص/);
  clearCache();
});

test('الشريط الأصفر: نصوص الإعلانات بترتيب order، وبيختفي لو مفيش إعلانات', () => {
  const { document } = loadPage('index.html');
  const strip = document.querySelector('#ad-strip') || document.querySelector('.strip');
  const ads = [
    { id: '1', text: 'إعلان أول', order: 2 },
    { id: '2', text: 'إعلان تاني', order: 1 },
  ].sort((a, b) => a.order - b.order);
  const result = renderStrip(document, strip, ads, { shop_phone: '01013983753' });
  assert.equal(result.count, 2);
  assert.match(result.text, /إعلان تاني[\s\S]*إعلان أول/, 'الترتيب حسب order');
  assert.equal(strip.hidden, false);
  const none = renderStrip(document, strip, [], {});
  assert.equal(none.count, 0);
  assert.equal(strip.hidden, true, 'شريط فاضي لازم يختفي');
});

test('التنقل بين الأقسام فوري: الكاش بيرسم من غير ما ينتظر الشبكة', async () => {
  empty();
  const good = { areas: [], items: [{ id: '31', name: 'كنافة مكسرات', category: '3', price: null }], categories: [{ id: '3', name: 'قسم الكنافة' }], offers: [], ads: [], settings: {}, orders: [] };
  const store = memStore({ 'demo-app:catalog-cache:v3': JSON.stringify({ v: 3, source: 'catalog', at: Date.now(), data: good }) });
  await withSession(store, async () => {
    // طلب شبكة معلّق للأبد: لو الصفحة بتستناه، الاختبار هيعلّق ويفشل بالمهلة.
    const fetcher = () => new Promise(() => {});
    const state = await prepareData({ fetch: fetcher, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 10 }, wait: async () => {} });
    assert.equal(state.status, 'live');
    assert.equal(ITEMS.length, 1, 'البيانات المحفوظة اترسمت فورًا من غير شبكة');
    assert.equal(ITEMS[0].id, '31');
  });
  clearCache();
});

test('مفيش تأخير صناعي في رسم الصفحات', async () => {
  const { loadDelay } = await import('../assets/js/ui.js');
  const started = Date.now();
  await loadDelay();
  assert.ok(Date.now() - started < 60, 'التأخير الافتراضي لازم يكون صفر');
});

test('كاش قديم (أكتر من دقيقة): بيترسم مع تنبيه وبيتحدّث في الخلفية', async () => {
  empty();
  const good = { areas: [], items: [{ id: '31', name: 'كنافة مكسرات', category: '3', price: null }], categories: [{ id: '3', name: 'قسم الكنافة' }], offers: [], ads: [], settings: {}, orders: [] };
  const store = memStore({ 'demo-app:catalog-cache:v3': JSON.stringify({ v: 3, source: 'catalog', at: Date.now() - 5 * 60 * 1000, data: good }) });
  await withSession(store, async () => {
    let calls = 0;
    const fetcher = async () => { calls += 1; throw new Error('offline'); };
    const state = await prepareData({ fetch: fetcher, dataConfig: { catalog: CATALOG_URL, cacheMinutes: 10, attempts: 1 }, wait: async () => {} });
    assert.equal(ITEMS.length, 1, 'النسخة القديمة بتترسم');
    await pendingRefresh();
    assert.ok(calls >= 1, 'بيحاول يجدد في الخلفية');
    assert.equal(state.status !== 'demo', true);
  });
  clearCache();
});

test('الكتالوج: بانر «بيانات محفوظة» ما يظهرش لمجرد إن النسخة المحفوظة قديمة', async () => {
  const { prepareData, clearCache, dataSourceState } = await import('../assets/js/data/live.js');
  clearCache();
  // نسخة محفوظة قديمة (ساعتين) في التخزين المحلي
  const { loadPage } = await import('./helpers/dom.mjs');
  const store = loadPage('index.html').storage;
  const payload = { ok: true, data: { items: [{ code: '1', name: 'إكلير', category: '1', price: '' }], categories: [{ code: '1', name: 'شرقي' }], offers: [], ads: [], settings: {} } };
  store.setItem('demo-app:catalog-cache:v3', JSON.stringify({ v: 3, source: 'catalog', at: Date.now() - 2 * 60 * 60 * 1000, data: payload.data }));
  const fetcher = async () => ({ ok: true, json: async () => payload });
  const state = await prepareData({ fetch: fetcher, seed: false, dataConfig: { catalog: 'https://example.test/exec', cacheMinutes: 10 } });
  assert.equal(state.status, 'live', 'النسخة القديمة بتتعرض كأنها حية والتحذير مايظهرش');
  clearCache();
});
