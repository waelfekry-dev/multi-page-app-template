/**
 * خدمة المستخدمين: تسجيل ودخول حقيقي عبر ورقة «بيانات المتجر - عربي».
 * الخطوات في apps-script/README.md.
 * كلمات السر تتخزن مُهشّرة (SHA-256 + salt لكل مستخدم) ولا ترجع للمتصفح أبداً.
 */

var SPREADSHEET_ID = '17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw';
var SHEET_NAME = 'المستخدمين';
var HEADERS = ['phone', 'name', 'role', 'password_hash', 'salt', 'created_at', 'status', 'failed_attempts', 'city', 'address'];
var MAX_ATTEMPTS = 5;

function doGet(e) { return handle(e, (e && e.parameter) || {}); }

function doPost(e) {
  var body = {};
  try { body = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {}; } catch (err) { body = {}; }
  var params = {};
  var p = (e && e.parameter) || {};
  for (var k in p) params[k] = p[k];
  for (var b in body) params[b] = body[b];
  return handle(e, params);
}

function handle(e, params) {
  var action = String(params.action || '');
  var result;
  try {
    if (action === 'signup') result = signup(params);
    // تطبيق المالك بينادي ownerLogin: بنقبله كاسم بديل لنفس تسجيل الدخول.
    else if (action === 'login' || action === 'ownerLogin' || action === 'owner.login') result = login(params);
    else if (action === 'setPassword') result = setPassword(params);
    else if (action === 'listUsers' || action === 'users.list' || action === 'users' || action === 'listusers' || action === 'getUsers') result = listUsers(params);
    else if (action === 'orders.list' || action === 'orders' || action === 'listOrders') result = listOrders(params);
    else if (action === 'catalog' || action === 'catalog.all') result = catalogSlice('all', params);
    else if (action === 'items.list' || action === 'items' || action === 'products.list' || action === 'products' || action === 'listItems') result = catalogSlice('items', params);
    else if (action === 'categories.list' || action === 'categories' || action === 'listCategories') result = catalogSlice('categories', params);
    else if (action === 'offers.list' || action === 'offers' || action === 'listOffers') result = catalogSlice('offers', params);
    else if (action === 'ads.list' || action === 'ads' || action === 'listAds') result = catalogSlice('ads', params);
    else if (action === 'settings.get' || action === 'settings' || action === 'getSettings' || action === 'store.settings') result = catalogSlice('settings', params);
    else if (action === 'myOrders') result = myOrders(params);
    else if (action === 'myNotifications') result = myNotifications(params);
    else if (action === 'createOrder') result = createOrder(params);
    else if (action === 'createFeedback') result = createFeedback(params);
    else if (action === 'setupFeedback' || action === 'setup.feedback') result = setupFeedback(params);
    else if (action === 'listFeedback') result = listFeedback(params);
    else if (action === 'session.whoami') result = sessionWhoami(params);
    // تحديث بيانات الحساب من صفحة «تعديل البيانات الشخصية».
    else if (action === 'updateProfile' || action === 'profile.update') result = updateProfile(params);
    else result = { ok: false, error: 'الخدمة مافيهاش الطلب ده. حدّث التطبيق لأحدث نسخة.' };
  } catch (err) {
    result = { ok: false, error: 'خطأ في الخدمة: ' + err };
  }
  var json = JSON.stringify(result);
  var callback = params.callback;
  if (callback && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

// تسجيل طلب جديد في تبويب «الطلبات»: صف لكل صنف في الطلب.
var ORDERS_SHEET = 'الطلبات';
var DUPLICATE_WINDOW_MS = 10 * 60 * 1000; // نفس الكود + نفس الموبايل خلال 10 دقايق = تكرار
var ORDER_HEADERS = ['الكود', 'التاريخ', 'اسم العميل', 'هاتف العميل', 'المدينة', 'العنوان', 'الدفع', 'الحالة',
  'كود الصنف', 'اسم الصنف', 'سعر الصنف', 'الكمية', 'هاتف المندوب', 'اسم المندوب', 'خط سير المندوب',
  'رقم التحويل', 'رابط الإيصال'];

function ordersSheet() {
  var book = bookOf();
  var tab = book.getSheetByName(ORDERS_SHEET);
  if (!tab) {
    tab = book.insertSheet(ORDERS_SHEET);
    tab.appendRow(ORDER_HEADERS);
  }
  if (tab.getLastRow() === 0) tab.appendRow(ORDER_HEADERS);
  ensureOrderColumns(tab);
  return tab;
}

// بيضيف أي عمود جديد في ORDER_HEADERS لصف العناوين من غير ما يلمس بيانات موجودة.
function ensureOrderColumns(tab) {
  var width = Math.max(tab.getLastColumn(), 1);
  var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
  var missing = ORDER_HEADERS.filter(function (name) { return header.indexOf(name) < 0; });
  if (!missing.length) return;
  tab.getRange(1, width + 1, 1, missing.length).setValues([missing]);
}

function createOrder(params) {
  var id = String(params.id || '').trim();
  var items = [];
  try { items = JSON.parse(String(params.items || '[]')); } catch (err) { items = []; }
  if (!id) return { ok: false, error: 'الطلب بلا كود.' };
  if (!items || !items.length) return { ok: false, error: 'الطلب بلا أصناف.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الشيت مشغول، حاول تاني.' }; }
  try {
    var tab = ordersSheet();
    // نفس الطلب ميتسجلش مرتين: نفس الكود + نفس رقم الموبايل + خلال 10 دقايق بس.
    // أي حاجة غير كده تتسجل عادي، عشان أكواد الطلبات ممكن تتكرر بين زباين.
    var last = tab.getLastRow();
    if (last > 1) {
      var existing = tab.getRange(2, 1, last - 1, ORDER_HEADERS.length).getValues();
      var incomingPhone = normalizePhone(params.customer_phone);
      var nowMs = new Date().getTime();
      for (var i = 0; i < existing.length; i += 1) {
        var row = existing[i];
        if (String(row[0]).trim() !== id) continue;
        if (normalizePhone(row[3]) !== incomingPhone) continue;
        var when = row[1] instanceof Date ? row[1].getTime() : Date.parse(String(row[1]));
        if (!isFinite(when)) continue;
        if (Math.abs(nowMs - when) <= DUPLICATE_WINDOW_MS) return { ok: true, id: id, rows: 0, duplicate: true };
      }
    }
    var receiptUrl = saveReceipt(params.receipt_data, params.receipt_name, id);
    var rows = items.map(function (item) {
      return [
        id,
        String(params.created_at || new Date().toISOString()),
        String(params.customer_name || ''),
        String(params.customer_phone || ''),
        String(params.city || ''),
        String(params.address || '') + (params.notes ? ' — ملاحظات: ' + params.notes : ''),
        String(params.payment || 'cod'),
        'new',
        String(item.id || ''),
        String(item.name || ''),
        String(item.price == null ? '' : item.price),
        String(item.qty == null ? 1 : item.qty),
        '',
        '',
        '',
        String(params.transfer_number || ''),
        String(receiptUrl || params.receipt_url || '')
      ];
    });
    // تنسيق نصي عشان رقم الموبايل يحتفظ بالصفر الأول.
    var range = tab.getRange(tab.getLastRow() + 1, 1, rows.length, ORDER_HEADERS.length);
    range.setNumberFormat('@');
    range.setValues(rows);
    return { ok: true, id: id, rows: rows.length };
  } catch (err) {
    return { ok: false, error: 'تعذر تسجيل الطلب: ' + err };
  } finally {
    lock.releaseLock();
  }
}

function sheet() {
  var book = null;
  try { book = SpreadsheetApp.getActiveSpreadsheet(); } catch (err) { book = null; }
  if (!book) book = SpreadsheetApp.openById(SPREADSHEET_ID);
  var tab = book.getSheetByName(SHEET_NAME);
  if (!tab) {
    tab = book.insertSheet(SHEET_NAME);
    tab.appendRow(HEADERS);
  }
  if (tab.getLastRow() === 0) tab.appendRow(HEADERS);
  ensureUserColumns(tab);
  return tab;
}

// بيضيف أي عمود جديد في HEADERS لصف العناوين من غير ما يلمس بيانات موجودة.
function ensureUserColumns(tab) {
  var width = Math.max(tab.getLastColumn(), 1);
  var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
  var missing = HEADERS.filter(function (name) { return header.indexOf(name) < 0; });
  if (!missing.length) return;
  tab.getRange(1, width + 1, 1, missing.length).setValues([missing]);
}

function rows() {
  var tab = sheet();
  var last = tab.getLastRow();
  if (last < 2) return [];
  var width = Math.max(tab.getLastColumn(), HEADERS.length);
  var values = tab.getRange(2, 1, last - 1, width).getValues();
  var out = [];
  for (var i = 0; i < values.length; i += 1) {
    var row = values[i];
    if (!row[0]) continue;
    var rawPhone = String(row[0]).trim();
    if (/^1[0-9]{9}$/.test(rawPhone)) rawPhone = '0' + rawPhone;
    out.push({ rowIndex: i + 2, phone: rawPhone, name: String(row[1] || ''), role: String(row[2] || 'customer'),
      hash: String(row[3] || ''), salt: String(row[4] || ''), created_at: String(row[5] || ''),
      status: String(row[6] || 'active'), attempts: Number(row[7] || 0),
      city: String(row[8] || ''), address: String(row[9] || '') });
  }
  return out;
}

function normalizePhone(phone) { return String(phone == null ? '' : phone).replace(/[^0-9]/g, ''); }
function validPhone(phone) { return /^01[0125][0-9]{8}$/.test(phone); }

function findUser(phone) {
  var list = rows();
  var clean = normalizePhone(phone);
  for (var i = 0; i < list.length; i += 1) if (list[i].phone === clean) return list[i];
  return null;
}

function hash(password, salt) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + password, Utilities.Charset.UTF_8);
  return digest.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function makeSalt() { return Utilities.getUuid().replace(/-/g, ''); }

