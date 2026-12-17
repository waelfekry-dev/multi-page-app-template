import { usersApiEnabled, loginRequest, signupRequest, setPasswordRequest, myOrdersRequest, myNotificationsRequest, orderGetRequest } from './data/users-api.js';
import { sheetOrders } from './data/live.js';
import { findItem } from './data/catalog.js';
import { currentAccount, ownsData, GUEST } from './data/account-scope.js';
// حالة التطبيق: السلة، المفضلة، الإعدادات، الجلسة، الطلبات، الإشعارات.
// كلها محفوظة في تخزين المتصفح المحلي، ولا تُرسل إلى أي مكان.
const KEYS = {
  users: 'demo-app:users',
  cart: 'demo-app:cart',
  cartOwner: 'demo-app:cart-owner',
  favorites: 'demo-app:favorites',
  settings: 'demo-app:settings',
  settingsDraft: 'demo-app:settings-draft',
  session: 'demo-app:session',
  orders: 'demo-app:orders',
  notifications: 'demo-app:notifications-read',
  delivery: 'demo-app:delivery',
  priceAck: 'demo-app:price-ack',
};

function readJson(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(storage, key, value) {
  storage.setItem(key, JSON.stringify(value));
}

/* ===== السلة ===== */
function readCartOwner(storage) {
  try { return String(storage.getItem(KEYS.cartOwner) || ''); } catch (error) { return ''; }
}

function stampCartOwner(storage, account) {
  try {
    if (!account || account === GUEST) storage.removeItem(KEYS.cartOwner);
    else storage.setItem(KEYS.cartOwner, account);
  } catch (error) { /* تجاهل */ }
}

export function readCart(storage) {
  const account = currentAccount(storage);
  const owner = readCartOwner(storage);
  // سلة حساب تاني على نفس الجهاز: ما بتتعرضش خالص.
  if (owner && !ownsData(owner, account) && owner !== GUEST) {
    // حساب حقيقي مكان حساب حقيقي: السلة القديمة بتتشال خلاص.
    if (account !== GUEST) {
      try { storage.removeItem(KEYS.cart); } catch (error) { /* تجاهل */ }
      stampCartOwner(storage, account);
    }
    return [];
  }
  const cart = readJson(storage, KEYS.cart, []);
  if (!Array.isArray(cart)) return [];
  // سلة الضيف بتتحوّل لحساب أول ما يسجل، عشان ما يخسرهاش.
  if (account !== GUEST && owner !== account && cart.length) stampCartOwner(storage, account);
  return cart.filter((line) => line && typeof line.id === 'string' && Number.isFinite(line.qty) && line.qty > 0);
}

export function writeCart(storage, lines) {
  writeJson(storage, KEYS.cart, lines);
  stampCartOwner(storage, currentAccount(storage));
  return lines;
}

// نفس حدود السيرفر: الكمية من 0.5 لـ20 وبخطوة نص، ومفيش سالب ولا NaN.
export const MAX_LINE_QTY = 20;

export function cleanQty(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return null;
  const steps = Math.round(number * 2);
  if (Math.abs(steps - number * 2) > 1e-9) return null;
  if (steps / 2 > MAX_LINE_QTY) return MAX_LINE_QTY;
  return steps / 2;
}

export function addToCart(storage, id, qty = 1) {
  // الصنف اللي «غير متوفر حاليًا» مش بيتضاف للسلة أصلًا.
  const item = findItem(id);
  if (item && item.unavailable) return { ok: false, error: 'الصنف ده غير متوفر حاليًا.' };
  const amount = cleanQty(qty);
  if (amount === null) return { ok: false, error: 'الكمية غير صحيحة.' };
  const lines = readCart(storage);
  const line = lines.find((entry) => entry.id === id);
  if (line) line.qty = Math.min(MAX_LINE_QTY, cleanQty(line.qty + amount) ?? amount);
  else lines.push({ id, qty: amount });
  writeCart(storage, lines);
  return { ok: true, lines };
}

export function setLineQty(storage, id, qty) {
  const amount = cleanQty(qty);
  if (amount === null) return readCart(storage);
  const lines = readCart(storage).map((line) => (line.id === id ? { ...line, qty: amount } : line));
  return writeCart(storage, lines.filter((line) => line.qty > 0));
}

export function removeFromCart(storage, id) {
  return writeCart(storage, readCart(storage).filter((line) => line.id !== id));
}

export function clearCart(storage) {
  return writeCart(storage, []);
}

// عدد الأصناف في السلة (مش مجموع الكميات): نص كيلو صنف واحد يتحسب صنف واحد.
export function cartCount(storage) {
  return readCart(storage).length;
}

// بصمة السلة: أي تغيير في الأصناف أو الكميات بيلغي الموافقة على «السعر عند الطلب».
export function cartFingerprint(storage) {
  // السعر جزء من البصمة: لو سعر أي صنف اتغير، الموافقة القديمة بتبطل وبيتطلب تأكيد جديد.
  return readCart(storage)
    .map((line) => {
      const item = findItem(line.id);
      const price = item && item.price !== null && item.price !== undefined ? String(item.price) : '';
      return `${line.id}x${line.qty}x${price}`;
    })
    .sort()
    .join('|');
}

// موافقة صريحة من العميل إن أصناف من غير سعر هيتحدد سعرها مع المحل قبل التنفيذ.
export function readPriceAck(storage) {
  const print = cartFingerprint(storage);
  if (!print) return false;
  try {
    return storage.getItem(KEYS.priceAck) === print;
  } catch {
    return false;
  }
}

export function setPriceAck(storage, on = true) {
  const print = cartFingerprint(storage);
  try {
    if (on && print) storage.setItem(KEYS.priceAck, print);
    else storage.removeItem(KEYS.priceAck);
    return true;
  } catch {
    return false;
  }
}

/* ===== المفضلة ===== */
export function readFavorites(storage) {
  const list = readJson(storage, KEYS.favorites, []);
  return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [];
}

export function isFavorite(storage, id) {
  return readFavorites(storage).includes(id);
}

export function toggleFavorite(storage, id) {
  const list = readFavorites(storage);
  const next = list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
  writeJson(storage, KEYS.favorites, next);
  return next;
}

export function favoriteCount(storage) {
  return readFavorites(storage).length;
}

/* ===== الإعدادات ===== */
export function readSettings(storage) {
  const stored = readJson(storage, KEYS.settings, {});
  return {
    theme: stored.theme === 'dark' ? 'dark' : 'light',
    lang: 'ar',
    notifyOffers: stored.notifyOffers !== false,
    notifyOrders: stored.notifyOrders !== false,
    shopName: typeof stored.shopName === 'string' ? stored.shopName : '',
    shopPhone: typeof stored.shopPhone === 'string' ? stored.shopPhone : '',
  };
}

export function writeSettings(storage, settings) {
  const clean = {
    theme: settings.theme === 'dark' ? 'dark' : 'light',
    lang: 'ar',
    notifyOffers: settings.notifyOffers !== false,
    notifyOrders: settings.notifyOrders !== false,
    shopName: typeof settings.shopName === 'string' ? settings.shopName : '',
    shopPhone: typeof settings.shopPhone === 'string' ? settings.shopPhone : '',
  };
  writeJson(storage, KEYS.settings, clean);
  return clean;
}

/* ===== الجلسة ===== */
import { DEFAULT_USERS } from './data/users.js';
import { hashPassword, passwordSalt, checkPassword } from './password.js';

export const ROLES = ['customer', 'owner'];

export const ROLE_HOME = {
  customer: 'account.html',
};

export function readSession(storage) {
  const session = readJson(storage, KEYS.session, null);
  if (!session || typeof session.phone !== 'string') return null;
  const role = ROLES.includes(session.role) ? session.role : 'customer';
  return { phone: session.phone, name: typeof session.name === 'string' ? session.name : 'مستخدم', role };
}

export function signIn(storage, { phone, role = 'customer', name = 'مستخدم' }) {
  const safeRole = ROLES.includes(role) ? role : 'customer';
  const previous = readSession(storage);
  // جهاز مستعمل: أي بيانات إتمام طلب أو منطقة توصيل من حساب تاني بتتفضّى فورًا.
  if (previous && String(previous.phone) !== String(phone)) clearDeliveryData(storage);
  const session = { phone, name, role: safeRole };
  writeJson(storage, KEYS.session, session);
  return session;
}

// هل الجلسة الحالية تسمح بدخول صفحة هذا الدور؟
export function hasRole(storage, role) {
  const session = readSession(storage);
  return Boolean(session && session.role === role);
}

// عنوان التوصيل والمنطقة المختارة بيانات شخصية: بتتفضّى عند الخروج وعند
// الدخول بحساب تاني على نفس الجهاز، عشان ما تتورّثش من عميل لعميل.
export function clearDeliveryData(storage) {
  try { storage.removeItem(KEYS.delivery); } catch (error) { /* تجاهل */ }
  try { storage.removeItem('demo-app:delivery-area'); } catch (error) { /* تجاهل */ }
  try { storage.removeItem(KEYS.priceAck); } catch (error) { /* تجاهل */ }
}

export function signOut(storage) {
  clearDeliveryData(storage);
  storage.removeItem(KEYS.session);
  // التوكن بيتشال صراحة من الاتنين عند الخروج.
  writeSessionToken(storage, '');
  try { storage.removeItem(TOKEN_KEY); } catch (error) { /* تجاهل */ }
  return null;
}


/* ===== المستخدمون وكلمات السر ===== */
function readUserStore(storage) {
  const raw = readJson(storage, KEYS.users, {});
  if (raw && typeof raw === 'object' && (raw.passwords || raw.names || raw.extra)) {
    return {
      passwords: raw.passwords && typeof raw.passwords === 'object' ? raw.passwords : {},
      names: raw.names && typeof raw.names === 'object' ? raw.names : {},
      extra: Array.isArray(raw.extra) ? raw.extra : [],
    };
  }
  // شكل قديم: خريطة رقم → كلمة سر
  return { passwords: raw && typeof raw === 'object' ? raw : {}, names: {}, extra: [] };
}

// هل الرقم ده حساب محلي على الجهاز بس (مش حساب على خدمة المستخدمين)؟
export function isLocalUser(storage, phone) {
  const clean = String(phone == null ? '' : phone).trim();
  if (!clean) return false;
  return readUsers(storage).some((user) => user && user.phone === clean);
}

export function readUsers(storage) {
  const store = readUserStore(storage);
  // ملاحظة أمنية: كلمة السر ما بتخرجش من هنا خالص — لا نص صريح ولا hash للواجهة.
  const base = DEFAULT_USERS.map((user) => ({
    phone: user.phone,
    name: typeof store.names[user.phone] === 'string' ? store.names[user.phone] : user.name,
    role: user.role,
    salt: user.salt,
    hash: user.hash,
  }));
  return base.concat(store.extra.map((user) => {
    const copy = { ...user };
    delete copy.password;
    return copy;
  }));
}

export function setUserName(storage, phone, name) {
  const clean = String(name == null ? '' : name).trim();
  if (clean.length < 2) return { ok: false, error: 'الاسم قصير جداً.' };
  const user = readUsers(storage).find((entry) => entry.phone === String(phone).trim());
  if (!user) return { ok: false, error: 'الرقم غير مسجل في التطبيق.' };
  const store = readUserStore(storage);
  const extraIndex = store.extra.findIndex((entry) => entry.phone === user.phone);
  if (extraIndex >= 0) store.extra[extraIndex] = { ...store.extra[extraIndex], name: clean };
  else store.names[user.phone] = clean;
  writeJson(storage, KEYS.users, store);
  return { ok: true, user: { ...user, name: clean } };
}

export const EGYPT_PHONE = /^01[0125][0-9]{8}$/;

// تغيير رقم التليفون: الحساب بينتقل للرقم الجديد بنفس كلمة السر.
export function setUserPhone(storage, oldPhone, newPhone) {
  const clean = String(newPhone == null ? '' : newPhone).trim();
  const current = String(oldPhone == null ? '' : oldPhone).trim();
  if (!EGYPT_PHONE.test(clean)) return { ok: false, error: 'رقم الهاتف غير صحيح (11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015).' };
  const users = readUsers(storage);
  const user = users.find((entry) => entry.phone === current);
  if (!user) return { ok: false, error: 'الرقم غير مسجل في التطبيق.' };
  if (clean === current) return { ok: true, user };
  if (users.some((entry) => entry.phone === clean)) return { ok: false, error: 'الرقم مسجل بالفعل.' };
  const store = readUserStore(storage);
  const extraIndex = store.extra.findIndex((entry) => entry.phone === current);
  if (extraIndex >= 0) store.extra[extraIndex] = { ...store.extra[extraIndex], phone: clean };
  else {
    store.extra.push({ ...user, phone: clean });
    delete store.passwords[current];
    delete store.names[current];
  }
  writeJson(storage, KEYS.users, store);
  return { ok: true, user: { ...user, phone: clean } };
}

// حذف بيانات المستخدم من الجهاز.
export function deleteUser(storage, phone) {
  const clean = String(phone == null ? '' : phone).trim();
  const store = readUserStore(storage);
  const before = store.extra.length;
  store.extra = store.extra.filter((entry) => entry.phone !== clean);
  delete store.passwords[clean];
  delete store.names[clean];
  writeJson(storage, KEYS.users, store);
  return { ok: true, removed: before !== store.extra.length };
}

export function clearFavorites(storage) {
  storage.removeItem(KEYS.favorites);
  return true;
}

export async function addUser(storage, { phone, name, role = 'customer', password }) {
  const cleanPhone = String(phone == null ? '' : phone).trim();
  const cleanName = String(name == null ? '' : name).trim();
  const cleanPassword = String(password == null ? '' : password);
  if (!EGYPT_PHONE.test(cleanPhone)) return { ok: false, error: 'رقم الهاتف غير صحيح (11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015).' };
  if (cleanName.length < 2) return { ok: false, error: 'الاسم قصير جداً.' };
  if (cleanPassword.length < 8) return { ok: false, error: 'كلمة السر قصيرة (8 أحرف على الأقل).' };
  if (!ROLES.includes(role)) return { ok: false, error: 'الدور غير معروف.' };
  if (readUsers(storage).some((entry) => entry.phone === cleanPhone)) return { ok: false, error: 'الرقم مسجل بالفعل.' };
  const store = readUserStore(storage);
  const salt = passwordSalt();
  const hash = await hashPassword(cleanPassword, salt);
  store.extra.push({ phone: cleanPhone, name: cleanName, role, salt, hash });
  writeJson(storage, KEYS.users, store);
  return { ok: true, user: { phone: cleanPhone, name: cleanName, role } };
}

export async function changeOwnPassword(storage, phone, current, next) {
  const user = readUsers(storage).find((entry) => entry.phone === String(phone).trim());
  if (!user) return { ok: false, error: 'الرقم غير مسجل في التطبيق.' };
  if (!(await checkPassword(user, current))) return { ok: false, error: 'كلمة السر الحالية غير صحيحة.' };
  return setUserPassword(storage, phone, next);
}

export async function setUserPassword(storage, phone, password) {
  const clean = String(password == null ? '' : password);
  const user = readUsers(storage).find((entry) => entry.phone === String(phone).trim());
  if (!user) return { ok: false, error: 'الرقم غير مسجل في التطبيق.' };
  if (clean.length < 8) return { ok: false, error: 'كلمة السر قصيرة (8 أحرف على الأقل).' };
  const store = readUserStore(storage);
  const salt = passwordSalt();
  const hash = await hashPassword(clean, salt);
  const extraIndex = store.extra.findIndex((entry) => entry.phone === user.phone);
  if (extraIndex >= 0) {
    const next = { ...store.extra[extraIndex], salt, hash };
    delete next.password;
    store.extra[extraIndex] = next;
  } else {
    // حساب أساسي (من غير خدمة): بنحفظ الملح والـhash في extra بدل النص الصريح.
    store.extra.push({ phone: user.phone, name: user.name, role: user.role, salt, hash });
  }
  if (store.passwords[user.phone]) delete store.passwords[user.phone];
  writeJson(storage, KEYS.users, store);
  return { ok: true, user: { phone: user.phone, name: user.name, role: user.role } };
}

// التحقق من الدخول: الرقم لازم يكون مسجلاً وكلمة السر لازم تطابقه.
export async function verifyLogin(storage, phone, password) {
  const user = readUsers(storage).find((entry) => entry.phone === String(phone == null ? '' : phone).trim());
  if (!user) return { ok: false, field: 'phone', error: 'الرقم غير مسجل في التطبيق.' };
  if (!(await checkPassword(user, password))) {
    return { ok: false, field: 'password', error: 'كلمة السر غير صحيحة.' };
  }
  // ترقية تلقائية: لو كانت كلمة السر محفوظة نص صريح من نسخة قديمة، بتتحول hash.
  if (!user.hash) await setUserPassword(storage, user.phone, password);
  return { ok: true, user: { phone: user.phone, name: user.name, role: user.role } };
}

/* ===== الطلبات ===== */
export function readOrders(storage) {
  const local = readJson(storage, KEYS.orders, []);
  const localOrders = Array.isArray(local) ? local.slice() : [];
  const fromSheet = sheetOrders().filter((order) => order && order.id);
  const byId = new Map();
  fromSheet.forEach((order) => byId.set(order.id, order));
  // الورقة هي المصدر: أي طلب موجود فيها بياخد حالته منها، والنسخة المحلية بتظهر بس
  // للطلبات اللي لسه مش في الورقة (من غير نت أو لسه ما وصلتش).
  const merged = localOrders.map((order) => (order && order.id && byId.has(order.id) ? byId.get(order.id) : order));
  fromSheet.forEach((order) => {
    if (!merged.some((entry) => entry && entry.id === order.id)) merged.push(order);
  });
  return merged;
}

// كود الطلب لازم يبقى فريد لكل عميل: R- + وقت بصيغة 36 + 3 أرقام عشوائية،
// ولو اتكرر (نادر) بنحاول تاني لحد ما يبقى جديد.
// عشوائية آمنة للجزء الأخير من كود الطلب (مش Math.random).
export function randomDigits(count = 3) {
  const crypto = globalThis.crypto;
  if (crypto && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    const value = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
    return String(value % (10 ** count)).padStart(count, '0');
  }
  return String(Math.floor(Math.random() * (10 ** count))).padStart(count, '0');
}

export function nextOrderId(storage, now = Date.now(), rand = null) {
  const taken = new Set(readOrders(storage).map((order) => order && order.id));
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const stamp = Math.floor(now).toString(36).toUpperCase();
    const tail = rand ? String(Math.floor(rand() * 1000)).padStart(3, '0') : randomDigits(3);
    const id = `R-${stamp}${tail}`;
    if (!taken.has(id)) return id;
  }
  return `R-${Math.floor(now).toString(36).toUpperCase()}${String(now % 1000).padStart(3, '0')}`;
}

