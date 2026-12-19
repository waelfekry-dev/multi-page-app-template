import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { loadService, seedUsers, seedSettings, FakeBook } from './helpers/apps-script.mjs';

const OWNER = '01027478579';

function passwordHash(password, salt) {
  return createHash('sha256').update(`${salt}:${password}`, 'utf8').digest('hex');
}

function user(phone, password, extra = {}) {
  const salt = `salt-${phone}`;
  return { phone, hash: passwordHash(password, salt), salt, ...extra };
}

const ITEM_HEADERS = ['الكود', 'الاسم', 'التصنيف', 'السعر', 'السعر القديم', 'التقييم', 'الوصف', 'الوحدة', 'رابط الصورة', 'متوفر', 'صور إضافية'];
const CATEGORY_HEADERS = ['الكود', 'الاسم', 'الأيقونة', 'اللون الأول', 'اللون الثاني', 'الترتيب'];
const OFFER_HEADERS = ['الكود', 'الاسم', 'النوع', 'القيمة', 'ينطبق على', 'الهدف', 'يبدأ', 'ينتهي', 'الحالة', 'الوصف', 'رابط الصورة'];
const AD_HEADERS = ['الكود', 'النص', 'رابط الصورة', 'الرابط', 'الترتيب', 'يبدأ', 'ينتهي', 'الحالة'];

function service() {
  const book = new FakeBook();
  book.seed('المستخدمين', []);
  seedUsers(book, [user(OWNER, 'owner1234', { role: 'owner' })]);
  seedSettings(book, { delivery_fee: '20', 'اسم المتجر': 'روز سويتس' });
  book.seed('العناصر', [
    ITEM_HEADERS,
    ['1', 'إكلير', '8', '10', '', '', '', 'قطعة', 'https://drive.google.com/thumbnail?id=a&sz=w900', '1', ''],
    ['2', 'كنافة كريمة', '3', '120', '', '', 'كنافة بالكريمة', 'كيلو', 'https://drive.google.com/thumbnail?id=b&sz=w900', '1', ''],
  ]);
  book.seed('التصنيفات', [
    CATEGORY_HEADERS,
    ['3', 'قسم الكنافة', '', '', '', '1'],
    ['8', 'شيكولاتة', '', '', '', '2'],
  ]);
  book.seed('العروض', [OFFER_HEADERS]);
  book.seed('الإعلانات', [AD_HEADERS]);
  const svc = loadService({ book });
  svc.book = book;
  const login = svc.run('login', { phone: OWNER, password: 'owner1234' });
  assert.equal(login.ok, true, `owner login failed: ${login.error}`);
  svc.ownerToken = login.token;
  const created = svc.run('assistantHandle', { action: 'assistant.key.create', token: svc.ownerToken });
  assert.equal(created.ok, true, `key.create failed: ${created.error}`);
  svc.assistantKey = created.key;
  return svc;
}

function call(svc, action, extra = {}) {
  return svc.run('assistantHandle', { action, assistantKey: svc.assistantKey, ...extra });
}

function itemRows(svc) {
  const sheet = svc.book.getSheetByName('العناصر');
  return sheet.data.slice(1).filter((row) => row && String(row[0]).trim() !== '');
}

test('من غير مفتاح: كل الأوامر بتترفض برسالة عربية', () => {
  const svc = service();
  for (const action of ['assistant.ping', 'assistant.items.find', 'assistant.item.save', 'assistant.item.delete.prepare', 'assistant.offer.save', 'assistant.ad.save']) {
    const result = svc.run('assistantHandle', { action });
    assert.equal(result.ok, false, action);
    assert.equal(result.code, 'auth', action);
    assert.match(result.error, /مفتاح مساعدي/);
  }
});

test('مفتاح غلط بيترفض ومش بيعمل أي حاجة', () => {
  const svc = service();
  const before = itemRows(svc).length;
  const result = svc.run('assistantHandle', { action: 'assistant.item.save', assistantKey: 'wrong', item: { name: 'تجربة', category: '8', price: '10' } });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'auth');
  assert.equal(itemRows(svc).length, before);
});