function writeRow(user) {
  var range = sheet().getRange(user.rowIndex, 1, 1, HEADERS.length);
  range.setNumberFormat('@');
  range.setValues([[
    user.phone, user.name, user.role, user.hash, user.salt, user.created_at, user.status, user.attempts,
    String(user.city || ''), String(user.address || ''),
  ]]);
}

// تحديث بيانات الحساب من الموقع: الاسم والمدينة والعنوان (والرقم لو اتغيّر).
function updateProfile(params) {
  var phone = phoneFromToken(params.token);
  if (!phone) return { ok: false, field: 'session', error: 'الجلسة انتهت. سجّل الدخول تاني.' };
  var name = String(params.name == null ? '' : params.name).trim();
  var city = String(params.city == null ? '' : params.city).trim();
  var address = String(params.address == null ? '' : params.address).trim();
  var newPhone = normalizePhone(params.phone || phone);
  if (name.length < 2) return { ok: false, field: 'name', error: 'الاسم قصير جداً.' };
  if (!validPhone(newPhone)) return { ok: false, field: 'phone', error: 'رقم الهاتف غير صحيح (11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015).' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الشيت مشغول، حاول تاني.' }; }
  try {
    var user = findUser(phone);
    if (!user) return { ok: false, field: 'session', error: 'الحساب مش موجود. سجّل الدخول تاني.' };
    var phoneNote = '';
    if (newPhone !== user.phone) {
      // رقم حساب المالك مقفول: بنسيب الرقم زي ما هو ونكمّل حفظ الاسم والمدينة والعنوان.
      if (isOwnerPhone(user.phone) || isOwnerPhone(newPhone)) {
        newPhone = user.phone;
        phoneNote = 'رقم حساب المالك مايتغيّرش من هنا، وباقي البيانات اتحفظت.';
      }
      if (findUser(newPhone)) return { ok: false, field: 'phone', error: 'الرقم ده مسجل بالفعل.' };
    }
    if (newPhone !== user.phone) {
      var tab = sheet();
      var clear = tab.getRange(user.rowIndex, 1, 1, HEADERS.length);
      clear.setNumberFormat('@');
      clear.setValues([['', '', '', '', '', '', '', '', '', '']]);
      user.phone = newPhone;
      user.rowIndex = Math.max(tab.getLastRow() + 1, 2);
    }
    user.name = name;
    user.city = city;
    user.address = address;
    writeRow(user);
    var saved = { ok: true, user: { phone: user.phone, name: user.name, role: user.role, city: user.city, address: user.address } };
    if (phoneNote) saved.note = phoneNote;
    return saved;
  } catch (err) {
    return { ok: false, error: 'تعذر حفظ البيانات: ' + err };
  } finally { lock.releaseLock(); }
}

function appendUser(user) {
  var tab = sheet();
  var rowIndex = Math.max(tab.getLastRow() + 1, 2);
  var range = tab.getRange(rowIndex, 1, 1, HEADERS.length);
  range.setNumberFormat('@');
  range.setValues([[user.phone, user.name, user.role, user.hash, user.salt, user.created_at, user.status, user.attempts, '', '']]);
}

function signup(params) {
  var phone = normalizePhone(params.phone);
  var name = String(params.name || '').trim();
  var password = String(params.password || '');
  if (!validPhone(phone)) return { ok: false, field: 'phone', error: 'رقم الموبايل لازم 11 رقماً ويبدأ بـ 010 أو 011 أو 012 أو 015.' };
  if (name.length < 2) return { ok: false, field: 'name', error: 'اكتب اسمك (حرفين على الأقل).' };
  if (password.length < 4) return { ok: false, field: 'password', error: 'كلمة السر قصيرة (4 أحرف على الأقل).' };
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (findUser(phone)) return { ok: false, field: 'phone', error: 'الرقم مسجل بالفعل.' };
    var salt = makeSalt();
    appendUser({ phone: phone, name: name, role: 'customer', hash: hash(password, salt), salt: salt,
      created_at: new Date().toISOString(), status: 'active', attempts: 0 });
    return { ok: true, user: { phone: phone, name: name, role: 'customer' } };
  } finally { lock.releaseLock(); }
}