export function addOrder(storage, order) {
  const orders = readOrders(storage);
  orders.unshift(order);
  writeJson(storage, KEYS.orders, orders);
  return order;
}

// تعديل طلب محفوظ على الجهاز (زي تحويل حالته لـ«تم التسليم» بعد ما العميل يدوس).
export function updateOrder(storage, id, patch = {}) {
  const orders = readOrders(storage);
  const at = orders.findIndex((order) => order.id === id);
  if (at < 0) return null;
  orders[at] = { ...orders[at], ...patch };
  writeJson(storage, KEYS.orders, orders);
  return orders[at];
}

export function findOrder(storage, id) {
  return readOrders(storage).find((order) => order.id === id) || null;
}

/* ===== حالة توفّر العناصر ===== */
export function readAvailability(storage) {
  const off = readJson(storage, 'demo-app:unavailable', []);
  return Array.isArray(off) ? off.filter((id) => typeof id === 'string') : [];
}

export function writeAvailability(storage, ids) {
  writeJson(storage, 'demo-app:unavailable', ids);
  return ids;
}

export function writeOrders(storage, orders) {
  writeJson(storage, KEYS.orders, orders);
  return orders;
}

/* ===== عنوان التوصيل المحفوظ ===== */
// العنوان اللي بيتحفظ من الحساب وبيتستخدم تلقائي في السلة والطلب.
// مسودة الإعدادات: صفحة «حفظ الإعدادات» هي اللي بتحفظ فعلاً، والصفحة دي بتحفظ اللي المستخدم اختاره.
export function readSettingsDraft(storage) {
  const stored = readJson(storage, KEYS.settingsDraft, null);
  if (!stored || typeof stored !== 'object') return null;
  return {
    theme: stored.theme === 'dark' ? 'dark' : 'light',
    lang: 'ar',
    notifyOffers: stored.notifyOffers !== false,
    notifyOrders: stored.notifyOrders !== false,
    shopName: typeof stored.shopName === 'string' ? stored.shopName : '',
    shopPhone: typeof stored.shopPhone === 'string' ? stored.shopPhone : '',
  };
}

