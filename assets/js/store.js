import { usersApiEnabled, loginRequest, signupRequest, setPasswordRequest, listUsersRequest } from './data/users-api.js';
import { sheetOrders } from './data/live.js';
// حالة التطبيق: السلة، المفضلة، الإعدادات، الجلسة، الطلبات، الإشعارات.
// كلها محفوظة في تخزين المتصفح المحلي، ولا تُرسل إلى أي مكان.
const KEYS = {
  users: 'demo-app:users',
  cart: 'demo-app:cart',
  favorites: 'demo-app:favorites',
  settings: 'demo-app:settings',
  session: 'demo-app:session',
  orders: 'demo-app:orders',
  notifications: 'demo-app:notifications-read',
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
export function readCart(storage) {
  const cart = readJson(storage, KEYS.cart, []);
  if (!Array.isArray(cart)) return [];
  return cart.filter((line) => line && typeof line.id === 'string' && Number.isFinite(line.qty) && line.qty > 0);
}

export function writeCart(storage, lines) {
  writeJson(storage, KEYS.cart, lines);
  return lines;
}

export function addToCart(storage, id, qty = 1) {
  const lines = readCart(storage);
  const line = lines.find((entry) => entry.id === id);
  if (line) line.qty += qty;
  else lines.push({ id, qty });
  return writeCart(storage, lines);
}

export function setLineQty(storage, id, qty) {
  const lines = readCart(storage).map((line) => (line.id === id ? { ...line, qty } : line));
  return writeCart(storage, lines.filter((line) => line.qty > 0));
}

export function removeFromCart(storage, id) {
  return writeCart(storage, readCart(storage).filter((line) => line.id !== id));
}

export function clearCart(storage) {
  return writeCart(storage, []);
}

export function cartCount(storage) {
  return readCart(storage).reduce((total, line) => total + line.qty, 0);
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
    lang: stored.lang === 'en' ? 'en' : 'ar',
    notifyOffers: stored.notifyOffers !== false,
    notifyOrders: stored.notifyOrders !== false,
    fontSize: ['small', 'normal', 'large'].includes(stored.fontSize) ? stored.fontSize : 'normal',
    shopName: typeof stored.shopName === 'string' ? stored.shopName : '',
    shopPhone: typeof stored.shopPhone === 'string' ? stored.shopPhone : '',
  };
}

export function writeSettings(storage, settings) {
  const clean = {
    theme: settings.theme === 'dark' ? 'dark' : 'light',
    lang: settings.lang === 'en' ? 'en' : 'ar',
    notifyOffers: settings.notifyOffers !== false,
    notifyOrders: settings.notifyOrders !== false,
    fontSize: ['small', 'normal', 'large'].includes(settings.fontSize) ? settings.fontSize : 'normal',
    shopName: typeof settings.shopName === 'string' ? settings.shopName : '',
    shopPhone: typeof settings.shopPhone === 'string' ? settings.shopPhone : '',
  };
  writeJson(storage, KEYS.settings, clean);
  return clean;
}

/* ===== الجلسة ===== */
import { DEFAULT_USERS } from './data/users.js';

export const ROLES = ['customer', 'owner', 'driver'];

export const ROLE_HOME = {
  customer: 'account.html',
  owner: 'owner-dashboard.html',
  driver: 'driver-home.html',
};

export function readSession(storage) {
  const session = readJson(storage, KEYS.session, null);
  if (!session || typeof session.phone !== 'string') return null;
  const role = ROLES.includes(session.role) ? session.role : 'customer';
  return { phone: session.phone, name: typeof session.name === 'string' ? session.name : 'مستخدم', role };
}

export function signIn(storage, { phone, role = 'customer', name = 'مستخدم' }) {
  const safeRole = ROLES.includes(role) ? role : 'customer';
  const session = { phone, name, role: safeRole };
  writeJson(storage, KEYS.session, session);
  return session;
}

// هل الجلسة الحالية تسمح بدخول صفحة هذا الدور؟
export function hasRole(storage, role) {
  const session = readSession(storage);
  return Boolean(session && session.role === role);
}