function login(params) {
  var phone = normalizePhone(params.phone);
  var password = String(params.password || '');
  var wantsOwner = String(params.action || '') === 'ownerLogin' || String(params.action || '') === 'owner.login';
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var user = findUser(phone);
    if (wantsOwner && !isOwnerPhone(phone)) {
      var ownerPhone = ownerPhoneNumber();
      return { ok: false, field: 'phone', error: 'الرقم ده مش حساب المالك. ادخل برقم المحل' + (ownerPhone ? ': ' + ownerPhone : '.') };
    }
    if (!user) return { ok: false, field: 'phone', error: 'الرقم غير مسجل في التطبيق.' };
    if (user.status !== 'active') return { ok: false, field: 'phone', error: 'الحساب موقوف. كلّم صاحب المحل.' };
    if (user.attempts >= MAX_ATTEMPTS) return { ok: false, field: 'phone', error: 'محاولات كثيرة. جرّب بعد شوية.' };
    if (user.hash !== hash(password, user.salt)) {
      user.attempts = user.attempts + 1;
      writeRow(user);
      return { ok: false, field: 'password', error: 'كلمة السر غير صحيحة.' };
    }
    if (user.attempts > 0) { user.attempts = 0; writeRow(user); }
    return { ok: true, token: issueToken(user.phone), user: { phone: user.phone, name: user.name, role: user.role } };
  } finally { lock.releaseLock(); }
}

