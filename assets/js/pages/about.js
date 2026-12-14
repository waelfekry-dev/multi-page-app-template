import { APP } from '../config.js';
import { boot, loadDelay } from '../ui.js';
import { prepareData } from '../data/live.js';

export function renderInfo(doc) {
  const version = doc.querySelector('#app-version');
  if (version) version.textContent = APP.version;
  const description = doc.querySelector('#app-description');
  if (description) description.textContent = APP.description;
  return { version: APP.version };
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'about');
  await load();
  return renderInfo(doc);
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
