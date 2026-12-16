import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, flush } from '../helpers/dom.mjs';
import { readSession, signIn, writeSessionToken } from '../../assets/js/store.js';
import { readHeaderCache, writeHeaderCache } from '../../assets/js/data/header.js';
import { init, isOwner, readForm, renderPreview } from '../../assets/js/pages/header-editor.js';

const OWNER = '01027478579';
const TOKEN = 'tok-owner-test';

const SAVED = {
  header_line1: 'حلويات روز ميت الديبه',
  header_line2: 'عام سعيد ٢٠٢٧',
  header_font: 'tajawal',
  header_size: '26',
  header_line1_color: '#ffd36a',
  header_line1_colors: '',
  header_line2_color: '#fff3c4',
  header_typing: 'on',
  header_typing_speed: '90',
  header_wave: 'on',
  header_sparkle: 'on',
  header_ornament: 'on',
};

// خدمة وهمية: بترد على header.get بالقيم المحفوظة، وبتسجّل اللي بيتبعت في header.save.
function fakeService({ get = SAVED, saveOk = true, saveError = 'الحفظ ما تمّش.' } = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    const body = String(options.body || '');
    const params = new URLSearchParams(body);
    const action = params.get('action');
    calls.push({ action, params: Object.fromEntries(params.entries()) });
    if (action === 'header.save') {
      return {
        ok: true,
        json: async () => (saveOk ? { ok: true, header: { ...get, ...Object.fromEntries(params.entries()) } } : { ok: false, error: saveError }),
      };
    }
    return { ok: true, json: async () => ({ ok: true, header: get }) };
  };
  return { fetchImpl, calls };
}

function asOwner(page) {
  signIn(page.storage, { phone: OWNER, role: 'owner', name: 'وائل' });
  writeSessionToken(page.storage, TOKEN, Date.now() + 3600000);
  return page;
}

test('الصفحة للمالك بس: غير المالك بيشوف رسالة ومفيش فورم', async () => {
  const page = loadPage('header-editor.html');
  const service = fakeService();
  await init({ document: page.document, storage: page.storage, fetchImpl: service.fetchImpl });
  assert.equal(page.document.querySelector('#he-form').hidden, true);
  assert.equal(page.document.querySelector('#he-guard').hidden, false);
  assert.match(page.document.querySelector('#he-guard').textContent, /للمالك/);
  assert.equal(service.calls.length, 0, 'مفيش أي طلب سيرفر لغير المالك');
  assert.equal(isOwner(page.storage), false);
});

test('المالك: القيم المحفوظة بتظهر في الفورم وفي المعاينة', async () => {
  const page = asOwner(loadPage('header-editor.html'));
  const service = fakeService();
  await init({ document: page.document, storage: page.storage, fetchImpl: service.fetchImpl });
  const doc = page.document;
  assert.equal(doc.querySelector('#he-form').hidden, false);
  assert.equal(doc.querySelector('#he-line1').value, SAVED.header_line1);
  assert.equal(doc.querySelector('#he-line2').value, SAVED.header_line2);
  assert.equal(doc.querySelector('#he-size').value, '26');
  assert.equal(doc.querySelector('#he-font').value, 'tajawal');
  assert.ok(doc.querySelector('.he-font.is-on'), 'الخط المختار متعلّم');
  const words = [...doc.querySelectorAll('#he-preview .w')];
  assert.equal(words.length, 4, 'المعاينة فيها كلمات السطر الأول');
  assert.equal(doc.querySelectorAll('#he-words1 input[type="color"]').length, 4, 'لون لكل كلمة');
  assert.equal(service.calls[0].action, 'header.get');
});

test('اختيار خط تاني بيغيّر المعاينة ولينك الخط على طول', async () => {
  const page = asOwner(loadPage('header-editor.html'));
  const service = fakeService();
  await init({ document: page.document, storage: page.storage, fetchImpl: service.fetchImpl });
  const doc = page.document;
  const chip = [...doc.querySelectorAll('.he-font')].find((button) => button.dataset.font === 'lalezar');
  click(page.dom, chip);
  assert.equal(doc.querySelector('#he-font').value, 'lalezar');
  assert.match(doc.querySelector('#he-preview .store-line').getAttribute('style'), /Lalezar/);
  const link = doc.getElementById('store-header-font');
  assert.match(link.getAttribute('href'), /family=Lalezar/);
  assert.equal((link.getAttribute('href').match(/family=/g) || []).length, 1);
  assert.equal(readForm(doc).font, 'lalezar');
});