function setPassword(params) {
  var phone = normalizePhone(params.phone);
  var current = String(params.current || '');
  var next = String(params.next || '');
  if (next.length < 4) return { ok: false, field: 'password', error: 'كلمة السر قصيرة (4 أحرف على الأقل).' };
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var user = findUser(phone);
    if (!user) return { ok: false, field: 'phone', error: 'الرقم غير مسجل في التطبيق.' };
    var allowed = user.hash === hash(current, user.salt) || checkOwnerPinHash(params).ok;
    if (!allowed) return { ok: false, field: 'current', error: 'كلمة السر الحالية غير صحيحة.' };
    user.salt = makeSalt();
    user.hash = hash(next, user.salt);
    user.attempts = 0;
    writeRow(user);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

// رمز المالك: السيرفر بيحفظ هاش رمز الـPIN اللي المالك بيدخله في باب المالك (SHA-256)،
// والصفحة بتحسب نفس الهاش وتبعته. مفيش رمز صريح في أي كود بيوصل للمتصفح.
var MAX_OWNER_FAILS = 5;
var OWNER_LOCK_MINUTES = 15;

function ownerPinHash() { return PropertiesService.getScriptProperties().getProperty('OWNER_PIN_HASH') || ''; }

function ownerLockedUntil() { return Number(PropertiesService.getScriptProperties().getProperty('OWNER_LOCK_UNTIL') || 0); }
function ownerFails() { return Number(PropertiesService.getScriptProperties().getProperty('OWNER_FAILS') || 0); }

function registerOwnerPin(params) {
  var incoming = String(params.pinHash || '').trim();
  if (!/^[0-9a-f]{16,128}$/i.test(incoming)) return { ok: false, error: 'هاش غير صحيح.' };
  var stored = ownerPinHash();
  if (stored) return { ok: true, already: true };
  PropertiesService.getScriptProperties().setProperty('OWNER_PIN_HASH', incoming.toLowerCase());
  return { ok: true, already: false };
}

function checkOwnerPinHash(params) {
  var props = PropertiesService.getScriptProperties();
  var lockedUntil = ownerLockedUntil();
  if (lockedUntil > Date.now()) return { ok: false, error: 'محاولات كثيرة. حاول بعد شوية.' };
  var stored = ownerPinHash();
  if (!stored) return { ok: false, error: 'رمز المالك مش متسجل بعد.' };
  var incoming = String(params.pinHash || '').trim().toLowerCase();
  if (incoming && incoming === stored) {
    props.setProperty('OWNER_FAILS', '0');
    return { ok: true };
  }
  var fails = ownerFails() + 1;
  if (fails >= MAX_OWNER_FAILS) {
    props.setProperty('OWNER_FAILS', '0');
    props.setProperty('OWNER_LOCK_UNTIL', String(Date.now() + OWNER_LOCK_MINUTES * 60 * 1000));
    return { ok: false, error: 'محاولات كثيرة. الباب مقفول ربع ساعة.' };
  }
  props.setProperty('OWNER_FAILS', String(fails));
  return { ok: false, error: 'رمز المالك غير صحيح.' };
}

// أرقام المالك: تقدر تدخل برمز المالك، أو بتوكن جلسة اتعمل بتسجيل دخول رقم المالك
// (نفس الحساب اللي بيدخل بيه المتجر) — عشان ما يحتاجش يكتب رمز تاني.
var OWNER_PHONES = ['01027478579'];

// رقم المحل اللي بيتعرض في الرسائل (أول رقم في قائمة أرقام المالك).
function ownerPhoneNumber() {
  var extra = PropertiesService.getScriptProperties().getProperty('OWNER_PHONES') || '';
  var list = extra ? extra.split(',') : OWNER_PHONES;
  return String(list[0] || '').trim();
}

// ---------- أسماء بديلة لتطبيق المالك ----------
// تطبيق المالك بينادي أسماء زي users.list / items.list / offers.list… فبنقبلها كلها
// ونرجّع نفس الشكل، عشان يشتغل من غير ما يحتاج تحديث.
var CATALOG_URL = 'https://script.google.com/macros/s/AKfycbwOyPUIAkYYDoHBXk7xQOrtvqbVWdb7NSmu-QSaflAN_R9t9hWDslJtEmMelJnkOLeU/exec';

function catalogPayload() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('catalog:payload');
  if (hit) {
    try { return JSON.parse(hit); } catch (err) { /* نكمل ونجيبه من جديد */ }
  }
  var response = UrlFetchApp.fetch(CATALOG_URL + '?action=public.catalog', { muteHttpExceptions: true });
  var text = response.getContentText();
  var payload = JSON.parse(text);
  if (!payload || payload.ok !== true) return null;
  try { cache.put('catalog:payload', text, 60); } catch (err) { /* الكاش اختياري */ }
  return payload;
}

