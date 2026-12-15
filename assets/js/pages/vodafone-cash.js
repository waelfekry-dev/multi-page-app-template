import { boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';
import { PAY_METHODS, renderPayPage, submitOrder } from './pay-shared.js';

const METHOD = 'vodafone';

// قراءة صورة الإيصال كـdata URL عشان تتحفظ مع الطلب.
export function readReceipt(input) {
  return new Promise((resolve) => {
    const file = input && input.files && input.files[0];
    if (!file) return resolve(null);
    const reader = new FileReader();
    reader.onload = () => resolve({ photo: String(reader.result || ''), name: file.name || '' });
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  const navigate = env.navigate ?? ((url) => { globalThis.location.assign(url); });
  await prepareData(env);
  boot(doc, storage, 'vodafone-cash');
  const skeleton = doc.querySelector('#page-skeleton');
  if (skeleton) showSkeleton(doc, skeleton, { cards: 1, lines: 2 });
  await load();
  if (skeleton) hideSkeleton(skeleton);
  const state = renderPayPage({ document: doc, storage, method: METHOD });
  if (!state) return null;
  // اسم الصورة المختارة يظهر جنب الزرار بدل ما الحقل الإنجليزي يبان.
  const receiptInput = doc.querySelector('#pay-receipt');
  if (receiptInput) {
    receiptInput.addEventListener('change', () => {
      const label = doc.querySelector('#pay-receipt-name');
      const file = receiptInput.files && receiptInput.files[0];
      if (label) label.textContent = file ? `الصورة المختارة: ${file.name}` : 'مفيش صورة مختارة';
    });
  }
  doc.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action="confirmPay"]');
    if (!button) return;
    const info = PAY_METHODS[METHOD];
    const numberInput = doc.querySelector('#pay-number');
    const err = doc.querySelector('#pay-err');
    const number = numberInput ? numberInput.value.trim() : '';
    if (info.needsNumber && !/^01[0-9]{9}$/.test(number)) {
      if (err) err.textContent = 'اكتب رقم المحفظة اللي حوّلت منه (11 رقم).';
      return;
    }
    let receipt = {};
    if (info.needsReceipt) {
      const input = doc.querySelector('#pay-receipt');
      receipt = (await readReceipt(input)) || {};
      if (!receipt.photo) {
        if (err) err.textContent = 'ارفع صورة فاتورة التحويل.';
        return;
      }
    }
    if (err) err.textContent = '';
    submitOrder({ document: doc, storage, navigate, receipt: { number, photo: receipt.photo, name: receipt.name } }, METHOD);
  });
  return state;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'vodafone-cash') init();
