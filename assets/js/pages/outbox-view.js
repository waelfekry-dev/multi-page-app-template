// عرض الطلبات المتخزنة على الجهاز (اتعملت والنت فاصل) وإرسالها بدوسة العميل.
// مفيش إرسال تلقائي: كل طلب بيتحول من «مش متبعت» لـ«اتبعت» لما العميل يدوس بنفسه.
import { OUTBOX_STATUS, changeSummary, checkOutbox, readOutbox, removeEntry, sendEntry } from '../data/outbox.js';

function esc(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// نفس صيغة السعر في باقي التطبيق: أرقام عربية و«ج.م».
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

function money(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  const text = Number.isInteger(number) ? String(number) : number.toFixed(2);
  return `${text.replace(/[0-9]/g, (digit) => ARABIC_DIGITS[Number(digit)])} ج.م`;
}

// الإجمالي اللي العميل شافه في السلة (مع التوصيل)، مش مجموع الأصناف بس.
function totalOf(order) {
  const total = Number(order && order.total);
  if (Number.isFinite(total) && total > 0) return total;
  const items = ((order && order.items) || []).reduce((sum, line) => sum + (Number(line.price) || 0) * (Number(line.qty) || 0), 0);
  return items + (Number(order && order.delivery) || 0);
}

function readyEntries(storage) {
  return readOutbox(storage).filter((entry) => entry.status === 'pending' || entry.status === 'price');
}

// شريط ثابت فوق الصفحة: «طلبك جاهز للإرسال» + زرار إرسال.
export function renderOutboxBanner(doc, storage, env = {}) {
  if (!doc || typeof doc.createElement !== 'function') return null;
  const entries = readyEntries(storage);
  let box = doc.querySelector('#outbox-banner');
  if (!entries.length) {
    if (box) box.remove();
    return null;
  }
  if (!box) {
    box = doc.createElement('div');
    box.id = 'outbox-banner';
    box.className = 'banner warn outbox-banner';
    // الشريط جوه التدفق فوق المحتوى: مش ثابت فوق الهيدر عشان ما يغطيهوش على الموبايل.
    const main = doc.querySelector('main');
    if (main) main.insertBefore(box, main.firstChild);
    else {
      const host = doc.body || doc.documentElement;
      if (!host) return null;
      host.insertBefore(box, host.firstChild);
    }
  }
  const first = entries[0];
  const extra = entries.length > 1 ? ` (وعندك ${entries.length} طلبات متخزنة)` : '';
  const changed = first.status === 'price';
  const summary = changed
    ? esc(first.error || changeSummary(first.changes || []))
    : `<bdi>${esc(first.orderId || '')}</bdi> · ${money(totalOf(first.order))}${extra}`;
  box.innerHTML = [
    '<div class="grow">',
    `<strong>${changed ? 'السعر اتغير قبل الإرسال' : 'طلبك اتسجل وهيتنفذ أول ما النت يرجع'}</strong>`,
    `<span class="muted small" style="display:block">${summary}</span>`,
    '</div>',
    '<div class="outbox-actions">',
    `<button class="btn btn-primary btn-sm" type="button" id="outbox-send" data-outbox-key="${esc(first.key)}" data-confirm="${changed ? '1' : '0'}">${changed ? 'موافق، ابعت' : 'إرسال دلوقتي'}</button>`,
    `<button class="btn btn-ghost btn-sm" type="button" id="outbox-delete" data-outbox-delete="${esc(first.key)}">حذف</button>`,
    '</div>',
    '<span id="outbox-banner-note" class="small warn-text" style="flex-basis:100%"></span>',
  ].join('');
  if (!box.__wired) {
    box.__wired = true;
    box.addEventListener('click', (event) => {
      if (!event.target || !event.target.closest) return;
      const del = event.target.closest('#outbox-delete');
      if (del) {
        event.preventDefault();
        runDelete(doc, storage, del.dataset.outboxDelete, env, () => {
          renderOutboxBanner(doc, storage, env);
          renderOutboxList(doc, storage, doc.querySelector('#outbox-list'), env);
        });
        return;
      }
      const button = event.target.closest('#outbox-send');
      if (!button) return;
      event.preventDefault();
      runSend(doc, storage, button.dataset.outboxKey, button.dataset.confirm === '1', env, () => {
        renderOutboxBanner(doc, storage, env);
        renderOutboxList(doc, storage, doc.querySelector('#outbox-list'), env);
      });
    });
  }
  return box;
}

// حذف طلب متخزن: بدوسة العميل وبس، وبعد تأكيد صريح عشان ما يتمسحش بالغلط.
function runDelete(doc, storage, key, env, after) {
  const entry = readOutbox(storage).find((row) => row.key === key);
  if (!entry) return { ok: false };
  const confirmFn = env.confirm;
  const ask = typeof confirmFn === 'function'
    ? confirmFn(`تحذف الطلب ${entry.orderId || ''}؟ مش هيتبعت للمحل ومش هترجع ليه.`)
    : defaultConfirm();
  if (!ask) return { ok: false, canceled: true };
  const removed = removeEntry(storage, key);
  if (typeof after === 'function') after();
  ['#outbox-note', '#outbox-banner-note'].forEach((selector) => {
    const note = doc.querySelector(selector);
    if (!note) return;
    note.textContent = removed ? 'الطلب اتشال من «طلباتي».' : 'مش قادرين نشيل الطلب. جرّب تاني.';
    note.className = 'small warn-text';
  });
  return { ok: removed };
}

// تأكيد افتراضي: نافذة المتصفح. لو مش متاحة (متجر بيمنعها) مفيش حذف خالص —
// الأمان هنا إن الطلب ما يتمسحش بالغلط.
function defaultConfirm() {
  try {
    if (typeof globalThis.confirm === 'function') return globalThis.confirm('تحذف الطلب ده؟ مش هيتبعت للمحل.');
  } catch (error) { /* مش مدعوم */ }
  return false;
}

async function runSend(doc, storage, key, confirmed, env, after) {
  const button = doc.querySelector('#outbox-send');
  if (button) { button.disabled = true; button.textContent = 'بيتبعت…'; }
  const result = await sendEntry(storage, key, { ...env, confirmed });
  if (button) button.disabled = false;
  if (typeof after === 'function') after();
  // الرسالة بتتكتب بعد إعادة الرسم عشان تفضل ظاهرة (العنصر بيتبني من جديد).
  const text = result.ok ? 'طلبك اتبعت.' : (result.message || '');
  const cls = result.ok ? 'ok-text' : 'warn-text';
  ['#outbox-note', '#outbox-banner-note'].forEach((selector) => {
    const note = doc.querySelector(selector);
    if (!note) return;
    note.textContent = text;
    note.className = `small ${cls}`;
  });
  if (typeof env.toast === 'function' && text) env.toast(doc, text);
  return result;
}

// قائمة الطلبات المتخزنة داخل صفحة «طلباتي»، كل طلب بحالته وزرار إرسال.
export function renderOutboxList(doc, storage, container, env = {}) {
  if (!doc || !container) return 0;
  const entries = readOutbox(storage).filter((entry) => entry.status !== 'sent');
  container.innerHTML = '';
  if (!entries.length) { container.hidden = true; return 0; }
  container.hidden = false;
  entries.forEach((entry) => {
    const status = OUTBOX_STATUS[entry.status] || OUTBOX_STATUS.pending;
    const cls = entry.status === 'failed' ? 'bad' : entry.status === 'price' ? 'warn' : 'muted-pill';
    const card = doc.createElement('div');
    card.className = 'list-row outbox-row';
    card.dataset.outboxKey = entry.key;
    card.innerHTML = [
      '<div class="grow">',
      `<div class="outbox-head"><span class="title"><bdi>${esc(entry.orderId || 'طلب')}</bdi></span>`,
      `<span class="pill ${cls}">${esc(status)}</span></div>`,
      `<span class="muted small" style="display:block">${money(totalOf(entry.order))}${entry.error ? ` — ${esc(entry.error)}` : ''}</span>`,
      '</div>',
      '<div class="outbox-actions">',
      `<button class="btn btn-primary btn-sm" type="button" data-outbox-send="${esc(entry.key)}" data-confirm="${entry.status === 'price' ? '1' : '0'}">${entry.status === 'price' ? 'موافق، ابعت' : entry.status === 'failed' ? 'حاول تاني' : 'إرسال الطلب'}</button>`,
      `<button class="btn btn-ghost btn-sm" type="button" data-outbox-delete="${esc(entry.key)}" aria-label="حذف الطلب">حذف</button>`,
      '</div>',
    ].join('');
    container.appendChild(card);
  });
  const note = doc.createElement('p');
  note.id = 'outbox-note';
  note.className = 'small muted';
  container.appendChild(note);
  // الإعدادات بتتحدث مع كل رسم عشان اللي بيسمع يقرا آخر نسخة (تأكيد الحذف مثلاً).
  container.__outboxEnv = env;
  if (!container.__wired) {
    container.__wired = true;
    container.addEventListener('click', (event) => {
      const live = container.__outboxEnv || {};
      if (!event.target || !event.target.closest) return;
      const del = event.target.closest('[data-outbox-delete]');
      if (del) {
        event.preventDefault();
        runDelete(doc, storage, del.dataset.outboxDelete, live, () => {
          renderOutboxList(doc, storage, container, live);
          renderOutboxBanner(doc, storage, live);
        });
        return;
      }
      const button = event.target.closest('[data-outbox-send]');
      if (!button) return;
      event.preventDefault();
      button.disabled = true;
      runSend(doc, storage, button.dataset.outboxSend, button.dataset.confirm === '1', live, () => {
        renderOutboxList(doc, storage, container, live);
        renderOutboxBanner(doc, storage, live);
      });
    });
  }
  return entries.length;
}

// مراجعة الحالة (بدون إرسال) وتحديث الشريط/القائمة.
export async function refreshOutboxView(doc, storage, env = {}) {
  const paint = () => {
    renderOutboxBanner(doc, storage, env);
    const list = doc ? doc.querySelector('#outbox-list') : null;
    if (list) renderOutboxList(doc, storage, list, env);
  };
  // بنرسم فوراً من اللي متخزن على الجهاز، وبعدين نراجع الأسعار ونرسم تاني.
  paint();
  try { await checkOutbox({ ...env, storage }); } catch (error) { /* المراجعة اختيارية */ }
  paint();
  return true;
}