// بيرجّع جزء من الكتالوج: items / categories / offers / ads / settings / all
function catalogSlice(key, params) {
  var payload = catalogPayload();
  if (!payload) return { ok: false, error: 'تعذر قراءة كتالوج المتجر دلوقتي. حاول تاني.' };
  var data = payload.data || {};
  if (key === 'all') return { ok: true, data: data };
  var value = data[key];
  if (value === undefined || value === null) return { ok: false, error: 'مفيش بيانات ' + key + ' في الكتالوج.' };
  var out = { ok: true };
  out[key] = value;
  return out;
}

// قايمة الطلبات للمالك (كل الصفوف في تبويب الطلبات).
function listOrders(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var tab = ordersSheet();
  var last = tab.getLastRow();
  if (last < 2) return { ok: true, orders: [] };
  var width = Math.max(tab.getLastColumn(), ORDER_HEADERS.length);
  var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
  var values = tab.getRange(2, 1, last - 1, width).getValues();
  var orders = values.map(function (row) {
    var obj = {};
    header.forEach(function (name, index) { if (name) obj[name] = row[index]; });
    return obj;
  });
  return { ok: true, orders: orders };
}

function isOwnerPhone(phone) {
  var clean = normalizePhone(phone);
  if (!clean) return false;
  var extra = PropertiesService.getScriptProperties().getProperty('OWNER_PHONES') || '';
  var list = extra ? extra.split(',') : OWNER_PHONES;
  for (var i = 0; i < list.length; i += 1) {
    if (normalizePhone(list[i]) === clean) return true;
  }
  return false;
}

