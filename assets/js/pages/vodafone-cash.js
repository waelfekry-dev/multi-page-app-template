import { boot, loadDelay, showSkeleton, hideSkeleton, toast } from '../ui.js';
import { prepareData } from '../data/live.js';
import { PAY_METHODS, readReceipt, receiptOf, renderPayPage, submitOrder, wireCopyNumber, wireReceipt } from './pay-shared.js';

const METHOD = 'vodafone';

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
  wireReceipt(doc);
  wireCopyNumber(doc);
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
      // صورة التحويل اختيارية: رفع الصور جوه تطبيق أندرويد مش مضمون، فالطلب بيكمّل برقم التحويل.
      const state = receiptOf(doc);
      if (state && state.status === 'preparing') {
        if (err) err.textContent = 'استنى لحظة، الصورة بتتجهز.';
        return;
      }
      if (state && state.status === 'ready' && state.photo) {
        receipt = { photo: state.photo, name: state.name };
      } else {
        receipt = (await readReceipt(doc.querySelector('#pay-receipt'))) || {};
      }
    }
    if (err) err.textContent = '';
    const result = await submitOrder({ document: doc, storage, navigate, fetchImpl: env.fetchImpl, timeoutMs: env.timeoutMs, skipRemote: env.skipRemote, receipt: { number, photo: receipt.photo, name: receipt.name } }, METHOD);
    if (result && result.ok === false && err) err.textContent = '';
  });
  return state;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'vodafone-cash') init();
