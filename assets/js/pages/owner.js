import { ROLE_HOME, checkOwnerPin, clearOwnerPin, hashOwnerPin, readOwnerPinHash, readUsers, setOwnerPin, signIn } from '../store.js';
import { registerOwnerPinRequest } from '../data/users-api.js';
import { boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

function ownerUser(storage) {
  return readUsers(storage).find((user) => user.role === 'owner') || null;
}

export function renderGate(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const box = doc.querySelector('#owner-gate');
  if (!box) return { mode: 'none' };
  const hasPin = Boolean(readOwnerPinHash(storage));
  box.dataset.mode = hasPin ? 'unlock' : 'create';
  box.innerHTML = hasPin
    ? [
      '<div class="strong">رمز المالك</div>',
      '<p class="hint">ادخل الرمز السري (4 أرقام) لفتح لوحة التحكم.</p>',
      '<div class="field"><label for="pin-input">الرمز</label>',
      '<input id="pin-input" class="input" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></div>',
      '<span class="error-text" id="pin-err"></span>',
      '<button class="btn btn-primary btn-block" type="button" data-action="unlockPin">فتح لوحة التحكم</button>',
      '<button class="btn btn-ghost btn-block" style="margin-top:8px" type="button" data-action="resetPin">نسيت الرمز — امسحه وأعد التحديد</button>',
    ].join('')
    : [
      '<div class="strong">أول مرة: حدد رمز المالك</div>',
      '<p class="hint">رمز سري من 4 أرقام، يتخزن مُهشّر على هذا الجهاز، ويتطلب كل مرة تفتح لوحة التحكم.</p>',
      '<div class="field"><label for="pin-new">الرمز الجديد</label>',
      '<input id="pin-new" class="input" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></div>',
      '<div class="field"><label for="pin-confirm">تأكيد الرمز</label>',
      '<input id="pin-confirm" class="input" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></div>',
      '<span class="error-text" id="pin-err"></span>',
      '<button class="btn btn-primary btn-block" type="button" data-action="savePin">حفظ الرمز</button>',
    ].join('');
  return { mode: hasPin ? 'unlock' : 'create' };
}

export async function savePin(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const err = doc.querySelector('#pin-err');
  const result = await setOwnerPin(storage, doc.querySelector('#pin-new').value, doc.querySelector('#pin-confirm').value);
  if (!result.ok) { if (err) err.textContent = result.error; return { ok: false, error: result.error }; }
  toast(doc, 'تم حفظ الرمز');
  return { ok: true, ...renderGate({ document: doc, storage }) };
}

export async function unlock(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const err = doc.querySelector('#pin-err');
  const pin = doc.querySelector('#pin-input').value;
  const check = await checkOwnerPin(storage, pin);
  if (!check.ok) { if (err) err.textContent = check.error; toast(doc, 'الرمز غير صحيح'); return { ok: false, error: check.error }; }
  // تسجيل هاش الرمز على السيرفر مرة واحدة (أول مرة) عشان قايمة المستخدمين تتفتح للمالك بس.
  try {
    const pinHash = await hashOwnerPin(pin);
    await registerOwnerPinRequest({ pinHash }, { fetchImpl: env.fetchImpl });
  } catch (error) { /* الخدمة مش متاحة: باب المالك المحلي بيفضل شغال */ }
  const owner = ownerUser(storage);
  if (!owner) { if (err) err.textContent = 'لا يوجد حساب صاحب محل في التطبيق.'; return { ok: false, error: 'لا يوجد حساب صاحب محل.' }; }
  const session = signIn(storage, { phone: owner.phone, role: 'owner', name: owner.name });
  toast(doc, 'أهلاً بك');
  navigate(ROLE_HOME.owner);
  return { ok: true, session, url: ROLE_HOME.owner };
}

export function resetPin(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  clearOwnerPin(storage);
  toast(doc, 'تم مسح الرمز، حدده من جديد');
  return renderGate({ document: doc, storage });
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'owner');
  const skeleton = doc.querySelector('#owner-skeleton');
  const wrapper = doc.querySelector('#owner-wrap');
  showSkeleton(doc, skeleton, { cards: 1, lines: 1 });
  if (wrapper) wrapper.hidden = true;
  await load();
  hideSkeleton(skeleton);
  if (wrapper) wrapper.hidden = false;
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'savePin') savePin({ document: doc, storage });
    else if (action === 'unlockPin') unlock({ document: doc, storage, navigate: env.navigate });
    else if (action === 'resetPin') resetPin({ document: doc, storage });
  });
  return renderGate({ document: doc, storage });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