export function writeSettingsDraft(storage, settings) {
  writeJson(storage, KEYS.settingsDraft, settings || {});
  return readSettingsDraft(storage);
}

export function clearSettingsDraft(storage) {
  try { storage.removeItem(KEYS.settingsDraft); return true; } catch (error) { return false; }
}

export function readDelivery(storage) {
  const stored = readJson(storage, KEYS.delivery, {});
  const session = readSession(storage);
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  // بيانات الحساب القديم على نفس الجهاز: ممنوع تظهر لحساب تاني.
  const owner = text(stored.account);
  const fresh = ownsData(owner, currentAccount(storage));
  if (!fresh) {
    return { name: session ? session.name : '', phone: session ? session.phone : '', city: '', address: '' };
  }
  return {
    name: text(stored.name) || (session ? session.name : ''),
    phone: text(stored.phone) || (session ? session.phone : ''),
    city: text(stored.city),
    address: text(stored.address),
  };
}

// مفتاح إتمام الطلب (idempotency): مربوط ببصمة المحاولة نفسها (أصناف + كميات + دفع + عنوان + إجمالي).
// إعادة إرسال نفس المحاولة بترجع نفس المفتاح، وأي تغيير في السلة أو العنوان بيعمل مفتاح جديد
// عشان ما نرجّعش طلب قديم ولا نرفض طلب صح باعتباره تكرار.
const IDEM_KEY = 'demo-app:idem';

