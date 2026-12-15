import { boot, loadDelay, showSkeleton, hideSkeleton } from '../ui.js';
import { prepareData } from '../data/live.js';
import { PAY_METHODS } from './pay-shared.js';

export function renderMethods(doc) {
  const list = doc.querySelector('main .list');
  if (!list) return 0;
  const rows = [...list.querySelectorAll('a[data-page]')];
  return rows.length;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'payment-method');
  const skeleton = doc.querySelector('#page-skeleton');
  if (skeleton) showSkeleton(doc, skeleton, { cards: 1, lines: 1 });
  await load();
  if (skeleton) hideSkeleton(skeleton);
  return { methods: Object.keys(PAY_METHODS), count: renderMethods(doc) };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'payment-method') init();
