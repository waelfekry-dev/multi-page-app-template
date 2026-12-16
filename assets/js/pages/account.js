import { addUser, changePasswordOnline, readSession, readSettings, setUserName, signIn, signOut, writeSettings } from '../store.js';
import { APP } from '../config.js';
import { ROLE_LABEL } from '../data/users.js';
import { registerPushDevice, unregisterPushDevice } from '../data/push.js';
import { boot, escapeHtml, icon, loadDelay, renderBadges, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';
import { isNewer } from './release.js';

// رقم البناء اللي الصفحة اتبنت بيه (بيتكتب وقت البناء في ميتا الصفحة).
function buildLabel(doc) {
  const meta = doc.querySelector('meta[name="app-build"]');
  return meta ? String(meta.getAttribute('content') || '').trim() : '';
}

function field(doc, id) {
  const input = doc.querySelector(id);
  return input ? input.value.trim() : '';
}

function panelHtml(doc, session) {
  const panel = doc.querySelector('#profile').dataset.panel || '';
  if (panel === 'password') {
    return [
      '<div class="summary" style="margin-top:16px">',
      '<div class="strong">تغيير كلمة السر</div>',
      '<div class="field"><label for="acct-current">كلمة السر الحالية</label><input id="acct-current" class="input" type="password" autocomplete="current-password"></div>',
      '<div class="field"><label for="acct-new">كلمة السر الجديدة</label><input id="acct-new" class="input" type="password" autocomplete="new-password"></div>',
      '<div class="field"><label for="acct-confirm">تأكيد كلمة السر الجديدة</label><input id="acct-confirm" class="input" type="password" autocomplete="new-password"></div>',
      '<span class="error-text" id="acct-err"></span>',
      '<div class="row"><button class="btn btn-primary" type="button" data-action="savePassword">حفظ</button>',
      '<button class="btn btn-ghost" type="button" data-action="closePanel">إلغاء</button></div>',
      '</div>',
    ].join('');
  }
  if (panel === 'profile') {
    return [
      '<div class="summary" style="margin-top:16px">',
      '<div class="strong">تعديل بياناتي</div>',
      '<div class="field"><label for="acct-name-input">الاسم</label><input id="acct-name-input" class="input" type="text" value="' + escapeHtml(session.name) + '"></div>',
      '<div class="field"><label>رقم الهاتف</label><input class="input" type="tel" value="' + escapeHtml(session.phone) + '" disabled></div>',
      '<span class="error-text" id="acct-err"></span>',
      '<div class="row"><button class="btn btn-primary" type="button" data-action="saveProfile">حفظ</button>',
      '<button class="btn btn-ghost" type="button" data-action="closePanel">إلغاء</button></div>',
      '</div>',
    ].join('');
  }
  if (panel === 'create') {
    return [
      '<div class="summary" style="margin-top:16px">',
      '<div class="strong">إنشاء حساب جديد</div>',
      '<div class="field"><label for="acct-new-phone">رقم الهاتف</label><input id="acct-new-phone" class="input" type="tel" inputmode="tel" placeholder="01xxxxxxxxx"></div>',
      '<div class="field"><label for="acct-new-name">الاسم</label><input id="acct-new-name" class="input" type="text"></div>',
      '<div class="field"><label for="acct-new-role">الدور</label><select id="acct-new-role" class="select">',
      '<option value="customer">عميل</option>',
      '</select></div>',
      '<div class="field"><label for="acct-new-pass">كلمة السر</label><input id="acct-new-pass" class="input" type="password" autocomplete="new-password"></div>',
      '<span class="error-text" id="acct-err"></span>',
      '<div class="row"><button class="btn btn-primary" type="button" data-action="saveCreate">إنشاء</button>',
      '<button class="btn btn-ghost" type="button" data-action="closePanel">إلغاء</button></div>',
      '</div>',
    ].join('');
  }
  if (panel === 'signout') {
    return [
      '<div class="summary" style="margin-top:16px">',
      '<div class="strong">تسجيل الخروج؟</div>',
      '<p class="muted small">هتخرج من حسابك على هذا الجهاز، وتقدر تدخل تاني بالرقم وكلمة السر.</p>',
      '<div class="row"><button class="btn btn-primary" type="button" data-action="signOut">تأكيد الخروج</button>',
      '<button class="btn btn-ghost" type="button" data-action="closePanel">إلغاء</button></div>',
      '</div>',
    ].join('');
  }
  return '';
}

export function renderAccount(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const profile = doc.querySelector('#profile');
  const guest = doc.querySelector('#guest');
  const session = readSession(storage);
  profile.innerHTML = '';

  if (!session) {
    profile.hidden = true;
    guest.hidden = false;
    return { session: null };
  }
  guest.hidden = true;
  profile.hidden = false;
  const theme = readSettings(storage).theme === 'dark' ? 'dark' : 'light';
  profile.innerHTML = [
    '<div class="acct-head">',
    `<span class="acct-avatar">${icon('user')}</span>`,
    '<div class="grow">',
    `<div class="strong" id="acct-name">${escapeHtml(session.name)}</div>`,
    `<div class="muted small" id="acct-phone" dir="ltr">${escapeHtml(session.phone)}</div>`,
    '<div class="acct-pass" id="acct-pass" aria-label="كلمة السر مخفية">••••••••</div>',
    '</div>',
    '</div>',
    '<div class="acct-top"><button class="btn btn-danger btn-block" type="button" data-action="askSignOut">تسجيل الخروج</button></div>',
    '<div id="acct-panel"></div>',
    '<div class="section-head" style="margin-top:18px"><h2>الإعدادات</h2></div>',
    '<div class="list">',
    `<a class="list-row" href="edit-profile.html" data-nav data-page="edit-profile"><span class="cat-ico">${icon('user')}</span><span class="grow"><span class="title">تعديل البيانات الشخصية</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="change-password.html" data-nav data-page="change-password"><span class="cat-ico">${icon('lock')}</span><span class="grow"><span class="title">تغيير كلمة السر</span></span><span class="chev">‹</span></a>`,
    `<div class="list-row"><span class="cat-ico">${icon('moon')}</span><span class="grow"><span class="title">المظهر</span><span class="acct-theme"><label class="radio-card"><input type="radio" name="acct-theme" value="light"${theme === 'light' ? ' checked' : ''}><span>فاتح</span></label><label class="radio-card"><input type="radio" name="acct-theme" value="dark"${theme === 'dark' ? ' checked' : ''}><span>غامق</span></label></span></span></div>`,
    `<a class="list-row" href="delete-data.html" data-nav data-page="delete-data"><span class="cat-ico">${icon('trash')}</span><span class="grow"><span class="title">حذف البيانات أو مسح التخزين المؤقت</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="release.html" data-nav data-page="release" id="acct-version-row"><span class="cat-ico">${icon('info')}</span><span class="grow"><span class="title">الإصدار</span><span class="pill upd" id="acct-upd" hidden>فيه تحديث جديد</span></span><span class="pill" id="acct-version">${escapeHtml(APP.version)}${buildLabel(doc) ? ` (بناء ${escapeHtml(buildLabel(doc))})` : ''}</span><span class="chev">‹</span></a>`,
    '</div>',
    '<div class="list" style="margin-top:12px">',
    `<a class="list-row" href="orders.html" data-nav data-page="orders"><span class="cat-ico">${icon('box')}</span><span class="grow"><span class="title">طلباتي</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="favorites.html" data-nav data-page="favorites"><span class="cat-ico">${icon('heart')}</span><span class="grow"><span class="title">المفضلة</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="notifications.html" data-nav data-page="notifications"><span class="cat-ico">${icon('bell')}</span><span class="grow"><span class="title">الإشعارات</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="feedback.html" data-nav data-page="feedback"><span class="cat-ico">${icon('alert')}</span><span class="grow"><span class="title">الشكاوى والاقتراحات</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="settings.html" data-nav data-page="settings"><span class="cat-ico">${icon('grid')}</span><span class="grow"><span class="title">إعدادات المتجر</span></span><span class="chev">‹</span></a>`,
    // شاشة المالك: تعديل هيدر المتجر (نص/خط/ألوان/حركة). بتظهر للمالك بس.
    session.role === 'owner'
      ? `<a class="list-row" href="header-editor.html" data-nav data-page="header-editor" id="acct-header-editor"><span class="cat-ico">${icon('shirt')}</span><span class="grow"><span class="title">محرر هيدر المتجر</span></span><span class="chev">‹</span></a>`
      : '',
    '</div>',
    '<button class="btn btn-ghost btn-block" style="margin-top:16px" type="button" data-action="askSignOut">تسجيل الخروج</button>',
    '<div class="acct-foot"><a class="acct-privacy" href="privacy.html" data-nav data-page="privacy">سياسة الخصوصية</a></div>',
  ].join('');
  doc.querySelector('#acct-panel').innerHTML = panelHtml(doc, session);
  return { session: session.phone };
}

// سطر «الإصدار» بيفتح صفحة الإصدار، وبيظهر عليه شارة «فيه تحديث جديد» لو المنشور أحدث.
export function renderUpdateBadge(doc, latest) {
  const badge = doc.querySelector('#acct-upd');
  if (!badge) return { update: false };
  const update = isNewer(latest || {});
  badge.hidden = !update;
  badge.textContent = update ? 'فيه تحديث جديد' : '';
  if (doc.documentElement) doc.documentElement.dataset.update = update ? '1' : '0';
  return { update, version: (latest && latest.versionName) || APP.version };
}

// بيقرا ملف الإصدار المنشور للواجهة مرة واحدة عند فتح الصفحة.
export async function checkForUpdate(doc, options = {}) {
  const fetchImpl = options.fetchImpl === null
    ? null
    : (options.fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch : null));
  if (!fetchImpl) return { update: false, skipped: true };
  try {
    const url = `${APP.webVersionUrl}${APP.webVersionUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    const response = await fetchImpl(url, { cache: 'no-store' });
    if (!response || !response.ok) return { update: false, error: 'unreachable' };
    const latest = await response.json();
    return renderUpdateBadge(doc, latest);
  } catch (error) {
    return { update: false, error: 'failed' };
  }
}

export function updateApp(doc) {
  const link = doc.querySelector('#acct-update');
  if (!link) return { ok: false };
  const href = link.getAttribute('href');
  if (href && globalThis.location) globalThis.location.assign(href);
  return { ok: true, url: href };
}

export function openPanel(doc, storage, name) {
  doc.querySelector('#profile').dataset.panel = name;
  return renderAccount({ document: doc, storage });
}

export async function savePassword(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const session = readSession(storage);
  const err = doc.querySelector('#acct-err');
  const next = field(doc, '#acct-new');
  const confirm = field(doc, '#acct-confirm');
  const fail = (message) => { if (err) err.textContent = message; toast(doc, 'راجع البيانات'); return { ok: false, error: message }; };
  if (next.length < 8) return fail('كلمة السر قصيرة (8 أحرف على الأقل).');
  if (next !== confirm) return fail('التأكيد لا يطابق كلمة السر.');
  const result = await changePasswordOnline(storage, session.phone, field(doc, '#acct-current'), next, { fetchImpl: env.fetchImpl });
  if (!result.ok) return fail(result.error);
  if (err) err.textContent = '';
  toast(doc, 'تم تغيير كلمة السر');
  doc.querySelector('#profile').dataset.panel = '';
  return { ok: true, ...renderAccount({ document: doc, storage }) };
}

export function saveProfile(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const session = readSession(storage);
  const err = doc.querySelector('#acct-err');
  const result = setUserName(storage, session.phone, field(doc, '#acct-name-input'));
  if (!result.ok) { if (err) err.textContent = result.error; return { ok: false, error: result.error }; }
  signIn(storage, { phone: result.user.phone, role: result.user.role, name: result.user.name });
  toast(doc, 'تم تحديث بياناتي');
  doc.querySelector('#profile').dataset.panel = '';
  return { ok: true, ...renderAccount({ document: doc, storage }) };
}

export function saveCreate(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const err = doc.querySelector('#acct-err');
  const roleSelect = doc.querySelector('#acct-new-role');
  const result = addUser(storage, {
    phone: field(doc, '#acct-new-phone'),
    name: field(doc, '#acct-new-name'),
    role: roleSelect ? roleSelect.value : 'customer',
    password: field(doc, '#acct-new-pass'),
  });
  if (!result.ok) { if (err) err.textContent = result.error; return { ok: false, error: result.error }; }
  toast(doc, 'تم إنشاء الحساب');
  doc.querySelector('#profile').dataset.panel = '';
  return { ok: true, ...renderAccount({ document: doc, storage }) };
}

export function signOutFromAccount(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  unregisterPushDevice({ storage }).catch(() => {});
  signOut(storage);
  toast(doc, 'تم تسجيل الخروج');
  renderBadges(doc, storage);
  doc.querySelector('#profile').dataset.panel = '';
  return renderAccount({ document: doc, storage });
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'account');
  const skeleton = doc.querySelector('#account-skeleton');
  showSkeleton(doc, skeleton, { cards: 1, lines: 1 });
  await load();
  hideSkeleton(skeleton);
  doc.addEventListener('change', (event) => {
    const input = event.target;
    if (!input || input.name !== 'acct-theme') return;
    const theme = input.value === 'dark' ? 'dark' : 'light';
    writeSettings(storage, { ...readSettings(storage), theme });
    doc.documentElement.dataset.theme = theme;
  });
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'askPassword') openPanel(doc, storage, 'password');
    else if (action === 'askProfile') openPanel(doc, storage, 'profile');
    else if (action === 'askCreate') openPanel(doc, storage, 'create');
    else if (action === 'askSignOut') openPanel(doc, storage, 'signout');
    else if (action === 'closePanel') openPanel(doc, storage, '');
    else if (action === 'savePassword') savePassword({ document: doc, storage, fetchImpl: env.fetchImpl });
    else if (action === 'saveProfile') saveProfile({ document: doc, storage });
    else if (action === 'saveCreate') saveCreate({ document: doc, storage });
    else if (action === 'signOut') signOutFromAccount({ document: doc, storage });
    else if (action === 'updateApp') updateApp(doc);
  });
  const result = renderAccount({ document: doc, storage });
  // تسجيل توكن الجهاز على الحساب (لو التطبيق شغال جوه غلاف أندرويد فيه إشعارات).
  registerPushDevice({ storage }).catch(() => {});
  await checkForUpdate(doc, { fetchImpl: env.fetchImpl });
  return result;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
