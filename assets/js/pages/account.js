import { readSession, signOut } from '../store.js';
import { boot, escapeHtml, icon, loadDelay, renderBadges, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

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
  profile.innerHTML = [
    '<div class="row">',
    `<span class="cat-ico" style="width:56px;height:56px">${icon('user')}</span>`,
    `<div><div class="strong">${escapeHtml(session.name)}</div><div class="muted small">${escapeHtml(session.phone)}</div></div>`,
    '</div>',
    '<div class="list" style="margin-top:16px">',
    `<a class="list-row" href="orders.html" data-nav data-page="orders"><span class="cat-ico">${icon('box')}</span><span class="grow"><span class="title">طلباتي</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="favorites.html" data-nav data-page="favorites"><span class="cat-ico">${icon('heart')}</span><span class="grow"><span class="title">المفضلة</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="notifications.html" data-nav data-page="notifications"><span class="cat-ico">${icon('bell')}</span><span class="grow"><span class="title">الإشعارات</span></span><span class="chev">‹</span></a>`,
    `<a class="list-row" href="settings.html" data-nav data-page="settings"><span class="cat-ico">${icon('grid')}</span><span class="grow"><span class="title">الإعدادات</span></span><span class="chev">‹</span></a>`,
    '</div>',
    '<button class="btn btn-ghost btn-block" style="margin-top:16px" type="button" data-action="signOut">تسجيل الخروج</button>',
  ].join('');
  return { session: session.phone };
}

export function signOutFromAccount(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  signOut(storage);
  toast(doc, 'تم تسجيل الخروج');
  renderBadges(doc, storage);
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
    if (event.target.closest('[data-action="signOut"]')) signOutFromAccount({ document: doc, storage });
  });
  return renderAccount({ document: doc, storage });
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
