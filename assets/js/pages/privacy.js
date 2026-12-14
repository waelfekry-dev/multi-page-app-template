import { boot } from '../ui.js';
import { prepareData } from '../data/live.js';

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  await prepareData(env);
  boot(doc, storage, 'privacy');
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
