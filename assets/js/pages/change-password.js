import { changePasswordOnline, readSession } from '../store.js';
import { boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

function value(doc, selector) {
  const input = doc.querySelector(selector);
  return input ? input.value : '';
}

function showError(doc, message) {
  const box = doc.querySelector('#err-next');
  if (box) box.textContent = message;
  toast(doc, 'راجع البيانات');
  return { ok: false, error: message };
}

export async function savePassword(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  const session = readSession(storage);
  const box = doc.querySelector('#err-next');
  if (box) box.textContent = '';
  if (!session) return { ok: false, error: 'مش مسجل الدخول' };
  const next = value(doc, '#f-next');
  const confirm = value(doc, '#f-confirm');
  if (next.length < 4) return showError(doc, 'كلمة السر قصيرة (4 أحرف على الأقل).');
  if (next !== confirm) return showError(doc, 'التأكيد لا يطابق كلمة السر.');
  const result = await changePasswordOnline(storage, session.phone, value(doc, '#f-current'), next, { fetchImpl: env.fetchImpl });
  if (!result.ok) return showError(doc, result.error);
  toast(doc, 'تم تغيير كلمة السر');
  navigate('account.html');
  return { ok: true };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'change-password');
  const skeleton = doc.querySelector('#page-skeleton');
  if (skeleton) showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  if (skeleton) hideSkeleton(skeleton);
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="savePassword"]');
    if (!button) return;
    savePassword({ document: doc, storage, fetchImpl: env.fetchImpl, navigate: env.navigate });
  });
  return { session: readSession(storage) ? readSession(storage).phone : null };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
