import { ROLE_HOME, authenticate, signIn } from '../store.js';
import { boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

export function validate(doc) {
  const errors = {};
  const phone = doc.querySelector('#f-phone').value.trim();
  const password = doc.querySelector('#f-password').value;
  if (!/^[0-9+\s-]{8,16}$/.test(phone)) errors.phone = 'رقم الهاتف غير صحيح (8 إلى 16 رقماً).';
  if (password.length < 4) errors.password = 'كلمة السر قصيرة (4 أحرف على الأقل).';
  return errors;
}

export function showErrors(doc, errors) {
  ['phone', 'password'].forEach((key) => {
    const field = doc.querySelector(`[data-field="${key}"]`);
    const box = doc.querySelector(`#err-${key}`);
    if (box) box.textContent = errors[key] || '';
    if (field) field.classList.toggle('invalid', Boolean(errors[key]));
  });
  return Object.keys(errors).length;
}

export async function submitLogin(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const search = env.search ?? (globalThis.location ? globalThis.location.search : '');
  const errors = validate(doc);
  if (Object.keys(errors).length) {
    showErrors(doc, errors);
    toast(doc, 'راجع البيانات');
    return { ok: false, errors };
  }
  showErrors(doc, {});
  const phone = doc.querySelector('#f-phone').value.trim();
  const check = await authenticate(storage, phone, doc.querySelector('#f-password').value, { fetchImpl: env.fetchImpl });
  if (!check.ok) {
    showErrors(doc, { [check.field]: check.error });
    toast(doc, 'راجع البيانات');
    return { ok: false, errors: { [check.field]: check.error } };
  }
  if (check.user.role === 'owner') {
    const message = 'صاحب المحل يدخل من بابه الخاص (رمز المالك).';
    showErrors(doc, { phone: message });
    toast(doc, 'راجع البيانات');
    return { ok: false, errors: { phone: message } };
  }
  const session = signIn(storage, { phone: check.user.phone, role: check.user.role, name: check.user.name });
  const next = new URLSearchParams(search || '').get('next');
  const fallback = ROLE_HOME[session.role] || 'account.html';
  const url = next && /^[a-z-]+\.html/.test(next) ? next : fallback;
  navigate(url);
  return { ok: true, session, url };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'login');
  const skeleton = doc.querySelector('#login-skeleton');
  const wrapper = doc.querySelector('#login-wrap');
  showSkeleton(doc, skeleton, { cards: 1, lines: 1 });
  wrapper.hidden = true;
  await load();
  hideSkeleton(skeleton);
  wrapper.hidden = false;
  const form = doc.querySelector('#login-form');
  if (form) form.addEventListener('submit', (event) => { event.preventDefault(); submitLogin({ document: doc, storage, navigate: env.navigate, search: env.search, fetchImpl: env.fetchImpl }); });
  doc.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="submitLogin"]')) submitLogin({ document: doc, storage, navigate: env.navigate, search: env.search, fetchImpl: env.fetchImpl });
  });
  return true;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
