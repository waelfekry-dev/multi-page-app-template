import { EGYPT_PHONE, ROLE_HOME, authenticate, clearDeliveryData, readSession, signIn, writeSessionToken } from '../store.js';
import { boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData, storeInfo } from '../data/live.js';

// «نسيت كلمة السر»: بيفتح واتساب المحل برسالة جاهزة فيها رقم العميل بس — مفيش أي كلمة سر.
// صفحات مسموح الرجوع ليها بعد الدخول. أي حاجة تانية بترجع للصفحة الرئيسية للحساب.
const NEXT_PAGES = new Set([
  'cart.html', 'checkout.html', 'account.html', 'orders.html', 'order.html',
  'favorites.html', 'items.html', 'notifications.html', 'settings.html',
  'edit-profile.html', 'feedback.html', 'change-password.html',
]);

export function safeNext(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  let url = null;
  try { url = new URL(text, 'https://app.local/'); } catch (error) { return ''; }
  const page = url.pathname.replace(/^\/+/, '');
  if (!NEXT_PAGES.has(page)) return '';
  if (page === 'order.html') {
    const id = String(url.searchParams.get('id') || '').trim();
    return id ? `order.html?id=${encodeURIComponent(id)}` : '';
  }
  return page;
}

export function forgotPasswordMessage(phone) {
  const value = String(phone == null ? '' : phone).trim();
  return value
    ? `السلام عليكم، نسيت كلمة السر — رقمي: ${value}`
    : 'السلام عليكم، نسيت كلمة السر';
}

export function forgotPasswordUrl(phone, info) {
  const store = info || storeInfo();
  const number = String(store && store.whatsapp ? store.whatsapp : '').replace(/[^0-9]/g, '');
  return `https://wa.me/${number}?text=${encodeURIComponent(forgotPasswordMessage(phone))}`;
}

export function forgotPassword(env = {}) {
  const doc = env.document ?? globalThis.document;
  const win = env.window ?? globalThis.window;
  const field = doc.querySelector('#f-phone');
  const phone = field ? String(field.value || '').trim() : '';
  const url = forgotPasswordUrl(phone, env.info);
  if (win && win.location) win.location.href = url;
  return url;
}

export function validate(doc) {
  const errors = {};
  const phone = doc.querySelector('#f-phone').value.trim();
  const password = doc.querySelector('#f-password').value;
  if (!EGYPT_PHONE.test(phone.replace(/[^0-9]/g, ''))) errors.phone = 'رقم الموبايل لازم 11 رقماً ويبدأ بـ 010 أو 011 أو 012 أو 015.';
  // الدخول بيقبل أي كلمة سر موجودة أصلًا مهما كان طولها (حسابات قديمة بكلمة سر قصيرة).
  // الحد الأدنى ٨ بيتطبّق عند إنشاء حساب جديد أو تغيير كلمة السر بس.
  if (!password) errors.password = 'اكتب كلمة السر.';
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
  writeSessionToken(storage, check.token || '', check.expiresAt);
  // حساب مختلف على نفس الجهاز: عنوان ومنطقة اللي قبله ما يتورّثوش.
  const previous = readSession(storage);
  if (previous && String(previous.phone || '') !== String(check.user.phone || '')) clearDeliveryData(storage);
  const session = signIn(storage, { phone: check.user.phone, role: check.user.role, name: check.user.name });
  const next = safeNext(new URLSearchParams(search || '').get('next'));
  const fallback = ROLE_HOME[session.role] || 'account.html';
  const url = next || fallback;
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
    const forgot = event.target.closest('[data-action="forgotPassword"]');
    if (forgot) { event.preventDefault(); forgotPassword({ document: doc, window: env.window }); }
  });
  return true;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
