// عميل خدمة المستخدمين: يتكلم مع Apps Script web app (تسجيل، دخول، تغيير كلمة سر، قائمة المستخدمين).
import { NET_TIMEOUT_MS, fetchWithTimeout } from './net.js';
// بلا رابط مضبوط في config.js يرجّع enabled=false فيكمل التطبيق بالحسابات المحلية على الجهاز.
import { USERS_URL } from '../config.js';

export function usersApiUrl() {
  return typeof USERS_URL === 'string' ? USERS_URL.trim() : '';
}

export function usersApiEnabled() {
  return usersApiUrl().length > 0;
}

function encodeBody(payload) {
  const params = new URLSearchParams();
  Object.entries(payload || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null) params.set(key, String(value));
  });
  return params;
}

export async function callUsers(action, payload = {}, options = {}) {
  const url = options.url ?? usersApiUrl();
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (!url) return { ok: false, code: 'config', error: 'خدمة المستخدمين غير مضبوطة.' };
  if (typeof fetchImpl !== 'function') return { ok: false, code: 'network', error: 'لا يمكن الاتصال بالخدمة الآن.' };
  // منع أي كاش على طلبات الخدمة: كل نداء بياخد بصمة وقت في الجسم نفسه (_t)،
  // وده بيكفي لأن الطلب POST ومفيش متصفح بيكاش POST. مهم: ممنوع نضيف هيدرز
  // زي Cache-Control أو نستخدم cache:'no-store'، لأن ده بيجبر المتصفح يعمل
  // preflight (OPTIONS) والخدمة ما بتردش عليه، فالطلب كله بيفشل والهيدر بيرجع للتصميم القديم.
  const body = encodeBody({ action, ...payload });
  if (options.cacheBust) body.set('_t', String(Date.now()));
  let response;
  try {
    response = await fetchWithTimeout(fetchImpl, url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString(),
    });
  } catch (error) {
    return { ok: false, code: 'network', error: 'تعذر الاتصال بخدمة المستخدمين. راجع الإنترنت وحاول تاني.' };
  }
  // ٥xx أو رد مش سليم على نت ضعيف: بنعلّمها «شبكة» عشان الطلب يتخزن ويتعاد إرساله مش يترمي.
  if (!response || !response.ok) return { ok: false, code: 'network', error: 'خدمة المستخدمين مش متاحة دلوقتي. حاول تاني.' };
  let data;
  try {
    data = await response.json();
  } catch (error) {
    return { ok: false, code: 'network', error: 'رد غير مفهوم من خدمة المستخدمين.' };
  }
  return data && typeof data === 'object' ? data : { ok: false, code: 'network', error: 'رد فارغ من خدمة المستخدمين.' };
}

export function signupRequest({ phone, name, password }, options) {
  return callUsers('signup', { phone, name, password }, options);
}

export function loginRequest({ phone, password }, options) {
  return callUsers('login', { phone, password }, options);
}

export function setPasswordRequest({ token, phone, current, next }, options) {
  // التوكن لازم يوصل للخدمة: من غيره التغيير بيمشي بمسار كلمة السر الحالية بس.
  return callUsers('setPassword', { token, phone, current, next }, options);
}


// تحديث بيانات الحساب على الخدمة (اسم/مدينة/عنوان/رقم).
export function updateProfileRequest({ token, name, phone, city, address }, options) {
  return callUsers('updateProfile', { token, name, phone, city, address }, options);
}

export function createOrderRequest(payload, options) {
  return callUsers('createOrder', payload, options);
}

export function orderGetRequest({ token, id }, options) {
  return callUsers('order.get', { token, id }, options);
}

// «تم التسليم» من الزبون: الخدمة بترفض لو الطلب لسه ما خرجش للتوصيل.
export function deliverOrderRequest({ token, id }, options) {
  return callUsers('order.deliver', { token, id }, options);
}

export function myOrdersRequest({ token }, options) {
  return callUsers('myOrders', { token }, options);
}

export function myNotificationsRequest({ token }, options) {
  return callUsers('myNotifications', { token }, options);
}
