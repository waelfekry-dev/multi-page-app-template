import { EGYPT_PHONE, isLocalUser, readDelivery, readSession, readSessionToken, setUserName, setUserPhone, signIn, writeDelivery } from '../store.js';
import { updateProfileRequest, usersApiEnabled } from '../data/users-api.js';
import { boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

function value(doc, selector) {
  const input = doc.querySelector(selector);
  return input ? input.value.trim() : '';
}

function clearErrors(doc) {
  ['name', 'phone'].forEach((key) => {
    const box = doc.querySelector(`#err-${key}`);
    if (box) box.textContent = '';
    const wrap = doc.querySelector(`[data-field="${key}"]`);
    if (wrap) wrap.classList.remove('invalid');
  });
}

function fail(doc, key, message) {
  const box = doc.querySelector(`#err-${key}`);
  if (box) box.textContent = message;
  const wrap = doc.querySelector(`[data-field="${key}"]`);
  if (wrap) wrap.classList.add('invalid');
  toast(doc, 'راجع البيانات');
  return { ok: false, errors: { [key]: message } };
}

// الحساب ممكن يبقى على الخدمة (توكن جلسة) أو محلي على الجهاز. بنحدّد المسار من التوكن.
export function saveProfileRemote(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const session = readSession(storage);
  clearErrors(doc);
  if (!session) return Promise.resolve({ ok: false, errors: { session: 'مش مسجل الدخول' } });
  const token = readSessionToken(storage);
  if (!token) return null;
  const name = value(doc, '#f-name');
  // رقم حساب المالك مايتغيّرش من هنا: بنبعت الرقم المسجّل زي ما هو والحفظ بيكمّل عادي.
  const phone = session.role === 'owner' ? session.phone : value(doc, '#f-phone');
  const city = value(doc, '#f-city');
  const address = value(doc, '#f-address');
  if (name.length < 2) return Promise.resolve(fail(doc, 'name', 'الاسم قصير جداً.'));
  if (!EGYPT_PHONE.test(phone)) return Promise.resolve(fail(doc, 'phone', 'رقم الهاتف غير صحيح (11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015).'));
  return updateProfileRequest({ token, name, phone, city, address }, { fetchImpl: env.fetchImpl })
    .then((response) => {
      if (!response || response.ok !== true) {
        const message = (response && response.error) || 'تعذر حفظ بياناتك. حاول تاني.';
        return fail(doc, (response && response.field) === 'phone' ? 'phone' : 'name', message);
      }
      const user = response.user || { phone, name, role: session.role };
      signIn(storage, { phone: user.phone, role: user.role || session.role, name: user.name });
      writeDelivery(storage, { name: user.name, phone: user.phone, city, address });
      toast(doc, 'تم حفظ بياناتك');
      navigate('account.html');
      return { ok: true, user };
    })
    .catch(() => fail(doc, 'name', 'تعذر الاتصال بالخدمة. راجع النت وحاول تاني.'));
}

export function saveProfile(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const session = readSession(storage);
  clearErrors(doc);
  if (!session) return { ok: false, errors: { session: 'مش مسجل الدخول' } };
  // حساب على الخدمة من غير توكن (جلسة قديمة): ممنوع نعدّل بيانات الجهاز ونقول «اتحفظ».
  // بنطلب تسجيل دخول جديد عشان البيانات تتحفظ على الحساب الحقيقي.
  if (usersApiEnabled() && !readSessionToken(storage) && !isLocalUser(storage, session.phone)) {
    const message = 'لازم تسجّل الدخول تاني عشان نحفظ بياناتك على حسابك.';
    const blocked = fail(doc, 'phone', message);
    if (!env.onDone) navigate(`login.html?next=${encodeURIComponent('edit-profile.html')}`);
    return { ...blocked, reason: 'auth' };
  }
  const remote = saveProfileRemote({ ...env, document: doc, storage, navigate });
  if (remote) return remote;
  const name = value(doc, '#f-name');
  const phone = value(doc, '#f-phone');
  if (name.length < 2) return fail(doc, 'name', 'الاسم قصير جداً.');
  if (!EGYPT_PHONE.test(phone)) return fail(doc, 'phone', 'رقم الهاتف غير صحيح (11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015).');
  // حساب على الخدمة من غير توكن (جلسة قديمة): بنطلب تسجيل دخول تاني برسالة واضحة،
  // مش «الرقم غير مسجل في التطبيق».
  const relogin = 'لازم تسجّل الدخول تاني عشان نحفظ بياناتك على الحساب.';
  const unknown = (message) => /غير مسجل في التطبيق/.test(String(message || ''));
  if (phone !== session.phone) {
    const moved = setUserPhone(storage, session.phone, phone);
    if (!moved.ok) return fail(doc, 'phone', usersApiEnabled() && unknown(moved.error) ? relogin : moved.error);
  }
  const named = setUserName(storage, phone, name);
  if (!named.ok) return fail(doc, 'name', usersApiEnabled() && unknown(named.error) ? relogin : named.error);
  signIn(storage, { phone: named.user.phone, role: named.user.role, name: named.user.name });
  // عنوان التوصيل بيتحفظ مع الحساب عشان السلة والطلب يستخدموه تلقائي.
  writeDelivery(storage, {
    name,
    phone,
    city: value(doc, '#f-city'),
    address: value(doc, '#f-address'),
  });
  toast(doc, 'تم حفظ بياناتك');
  navigate('account.html');
  return { ok: true, user: named.user };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'edit-profile');
  const skeleton = doc.querySelector('#page-skeleton');
  if (skeleton) showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  if (skeleton) hideSkeleton(skeleton);
  const session = readSession(storage);
  const nameInput = doc.querySelector('#f-name');
  const phoneInput = doc.querySelector('#f-phone');
  if (session && nameInput) nameInput.value = session.name || '';
  if (session && phoneInput) phoneInput.value = session.phone || '';
  // حساب المالك: الرقم مقفول ومكتوب جنبه السبب، بدل ما الحفظ كله يفشل.
  if (session && session.role === 'owner' && phoneInput) {
    phoneInput.readOnly = true;
    phoneInput.setAttribute('aria-readonly', 'true');
    const hint = doc.createElement('span');
    hint.className = 'hint';
    hint.id = 'owner-phone-hint';
    hint.textContent = 'رقم حساب المالك مش بيتغيّر من هنا، وباقي البيانات بتتحفظ عادي.';
    phoneInput.after(hint);
  }
  const delivery = readDelivery(storage);
  const cityInput = doc.querySelector('#f-city');
  const addressInput = doc.querySelector('#f-address');
  if (cityInput) cityInput.value = delivery.city || '';
  if (addressInput) addressInput.value = delivery.address || '';
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="saveProfile"]');
    if (!button) return;
    saveProfile({ document: doc, storage, navigate: env.navigate });
  });
  return { session: session ? session.phone : null };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
