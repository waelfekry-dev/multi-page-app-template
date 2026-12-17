import { APP } from '../config.js';
import { boot, escapeHtml, loadDelay, toast } from '../ui.js';

// صفحة «الإصدار»: رقم الإصدار وتاريخه وملاحظاته، وفحص آخر إصدار منشور، وزرار تحديث الواجهة.

export function renderRelease(doc) {
  const version = doc.querySelector('#rel-version');
  const date = doc.querySelector('#rel-date');
  const notes = doc.querySelector('#rel-notes');
  if (version) version.textContent = `${APP.version} (${APP.versionCode})`;
  if (date) date.textContent = APP.releasedAt || '—';
  if (notes) {
    notes.innerHTML = (APP.releaseNotes || [])
      .map((note) => `<div class="list-row"><span class="grow"><span class="title">${escapeHtml(note)}</span></span></div>`)
      .join('');
  }
  return { version: APP.version, versionCode: APP.versionCode };
}

export function isNewer(latest, current = APP) {
  const remoteCode = Number(latest && latest.versionCode ? latest.versionCode : 0);
  const remoteName = String((latest && latest.versionName) || '');
  const localCode = Number(current.versionCode || 0);
  if (remoteCode && remoteCode !== localCode) return remoteCode > localCode;
  return Boolean(remoteName) && remoteName !== String(current.version || '');
}

export async function checkLatest(doc, env = {}) {
  const fetchImpl = env.fetch === null
    ? null
    : (env.fetch || (typeof globalThis.fetch === 'function' ? globalThis.fetch : null));
  const state = doc.querySelector('#rel-state');
  const checked = doc.querySelector('#rel-checked');
  if (checked) checked.textContent = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  if (!fetchImpl) {
    if (state) state.textContent = 'مش قادرين نفحص الإصدار دلوقتي.';
    return { update: false, skipped: true };
  }
  try {
    const url = `${APP.webVersionUrl}${APP.webVersionUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    const response = await fetchImpl(url, { cache: 'no-store' });
    if (!response || !response.ok) throw new Error('unreachable');
    const latest = await response.json();
    const update = isNewer(latest);
    if (state) {
      state.textContent = update
        ? `فيه إصدار أحدث (${latest.versionName}) جاهز للتنزيل.`
        : 'انت على آخر إصدار.';
    }
    doc.documentElement.dataset.update = update ? '1' : '0';
    return { update, latest };
  } catch (error) {
    if (state) state.textContent = 'مش قادرين نفحص الإصدار دلوقتي — اتأكد من النت.';
    return { update: false, error: 'failed' };
  }
}

// تحديث حقيقي للتطبيق: نخلّي الـservice worker الجديد يشتغل، نمسح الكاش،
// ونعيد التحميل مرة واحدة. وبنقول للمستخدم لو التحديث ما نزلش.
export async function applyUpdate(doc, env = {}) {
  const view = doc.defaultView || globalThis;
  const reload = env.reload || ((url) => { if (view.location) view.location.replace(url); });
  const nav = (view.navigator) || {};
  let skipped = false;
  // ١) الـservice worker الجديد: لو مستني، بنقوله يشتغل حالًا ونستنى يحل مكان القديم.
  try {
    const sw = nav.serviceWorker;
    if (sw && typeof sw.getRegistration === 'function') {
      const reg = await sw.getRegistration();
      if (reg && typeof reg.update === 'function') await reg.update().catch(() => {});
      const pending = reg && (reg.waiting || reg.installing);
      if (pending && typeof pending.postMessage === 'function') {
        pending.postMessage({ type: 'SKIP_WAITING' });
        skipped = true;
        await new Promise((resolve) => {
          let settled = false;
          const done = () => { if (!settled) { settled = true; resolve(); } };
          try { sw.addEventListener('controllerchange', done, { once: true }); } catch (error) { /* مش مدعوم */ }
          const timer = setTimeout(done, 4000);
          if (timer && typeof timer.unref === 'function') timer.unref();
        });
      }
    }
  } catch (error) { /* نكمل بالمسح وإعادة التحميل */ }

  let cleared = 0;
  try {
    const cachesRef = view.caches;
    if (cachesRef && typeof cachesRef.keys === 'function') {
      const keys = await cachesRef.keys();
      await Promise.all(keys.map((key) => cachesRef.delete(key)));
      cleared = keys.length;
    }
  } catch (error) { /* تجاهل */ }
  try {
    const sw = nav.serviceWorker;
    if (sw && typeof sw.getRegistrations === 'function') {
      const regs = await sw.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister()));
    }
  } catch (error) { /* تجاهل */ }
  try {
    if (view.localStorage) view.localStorage.removeItem('demo-app:catalog-cache:v2');
  } catch (error) { /* تجاهل */ }

  toast(doc, 'بنحدّث التطبيق…');
  const base = (view.location && view.location.pathname) || '/';
  const url = `${base}?v=${Date.now()}`;
  if (env.noReload !== true) {
    // نسخة الإصدار اللي المستخدم شايفها قبل إعادة التحميل: بنقارنها بعد التحديث.
    try {
      if (view.sessionStorage) view.sessionStorage.setItem('demo-app:update-check', String(APP.version));
    } catch (error) { /* تجاهل */ }
    reload(url);
  }
  return { ok: true, cleared, skipped, url };
}

// بعد إعادة التحميل: نتأكد إن الرقم اتغيّر فعلًا، ولو ما اتغيّرش بنقولها صريحة.
export function verifyUpdate(doc) {
  const view = doc.defaultView || globalThis;
  let before = '';
  try {
    before = (view.sessionStorage && view.sessionStorage.getItem('demo-app:update-check')) || '';
    if (view.sessionStorage) view.sessionStorage.removeItem('demo-app:update-check');
  } catch (error) { before = ''; }
  if (!before) return { checked: false };
  const after = String(APP.version || '');
  const ok = Boolean(after) && after !== before;
  if (!ok) toast(doc, 'التحديث ما نزلش — حاول تاني');
  return { checked: true, ok, before, after };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  boot(doc, storage, 'release');
  await load();
  renderRelease(doc);
  const button = doc.querySelector('#rel-update');
  if (button) {
    button.addEventListener('click', () => { applyUpdate(doc, { reload: env.reload, noReload: env.noReload }); });
  }
  verifyUpdate(doc);
  return checkLatest(doc, { fetch: env.fetch });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'release') init();
