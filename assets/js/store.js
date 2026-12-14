import { sheetOrders } from './data/live.js';
// حالة التطبيق: السلة، المفضلة، الإعدادات، الجلسة، الطلبات، الإشعارات.
// كلها محفوظة في تخزين المتصفح المحلي، ولا تُرسل إلى أي مكان.
const KEYS = {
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
  };
}

export function writeSettings(storage, settings) {
  const clean = {
    theme: settings.theme === 'dark' ? 'dark' : 'light',
    lang: settings.lang === 'en' ? 'en' : 'ar',
    notifyOffers: settings.notifyOffers !== false,
    notifyOrders: settings.notifyOrders !== false,
  };
  writeJson(storage, KEYS.settings, clean);
  return clean;
}

/* ===== الجلسة ===== */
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
  return { phone: session.phone, name: typeof session.name === 'string' ? session.name : 'مستخدم تجريبي', role };
}

export function signIn(storage, { phone, role = 'customer', name = 'مستخدم تجريبي' }) {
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
