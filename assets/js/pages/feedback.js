import { USERS_URL } from '../config.js';
import { boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

// شكوى أو اقتراح: بيتسجل في تبويب «الشكاوى والاقتراحات» عن طريق خدمة المتجر.
// مفيش أي تسجيل وهمي على الجهاز: لو الإرسال فشل بنقول للعميل وما بنخزّنش حاجة.

export function readForm(doc) {
  const type = doc.querySelector('input[name="fb-type"]:checked');
  return {
    type: type ? String(type.value) : 'اقتراح',
    name: doc.querySelector('#fb-name').value.trim(),
    phone: doc.querySelector('#fb-phone').value.trim(),
    text: doc.querySelector('#fb-text').value.trim(),
  };
}

export function validate(doc) {
  const data = readForm(doc);
  const errors = {};
  if (!data.text) errors.text = 'اكتب نص الشكوى أو الاقتراح.';
  else if (data.text.length < 5) errors.text = 'الرسالة قصيرة — اكتب تفاصيل أكتر.';
  if (data.phone) {
    const digits = data.phone.replace(/[^0-9]/g, '');
    if (digits.length < 8 || digits.length > 15) errors.phone = 'رقم الموبايل مش صحيح.';
  }
  return errors;
}

export function showErrors(doc, errors) {
  const map = { text: '#fb-text-error', phone: '#fb-phone-error' };
  Object.entries(map).forEach(([key, selector]) => {
    const box = doc.querySelector(selector);
    if (!box) return;
    if (errors[key]) {
      box.textContent = errors[key];
      box.hidden = false;
    } else {
      box.hidden = true;
      box.textContent = '';
    }
  });
  return errors;
}

function showBanner(doc, message) {
  const box = doc.querySelector('#fb-error');
  if (!box) return;
  box.textContent = message || '';
  box.hidden = !message;
}

export async function sendFeedback(env = {}) {
  const doc = env.document ?? globalThis.document;
  const fetchImpl = env.fetch || (typeof globalThis.fetch === 'function' ? globalThis.fetch : null);
  const data = readForm(doc);
  const errors = validate(doc);
  if (Object.keys(errors).length) {
    showErrors(doc, errors);
    showBanner(doc, '');
    return { ok: false, reason: 'invalid', errors };
  }
  showErrors(doc, {});
  if (!USERS_URL || typeof fetchImpl !== 'function') {
    showBanner(doc, 'خدمة المتجر مش متاحة دلوقتي — جرّب تاني بعد شوية.');
    return { ok: false, reason: 'unavailable' };
  }
  const body = new URLSearchParams({
    action: 'createFeedback',
    type: data.type,
    name: data.name,
    phone: data.phone,
    text: data.text,
    created_at: new Date().toISOString(),
  });
  const button = doc.querySelector('#fb-submit');
  if (button) button.disabled = true;
  try {
    const response = await fetchImpl(USERS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString(),
    });
    const json = await response.json();
    if (!json || json.ok !== true) {
      const message = (json && json.error) || 'المتجر رفض الرسالة — جرّب تاني.';
      showBanner(doc, `مفيش حاجة اتسجلت. ${message}`);
      return { ok: false, reason: 'rejected', error: message };
    }
  } catch (error) {
    showBanner(doc, 'مفيش حاجة اتسجلت. تعذر الاتصال بالمتجر — راجع النت وحاول تاني.');
    return { ok: false, reason: 'network' };
  } finally {
    if (button) button.disabled = false;
  }
  showBanner(doc, '');
  const form = doc.querySelector('#fb-form');
  const done = doc.querySelector('#fb-done');
  if (form) form.hidden = true;
  if (done) done.hidden = false;
  toast(doc, 'وصلت، شكرًا');
  return { ok: true, data };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'feedback');
  const skeleton = doc.querySelector('#fb-skeleton');
  const wrap = doc.querySelector('#fb-wrap');
  if (skeleton) showSkeleton(doc, skeleton, { cards: 1, lines: 3 });
  await load();
  if (skeleton) hideSkeleton(skeleton);
  if (wrap) wrap.hidden = false;
  const form = doc.querySelector('#fb-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      sendFeedback({ document: doc, fetch: env.fetch });
    });
  }
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'feedback') init();
