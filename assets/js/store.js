// حالة التطبيق: السلة والإعدادات، محفوظة في تخزين المتصفح المحلي.
const CART_KEY = 'demo-app:cart';
const SETTINGS_KEY = 'demo-app:settings';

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

export function readCart(storage) {
  const cart = readJson(storage, CART_KEY, []);
  if (!Array.isArray(cart)) return [];
  return cart.filter((line) => line && typeof line.id === 'string' && Number.isFinite(line.qty) && line.qty > 0);
}

export function writeCart(storage, lines) {
  writeJson(storage, CART_KEY, lines);
  return lines;
}

export function addToCart(storage, id, qty = 1) {
  const lines = readCart(storage);
  const line = lines.find((entry) => entry.id === id);
  if (line) line.qty += qty;
  else lines.push({ id, qty });
  return writeCart(storage, lines);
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

export function readSettings(storage) {
  const stored = readJson(storage, SETTINGS_KEY, {});
  return {
    dark: stored.dark === true,
    compact: stored.compact === true,
  };
}

export function writeSettings(storage, settings) {
  const clean = { dark: settings.dark === true, compact: settings.compact === true };
  writeJson(storage, SETTINGS_KEY, clean);
  return clean;
}