test('key.create محتاج توكن المالك، والمفتاح بيشتغل بعد كده، وkey.status بيوري إنه موجود', () => {
  const svc = service();
  const withoutOwner = svc.run('assistantHandle', { action: 'assistant.key.create' });
  assert.equal(withoutOwner.ok, false);
  assert.equal(withoutOwner.code, 'auth');
  const status = svc.run('assistantHandle', { action: 'assistant.key.status', token: svc.ownerToken });
  assert.equal(status.ok, true);
  assert.equal(status.exists, true);
  const ping = call(svc, 'assistant.ping');
  assert.equal(ping.ok, true, ping.error);
  assert.equal(ping.counts.items, 2);
});

test('ping بيرجّع أعداد المتجر وحدود الأوامر', () => {
  const svc = service();
  const ping = call(svc, 'assistant.ping');
  assert.equal(ping.ok, true);
  assert.equal(ping.counts.categories, 2);
  assert.equal(ping.counts.offers, 0);
  assert.equal(ping.limits.maxImagesPerItem, 4);
  assert.equal(ping.shop.name, 'روز سويتس');
});

test('items.find بيدور بالاسم وبالكود وبالقسم', () => {
  const svc = service();
  const byName = call(svc, 'assistant.items.find', { query: 'كنافه' });
  assert.equal(byName.ok, true);
  assert.equal(byName.count, 1);
  assert.equal(byName.items[0].code, '2');
  const byCode = call(svc, 'assistant.items.find', { query: '1' });
  assert.equal(byCode.count, 1);
  assert.equal(byCode.items[0].name, 'إكلير');
  const byCategory = call(svc, 'assistant.items.find', { category: 'شيكولاتة' });
  assert.equal(byCategory.count, 1);
  assert.equal(byCategory.items[0].code, '1');
});

test('إضافة صنف جديد: بيتكتب صف واحد بالكامل وبيرجع created', () => {
  const svc = service();
  const result = call(svc, 'assistant.item.save', { item: { name: 'كنافة مانجو', category: 'قسم الكنافة', price: '150', unit: 'كيلو', description: 'كنافة بالمانجو' } });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.action, 'created');
  const rows = itemRows(svc);
  assert.equal(rows.length, 3);
  const added = rows.find((row) => row[1] === 'كنافة مانجو');
  assert.ok(added, 'الصف الجديد مش موجود');
  assert.equal(added[2], '3', 'التصنيف بيتكتب بالكود');
  assert.equal(added[3], 150);
  assert.equal(added[7], 'كيلو');
  assert.equal(added[9], '1');
});

test('تعديل صنف موجود بيسيب باقي الأعمدة زي ما هي', () => {
  const svc = service();
  const result = call(svc, 'assistant.item.save', { item: { code: '2', name: 'كنافة كريمة', category: '3', price: '135' } });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.action, 'updated');
  const row = itemRows(svc).find((entry) => entry[0] === 2);
  assert.equal(row[3], 135);
  assert.equal(row[6], 'كنافة بالكريمة', 'الوصف القديم اتمسح');
  assert.equal(row[8], 'https://drive.google.com/thumbnail?id=b&sz=w900', 'الصورة القديمة اتمسحت');
});

test('أي مدخل غلط بيترفض قبل الكتابة: تصنيف مش موجود، سعر نص، وحدة غريبة', () => {
  const svc = service();
  const before = itemRows(svc).length;
  const badCategory = call(svc, 'assistant.item.save', { item: { name: 'صنف', category: 'قسم مش موجود', price: '10' } });
  assert.equal(badCategory.ok, false);
  assert.match(badCategory.error, /مفيش تصنيف/);
  const badPrice = call(svc, 'assistant.item.save', { item: { name: 'صنف', category: '8', price: 'عشرة' } });
  assert.equal(badPrice.ok, false);
  assert.match(badPrice.error, /السعر/);
  const badUnit = call(svc, 'assistant.item.save', { item: { name: 'صنف', category: '8', price: '10', unit: 'علبة' } });
  assert.equal(badUnit.ok, false);
  assert.match(badUnit.error, /الوحدة/);
  assert.equal(itemRows(svc).length, before, 'اتكتب صف رغم الرفض');
});

test('تعديل صنف مش موجود بيترفض بدل ما يعمل صنف جديد بالغلط', () => {
  const svc = service();
  const result = call(svc, 'assistant.item.save', { item: { code: '999', name: 'صنف', category: '8', price: '10' } });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'notfound');
});

