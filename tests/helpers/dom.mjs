import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export function loadPage(file, options = {}) {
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
    return { ok: true, json: async () => data };
  };
}
