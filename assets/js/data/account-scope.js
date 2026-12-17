// صاحب البيانات المحلية: كل حاجة بتتخزن على الجهاز (السلة، العنوان، منطقة التوصيل)
// مربوطة بالحساب اللي كتبها. لو الجهاز اتفتح بحساب تاني، بيانات الحساب القديم
// ما تظهرش خالص — مش بس بتتشال من الشاشة.
export const SESSION_KEY = 'demo-app:session';
export const GUEST = 'guest';

export function currentAccount(storage) {
  try {
    const raw = storage && typeof storage.getItem === 'function' ? storage.getItem(SESSION_KEY) : '';
    if (!raw) return GUEST;
    const session = JSON.parse(raw);
    const phone = session && typeof session.phone === 'string' ? session.phone.trim() : '';
    return phone || GUEST;
  } catch (error) {
    return GUEST;
  }
}

// بيانات الحساب ده تنفع تتعرض؟ الضيف بيورّث لحساب أول ما يسجل،
// لكن حساب حقيقي ما بيورّثش لحساب تاني أبدًا.
export function ownsData(owner, account) {
  const who = String(owner || '').trim();
  const now = String(account || GUEST).trim() || GUEST;
  if (!who) return now === GUEST;
  if (who === now) return true;
  return who === GUEST;
}
