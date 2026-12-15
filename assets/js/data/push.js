// تسجيل توكن الجهاز على حساب العميل.
// الـWebView مابيدعمش Web Push (Push API مش موجود فيه)، فالتوكن بييجي من الجسر
// الأصلي اللي جوه غلاف الأندرويد. لو مفيش جسر (متصفح عادي) بنرجع من غير أي محاولة.
import { readSessionToken } from '../store.js';
import { callUsers, usersApiEnabled } from './users-api.js';

export function nativePushBridge(view = globalThis) {
  const bridge = view && view.AndroidPush;
  if (!bridge || typeof bridge.getToken !== 'function') return null;
  return bridge;
}

export function deviceToken(view = globalThis) {
  const bridge = nativePushBridge(view);
  if (!bridge) return '';
  try { return String(bridge.getToken() || '').trim(); } catch (error) { return ''; }
}

export async function registerPushDevice(env = {}) {
  const view = env.view ?? globalThis;
  const storage = env.storage ?? globalThis.localStorage;
  if (!usersApiEnabled()) return { ok: false, skipped: 'service_off' };
  const device = deviceToken(view);
  if (!device) return { ok: false, skipped: 'no_bridge' };
  const session = readSessionToken(storage);
  if (!session) return { ok: false, skipped: 'no_session' };
  return callUsers('device.register', { token: session, device_token: device, platform: 'android' }, env);
}

export async function unregisterPushDevice(env = {}) {
  const view = env.view ?? globalThis;
  const storage = env.storage ?? globalThis.localStorage;
  if (!usersApiEnabled()) return { ok: false, skipped: 'service_off' };
  const session = readSessionToken(storage);
  if (!session) return { ok: false, skipped: 'no_session' };
  const device = deviceToken(view);
  const payload = { token: session };
  if (device) payload.device_token = device;
  return callUsers('device.unregister', payload, env);
}
