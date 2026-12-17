// تحديث حقيقي للصفحة: سحب لتحت من أول الصفحة، أو زرار «تحديث» في الهيدر.
// التحديث بيمسح نسخة البيانات المحفوظة على الجهاز ويعيد تحميل الصفحة من الشيت.
import { catalogCachedAt, refreshCatalog } from './data/live.js';
import { APP } from './config.js';

const THRESHOLD = 72;
export const OFFLINE_TEXT = 'مفيش نت — بترجع لآخر نسخة محفوظة';
export const DONE_TEXT = '✓ اتحدّث دلوقتي';
export const FAIL_TEXT = 'مش قادر أحدّث دلوقتي — النسخة المحفوظة شغالة';
export const SCROLL_KEY = 'demo-app:restore-scroll';

// فيه إصدار أحدث منشور من اللي إحنا عليه؟ (نفس فحص صفحة الإصدار)
export async function checkAppUpdate(view) {
  const nav = (view && view.navigator) || globalThis.navigator;
  const fetcher = (view && view.fetch) || globalThis.fetch;
  if (!nav || nav.onLine === false || typeof fetcher !== 'function') return null;
  try {
    const url = `${APP.webVersionUrl}${APP.webVersionUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    const response = await fetcher(url, { cache: 'no-store' });
    if (!response || !response.ok) return null;
    const latest = await response.json();
    const remoteCode = Number((latest && latest.versionCode) || 0);
    const localCode = Number(APP.versionCode || 0);
    if (remoteCode && remoteCode !== localCode) return remoteCode > localCode ? latest : null;
    const remoteName = String((latest && latest.versionName) || '');
    return remoteName && remoteName !== String(APP.version || '') ? latest : null;
  } catch (error) {
    return null;
  }
}

// بنحفظ مكان العميل في الصفحة قبل ما نعيد رسمها بعد التحديث، ونرجّعه بعد الرسم.
export function saveScroll(doc) {
  try {
    const view = doc.defaultView;
    const y = view && typeof view.scrollY === 'number' ? view.scrollY : 0;
    const storage = view && view.sessionStorage;
    if (storage) storage.setItem(SCROLL_KEY, String(Math.round(y) || 0));
    return Math.round(y) || 0;
  } catch (error) {
    return 0;
  }
}

export function restoreScroll(doc) {
  try {
    const view = doc.defaultView;
    const storage = view && view.sessionStorage;
    if (!storage) return false;
    const raw = storage.getItem(SCROLL_KEY);
    if (raw == null) return false;
    storage.removeItem(SCROLL_KEY);
    const y = Number(raw) || 0;
    if (!y || !view || typeof view.scrollTo !== 'function') return false;
    view.scrollTo(0, y);
    return true;
  } catch (error) {
    return false;
  }
}

function resolveReload(doc, custom) {
  if (typeof custom === 'function') return custom;
  const view = doc.defaultView;
  if (view && view.location && typeof view.location.reload === 'function') {
    return () => view.location.reload();
  }
  return () => {};
}

// المؤشر اللي بيظهر فوق أثناء السحب وبعده.
export function createIndicator(doc) {
  const existing = doc.querySelector('.ptr');
  if (existing) return existing;
  const bar = doc.createElement('div');
  bar.className = 'ptr';
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  bar.innerHTML = '<span class="ptr-ico" aria-hidden="true"></span><span class="ptr-text"></span>';
  doc.body.appendChild(bar);
  return bar;
}

// تحديث الكتالوج: بيجيب آخر نسخة من الشيت ويحدّث المحفوظ على الجهاز.
// نجح: بنقول «اتحدّث» وبعد لحظة بنعيد رسم الصفحة من الكاش الجديد ونرجّع العميل لمكانه.
// النت مقطوع: بنقول «مفيش نت — بترجع لآخر نسخة محفوظة» والمحتوى المحفوظ بيفضل زي ما هو.
export async function refreshNow(doc, options = {}) {
  const bar = createIndicator(doc);
  const text = bar.querySelector('.ptr-text');
  const refresh = typeof options.refresh === 'function' ? options.refresh : refreshCatalog;
  const reload = resolveReload(doc, options.reload);
  bar.dataset.state = 'loading';
  bar.classList.add('is-on');
  if (text) text.textContent = 'بيحدّث…';

  let result = null;
  try {
    result = await refresh({ online: options.online });
  } catch (error) {
    result = { ok: false, reason: 'error', at: catalogCachedAt() };
  }

  if (result && result.ok) {
    bar.dataset.state = 'done';
    if (text) text.textContent = DONE_TEXT;
    // فيه إصدار أحدث منشور؟ بنعمل تحديث كامل (SW الجديد + مسح الكاش + إعادة تحميل مرة واحدة).
    const update = typeof options.checkUpdate === 'function' ? options.checkUpdate : null;
    if (update) {
      let newer = null;
      try { newer = await update(); } catch (error) { newer = null; }
      if (newer) {
        try {
          const apply = typeof options.applyUpdate === 'function'
            ? options.applyUpdate
            : (await import('./pages/release.js')).applyUpdate;
          await apply(doc, { reload: resolveReload(doc, options.reload) });
          return { ok: true, at: result.at, updated: true };
        } catch (error) { /* نكمل بإعادة التحميل العادية */ }
      }
    }
    saveScroll(doc);
    const delay = options.delay == null ? 600 : Number(options.delay);
    const timer = setTimeout(() => { try { reload(); } catch (error) { /* تجاهل */ } }, delay);
    if (timer && typeof timer.unref === 'function') timer.unref();
    return { ok: true, at: result.at, delay };
  }

  const offline = Boolean(result && (result.offline || result.reason === 'offline'));
  bar.dataset.state = 'warn';
  if (text) text.textContent = offline ? OFFLINE_TEXT : FAIL_TEXT;
  const hide = setTimeout(() => {
    bar.classList.remove('is-on');
    bar.dataset.state = '';
    if (text) text.textContent = '';
  }, 3200);
  if (hide && typeof hide.unref === 'function') hide.unref();
  return { ok: false, offline, at: result && result.at, reason: result && result.reason };
}

export function wirePullToRefresh(doc, options = {}) {
  const view = doc.defaultView;
  if (!view || typeof doc.addEventListener !== 'function') return false;
  const bar = createIndicator(doc);
  const text = bar.querySelector('.ptr-text');
  const ico = bar.querySelector('.ptr-ico');
  const threshold = options.threshold || THRESHOLD;
  const scrollY = () => (typeof options.scrollY === 'function' ? Number(options.scrollY()) || 0 : Number(view.scrollY) || 0);
  let startY = null;
  let startX = null;
  let dist = 0;
  let active = false;
  let busy = false;

  const reset = () => {
    startY = null;
    startX = null;
    dist = 0;
    active = false;
    bar.classList.remove('is-on');
    bar.dataset.state = '';
    if (text) text.textContent = '';
    if (ico) ico.style.transform = '';
  };

  // مش بنلمس سحب البانر ولا القوايم الأفقية ولا الحقول.
  const blocked = (target) => Boolean(target && target.closest
    && target.closest('.slider, .rail, .strip-marquee, .catfilter, input, textarea, select'));

  const onStart = (event) => {
    if (busy || scrollY() > 0) return;
    const point = event.touches ? event.touches[0] : event;
    if (!point || blocked(event.target)) return;
    startY = point.clientY;
    startX = point.clientX;
  };

  const onMove = (event) => {
    if (startY == null || busy) return;
    const point = event.touches ? event.touches[0] : event;
    if (!point) return;
    const dy = point.clientY - startY;
    const dx = point.clientX - startX;
    if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || scrollY() > 0) {
      if (active) reset();
      return;
    }
    dist = Math.min(110, dy * 0.55);
    active = true;
    bar.classList.add('is-on');
    bar.dataset.state = dist >= threshold ? 'ready' : 'pull';
    if (text) text.textContent = dist >= threshold ? 'سيب عشان يحدّث' : 'اسحب لتحت للتحديث';
    if (ico) ico.style.transform = `rotate(${Math.min(180, (dist / threshold) * 180)}deg)`;
    if (event.cancelable) event.preventDefault();
  };

  const onEnd = () => {
    if (busy) return;
    if (!active) { reset(); return; }
    if (dist < threshold) { reset(); return; }
    busy = true;
    bar.dataset.state = 'loading';
    if (text) text.textContent = 'بيحدّث…';
    if (ico) ico.style.transform = '';
    refreshNow(doc, { refresh: options.refresh, online: options.online, reload: options.reload, delay: options.delay });
    startY = null;
    startX = null;
    dist = 0;
    active = false;
    const free = setTimeout(() => { busy = false; }, 1200);
    if (free && typeof free.unref === 'function') free.unref();
  };

  // السحب للتحديث بيتسجل مرة واحدة بس لكل صفحة.
  if (doc.__pullWired) return true;
  doc.__pullWired = true;
  doc.addEventListener('touchstart', onStart, { passive: true });
  doc.addEventListener('touchmove', onMove, { passive: false });
  doc.addEventListener('touchend', onEnd);
  doc.addEventListener('touchcancel', onEnd);
  doc.addEventListener('pointerdown', onStart, { passive: true });
  doc.addEventListener('pointermove', onMove, { passive: false });
  doc.addEventListener('pointerup', onEnd);
  return true;
}