export function signOut(storage) {
  storage.removeItem(KEYS.session);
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

export function readUsers(storage) {
  const store = readUserStore(storage);
  const base = DEFAULT_USERS.map((user) => ({
    ...user,
    name: typeof store.names[user.phone] === 'string' ? store.names[user.phone] : user.name,
    password: typeof store.passwords[user.phone] === 'string' ? store.passwords[user.phone] : user.password,
  }));
  return base.concat(store.extra.map((user) => ({ ...user })));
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

export const KEYS_OWNER_PIN = 'demo-app:owner-pin';

export function readOwnerPinHash(storage) {
  const value = readJson(storage, KEYS_OWNER_PIN, '');
  return typeof value === 'string' ? value : '';
}

export async function hashOwnerPin(pin) {
  const text = `owner-pin:${String(pin)}`;
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) {
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 2147483647;
    return `fallback-${hash}`;
  }
  const bytes = new TextEncoder().encode(text);
  const digest = await subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function setOwnerPin(storage, pin, confirm) {
  const clean = String(pin == null ? '' : pin).trim();
  if (!/^[0-9]{4}$/.test(clean)) return { ok: false, error: 'الرمز لازم 4 أرقام.' };
  if (clean !== String(confirm == null ? '' : confirm).trim()) return { ok: false, error: 'التأكيد لا يطابق الرمز.' };
  writeJson(storage, KEYS_OWNER_PIN, await hashOwnerPin(clean));
  return { ok: true };
}

export async function checkOwnerPin(storage, pin) {
  const stored = readOwnerPinHash(storage);
  if (!stored) return { ok: false, error: 'لا يوجد رمز محفوظ بعد.' };
  const clean = String(pin == null ? '' : pin).trim();
  if (!/^[0-9]{4}$/.test(clean)) return { ok: false, error: 'الرمز 4 أرقام.' };
  const same = stored === (await hashOwnerPin(clean));
  return same ? { ok: true } : { ok: false, error: 'الرمز غير صحيح.' };
}

export function clearOwnerPin(storage) {
  writeJson(storage, KEYS_OWNER_PIN, '');
  return { ok: true };
}

export const EGYPT_PHONE = /^01[0125][0-9]{8}$/;

export function addUser(storage, { phone, name, role = 'customer', password }) {
  const cleanPhone = String(phone == null ? '' : phone).trim();
  const cleanName = String(name == null ? '' : name).trim();
  const cleanPassword = String(password == null ? '' : password);
  if (!EGYPT_PHONE.test(cleanPhone)) return { ok: false, error: 'رقم الهاتف غير صحيح (11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015).' };
  if (cleanName.length < 2) return { ok: false, error: 'الاسم قصير جداً.' };
  if (cleanPassword.length < 4) return { ok: false, error: 'كلمة السر قصيرة (4 أحرف على الأقل).' };
  if (!ROLES.includes(role)) return { ok: false, error: 'الدور غير معروف.' };
  if (readUsers(storage).some((entry) => entry.phone === cleanPhone)) return { ok: false, error: 'الرقم مسجل بالفعل.' };
  const store = readUserStore(storage);
  store.extra.push({ phone: cleanPhone, name: cleanName, role, password: cleanPassword });
  writeJson(storage, KEYS.users, store);
  return { ok: true, user: { phone: cleanPhone, name: cleanName, role, password: cleanPassword } };
}

export function changeOwnPassword(storage, phone, current, next) {
  const user = readUsers(storage).find((entry) => entry.phone === String(phone).trim());
  if (!user) return { ok: false, error: 'الرقم غير مسجل في التطبيق.' };
  if (user.password !== String(current == null ? '' : current)) return { ok: false, error: 'كلمة السر الحالية غير صحيحة.' };
  return setUserPassword(storage, phone, next);
}

export function setUserPassword(storage, phone, password) {
  const clean = String(password == null ? '' : password);
  const user = readUsers(storage).find((entry) => entry.phone === String(phone).trim());
  if (!user) return { ok: false, error: 'الرقم غير مسجل في التطبيق.' };
  if (clean.length < 4) return { ok: false, error: 'كلمة السر قصيرة (4 أحرف على الأقل).' };
  const store = readUserStore(storage);
  const extraIndex = store.extra.findIndex((entry) => entry.phone === user.phone);
  if (extraIndex >= 0) store.extra[extraIndex] = { ...store.extra[extraIndex], password: clean };
  else store.passwords[user.phone] = clean;
  writeJson(storage, KEYS.users, store);
  return { ok: true, user: { ...user, password: clean } };
}

// التحقق من الدخول: الرقم لازم يكون مسجلاً وكلمة السر لازم تطابقه.
export function verifyLogin(storage, phone, password) {
  const user = readUsers(storage).find((entry) => entry.phone === String(phone == null ? '' : phone).trim());
  if (!user) return { ok: false, field: 'phone', error: 'الرقم غير مسجل في التطبيق.' };
  if (user.password !== String(password == null ? '' : password)) {
    return { ok: false, field: 'password', error: 'كلمة السر غير صحيحة.' };
  }
  return { ok: true, user };
}

/* ===== الطلبات ===== */
export function readOrders(storage) {
  const local = readJson(storage, KEYS.orders, []);
  const orders = Array.isArray(local) ? local.slice() : [];
  // طلبات المصدر (الورقة) تُضاف للقراءة فقط؛ الطلبات المحلية تبقى قابلة للإضافة والتعديل.
  sheetOrders().forEach((order) => {
    if (order && order.id && !orders.some((entry) => entry.id === order.id)) orders.push(order);
  });
  return orders;
}

export function nextOrderId(storage) {
  return `DEMO-${1001 + readOrders(storage).length}`;
}

export function addOrder(storage, order) {
  const orders = readOrders(storage);
  orders.unshift(order);
  writeJson(storage, KEYS.orders, orders);
  return order;
}

export function findOrder(storage, id) {
  return readOrders(storage).find((order) => order.id === id) || null;
}

/* ===== حالة توفّر العناصر (لوحة صاحب المحل) ===== */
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
// fetchImpl === null يعني مسار محلي (بيستخدمه الاختبار والعمل بدون خدمة).
export function usersOnline(options = {}) {
  if (options.fetchImpl === null) return false;
  return usersApiEnabled();
}

export async function authenticate(storage, phone, password, options = {}) {
  const clean = String(phone == null ? '' : phone).trim();
  if (!usersOnline(options)) return verifyLogin(storage, clean, password);
  const result = await loginRequest({ phone: clean, password }, { fetchImpl: options.fetchImpl });
  if (result && result.ok && result.user) {
    return { ok: true, user: { phone: result.user.phone, name: result.user.name, role: result.user.role || 'customer' } };
  }
  return { ok: false, field: (result && result.field) || 'phone', error: (result && result.error) || 'خدمة المستخدمين مش متاحة دلوقتي. حاول تاني.' };
}

export async function registerOnline(storage, { phone, name, password }, options = {}) {
  if (!usersOnline(options)) return addUser(storage, { phone, name, role: 'customer', password });
  const result = await signupRequest({ phone: String(phone || '').trim(), name: String(name || '').trim(), password }, { fetchImpl: options.fetchImpl });
  if (result && result.ok && result.user) {
    return { ok: true, user: { phone: result.user.phone, name: result.user.name, role: result.user.role || 'customer' } };
  }
  return { ok: false, field: (result && result.field) || 'phone', error: (result && result.error) || 'خدمة المستخدمين مش متاحة دلوقتي. حاول تاني.' };
}

export async function changePasswordOnline(storage, phone, current, next, options = {}) {
  if (!usersOnline(options)) return changeOwnPassword(storage, phone, current, next);
  const result = await setPasswordRequest({ phone: String(phone || '').trim(), current, next }, { fetchImpl: options.fetchImpl });
  if (result && result.ok) return { ok: true };
  return { ok: false, field: (result && result.field) || 'password', error: (result && result.error) || 'تعذر تغيير كلمة السر دلوقتي. حاول تاني.' };
}

export async function listServerUsers(storage, options = {}) {
  if (!usersOnline(options)) return { ok: false, error: 'خدمة المستخدمين غير مضبوطة.' };
  const pinHash = readOwnerPinHash(storage);
  if (!pinHash) return { ok: false, error: 'افتح باب المالك برمزك الأول.' };
  const result = await listUsersRequest({ pinHash }, { fetchImpl: options.fetchImpl });
  if (result && result.ok) return { ok: true, users: Array.isArray(result.users) ? result.users : [] };
  return { ok: false, error: (result && result.error) || 'تعذر تحميل قائمة المستخدمين.' };
}