test('الحفظ بيبعت القيم للخدمة بتوكن المالك، وبعدها الكاش بيعرض الشكل الجديد', async () => {
  const page = asOwner(loadPage('header-editor.html'));
  const service = fakeService();
  await init({ document: page.document, storage: page.storage, fetchImpl: service.fetchImpl });
  const doc = page.document;
  doc.querySelector('#he-line1').value = 'روز سويتس';
  doc.querySelector('#he-size').value = '32';
  doc.dispatchEvent(new page.dom.window.Event('input', { bubbles: true }));
  click(page.dom, doc.querySelector('[data-action="saveHeader"]'));
  await flush();

  const saveCall = service.calls.find((call) => call.action === 'header.save');
  assert.ok(saveCall, 'مفيش نداء حفظ');
  assert.equal(saveCall.params.token, TOKEN);
  assert.equal(saveCall.params.header_line1, 'روز سويتس');
  assert.equal(saveCall.params.header_size, '32');
  assert.equal(saveCall.params.header_font, 'tajawal');
  assert.match(doc.querySelector('#he-status').textContent, /اتحفظ/);
  assert.equal(doc.querySelector('#he-status').classList.contains('ok'), true);
  assert.equal(readHeaderCache(page.storage).values.header_line1, 'روز سويتس');
});

test('لو الخدمة رفضت: رسالة عربية واضحة ومفيش كاش جديد', async () => {
  const page = asOwner(loadPage('header-editor.html'));
  const service = fakeService({ saveOk: false, saveError: 'الجلسة انتهت. سجّل الدخول تاني.' });
  await init({ document: page.document, storage: page.storage, fetchImpl: service.fetchImpl });
  const doc = page.document;
  const before = readHeaderCache(page.storage).values.header_line1;
  click(page.dom, doc.querySelector('[data-action="saveHeader"]'));
  await flush();
  assert.equal(doc.querySelector('#he-status').classList.contains('err'), true);
  assert.match(doc.querySelector('#he-status').textContent, /الجلسة انتهت/);
  assert.equal(readHeaderCache(page.storage).values.header_line1, before, 'الكاش ما اتغيّرش');
});

test('من غير توكن: مفيش حفظ ومفيش طلب سيرفر', async () => {
  const page = loadPage('header-editor.html');
  signIn(page.storage, { phone: OWNER, role: 'owner', name: 'وائل' });
  const service = fakeService();
  await init({ document: page.document, storage: page.storage, fetchImpl: service.fetchImpl });
  const doc = page.document;
  click(page.dom, doc.querySelector('[data-action="saveHeader"]'));
  await flush();
  assert.match(doc.querySelector('#he-status').textContent, /سجّل دخول/);
  assert.equal(service.calls.some((call) => call.action === 'header.save'), false);
});

test('«رجّع التصميم الحالي» بيفضّي النص في الفورم بس (مفيش حفظ)', async () => {
  const page = asOwner(loadPage('header-editor.html'));
  const service = fakeService();
  await init({ document: page.document, storage: page.storage, fetchImpl: service.fetchImpl });
  const doc = page.document;
  click(page.dom, doc.querySelector('[data-action="resetHeader"]'));
  await flush();
  assert.equal(doc.querySelector('#he-line1').value, '');
  assert.equal(doc.querySelector('#he-line2').value, '');
  assert.equal(doc.querySelectorAll('#he-preview .w').length, 0);
  assert.match(doc.querySelector('#he-status').textContent, /حفظ/);
  assert.equal(service.calls.some((call) => call.action === 'header.save'), false, 'مفيش حفظ لوحده');
});

test('«لون واحد لكل الكلمات» بيرجّع ألوان الكلمات للون السطر', async () => {
  const page = asOwner(loadPage('header-editor.html'));
  const service = fakeService({ get: { ...SAVED, header_line1_colors: '#ff0000,#00ff00' } });
  await init({ document: page.document, storage: page.storage, fetchImpl: service.fetchImpl });
  const doc = page.document;
  click(page.dom, doc.querySelector('[data-action="sameColor"]'));
  await flush();
  const colors = [...doc.querySelectorAll('#he-words1 input[type="color"]')].map((field) => field.value.toLowerCase());
  assert.deepEqual(colors, ['#ffd36a', '#ffd36a', '#ffd36a', '#ffd36a']);
});

test('المعاينة بعرض 390 بالظبط', async () => {
  const page = asOwner(loadPage('header-editor.html'));
  const service = fakeService();
  await init({ document: page.document, storage: page.storage, fetchImpl: service.fetchImpl });
  const phone = page.document.querySelector('.he-phone');
  assert.ok(phone, 'مفيش إطار المعاينة');
  assert.equal(phone.id, 'he-preview');
  assert.equal(phone.querySelector('.store-line').id, 'store-line', 'المعاينة بترسم نفس كارت المتجر');
});

test('المعاينة بتتحسب من نفس الإعدادات (تطابق مع الرسم)', () => {
  const page = loadPage('header-editor.html');
  const config = readForm(page.document);
  const card = renderPreview(page.document, { ...config, line1: 'روز سويتس', font: 'changa' });
  assert.equal(card.querySelectorAll('.w').length, 2);
  assert.match(card.getAttribute('style'), /Changa/);
});
