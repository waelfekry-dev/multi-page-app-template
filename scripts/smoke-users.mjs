#!/usr/bin/env node
// فحص سريع بعد أي نشر لخدمة المستخدمين: أربع خطوات بالترتيب.
// لو أي خطوة فشلت بيرجّع كود خروج 1 وبيطبع أمر الرجوع لآخر إصدار سليم.
//
// الاستخدام:
//   node scripts/smoke-users.mjs <url> [--build <sha>]
//
// بيقرا آخر إصدار سليم من apps-script/DEPLOYMENTS.md لو محتاج يطبع أمر الرجوع.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const USERS_URL = process.argv[2] || '';
// كتالوج المتجر: منه بنجيب صنف متاح ومنطقة توصيل صحيحة.
const CATALOG_URL = 'https://script.google.com/macros/s/AKfycbwOyPUIAkYYDoHBXk7xQOrtvqbVWdb7NSmu-QSaflAN_R9t9hWDslJtEmMelJnkOLeU/exec';
const buildArgIndex = process.argv.indexOf('--build');
const expectedBuild = buildArgIndex > 0 ? process.argv[buildArgIndex + 1] : '';

if (!USERS_URL) {
  console.error('لازم تمرر رابط الخدمة: node scripts/smoke-users.mjs <url> [--build <sha>]');
  process.exit(2);
}

// رقم الهاتف بيتولّد من الوقت عشان ما يتعارضش مع حساب موجود.
function testPhone() {
  const tail = String(Date.now()).slice(-8);
  return `010${tail}`;
}

