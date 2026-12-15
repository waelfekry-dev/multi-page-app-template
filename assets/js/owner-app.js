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
export function ownerAppHref(config = ownerAppConfig()) {
  if (config.packageName) {
    const fallback = config.apkUrl ? `S.browser_fallback_url=${encodeURIComponent(config.apkUrl)};` : '';
    return `intent://open#Intent;scheme=${config.scheme};package=${config.packageName};${fallback}end`;
  }
  return config.deepLink;
}

// بيحاول يفتح التطبيق؛ لو مافتحش (الصفحة لسه ظاهرة) بينزل الـAPK أو بيقول للمالك إنه مش متثبت.
export function openOwnerApp(env = {}) {
  const cfg = env.config || ownerAppConfig();
  const view = env.window || globalThis;
  const href = ownerAppHref(cfg);
  if (env.open) env.open(href);
  else if (view.location) view.location.href = href;
  // لو التطبيق مش متثبت، المتصفح مش بيعمل أي حاجة. بنستنى لحظة: لو الصفحة لسه ظاهرة
  // يبقى التطبيق مافتحش، فبننزل الـAPK لو عندنا رابطه، أو بنقول له إنه مش متثبت.
  const timer = setTimeout(() => {
    if (env.document && env.document.hidden) return;
    if (cfg.apkUrl) {
      if (env.open) env.open(cfg.apkUrl);
      else if (view.location) view.location.href = cfg.apkUrl;
      return;
    }
    if (typeof env.notify === 'function') env.notify('تطبيق المالك مش متثبت على الجهاز. نزّله الأول.');
  }, 1500);
  return { ok: true, href, timer, hasApk: Boolean(cfg.apkUrl) };
}
