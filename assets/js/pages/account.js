import { addUser, changePasswordOnline, readSession, setUserName, signIn, signOut } from '../store.js';
import { ROLE_LABEL } from '../data/users.js';
import { boot, escapeHtml, icon, loadDelay, renderBadges, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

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
      '<option value="customer">عميل</option><option value="owner">صاحب المحل</option><option value="driver">مندوب</option>',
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
  const role = ROLE_LABEL[session.role] || ROLE_LABEL.customer;
  profile.innerHTML = [
    '<div class="row">',
    `<span class="cat-ico" style="width:56px;height:56px">${icon('user')}</span>`,
    '<div><div class="strong" id="acct-name">' + escapeHtml(session.name) + '</div>',
    `<div class="muted small">${escapeHtml(role)} · ${escapeHtml(session.phone)}</div></div>`,
    '</div>',
    '<div class="list" style="margin-top:16px">',
    `<a class="list-row" href="orders.html" data-nav data-page="orders"><span class="cat-ico">${icon('box')}</span><span class="grow"><span class="title">طلباتي</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="favorites.html" data-nav data-page="favorites"><span class="cat-ico">${icon('heart')}</span><span class="grow"><span class="title">المفضلة</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="notifications.html" data-nav data-page="notifications"><span class="cat-ico">${icon('bell')}</span><span class="grow"><span class="title">الإشعارات</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="settings.html" data-nav data-page="settings"><span class="cat-ico">${icon('grid')}</span><span class="grow"><span class="title">الإعدادات</span></span><span class="chev">‹</span></a>`,
    '</div>',
    '<div class="list" style="margin-top:12px">',
    '<button class="list-row" type="button" data-action="askPassword"><span class="grow"><span class="title">تغيير كلمة السر</span></span><span class="chev">‹</span></button>',
    '<button class="list-row" type="button" data-action="askProfile"><span class="grow"><span class="title">تعديل بياناتي</span></span><span class="chev">‹</span></button>',
    session.role === 'owner'
      ? '<button class="list-row" type="button" data-action="askCreate"><span class="grow"><span class="title">إنشاء حساب جديد</span></span><span class="chev">‹</span></button>'
      : '',
    '</div>',
    '<div id="acct-panel"></div>',
    '<button class="btn btn-ghost btn-block" style="margin-top:16px" type="button" data-action="askSignOut">تسجيل الخروج</button>',
  ].join('');
  doc.querySelector('#acct-panel').innerHTML = panelHtml(doc, session);
  return { session: session.phone };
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
  if (next.length < 4) return fail('كلمة السر قصيرة (4 أحرف على الأقل).');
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
  });
  return renderAccount({ document: doc, storage });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