// بوابة المالك: رمز المالك (pinHash) أو توكن جلسة صاحبه رقم من أرقام المالك.
function ownerGate(params) {
  var token = String(params.token || '').trim();
  if (token) {
    var phone = phoneFromToken(token);
    if (phone && isOwnerPhone(phone)) return { ok: true, via: 'token' };
  }
  var gate = checkOwnerPinHash(params);
  if (gate.ok) return { ok: true, via: 'pin' };
  return { ok: false, error: gate.error || 'رمز المالك غير صحيح.' };
}

function listUsers(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  return { ok: true, users: rows().map(function (u) {
    return { phone: u.phone, name: u.name, role: u.role, created_at: u.created_at, status: u.status };
  }) };
}

function setOwnerCode(code) {
  var clean = String(code || '').trim();
  if (clean.length < 4) throw new Error('الرمز قصير');
  PropertiesService.getScriptProperties().setProperty('OWNER_CODE', clean);
  return 'تم حفظ رمز المالك';
}

function ownerCode() { return PropertiesService.getScriptProperties().getProperty('OWNER_CODE') || ''; }

// ---------- جلسات وطلبات وإشعارات العميل ----------
var TOKEN_HOURS = 12;

function issueToken(phone) {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('tok:' + token, String(phone), TOKEN_HOURS * 3600);
  return token;
}

function phoneFromToken(token) {
  var clean = String(token || '').trim();
  if (!clean) return '';
  var phone = CacheService.getScriptCache().get('tok:' + clean);
  return phone ? String(phone) : '';
}

// مين صاحب التوكن ده: بيرجع بيانات المستخدم الحقيقية من تبويب «المستخدمين» (الدور والحالة).
function sessionWhoami(params) {
  var phone = phoneFromToken(params.token);
  if (!phone) return { ok: false, error: 'الجلسة انتهت. سجّل الدخول تاني.' };
  var user = findUser(phone);
  if (!user) return { ok: false, error: 'الجلسة انتهت. سجّل الدخول تاني.' };
  return { ok: true, user: { phone: user.phone, name: user.name, role: user.role, status: user.status } };
}

function bookOf() {
  var book = null;
  try { book = SpreadsheetApp.getActiveSpreadsheet(); } catch (err) { book = null; }
  if (!book) book = SpreadsheetApp.openById(SPREADSHEET_ID);
  return book;
}

function settingsMap() {
  var tab = bookOf().getSheetByName('الإعدادات');
  if (!tab || tab.getLastRow() < 2) return {};
  var width = Math.min(2, tab.getLastColumn());
  var values = tab.getRange(2, 1, tab.getLastRow() - 1, width).getValues();
  var map = {};
  values.forEach(function (row) {
    var key = String(row[0] || '').trim();
    var value = String(row[1] || '').trim();
    if (key) map[key] = value;
  });
  return map;
}

function driverPhone() {
  var settings = settingsMap();
  var raw = String(settings['رقم المندوب'] || settings['driver_phone'] || '').replace(/[^0-9+]/g, '');
  return raw.length >= 8 ? raw : '';
}

// الحالة في الشيت ممكن تتكتب عربي أو إنجليزي — بنطبعها للمفتاح اللي التطبيق بيفهمه.
function normalizeStatus(value) {
  var raw = String(value || '').trim();
  if (!raw) return 'new';
  var map = {
    'new': 'new', 'جديد': 'new', 'تم استلام الطلب': 'new',
    'preparing': 'preparing', 'قيد التجهيز': 'preparing', 'جاري التجهيز': 'preparing', 'تحت التجهيز': 'preparing',
    'delivering': 'delivering', 'في الطريق': 'delivering', 'خرج للتوصيل': 'delivering', 'مع المندوب': 'delivering', 'تم التسليم للمندوب': 'delivering',
    'delivered': 'delivered', 'تم التسليم': 'delivered', 'تم التوصيل': 'delivered', 'تم التسليم للعميل': 'delivered'
  };
  return map[raw] || raw;
}

