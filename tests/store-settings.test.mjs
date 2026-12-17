import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers/dom.mjs';
import { mapSettings, canonicalSettingKey } from '../assets/js/data/sheet.js';
import { applySheetData, storeInfo, whatsappLink, normalizeWhatsapp } from '../assets/js/data/live.js';
import { FIXTURE_ITEMS as ITEMS } from './helpers/fixtures.mjs';
import { FIXTURE_CATEGORIES as CATEGORIES } from './helpers/fixtures.mjs';
import { boot, renderBrand, renderStoreHeader, wireSocial } from '../assets/js/ui.js';
import { totals } from '../assets/js/pages/cart.js';
import { addToCart } from '../assets/js/store.js';

const DEMO_ITEMS = ITEMS.map((item) => ({ ...item }));
const DEMO_CATEGORIES = CATEGORIES.map((category) => ({ ...category }));
const restore = (settings = {}) => applySheetData({ items: DEMO_ITEMS, categories: DEMO_CATEGORIES, orders: [], settings });

test('الإعدادات: المفاتيح العربية اللي بيكتبها تطبيق المالك بتتقري بالحرف', () => {
  assert.equal(canonicalSettingKey('اسم المتجر'), 'shop_name');
  assert.equal(canonicalSettingKey('وصف المتجر'), 'shop_desc');
  assert.equal(canonicalSettingKey('لوجو المتجر'), 'shop_logo');
  assert.equal(canonicalSettingKey('رقم واتساب الطلبات'), 'order_whatsapp');
  assert.equal(canonicalSettingKey('عنوان المحل'), 'shop_address');
  assert.equal(canonicalSettingKey('سعر التوصيل'), 'delivery_fee');
  assert.equal(canonicalSettingKey('فيسبوك'), 'facebook');
  assert.equal(canonicalSettingKey('انستجرام'), 'instagram');
  assert.equal(canonicalSettingKey('تيك توك'), 'tiktok');
});

test('الإعدادات: المفتاح الفاضي بيتحفظ فاضي (عشان يختفي) مش بيتشال', () => {
  const settings = mapSettings([{ key: 'فيسبوك', value: '' }, { key: 'اسم المتجر', value: 'روز' }]);
  assert.equal(settings.facebook, '');
  assert.equal(settings.shop_name, 'روز');
});

test('الإعدادات: القيم الاحتياطية لما المفاتيح مش موجودة', () => {
  restore({});
  const info = storeInfo();
  assert.equal(info.delivery, 25);
  assert.equal(info.facebook, 'https://www.facebook.com/rosemeteldeba');
  assert.equal(info.instagram, 'https://www.instagram.com/rosemeteldeba');
  assert.equal(info.tiktok, 'https://www.tiktok.com/@rose.sweets43');
  assert.equal(info.whatsapp, '201013983753');
  // الاسم ليه احتياطي حقيقي (اسم المحل) عشان الهيدر ورسالة الواتساب مايفضلوش من غير اسم.
  assert.equal(info.name, 'روز سويتس');
  assert.equal(info.logo, '');
});

test('الإعدادات: القيم بتحل مكان الاحتياطي', () => {
  restore({
    shop_name: 'حلويات روز',
    shop_desc: 'حلويات شرقية وغربية',
    shop_logo: 'https://example.test/logo.png',
    order_whatsapp: '01099998888',
    shop_address: 'ميت الديبة، مركز كفر الشيخ',
    delivery_fee: '40',
    facebook: 'https://www.facebook.com/rosemeteldeba',
    instagram: '',
    tiktok: 'https://www.tiktok.com/@rose.sweets43',
  });
  const info = storeInfo();
  assert.equal(info.name, 'حلويات روز');
  assert.equal(info.desc, 'حلويات شرقية وغربية');
  assert.equal(info.logo, 'https://example.test/logo.png');
  assert.equal(info.whatsapp, '201099998888', 'الرقم المحلي بيتحول لدولي');
  assert.equal(info.address, 'ميت الديبة، مركز كفر الشيخ');
  assert.equal(info.delivery, 40);
  assert.equal(info.instagram, '', 'مفتاح فاضي = يختفي');
  restore({});
});

test('الإعدادات: رقم الواتساب بيتطبع بالصيغة الدولية', () => {
  assert.equal(normalizeWhatsapp('01013983753'), '201013983753');
  assert.equal(normalizeWhatsapp('+201013983753'), '201013983753');
  assert.equal(normalizeWhatsapp('00201013983753'), '201013983753');
  assert.equal(normalizeWhatsapp('1013983753'), '201013983753');
  assert.equal(normalizeWhatsapp(''), '');
});

