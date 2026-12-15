import { boot, loadDelay, showSkeleton, hideSkeleton } from '../ui.js';
import { prepareData } from '../data/live.js';
import { renderPayPage, wireConfirmPay, wireCopyNumber, wireReceipt } from './pay-shared.js';

const METHOD = 'vodafone';

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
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
  wireConfirmPay({ document: doc, storage, env, method: METHOD, navigate: env.navigate ?? ((url) => { globalThis.location.assign(url); }) });
  return state;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'vodafone-cash') init();
