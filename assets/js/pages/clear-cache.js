// صفحة «مسح ذاكرة التخزين المؤقت»: بتشرح اللي هيحصل وبتودّي على صفحة التأكيد.
import { boot } from '../ui.js';

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  boot(doc, storage, 'clear-cache');
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'clear-cache') init();