test('الهيدر: اللوجو في الهيدر والاسم والجملة تحته', () => {
  restore({ shop_name: 'حلويات روز', shop_desc: 'طازة كل يوم', shop_logo: 'https://example.test/logo.png' });
  const { document } = loadPage('index.html');
  renderBrand(document);
  renderStoreHeader(document);
  const brand = document.querySelector('.topbar .brand');
  assert.equal(brand.querySelector('.brand-logo').getAttribute('src'), 'https://example.test/logo.png');
  const line = document.querySelector('#store-line');
  assert.ok(line, 'سطر اسم المتجر ناقص');
  assert.equal(line.querySelector('.store-name').textContent, 'حلويات روز');
  assert.equal(line.querySelector('.store-desc').textContent, 'طازة كل يوم');
  assert.equal(document.querySelector('main').firstElementChild.id, 'store-line', 'السطر لازم يبقى أول حاجة تحت الهيدر');
  restore({});
});

test('الهيدر: بلا إعدادات بيفضل زي ما هو (أيقونة بدون اسم)', () => {
  restore({});
  const { document } = loadPage('index.html');
  renderBrand(document);
  renderStoreHeader(document);
  const brand = document.querySelector('.topbar .brand');
  assert.ok(brand.querySelector('svg'));
  assert.equal(brand.querySelector('.brand-logo'), null);
  // من غير إعدادات مفيش سطر اسم (الاسم الاحتياطي للواتساب بس، مش سطر في كل صفحة).
  assert.equal(document.querySelector('#store-line'), null, 'مفيش سطر اسم من غير إعدادات');
});

test('التواصل: الزرار والأيقونات بيتبعوا الإعدادات والمفتاح الفاضي بيختفي', () => {
  restore({
    order_whatsapp: '01013983753',
    facebook: 'https://www.facebook.com/rosemeteldeba',
    instagram: '',
    tiktok: 'https://www.tiktok.com/@rose.sweets43',
    shop_address: 'ميت الديبة',
  });
  const { document } = loadPage('index.html');
  wireSocial(document);
  const wa = document.querySelector('.social-btn.wa');
  assert.match(wa.getAttribute('href'), /^https:\/\/wa\.me\/201013983753\?text=/);
  assert.equal(wa.hidden, false);
  assert.equal(document.querySelector('[data-social="instagram"]').hidden, true);
  assert.equal(document.querySelector('[data-social="facebook"]').hidden, false);
  assert.match(document.querySelector('.social-address').textContent, /ميت الديبة/);
  assert.equal(whatsappLink().startsWith('https://wa.me/201013983753?text='), true);
  restore({});
});

test('التوصيل: سعر التوصيل من الإعدادات بدل 25 الثابت', () => {
  restore({ delivery_fee: '40' });
  const { storage } = loadPage('cart.html');
  addToCart(storage, 'p-01', 1);
  const sums = totals(storage);
  assert.equal(sums.delivery, 40);
  assert.equal(sums.total, 320 + 40);
  restore({});
});

test('الهيدر: أول زيارة بكاش فاضي مايعرضش الاسم الاحتياطي، والاسم الحقيقي يظهر فور وصول البيانات', () => {
  const { document, storage } = loadPage('index.html');
  // زي أول فتح للتطبيق: الرسم بيحصل قبل ما الكتالوج يوصل.
  boot(document, storage, 'home');
  assert.equal(document.querySelector('#store-line'), null, 'ظهر سطر الاسم قبل البيانات');
  assert.doesNotMatch(document.body.textContent, /روز سويتس/, 'الاسم الاحتياطي ظهر على الشاشة');
  assert.doesNotMatch(document.title, /روز سويتس/, 'عنوان الصفحة فيه الاسم الاحتياطي');
  const description = document.querySelector('meta[name="description"]');
  if (description) assert.doesNotMatch(description.getAttribute('content') || '', /روز سويتس/);

  // البيانات وصلت من الخدمة: الاسم لازم يتغيّر من غير أي تنقّل.
  applySheetData({ items: DEMO_ITEMS, categories: DEMO_CATEGORIES, offers: [], ads: [], settings: { shop_name: 'حلويات روز ميت الديبه' } });
  const name = document.querySelector('#store-line .store-name');
  assert.ok(name, 'سطر الاسم ما اترسمش بعد وصول الإعدادات');
  assert.equal(name.textContent.trim(), 'حلويات روز ميت الديبه');
});
