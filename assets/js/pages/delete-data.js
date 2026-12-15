// صفحة «حذف البيانات»: بتعرض الوظيفتين كل واحدة في صفحتها. مفيش تأكيد مخفي هنا.
import { boot } from '../ui.js';

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  boot(doc, storage, 'delete-data');
  return { ok: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'delete-data') init();
