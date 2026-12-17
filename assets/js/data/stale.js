// كاش قصير الأجل لبيانات الحساب (الإشعارات والطلبات).
// الهدف: الصفحة ترسم آخر نسخة معروفة فورًا من غير ما تستنى الخدمة (اللي بتاخد ٢–٤ ثواني)،
// وبعدها التحديث الحقيقي بييجي في الخلفية ويستبدلها. المفتاح مربوط بالحساب،
// فما ينفعش عميل يشوف بيانات عميل تاني على نفس الجهاز.
const VERSION = 1;
const PREFIX = `demo-app:stale:v${VERSION}`;

const storeOf = (storage) => {
  try {
    return storage || globalThis.localStorage || null;
  } catch (error) {
    return null;
  }
};

export function staleKey(name, account) {
  return `${PREFIX}:${name}:${account || 'guest'}`;
}

// بيرجّع مصفوفة آخر نسخة محفوظة، أو null لو مفيش/الكاش تالف.
export function readStale(name, account, storage) {
  const store = storeOf(storage);
  if (!store || typeof store.getItem !== 'function') return null;
  try {
    const parsed = JSON.parse(store.getItem(staleKey(name, account)) || 'null');
    if (!parsed || parsed.v !== VERSION || !Array.isArray(parsed.list)) return null;
    return parsed.list;
  } catch (error) {
    return null;
  }
}

export function writeStale(name, account, storage, list) {
  const store = storeOf(storage);
  if (!store || typeof store.setItem !== 'function' || !Array.isArray(list)) return false;
  try {
    store.setItem(staleKey(name, account), JSON.stringify({ v: VERSION, at: Date.now(), list }));
    return true;
  } catch (error) {
    return false;
  }
}

export function clearStale(name, account, storage) {
  const store = storeOf(storage);
  if (!store || typeof store.removeItem !== 'function') return;
  try {
    store.removeItem(staleKey(name, account));
  } catch (error) {
    /* تجاهل */
  }
}
