import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { FIXTURE_ITEMS, FIXTURE_CATEGORIES } from '../helpers/fixtures.mjs';

import { applySheetData } from '../../assets/js/data/live.js';
import * as liveCatalog from '../../assets/js/data/catalog.js';

export const ROOT = path.resolve(import.meta.dirname, '../..');

// الكتالوج في التطبيق بقى من الشيت بس، فمفيش بيانات جوه الكود.
// الاختبارات بتحقن عيّنة مستقلة قبل ما تفتح أي صفحة.
export function seedCatalog() {
  // لو الاختبار حطّ بياناته بنفسه قبل ما يفتح الصفحة، منلمسهاش.
  const { ITEMS: live, CATEGORIES: cats } = liveCatalog;
  if (live.length || cats.length) return;
  applySheetData({ items: FIXTURE_ITEMS, categories: FIXTURE_CATEGORIES, offers: [], ads: [], settings: {}, orders: [] });
}

export function loadPage(file, options = {}) {
  seedCatalog();
  const html = readFileSync(path.join(ROOT, file), 'utf8');
  const dom = new JSDOM(html, { url: options.url || `https://example.test/${file}` });
  return { dom, document: dom.window.document, storage: dom.window.localStorage };
}

export function click(dom, element) {
  element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  return element;
}

export const noLoad = () => Promise.resolve();

// بيفرّغ الميكروتاسك بعد معالج غير متزامن (زي الدخول والتسجيل).
// انتظار قصير: بعض المسارات بقت async (تشفير كلمة السر بـ Web Crypto) فمحتاجة أكتر من tick واحد.
export const flush = () => new Promise((resolve) => setTimeout(resolve, 25));

export function fillCheckout(document, overrides = {}) {
  const values = {
    name: 'اسم تجريبي',
    phone: '01000000000',
    city: 'city-1',
    address: 'شارع تجريبي رقم ١٢',
    notes: '',
    ...overrides,
  };
  document.querySelector('#f-name').value = values.name;
  document.querySelector('#f-phone').value = values.phone;
  document.querySelector('#f-city').value = values.city;
  document.querySelector('#f-address').value = values.address;
  document.querySelector('#f-notes').value = values.notes;
  return values;
}

// رد خدمة المستخدمين الوهمي: نفس شكل fetch اللي الخدمة بترجعه.
export function serviceReply(data, sink = {}) {
  return async (url, options = {}) => {
    sink.url = url;
    sink.body = options.body;
    // قراءة الكتالوج: بنرد بكتالوج من الأصناف اللي على الشاشة بنفس أسعارها،
    // عشان تأكيد السعر قبل الإرسال يعدّي زي ما بيحصل في التطبيق الحقيقي.
    if (String(url).includes('action=public.catalog')) {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            categories: liveCatalog.CATEGORIES.map((cat) => ({ code: cat.id, name: cat.name })),
            items: liveCatalog.ITEMS.map((item) => ({
              code: item.id,
              name: item.name,
              category: item.category,
              price: item.price === null || item.price === undefined ? '' : String(item.price),
              unit: item.unit || 'قطعة',
              available: '1',
              images: item.photos || (item.photo ? [item.photo] : []),
            })),
            offers: [], ads: [], settings: {},
          },
        }),
      };
    }
    return { ok: true, json: async () => data };
  };
}

// header-render.html مش صفحة متجر: تطبيق المالك بيفتحها في WebView عشان يرسم كارت الهيدر بس
// (نفس دالة الرسم بتاعة المتجر). مالهاش شريط تنقل ولا صفحات ولا أزرار، فبتتنحّى من فحوصات
// «كل صفحة» — وبتفضل ملف واحد ثابت على المسار اللي التطبيق بيحمّله.
export const EMBED_PAGES = new Set(['header-render.html']);
export function isEmbedPage(name) { return EMBED_PAGES.has(name); }
