import { APP } from './config.js';

// تطبيق المالك: بنفتحه بلينك عميق، ولو مش متثبت على أندرويد بننزل الـAPK.
// كل الأرقام في مكان واحد: APP.ownerApp في assets/js/config.js

export function ownerAppConfig() {
  const cfg = APP.ownerApp || {};
  return {
    scheme: cfg.scheme || 'roseowner',
    deepLink: cfg.deepLink || 'roseowner://open',
    packageName: String(cfg.packageName || '').trim(),
    apkUrl: String(cfg.apkUrl || '').trim(),
  };
}

// لينك الفتح: intent:// على أندرويد (بيقدر ينزل الـAPK لو التطبيق مش موجود)، وإلا اللينك العميق.
// لينك التحميل: لازم يبقى رابط https كامل. لينك intent:// بيفشل جوه WebView
// (net::ERR_UNKNOWN_URL_SCHEME) وبيتفتح كأنه صفحة غلط، فمابنستخدمهوش كلينك للزرار.
export function ownerAppHref(config = ownerAppConfig()) {
  if (config.apkUrl) return config.apkUrl;
  return config.deepLink;
}

// محاولة فتح التطبيق نفسه (لينك عميق) — بتتعمل بالجافاسكريبت بس، مش كلينك في الصفحة.
export function ownerDeepLink(config = ownerAppConfig()) {
  if (config.packageName) {
    const fallback = config.apkUrl ? `S.browser_fallback_url=${encodeURIComponent(config.apkUrl)};` : '';
    return `intent://open#Intent;scheme=${config.scheme};package=${config.packageName};${fallback}end`;
  }
  return config.deepLink;
}

// الزرار بينزّل الـAPK برابط كامل. لو مفيش APK، بنحاول نفتح التطبيق نفسه (لينك عميق)
// ولو مافتحش بنقول للمالك إنه مش متثبت.
export function openOwnerApp(env = {}) {
  const cfg = env.config || ownerAppConfig();
  const view = env.window || globalThis;
  const openWith = (href) => {
    if (env.open) env.open(href);
    else if (view.location) view.location.href = href;
  };
  if (cfg.apkUrl) {
    openWith(cfg.apkUrl);
    return { ok: true, href: cfg.apkUrl, timer: null, hasApk: true };
  }
  // مفيش رابط تحميل: مابنفتحش أي سكيم مخصص (intent:// أو roseowner://) عشان ما يطلعش
  // صفحة خطأ net::ERR_UNKNOWN_URL_SCHEME. بنقول للمالك يفتح التطبيق من أيقونته،
  // وتطبيق المالك بيتحدّث من جوه نفسه (OTA) فمش محتاج تحميل.
  if (typeof env.notify === 'function') {
    env.notify('افتح تطبيق المالك من أيقونته على الشاشة. التطبيق بيتحدّث لوحده.');
  }
  return { ok: true, href: '', timer: null, hasApk: false };
}
