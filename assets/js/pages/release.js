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
// عناصر الشاشة اللي بتضمن إن أي ضغطة ليها رد ظاهر (حتى لو الـreload فشل).
function ensureUi(doc) {
  const button = doc.querySelector('#rel-update');
  let status = doc.querySelector('#rel-status');
  if (!status) {
    status = doc.createElement('p');
    status.id = 'rel-status';
    status.className = 'page-intro';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.hidden = true;
    if (button && button.parentNode) button.parentNode.insertBefore(status, button.nextSibling);
    else if (doc.body) doc.body.appendChild(status);
  }
  let fallback = doc.querySelector('#rel-reload');
  if (!fallback) {
    fallback = doc.createElement('button');
    fallback.id = 'rel-reload';
    fallback.type = 'button';
    fallback.className = 'btn btn-ghost btn-block';
    fallback.style.marginTop = '10px';
    fallback.textContent = 'إعادة تحميل بعد مسح الكاش';
    fallback.hidden = true;
    if (status && status.parentNode) status.parentNode.insertBefore(fallback, status.nextSibling);
    else if (doc.body) doc.body.appendChild(fallback);
  }
  return { button, status, fallback };
}

export function setUpdateStatus(doc, text, tone) {
  const { status } = ensureUi(doc);
  if (!status) return false;
  status.hidden = !text;
  status.textContent = text || '';
  if (tone) status.dataset.tone = tone; else status.removeAttribute('data-tone');
  return true;
}

// أي خطوة بتاخد وقت: بنقطعها بعد مدة معينة عشان الضغطة ما تعلقش أبدًا.
function withLimit(promise, ms) {
  return Promise.race([
    Promise.resolve(promise).catch(() => null),
    new Promise((resolve) => { const t = setTimeout(resolve, ms); if (t && typeof t.unref === 'function') t.unref(); }),
  ]);
}

export async function applyUpdate(doc, env = {}) {
  const view = doc.defaultView || globalThis;
  const reload = env.reload || ((url) => {
    try { if (view.location) view.location.replace(url); } catch (error) { if (view.location) view.location.href = url; }
  });
  const nav = (view.navigator) || {};
  const { button, fallback } = ensureUi(doc);
  // ١) رد فوري على أول ضغطة، قبل أي انتظار شبكة — مش نسكت.
  if (button) { button.disabled = true; button.textContent = 'بنحدّث…'; }
  toast(doc, 'بنحدّث التطبيق…');
  setUpdateStatus(doc, 'بنحدّث التطبيق… استنى لحظة.', 'busy');
  if (fallback) fallback.hidden = false;
  let skipped = false;
  // ٢) الـservice worker الجديد: لو مستني، بنقوله يشتغل حالًا.
  await withLimit((async () => {
    const sw = nav.serviceWorker;
    if (!sw || typeof sw.getRegistration !== 'function') return;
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
        const timer = setTimeout(done, 2000);
        if (timer && typeof timer.unref === 'function') timer.unref();
      });
    }
  })(), 3000);

  // ٣) مسح الكاش وتسجيل الـservice worker القديم.
  let cleared = 0;
  await withLimit((async () => {
    const cachesRef = view.caches;
    if (cachesRef && typeof cachesRef.keys === 'function') {
      const keys = await cachesRef.keys();
      await Promise.all(keys.map((key) => cachesRef.delete(key)));
      cleared = keys.length;
    }
    const sw = nav.serviceWorker;
    if (sw && typeof sw.getRegistrations === 'function') {
      const regs = await sw.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister()));
    }
    if (view.localStorage) view.localStorage.removeItem('demo-app:catalog-cache:v2');
  })(), 3000);

  const base = (view.location && view.location.pathname) || '/';
  const url = `${base}?v=${Date.now()}`;
  // نسخة الإصدار اللي المستخدم شايفها قبل إعادة التحميل: بنقارنها بعد التحديث.
  try {
    if (view.sessionStorage) view.sessionStorage.setItem('demo-app:update-check', String(APP.version));
  } catch (error) { /* تجاهل */ }
  setUpdateStatus(doc, 'التحديث جاهز — بنعيد فتح التطبيق…', 'ok');
  if (env.noReload !== true) {
    reload(url);
    // ٤) لو المتصفح رفض يعيد التحميل: بديل واضح بدل ما الشاشة تسكت.
    const timer = setTimeout(() => {
      setUpdateStatus(doc, 'التحديث جاهز بس الصفحة ما اتغيّرتش لوحدها. اضغط «إعادة تحميل بعد مسح الكاش» تحت.', 'fail');
      if (button) { button.disabled = false; button.textContent = 'تحديث التطبيق'; }
    }, 5000);
    if (timer && typeof timer.unref === 'function') timer.unref();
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
  if (ok) {
    setUpdateStatus(doc, `تم التحديث — انت على النسخة ${after}.`, 'ok');
  } else if (after && after === before) {
    // الرقم زي ما هو: مفيش نسخة أحدث، وبنقولها صريحة بدل ما نسكت.
    toast(doc, 'انت على آخر نسخة');
    setUpdateStatus(doc, `انت على آخر نسخة (${after}). مفيش تحديث جديد دلوقتي.`, 'ok');
  } else {
    toast(doc, 'التحديث ما نزلش — حاول تاني');
    setUpdateStatus(doc, 'التحديث ما نزلش. اضغط «إعادة تحميل بعد مسح الكاش».', 'fail');
  }
  return { checked: true, ok, before, after };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  boot(doc, storage, 'release');
  await load();
  renderRelease(doc);
  const { button, fallback } = ensureUi(doc);
  if (button) {
    button.addEventListener('click', () => { applyUpdate(doc, { reload: env.reload, noReload: env.noReload }); });
  }
  // بديل مضمون: مسح الكاش وإعادة تحميل الصفحة، لأي متصفح رافض يعيد التحميل لوحده.
  if (fallback) {
    fallback.addEventListener('click', async () => {
      const view = doc.defaultView || globalThis;
      setUpdateStatus(doc, 'بنمسح الكاش وبعيد التحميل…', 'busy');
      await withLimit((async () => {
        if (view.caches && typeof view.caches.keys === 'function') {
          const keys = await view.caches.keys();
          await Promise.all(keys.map((key) => view.caches.delete(key)));
        }
      })(), 3000);
      const target = `${(view.location && view.location.pathname) || '/'}?v=${Date.now()}`;
      try { view.location.reload(); } catch (error) { try { view.location.replace(target); } catch (error2) { /* تجاهل */ } }
    });
  }
  verifyUpdate(doc);
  return checkLatest(doc, { fetch: env.fetch });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'release') init();