export function orderFingerprint(order = {}) {
  const items = ((order && order.items) || [])
    .map((line) => `${String(line && line.id)}x${Number(line && line.qty) || 0}`)
    .sort()
    .join(',');
  const address = order && order.address ? order.address : {};
  const where = [address.city, address.address].map((part) => String(part || '').trim()).join('|');
  const pay = String((order && order.payment) || '');
  // البصمة على الأصناف والكميات والدفع والعنوان بس. السعر مش جزء منها:
  // لو اتغيّر السعر بين المحاولتين ماينفعش يتعمل طلب تاني بنفس الضغطة.
  return `${items}#${pay}#${where}`;
}

function randomKey() {
  const bytes = new Uint8Array(12);
  if (globalThis.crypto && globalThis.crypto.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function readIdempotencyKey(storage, fingerprint) {
  const fp = String(fingerprint || '');
  try {
    const raw = storage.getItem(IDEM_KEY) || '';
    if (raw) {
      let parsed = null;
      try { parsed = JSON.parse(raw); } catch (error) { parsed = null; }
      if (parsed && parsed.key && String(parsed.fp || '') === fp) return String(parsed.key);
      // مفتاح قديم مخزّن لوحده من غير بصمة: ما ينفعش نستخدمه لمحاولة جديدة.
    }
    const key = randomKey();
    storage.setItem(IDEM_KEY, JSON.stringify({ key, fp }));
    return key;
  } catch {
    return '';
  }
}

export function clearIdempotencyKey(storage) {
  try { storage.removeItem(IDEM_KEY); return true; } catch { return false; }
}

export function writeDelivery(storage, patch = {}) {
  const current = readDelivery(storage);
  const next = {
    name: typeof patch.name === 'string' ? patch.name.trim() : current.name,
    phone: typeof patch.phone === 'string' ? patch.phone.trim() : current.phone,
    city: typeof patch.city === 'string' ? patch.city.trim() : current.city,
    address: typeof patch.address === 'string' ? patch.address.trim() : current.address,
  };
  writeJson(storage, KEYS.delivery, { ...next, account: currentAccount(storage) });
  // أي تعديل في بيانات التوصيل يلغي تأكيد العنوان القديم.
  try { storage.removeItem('demo-app:address-confirmed'); } catch { /* تجاهل */ }
  return next;
}

export function hasDeliveryAddress(storage) {
  const delivery = readDelivery(storage);
  return Boolean(delivery.name && delivery.phone && delivery.city && delivery.address);
}

/* ===== الإشعارات ===== */
export function readReadNotifications(storage) {
  const ids = readJson(storage, KEYS.notifications, []);
  return Array.isArray(ids) ? ids : [];
}

export function markNotificationsRead(storage, ids) {
  const next = Array.from(new Set([...readReadNotifications(storage), ...ids]));
  writeJson(storage, KEYS.notifications, next);
  return next;
}

export function unreadNotifications(storage, notifications) {
  const read = new Set(readReadNotifications(storage));
  return notifications.filter((item) => !read.has(item.id)).length;
}


// ---------- الدخول عبر خدمة المستخدمين (Apps Script) ----------
// fetchImpl === null يعني مسار محلي (للاختبار أو لو الخدمة مش مضبوطة).
export function usersOnline(options = {}) {
  if (options.fetchImpl === null) return false;
  return usersApiEnabled();
}

export async function authenticate(storage, phone, password, options = {}) {
  const clean = String(phone == null ? '' : phone).trim();
  if (!usersOnline(options)) return verifyLogin(storage, clean, password);
  const result = await loginRequest({ phone: clean, password }, { fetchImpl: options.fetchImpl });
  if (result && result.ok && result.user) {
    return { ok: true, token: result.token || '', expiresAt: result.expiresAt, user: { phone: result.user.phone, name: result.user.name, role: result.user.role || 'customer' } };
  }
  return { ok: false, field: (result && result.field) || 'phone', error: (result && result.error) || 'خدمة المستخدمين مش متاحة دلوقتي. حاول تاني.' };
}

export async function registerOnline(storage, { phone, name, password }, options = {}) {
  if (!usersOnline(options)) return addUser(storage, { phone, name, role: 'customer', password });
  const cleanPhone = String(phone || '').trim();
  const result = await signupRequest({ phone: cleanPhone, name: String(name || '').trim(), password }, { fetchImpl: options.fetchImpl });
  if (result && result.ok && result.user) {
    // الخدمة بترجّع توكن مع التسجيل نفسه. لو النسخة المنشورة قديمة ومابترجّعوش،
    // بنعمل دخول وراه عشان الجلسة تشتغل من غير ما نطلب من العميل يدخل تاني.
    let token = String(result.token || '');
    if (!token) {
      const session = await loginRequest({ phone: cleanPhone, password }, { fetchImpl: options.fetchImpl });
      token = (session && session.ok && session.token) ? session.token : '';
    }
    // مفيش توكن = الحساب اتفتح بس الجلسة مش شغالة. بنقولها صريحة بدل ما ندخّله بحساب مش قادر يعمل حاجة.
    if (!token) {
      return { ok: false, field: 'phone', error: 'اتعمل حسابك بس الجلسة مش شغالة دلوقتي. جرّب تسجل الدخول تاني.' };
    }
    writeSessionToken(storage, token, result.expiresAt);
    return { ok: true, expiresAt: result.expiresAt, user: { phone: result.user.phone, name: result.user.name, role: result.user.role || 'customer' } };
  }
  return { ok: false, field: (result && result.field) || 'phone', error: (result && result.error) || 'خدمة المستخدمين مش متاحة دلوقتي. حاول تاني.' };
}

export async function changePasswordOnline(storage, phone, current, next, options = {}) {
  if (!usersOnline(options)) return changeOwnPassword(storage, phone, current, next);
  // بنبعت التوكن كمان: السيرفر بيعرف منه صاحب الحساب ومش بيقبل تغيير رقم حد تاني.
  const result = await setPasswordRequest({ token: readSessionToken(storage), phone: String(phone || '').trim(), current, next }, { fetchImpl: options.fetchImpl });
  if (result && result.ok) return { ok: true };
  return { ok: false, field: (result && result.field) || 'password', error: (result && result.error) || 'تعذر تغيير كلمة السر دلوقتي. حاول تاني.' };
}

// ---------- توكن جلسة العميل (بيجي من الخدمة عند الدخول) ----------
const TOKEN_KEY = 'demo-app:token';
// الجلسة بتفضل محفوظة على الجهاز ٣٠ يوم، وبتتجدد كل مرة التطبيق يستخدمها.
export const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

function readTokenRecord(storage) {
  try {
    const raw = String(storage.getItem(TOKEN_KEY) || '');
    if (!raw) return null;
    // توكن قديم كان محفوظ كنص لوحده: بنحوّله لسجل بتاريخ انتهاء.
    if (raw.charAt(0) !== '{') return { token: raw, exp: Date.now() + SESSION_MS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token) return null;
    const exp = Number(parsed.exp || 0);
    return { token: parsed.token, exp: Number.isFinite(exp) ? exp : 0 };
  } catch (error) {
    return null;
  }
}

// exp: تاريخ الانتهاء اللي الخادم قاله (ميلي ثانية). من غيره بنستخدم ٣٠ يوم من دلوقتي.
function writeTokenRecord(storage, token, exp) {
  try {
    if (!token) { storage.removeItem(TOKEN_KEY); return true; }
    const when = Number(exp);
    const safeExp = Number.isFinite(when) && when > Date.now() ? when : Date.now() + SESSION_MS;
    storage.setItem(TOKEN_KEY, JSON.stringify({ token: String(token), exp: safeExp }));
    return true;
  } catch (error) {
    return false;
  }
}

export function readSessionToken(storage) {
  const record = readTokenRecord(storage);
  if (!record) return '';
  if (record.exp && record.exp <= Date.now()) {
    // الجلسة خلصت: بنشيلها عشان الواجهة تطلب دخول بدل ما تفشل في أول طلب.
    try { storage.removeItem(TOKEN_KEY); } catch (error) { /* تجاهل */ }
    return '';
  }
  // مفيش تجديد صامت: تاريخ الانتهاء هو اللي الخادم قاله، عشان العميل ما يفضلش
  // فاكر نفسه داخل وتوكنه ميت على الخادم.
  return record.token;
}

export function writeSessionToken(storage, token, expiresAt) {
  return writeTokenRecord(storage, token, expiresAt);
}

// طلبات العميل من السيرفر: الفلترة برقم صاحب الجلسة على السيرفر مش على الجهاز.
export async function loadCustomerOrders(storage, options = {}) {
  const token = readSessionToken(storage);
  if (!token || !usersOnline(options)) return { ok: false, offline: true };
  const result = await myOrdersRequest({ token }, { fetchImpl: options.fetchImpl });
  if (result && result.ok) {
    return { ok: true, orders: Array.isArray(result.orders) ? result.orders : [], driverPhone: result.driverPhone || '' };
  }
  // الجلسة انتهت على السيرفر: ده مش «مفيش طلبات»، ده عميل لازم يدخل تاني.
  if (result && (result.sessionExpired || result.code === 'session')) {
    return { ok: false, sessionExpired: true, error: result.error || 'الجلسة انتهت. سجّل الدخول تاني.' };
  }
  return { ok: false, error: (result && result.error) || 'تعذر تحميل طلباتك دلوقتي.' };
}

// طلب واحد من السيرفر (صفحة تفاصيل الطلب): بيتقرا من الخدمة مش من ذاكرة الجهاز.
export async function loadCustomerOrder(storage, id, options = {}) {
  const token = readSessionToken(storage);
  if (!token || !usersOnline(options)) return { ok: false, offline: true };
  const result = await orderGetRequest({ token, id }, { fetchImpl: options.fetchImpl });
  if (result && result.ok && result.order) return { ok: true, order: result.order };
  if (result && (result.sessionExpired || result.code === 'session')) {
    return { ok: false, sessionExpired: true, error: result.error || 'الجلسة انتهت. سجّل الدخول تاني.' };
  }
  if (result && result.code === 'notfound') return { ok: false, notFound: true, error: result.error };
  return { ok: false, error: (result && result.error) || 'تعذر تحميل الطلب دلوقتي.' };
}

// إشعارات العميل من السيرفر: مشتقة من طلبات صاحب التوكن بس.
export async function loadCustomerNotifications(storage, options = {}) {
  const token = readSessionToken(storage);
  if (!token || !usersOnline(options)) return { ok: false, offline: true };
  const result = await myNotificationsRequest({ token }, { fetchImpl: options.fetchImpl });
  if (result && result.ok) return { ok: true, notifications: Array.isArray(result.notifications) ? result.notifications : [] };
  return { ok: false, error: (result && result.error) || 'تعذر تحميل الإشعارات دلوقتي.' };
}