function myOrders(params) {
  var phone = phoneFromToken(params.token);
  if (!phone) return { ok: false, error: 'الجلسة انتهت. سجّل الدخول تاني.' };
  var tab = bookOf().getSheetByName('الطلبات');
  if (!tab || tab.getLastRow() < 2) return { ok: true, orders: [] };
  var width = tab.getLastColumn();
  var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
  var index = function (names) {
    for (var i = 0; i < names.length; i += 1) {
      var at = header.indexOf(names[i]);
      if (at >= 0) return at;
    }
    return -1;
  };
  var col = {
    id: index(['id', 'الكود']), created: index(['created_at', 'التاريخ']),
    name: index(['customer_name', 'اسم العميل']), phone: index(['customer_phone', 'هاتف العميل', 'رقم العميل']),
    city: index(['city', 'المدينة']), address: index(['address', 'العنوان']),
    payment: index(['payment', 'الدفع']), status: index(['status', 'الحالة']),
    itemId: index(['item_id', 'كود الصنف']), itemName: index(['item_name', 'اسم الصنف']),
    itemPrice: index(['item_price', 'سعر الصنف']), itemQty: index(['item_qty', 'الكمية']),
    driver: index(['driver_phone', 'هاتف المندوب', 'رقم المندوب']),
    courier: index(['courier_name', 'اسم المندوب']),
    courierRoute: index(['courier_route', 'خط سير المندوب', 'خط السير', 'منطقة المندوب']),
  };
  if (col.phone < 0) return { ok: false, error: 'عمود رقم العميل ناقص في تبويب الطلبات.' };
  var rows = tab.getRange(2, 1, tab.getLastRow() - 1, width).getValues();
  var byId = {};
  rows.forEach(function (row) {
    var rowPhone = normalizePhone(row[col.phone]);
    if (!rowPhone || rowPhone !== phone) return;
    var id = String(row[col.id] || '').trim();
    if (!id) return;
    if (!byId[id]) {
      byId[id] = {
        id: id, createdAt: String(row[col.created] || ''), status: normalizeStatus(row[col.status]),
        payment: String(row[col.payment] || 'cash'),
        address: { name: String(row[col.name] || ''), phone: rowPhone, city: String(row[col.city] || ''), address: String(row[col.address] || '') },
        driverPhone: col.driver >= 0 ? String(row[col.driver] || '').replace(/[^0-9+]/g, '') : '',
        courierName: col.courier >= 0 ? String(row[col.courier] || '').trim() : '',
        courierRoute: col.courierRoute >= 0 ? String(row[col.courierRoute] || '').trim() : '',
        items: [],
      };
    }
    var itemName = String(row[col.itemName] || '').trim();
    if (itemName) byId[id].items.push({ id: String(row[col.itemId] || ''), name: itemName, price: Number(row[col.itemPrice] || 0), qty: Number(row[col.itemQty] || 1) });
  });
  var list = Object.keys(byId).map(function (id) { return byId[id]; });
  return { ok: true, orders: list };
}

function myNotifications(params) {
  var result = myOrders(params);
  if (!result.ok) return result;
  var labels = { new: 'تم استلام الطلب', preparing: 'طلبك قيد التجهيز', delivering: 'طلبك في الطريق', delivered: 'تم تسليم الطلب' };
  var list = result.orders.map(function (order) {
    var out = order.status === 'delivering';
    var courier = String(order.courierName || '');
    var courierPhone = String(order.driverPhone || '');
    var courierRoute = String(order.courierRoute || '');
    return {
      id: 'n-' + order.id, type: 'order', orderId: order.id,
      title: out ? 'المندوب خد طلبك وهو في الطريق' : (labels[order.status] || 'تحديث على الطلب'),
      text: 'طلب ' + order.id,
      courierName: courier, courierPhone: courierPhone, courierRoute: courierRoute,
      driverPhone: courierPhone, createdAt: order.createdAt,
    };
  });
  return { ok: true, notifications: list };
}


// حفظ صورة إيصال التحويل في Drive بتاع صاحب المحل ويرجّع رابطها.
function saveReceipt(dataUrl, name, orderId) {
  var raw = String(dataUrl || '');
  if (!raw) return '';
  var match = raw.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return '';
  try {
    var folderName = 'إيصالات الطلبات';
    var it = DriveApp.getFoldersByName(folderName);
    var folder = it.hasNext() ? it.next() : DriveApp.createFolder(folderName);
    var blob = Utilities.newBlob(Utilities.base64Decode(match[2]), match[1], (name || ('receipt-' + orderId + '.jpg')));
    var file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return file.getUrl();
  } catch (err) {
    return '';
  }
}

// شكاوى واقتراحات العملاء في تبويب «الشكاوى والاقتراحات».
var FEEDBACK_SHEET = 'الشكاوى والاقتراحات';
var FEEDBACK_HEADERS = ['التاريخ', 'النوع', 'الاسم', 'الموبايل', 'النص'];

