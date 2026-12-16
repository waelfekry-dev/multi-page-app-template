// شبكة ضعيفة: كل طلب ليه سقف زمني، ومحاولات محدودة بفاصل قصير.
// من غير السقف ده، طلب واحد على نت ضعيف ممكن يعلّق الشاشة دقيقة كاملة.
export const NET_TIMEOUT_MS = 12000;
export const NET_ATTEMPTS = 2;

export function withTimeout(promise, ms = NET_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

// بينادي fetch بسقف زمني. لو المتصفح بيدعم AbortController بنلغي الطلب فعلاً.
export async function fetchWithTimeout(fetchImpl, url, options = {}, ms = NET_TIMEOUT_MS) {
  if (typeof fetchImpl !== 'function') throw new Error('no-fetch');
  const Controller = globalThis.AbortController;
  if (typeof Controller === 'function') {
    const controller = new Controller();
    const timer = setTimeout(() => { try { controller.abort(); } catch (error) { /* مش مدعوم */ } }, ms);
    try {
      return await fetchImpl(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }
  return withTimeout(fetchImpl(url, options), ms);
}

// إعادة المحاولة: مرتين بالكتير، بفاصل قصير. الفشل النهائي بيرجع آخر خطأ.
export async function withRetry(run, options = {}) {
  const attempts = Math.max(1, Number(options.attempts || NET_ATTEMPTS));
  const wait = options.wait || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const pause = Number(options.pause || 500);
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await run(attempt);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await wait(pause * attempt);
    }
  }
  throw lastError || new Error('failed');
}
