import { EGYPT_PHONE, ROLE_HOME, registerOnline, signIn } from '../store.js';
import { boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

export function validate(doc) {
  const errors = {};
  const name = doc.querySelector('#s-name').value.trim();
  const phone = doc.querySelector('#s-phone').value.trim();
  const password = doc.querySelector('#s-password').value;
  const confirm = doc.querySelector('#s-confirm').value;
  if (name.length < 2) errors.name = 'اكتب اسمك (حرفين على الأقل).';
  if (!EGYPT_PHONE.test(phone)) errors.phone = 'رقم الموبايل لازم 11 رقماً ويبدأ بـ 010 أو 011 أو 012 أو 015.';
  if (password.length < 8) errors.password = 'كلمة السر قصيرة (8 أحرف على الأقل).';
  if (password !== confirm) errors.confirm = 'التأكيد لا يطابق كلمة السر.';
  return errors;
}

export function showErrors(doc, errors) {
  ['name', 'phone', 'password', 'confirm'].forEach((key) => {
    const field = doc.querySelector(`[data-field="${key}"]`);
    const box = doc.querySelector(`#err-${key}`);
    if (box) box.textContent = errors[key] || '';
    if (field) field.classList.toggle('invalid', Boolean(errors[key]));
  });
  return Object.keys(errors).length;
}

export async function submitSignup(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const errors = validate(doc);
  if (Object.keys(errors).length) {
    showErrors(doc, errors);
    toast(doc, 'راجع البيانات');
    return { ok: false, errors };
  }
  const result = await registerOnline(storage, {
    phone: doc.querySelector('#s-phone').value.trim(),
    name: doc.querySelector('#s-name').value.trim(),
    password: doc.querySelector('#s-password').value,
  }, { fetchImpl: env.fetchImpl });
  if (!result.ok) {
    showErrors(doc, { [result.field || 'phone']: result.error });
    toast(doc, 'راجع البيانات');
    return { ok: false, errors: { [result.field || 'phone']: result.error } };
  }
  showErrors(doc, {});
  const session = signIn(storage, { phone: result.user.phone, role: result.user.role, name: result.user.name });
  const url = ROLE_HOME[session.role] || 'account.html';
  toast(doc, 'تم إنشاء الحساب');
  navigate(url);
  return { ok: true, session, url };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'signup');
  const skeleton = doc.querySelector('#signup-skeleton');
  const wrapper = doc.querySelector('#signup-wrap');
  showSkeleton(doc, skeleton, { cards: 1, lines: 1 });
  wrapper.hidden = true;
  await load();
  hideSkeleton(skeleton);
  wrapper.hidden = false;
  const form = doc.querySelector('#signup-form');
  if (form) form.addEventListener('submit', (event) => { event.preventDefault(); submitSignup({ document: doc, storage, navigate: env.navigate, fetchImpl: env.fetchImpl }); });
  doc.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="submitSignup"]')) submitSignup({ document: doc, storage, navigate: env.navigate, fetchImpl: env.fetchImpl });
  });
  return true;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