// بيعمل التبويب بالعناوين لو مش موجود، أو لو موجود وفاضي. بيرجّع التبويب وهل كان جديد.
function ensureFeedbackSheet() {
  var book = null;
  try { book = SpreadsheetApp.getActiveSpreadsheet(); } catch (err) { book = null; }
  if (!book) book = SpreadsheetApp.openById(SPREADSHEET_ID);
  var tab = book.getSheetByName(FEEDBACK_SHEET);
  if (!tab) {
    tab = book.insertSheet(FEEDBACK_SHEET);
    tab.appendRow(FEEDBACK_HEADERS);
    return { tab: tab, created: true };
  }
  if (tab.getLastRow() === 0) {
    tab.appendRow(FEEDBACK_HEADERS);
    return { tab: tab, created: true };
  }
  return { tab: tab, created: false };
}

// المسار الاحتياطي: أول رسالة بتعمل التبويب لوحده لو محدش شغّل الإعداد.
function feedbackSheet() {
  return ensureFeedbackSheet().tab;
}

// إجراء إعداد صريح: يتشغّل من صفحة الإعداد في التطبيق عشان التبويب يبقى موجود بالعناوين قبل أول رسالة.
function setupFeedback(params) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الشيت مشغول، حاول تاني.' }; }
  try {
    var result = ensureFeedbackSheet();
    return { ok: true, sheet: FEEDBACK_SHEET, created: result.created, rows: result.tab.getLastRow(), headers: FEEDBACK_HEADERS };
  } catch (err) {
    return { ok: false, error: 'تعذر تجهيز التبويب: ' + err };
  } finally {
    lock.releaseLock();
  }
}

// قراءة الشكاوى لباب المالك بنفس تحقق رمز المالك (pinHash) اللي listUsers بيستخدمه. الأحدث الأول.
function listFeedback(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var tab = bookOf().getSheetByName(FEEDBACK_SHEET);
  if (!tab || tab.getLastRow() < 2) return { ok: true, count: 0, feedback: [] };
  var width = Math.max(tab.getLastColumn(), FEEDBACK_HEADERS.length);
  var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
  var index = function (names) {
    for (var i = 0; i < names.length; i += 1) {
      var at = header.indexOf(names[i]);
      if (at >= 0) return at;
    }
    return -1;
  };
  var col = {
    date: index(['التاريخ', 'date']),
    type: index(['النوع', 'type']),
    name: index(['الاسم', 'name']),
    phone: index(['الموبايل', 'الهاتف', 'phone']),
    text: index(['النص', 'text'])
  };
  var rows = tab.getRange(2, 1, tab.getLastRow() - 1, width).getValues();
  var list = [];
  rows.forEach(function (row, at) {
    var text = col.text >= 0 ? String(row[col.text] || '').trim() : '';
    var phone = col.phone >= 0 ? String(row[col.phone] || '').trim() : '';
    if (!text && !phone) return;
    list.push({
      date: col.date >= 0 ? String(row[col.date] || '').trim() : '',
      type: col.type >= 0 ? String(row[col.type] || '').trim() : '',
      name: col.name >= 0 ? String(row[col.name] || '').trim() : '',
      phone: phone,
      text: text,
      _at: at
    });
  });
  list.sort(function (a, b) {
    var da = Date.parse(a.date);
    var db = Date.parse(b.date);
    if (!isNaN(da) && !isNaN(db) && da !== db) return db - da;
    return b._at - a._at;
  });
  list = list.map(function (item) { delete item._at; return item; });
  return { ok: true, count: list.length, feedback: list };
}

function createFeedback(params) {
  var text = String(params.text || '').trim();
  if (text.length < 5) return { ok: false, error: 'نص الرسالة مطلوب.' };
  var type = String(params.type || '').trim();
  if (type !== 'شكوى' && type !== 'اقتراح') type = 'اقتراح';
  var phone = String(params.phone || '').replace(/[^0-9+]/g, '');
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الشيت مشغول، حاول تاني.' }; }
  try {
    var tab = feedbackSheet();
    tab.appendRow([
      String(params.created_at || new Date().toISOString()),
      type,
      String(params.name || ''),
      phone ? "'" + phone : '',
      text
    ]);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: 'تعذر تسجيل الرسالة: ' + err };
  } finally {
    lock.releaseLock();
  }
}