test('المسح: مفيش مسح من غير تحضير، والاسم الغلط مش بيمسح، والصح بيمسح ويحفظ نسخة', () => {
  const svc = service();
  const direct = call(svc, 'assistant.item.delete.confirm', { confirmToken: 'x', name: 'إكلير' });
  assert.equal(direct.ok, false);
  assert.equal(direct.code, 'confirm_expired');

  const prepared = call(svc, 'assistant.item.delete.prepare', { code: '1' });
  assert.equal(prepared.ok, true, prepared.error);
  assert.equal(prepared.confirm.mustSay, 'إكلير');
  assert.equal(prepared.confirm.expiresInSec, 600);

  const wrongName = call(svc, 'assistant.item.delete.confirm', { confirmToken: prepared.confirm.token, name: 'كنافة' });
  assert.equal(wrongName.ok, false);
  assert.equal(wrongName.code, 'confirm_mismatch');
  assert.equal(itemRows(svc).length, 2, 'اتمسح صنف بالاسم الغلط');

  const done = call(svc, 'assistant.item.delete.confirm', { confirmToken: prepared.confirm.token, name: 'إكلير' });
  assert.equal(done.ok, true, done.error);
  assert.equal(done.deleted.code, '1');
  assert.equal(itemRows(svc).length, 1);
  const backup = svc.book.getSheetByName('نسخة احتياطية - العناصر');
  assert.ok(backup && backup.data.length >= 2, 'مفيش نسخة احتياطية');

  const again = call(svc, 'assistant.item.delete.confirm', { confirmToken: prepared.confirm.token, name: 'إكلير' });
  assert.equal(again.ok, false, 'الرمز اشتغل مرتين');
  assert.equal(again.code, 'confirm_expired');
});

test('العرض: نسبة أكبر من ١٠٠ بتترفض، والعرض الصح بيتكتب', () => {
  const svc = service();
  const tooBig = call(svc, 'assistant.offer.save', { offer: { name: 'خصم', kind: 'percent', value: '150', scope: 'all' } });
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.error, /١٠٠/);

  const ok = call(svc, 'assistant.offer.save', { offer: { name: 'خصم ١٠٪ على الكنافة', kind: 'percent', value: '10', scope: 'item', target: '2' } });
  assert.equal(ok.ok, true, ok.error);
  assert.equal(ok.action, 'created');
  const offers = svc.book.getSheetByName('العروض');
  assert.equal(offers.data.length, 2);
  assert.equal(String(offers.data[1][1]), 'خصم ١٠٪ على الكنافة');
  assert.equal(String(offers.data[1][4]), 'item');
  assert.equal(String(offers.data[1][5]), '2');
});

test('الإعلان: نص فاضي أو رابط مش http بيترفض، والصح بيتكتب', () => {
  const svc = service();
  const empty = call(svc, 'assistant.ad.save', { ad: { text: '  ' } });
  assert.equal(empty.ok, false);
  const badLink = call(svc, 'assistant.ad.save', { ad: { text: 'منتج جديد', imageUrl: 'data:image/jpeg;base64,xxx' } });
  assert.equal(badLink.ok, false);
  assert.match(badLink.error, /http/);
  const ok = call(svc, 'assistant.ad.save', { ad: { text: 'وصل كوفرينا وورم', imageUrl: 'https://drive.google.com/thumbnail?id=c&sz=w900' } });
  assert.equal(ok.ok, true, ok.error);
  assert.equal(svc.book.getSheetByName('الإعلانات').data.length, 2);
});

test('الأوامر المجهولة بترجع رسالة فيها الأوامر المتاحة', () => {
  const svc = service();
  const result = call(svc, 'assistant.nope');
  assert.equal(result.ok, false);
  assert.equal(result.code, 'unknown');
  assert.match(result.error, /items.find/);
});

test('الطلب من المسار القديم لسه شغال زي ما هو (تطبيق المالك)', () => {
  const svc = service();
  const viaApp = svc.run('itemsSave', { token: svc.ownerToken, item: { name: 'صنف من التطبيق', category: '8', price: '20' } });
  assert.equal(viaApp.ok, true, viaApp.error);
  assert.equal(itemRows(svc).length, 3);
});
