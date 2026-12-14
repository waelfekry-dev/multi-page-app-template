import { boot, loadDelay } from '../ui.js';
import { prepareData } from '../data/live.js';

export function countFaq(doc) {
  return doc.querySelectorAll('#faq details').length;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'help');
  await load();
  const total = countFaq(doc);
  const counter = doc.querySelector('#faq-count');
  if (counter) counter.textContent = String(total);
  return total;
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
