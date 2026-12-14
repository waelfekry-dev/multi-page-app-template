import { ROLE_LABEL } from '../data/users.js';
import { listServerUsers, readUsers, setUserPassword } from '../store.js';
import { boot, escapeHtml, guardRole, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';

// الصفحة تعرض كل مستخدم، وكل صف فيه زر «تغيير كلمة السر» بيفتح نموذج صغير جوه الصف نفسه.
export function renderUsers(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const list = doc.querySelector('#users-list');
  const editing = env.editing || '';
  const users = readUsers(storage);
  list.innerHTML = '';
  users.forEach((user) => {
    const row = doc.createElement('div');
    row.className = 'list-row user-row';
    row.dataset.phone = user.phone;
    const isEditing = editing === user.phone;
    row.innerHTML = [
      '<span class="cat-ico">', '</span>',
      `<span class="grow"><span class="title">${escapeHtml(user.name)}</span>`,
      `<span class="muted small" style="display:block">${escapeHtml(user.phone)} · ${ROLE_LABEL[user.role] || user.role}</span></span>`,
      isEditing
        ? ''
        : `<button class="btn btn-sm" type="button" data-action="openPassword" data-phone="${escapeHtml(user.phone)}">تغيير كلمة السر</button>`,
    ].join('');
    if (isEditing) {
      const form = doc.createElement('div');
      form.className = 'stack-sm';
      form.style.width = '100%';
      form.innerHTML = [
        '<div class="field"><label for="pw-new">كلمة السر الجديدة</label>',
        '<input id="pw-new" class="input" type="password" autocomplete="new-password" data-field="new-password"></div>',
        '<div class="field"><label for="pw-confirm">تأكيد كلمة السر</label>',
        '<input id="pw-confirm" class="input" type="password" autocomplete="new-password" data-field="confirm-password"></div>',
        '<span class="error-text" data-field="password-error"></span>',
        '<div class="row" style="margin-top:8px">',
        `<button class="btn btn-primary btn-sm" type="button" data-action="savePassword" data-phone="${escapeHtml(user.phone)}">حفظ</button>`,
        `<button class="btn btn-ghost btn-sm" type="button" data-action="cancelPassword" data-phone="${escapeHtml(user.phone)}">إلغاء</button>`,
        '</div>',
      ].join('');
      row.appendChild(form);
    }
    list.appendChild(row);
  });
  return users.length;
}

export function renderServerUsers(env, result) {
  const doc = env.document ?? globalThis.document;
  const section = doc.querySelector('#server-users-section');
  const box = doc.querySelector('#server-users');
  if (!box || !section) return 0;
  section.hidden = false;
  if (!result.ok) {
    box.innerHTML = `<p class="hint">${escapeHtml(result.error || 'تعذر تحميل القائمة.')}</p>`;
    return 0;
  }
  if (!result.users.length) {
    box.innerHTML = '<p class="hint">لا يوجد مسجلون بعد.</p>';
    return 0;
  }
  box.innerHTML = result.users.map((user) => [
    '<div class="list-row">',
    `<span class="grow"><span class="title">${escapeHtml(user.name || '')}</span>`,
    `<span class="muted small" style="display:block">${escapeHtml(user.phone || '')} · ${escapeHtml(ROLE_LABEL[user.role] || user.role || '')}`,
    `${user.created_at ? ' · ' + escapeHtml(String(user.created_at).slice(0, 10)) : ''}</span></span>`,
    '</div>',
  ].join('')).join('');
  return result.users.length;
}

export async function loadServerUsers(env = {}) {
  const storage = env.storage ?? globalThis.localStorage;
  const result = await listServerUsers(storage, { fetchImpl: env.fetchImpl });
  renderServerUsers(env, result);
  return result;
}

export function openPassword(env, phone) {
  return renderUsers({ ...env, editing: phone });
}

export function cancelPassword(env) {
  return renderUsers({ ...env, editing: '' });
}

export function savePassword(env, phone) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const next = doc.querySelector('[data-field="new-password"]');
  const confirm = doc.querySelector('[data-field="confirm-password"]');
  const error = doc.querySelector('[data-field="password-error"]');
  const value = next ? next.value : '';
  if (value.length < 4) {
    if (error) error.textContent = 'كلمة السر قصيرة (4 أحرف على الأقل).';
    return { ok: false, error: 'قصيرة' };
  }
  if (confirm && confirm.value !== value) {
    if (error) error.textContent = 'التأكيد لا يطابق كلمة السر.';
    return { ok: false, error: 'غير مطابق' };
  }
  const result = setUserPassword(storage, phone, value);
  if (!result.ok) {
    if (error) error.textContent = result.error;
    return result;
  }
  renderUsers({ document: doc, storage, editing: '' });
  toast(doc, 'تم تغيير كلمة السر');
  return result;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'owner-users');
  const gate = guardRole(doc, storage, 'owner', 'صاحب المحل');
  if (!gate.allowed) return { allowed: false };
  const skeleton = doc.querySelector('#users-skeleton');
  showSkeleton(doc, skeleton, { cards: 2, lines: 1 });
  await load();
  hideSkeleton(skeleton);
  const state = { document: doc, storage, editing: '' };
  doc.addEventListener('click', (event) => {
    const open = event.target.closest('[data-action="openPassword"]');
    if (open) { state.editing = open.dataset.phone; renderUsers(state); return; }
    const cancel = event.target.closest('[data-action="cancelPassword"]');
    if (cancel) { state.editing = ''; renderUsers(state); return; }
    const save = event.target.closest('[data-action="savePassword"]');
    if (save) savePassword(state, save.dataset.phone);
  });
  const localUsers = renderUsers(state);
  // قايمة المسجلين الحقيقيين من خدمة المستخدمين (بتفتح بهاش رمز المالك).
  await loadServerUsers({ document: doc, storage, fetchImpl: env.fetchImpl });
  return { allowed: true, users: localUsers };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
