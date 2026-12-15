import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad } from '../helpers/dom.mjs';
import { init, sendFeedback } from '../../assets/js/pages/feedback.js';

function fill(doc, values = {}) {
  doc.querySelector('#fb-text').value = values.text ?? 'الكنافة كانت ناقصة سكر';
  doc.querySelector('#fb-name').value = values.name ?? '';
  doc.querySelector('#fb-phone').value = values.phone ?? '';
  if (values.type) {
    const radio = [...doc.querySelectorAll('input[name="fb-type"]')].find((r) => r.value === values.type);
    radio.checked = true;
  }
  return values;
}

function fakeFetch(reply) {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, body: options && options.body });
    if (reply instanceof Error) throw reply;
    return { json: async () => reply };
  };
  fetcher.calls = calls;
  return fetcher;
}

test('الشكاوى: الصفحة فيها النوع والاسم والموبايل والنص وزرار الإرسال', async () => {
  const { document, storage } = loadPage('feedback.html');
  await init({ document, storage, load: noLoad });
  const types = [...document.querySelectorAll('input[name="fb-type"]')].map((r) => r.value);
  assert.deepEqual(types, ['شكوى', 'اقتراح']);
  assert.ok(document.querySelector('#fb-name'));
  assert.ok(document.querySelector('#fb-phone'));
  assert.ok(document.querySelector('#fb-text'));
  assert.equal(document.querySelector('#fb-submit').textContent.trim(), 'إرسال');
});

test('الشكاوى: نص الرسالة مطلوب ومفيش إرسال من غيره', async () => {
  const { document, storage } = loadPage('feedback.html');
  const fetcher = fakeFetch({ ok: true });
  await init({ document, storage, load: noLoad });
  const result = await sendFeedback({ document, fetch: fetcher });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'invalid');
  assert.equal(fetcher.calls.length, 0, 'ممنوع يبعت حاجة من غير نص');
  assert.match(document.querySelector('#fb-text-error').textContent, /اكتب نص الشكوى أو الاقتراح/);
  assert.equal(document.querySelector('#fb-text-error').hidden, false);
  assert.equal(document.querySelector('#fb-done').hidden, true);
});

test('الشكاوى: رقم موبايل غلط بيتمنع', async () => {
  const { document, storage } = loadPage('feedback.html');
  const fetcher = fakeFetch({ ok: true });
  await init({ document, storage, load: noLoad });
  fill(document, { phone: '123' });
  const result = await sendFeedback({ document, fetch: fetcher });
  assert.equal(result.reason, 'invalid');
  assert.equal(fetcher.calls.length, 0);
  assert.match(document.querySelector('#fb-phone-error').textContent, /مش صحيح/);
});

test('الشكاوى: الإرسال بيبعت النوع والاسم والموبايل والنص ويوري «وصلت، شكرًا»', async () => {
  const { document, storage } = loadPage('feedback.html');
  const fetcher = fakeFetch({ ok: true });
  await init({ document, storage, load: noLoad });
  fill(document, { type: 'اقتراح', name: 'وائل', phone: '01013983753', text: 'ياريت تضيفوا كنافة مانجو' });
  const result = await sendFeedback({ document, fetch: fetcher });
  assert.equal(result.ok, true);
  assert.equal(fetcher.calls.length, 1);
  const params = new URLSearchParams(fetcher.calls[fetcher.calls.length - 1].body);
  assert.equal(params.get('action'), 'createFeedback');
  assert.equal(params.get('type'), 'اقتراح');
  assert.equal(params.get('name'), 'وائل');
  assert.equal(params.get('phone'), '01013983753');
  assert.equal(params.get('text'), 'ياريت تضيفوا كنافة مانجو');
  assert.ok(params.get('created_at'), 'لازم يبعت التاريخ');
  assert.equal(document.querySelector('#fb-form').hidden, true);
  assert.equal(document.querySelector('#fb-done').hidden, false);
  assert.match(document.querySelector('#fb-done').textContent, /وصلت، شكرًا/);
});

test('الشكاوى: لو الخدمة رفضت مفيش تأكيد ومفيش تسجيل وهمي', async () => {
  const { document, storage } = loadPage('feedback.html');
  const fetcher = fakeFetch({ ok: false, error: 'الشيت مشغول' });
  await init({ document, storage, load: noLoad });
  fill(document);
  const result = await sendFeedback({ document, fetch: fetcher });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'rejected');
  assert.equal(document.querySelector('#fb-done').hidden, true);
  assert.equal(document.querySelector('#fb-form').hidden, false);
  assert.match(document.querySelector('#fb-error').textContent, /مفيش حاجة اتسجلت/);
  assert.equal(document.querySelector('#fb-error').hidden, false);
});

test('الشكاوى: لو الشبكة وقعت رسالة واضحة والسطور بتفضل زي ما هي', async () => {
  const { document, storage } = loadPage('feedback.html');
  const fetcher = fakeFetch(new Error('offline'));
  await init({ document, storage, load: noLoad });
  fill(document);
  const result = await sendFeedback({ document, fetch: fetcher });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'network');
  assert.equal(document.querySelector('#fb-text').value, 'الكنافة كانت ناقصة سكر', 'النص لازم يفضل عشان العميل يبعت تاني');
  assert.match(document.querySelector('#fb-error').textContent, /تعذر الاتصال/);
});
