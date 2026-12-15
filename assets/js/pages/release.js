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

// التحديث: نفصل الـservice worker، نمسح كل الكاش، وبنعيد فتح الصفحة على نسخة جديدة.
export async function applyUpdate(doc, env = {}) {
  const view = doc.defaultView || globalThis;
  const reload = env.reload || ((url) => { if (view.location) view.location.replace(url); });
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
    const sw = view.navigator && view.navigator.serviceWorker;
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
  if (env.noReload !== true) reload(url);
  return { ok: true, cleared, url };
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
  return checkLatest(doc, { fetch: env.fetch });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'release') init();