async function post(fields) {
  const body = new URLSearchParams(fields).toString();
  const response = await fetch(USERS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const text = await response.text();
  try { return JSON.parse(text); } catch { return { raw: text.slice(0, 200) }; }
}

function lastGoodVersion() {
  try {
    const doc = readFileSync(path.join(ROOT, 'apps-script', 'DEPLOYMENTS.md'), 'utf8');
    const match = doc.match(/الإصدار (\d+)/);
    return match ? match[1] : '';
  } catch { return ''; }
}

function rollbackHint(reason) {
  const good = lastGoodVersion();
  console.error('');
  console.error(`فشل الفحص: ${reason}`);
  console.error('الرجوع فورًا لآخر إصدار سليم:');
  console.error(`  npx clasp deploy -i <deploymentId الحقيقي> -V ${good || '<آخر إصدار سليم>'} -d "rollback"`);
  console.error('وبعدها ابلغ المسؤول وحقّق قبل أي محاولة تانية.');
}

const phone = testPhone();
const password = 'SmokeTest12345';
const orderId = `R-SMOKE${String(Date.now()).slice(-5)}`;
const results = [];

function record(step, ok, detail) {
  results.push({ step, ok, detail });
  console.log(`${ok ? '✔' : '✘'} ${step}${detail ? ` — ${detail}` : ''}`);
  return ok;
}

// الصنف اللي الفحص بيطلب بيه: أول صنف متاح وسعره معروف في الكتالوج.
// (صنف ثابت بالكود بيفشّل الفحص كذب لما صاحب المحل يوقف الصنف ده.)
async function pickItem() {
  const list = await post({ action: 'items.list' });
  const items = Array.isArray(list.items) ? list.items : [];
  const usable = items.filter((row) => {
    const available = String(row.available == null ? '' : row.available).trim().toLowerCase();
    const price = Number(String(row.price == null ? '' : row.price).replace(/[^0-9.]/g, ''));
    return (available === '1' || available === 'true') && Number.isFinite(price) && price > 0;
  });
  return usable[0] || null;
}

try {
  if (expectedBuild) {
    const info = await post({ action: 'version.info' });
    const ok = info && info.ok === true && info.build === expectedBuild;
    if (!record('٠. بصمة البناء مطابقة', ok, ok ? expectedBuild : `المنشور: ${info && info.build}`)) {
      rollbackHint('الكود المنشور مش هو اللي اتختبر');
      process.exit(1);
    }
  }

  const signup = await post({ action: 'signup', phone, name: 'فحص نشر', password });
  if (!record('١. تسجيل حساب جديد', signup.ok === true && Boolean(signup.token), signup.error || '')) {
    rollbackHint('التسجيل مش شغال');
    process.exit(1);
  }

  const login = await post({ action: 'login', phone, password });
  if (!record('٢. دخول بنفس الرقم', login.ok === true && Boolean(login.token), login.error || '')) {
    rollbackHint('الدخول مش شغال');
    process.exit(1);
  }

  const token = login.token || signup.token;
  // الفحص الافتراضي قراءة بس: ما بيكتبش أي طلب في شيت المتجر الحقيقي.
  // الأمر --with-order بيكتب طلب حقيقي، وممنوع تستخدمه على الشيت الحقيقي.
  if (!process.argv.includes('--with-order')) {
    const listOnly = await post({ action: 'myOrders', token });
    const ordersOnly = Array.isArray(listOnly.orders) ? listOnly.orders : (listOnly.data && listOnly.data.orders) || [];
    record('٣. قراءة الطلبات (من غير إنشاء أي طلب)', listOnly.ok === true, `عدد الطلبات: ${ordersOnly.length}`);
    console.log('');
    console.log(`الفحص نجح (قراءة بس — مفيش أي صف اتكتب في الشيت). الحساب التجريبي ${phone} ممكن يتمسح.`);
    process.exit(0);
  }
  console.log('تحذير: --with-order بيكتب طلب حقيقي في شيت المتجر. متستخدمهوش على بيانات حقيقية.');
  const item = await pickItem();
  if (!item) {
    record('٣. إنشاء طلب', false, 'مفيش ولا صنف متاح بسعر معروف في الكتالوج — ده حالة بيانات مش عطل في الكود');
    rollbackHint('الفحص محتاج صنف واحد متاح على الأقل');
    process.exit(1);
  }
  // مناطق التوصيل: لو التاب فيه مناطق، الطلب لازم يتبعت بمنطقة صحيحة.
  const catalog = await fetch(CATALOG_URL + (CATALOG_URL.includes('?') ? '&' : '?') + 'action=public.catalog').then((r) => r.json()).catch(() => null);
  const areas = (catalog && catalog.data && Array.isArray(catalog.data.areas)) ? catalog.data.areas : [];
  const area = areas.length ? String(areas[0].area || '') : '';
  const order = await post({
    action: 'createOrder',
    token,
    id: orderId,
    area,
    items: JSON.stringify([{ id: String(item.code), qty: 1 }]),
    payment: 'cod',
    customer_name: 'فحص نشر',
    customer_phone: phone,
    city: 'كفر الشيخ',
    address: 'فحص',
  });
  if (!record('٣. إنشاء طلب', order.ok === true, order.error || `${order.id || ''} (صنف: ${item.name || item.code}${area ? ` · منطقة: ${area} · توصيل: ${order.delivery}` : ''})`)) {
    rollbackHint('إنشاء الطلب مش شغال');
    process.exit(1);
  }

  const list = await post({ action: 'myOrders', token });
  const orders = Array.isArray(list.orders) ? list.orders : (list.data && list.data.orders) || [];
  const mine = orders.some((row) => (row.id || row.code) === orderId);
  if (!record('٤. قراءة الطلبات', list.ok === true && mine, `عدد الطلبات: ${orders.length}`)) {
    rollbackHint('قراءة الطلبات مش شغالة');
    process.exit(1);
  }

  console.log('');
  console.log(`الفحص نجح. بيانات الاختبار اللي لازم تتمسح: الحساب ${phone} والطلب ${orderId}.`);
  process.exit(0);
} catch (error) {
  rollbackHint(`خطأ غير متوقع: ${error && error.message}`);
  process.exit(1);
}
