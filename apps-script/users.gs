/**
 * خدمة المستخدمين: تسجيل ودخول حقيقي عبر ورقة «بيانات المتجر - عربي».
 * الخطوات في apps-script/README.md.
 * كلمات السر تتخزن مُهشّرة (SHA-256 + salt لكل مستخدم) ولا ترجع للمتصفح أبداً.
 */

var SPREADSHEET_ID = '17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw';
// بصمة البناء: سكربت النشر بيحط هنا بصمة الـcommit اللي اتنشر، والفحص بيتأكد إنها مطابقة.
var BUILD_ID = 'dev-local';
var SHEET_NAME = 'المستخدمين';
var HEADERS = ['phone', 'name', 'role', 'password_hash', 'salt', 'created_at', 'status', 'failed_attempts', 'city', 'address', 'lock_until', 'last_fail_at'];
var MAX_ATTEMPTS = 5;
// قفل قصير: ٦٠ ثانية بدل ١٥ دقيقة — القفل الطويل كان بيسمح بتعطيل حساب عميل بمجرد معرفة رقمه.
var LOGIN_LOCK_MS = 60 * 1000;

// ===== أدوات مشتركة =====
// أي نص بيتكتب في الشيت ومصدره العميل أو الكتالوج بيتسبق بـ' عشان ما يتحولش لمعادلة
// (حماية من حقن المعادلات: =IMPORTXML و HYPERLINK وأمثالها).
function cellText(value) {
  var text = String(value == null ? '' : value);
  if (/^[=+@\t\r]/.test(text)) return "'" + text;
  // السالب: رقم عادي زي -40 بيتكتب زي ما هو، وأي حاجة تانية زي -A1 بتتحول لنص.
  if (/^-/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) return "'" + text;
  return text;
}

// رسالة خطأ عامة للعميل، والتفاصيل الحقيقية في السجل بس.
function serviceError(err, fallback) {
  try { console.error(err && err.stack ? err.stack : err); } catch (ignore) { /* السجل اختياري */ }
  return { ok: false, error: fallback || 'حصل خطأ في الخدمة. حاول تاني.' };
}

function sessionExpired() {
  return { ok: false, code: 'session', sessionExpired: true, error: 'الجلسة انتهت. سجّل الدخول تاني.' };
}

function parseMoney(value) {
  var raw = String(value == null ? '' : value).replace(/[^0-9.]/g, '');
  if (!raw) return null;
  var num = Number(raw);
  return isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : null;
}

// حد أقصى للمعدل على مستوى الخدمة، مخزّن في خصائص السكربت.
// كل نافذة ليها مفتاح لوحده (rl:<scope>:<id>:<bucket>) فالمفتاح القديم بيسقط لوحده.
function rateLimit(scope, id, limit, windowSeconds) {
  // صاحب المحل مش بيتوقف أبدًا: أي حد معدل مربوط برقم المالك بيتخطى.
  try { if (isOwnerPhone(normalizePhone(id))) return { ok: true, owner: true }; } catch (ignore) { /* فحص اختياري */ }
  try {
    var props = PropertiesService.getScriptProperties();
    var bucket = Math.floor(Date.now() / (windowSeconds * 1000));
    var key = 'rl:' + scope + ':' + String(id || '-') + ':' + bucket;
    var current = Number(props.getProperty(key) || 0);
    if (current >= limit) return { ok: false };
    props.setProperty(key, String(current + 1));
    return { ok: true, left: limit - current - 1 };
  } catch (err) {
    // لو الخصائص مش متاحة منقفلش الخدمة على الناس؛ الحد طبقة إضافية مش الأساس.
    return { ok: true };
  }
}

// تنظيف دوري لمفاتيح الحدود القديمة عشان خصائص السكربت ما تتخنقش.
function pruneRateLimits() {
  try {
    var props = PropertiesService.getScriptProperties();
    var marker = Number(props.getProperty('rl:pruned') || 0);
    if (Date.now() - marker < 6 * 60 * 60 * 1000) return;
    props.setProperty('rl:pruned', String(Date.now()));
    var keys = props.getKeys();
    var nowBucketDay = Math.floor(Date.now() / 86400000);
    for (var i = 0; i < keys.length; i += 1) {
      var key = keys[i];
      if (key.indexOf('rl:') !== 0) continue;
      // مفتاح العلامة نفسه مش مفتاح حد: لو اتمسح التنظيف بيشتغل في كل طلب.
      if (key === 'rl:pruned') continue;
      var parts = key.split(':');
      var bucket = Number(parts[parts.length - 1]);
      // أي مفتاح عمره أكتر من يومين بيتشال.
      if (!isFinite(bucket) || bucket < nowBucketDay - 2) props.deleteProperty(key);
    }
  } catch (err) { /* التنظيف اختياري */ }
}

// الإجراءات المسموح بيها في الرابط (GET): قراءة كتالوج عامة بس.
// أي حاجة فيها توكن أو رمز أو كلمة سر لازم POST — الرابط بيتسجل في المتصفح والسجلات والـreferrer.
var GET_ACTIONS = {
  'catalog': 1, 'catalog.all': 1, 'items.list': 1, 'items': 1, 'products.list': 1, 'products': 1, 'listItems': 1,
  'categories.list': 1, 'categories': 1, 'listCategories': 1,
  'offers.list': 1, 'offers': 1, 'listOffers': 1, 'ads.list': 1, 'ads': 1, 'listAds': 1,
  'settings.get': 1, 'settings': 1, 'getSettings': 1, 'store.settings': 1,
  'header.get': 1, 'header': 1, 'getHeader': 1
};

function getNeedsPost(params) {
  var keys = ['token', 'pin', 'pinHash', 'pin_old', 'pinHash_old', 'password', 'current', 'next'];
  for (var i = 0; i < keys.length; i += 1) {
    if (params[keys[i]]) return true;
  }
  return false;
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  // صفحة معاينة الهيدر: نفس ملف الرسم اللي المتجر بيستخدمه، متقدّمة من نفس الخدمة
  // (مش محتاجة GitHub Pages). بتاخد الإعدادات من ?settings=<json> أو من postMessage.
  if (String(params.page || '') === 'header-render') {
    return HtmlService.createHtmlOutputFromFile('header-render')
      .setTitle('معاينة هيدر المتجر')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  var action = String(params.action || '');
  if (!GET_ACTIONS[action] || getNeedsPost(params)) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false, code: 'post_required', error: 'الإجراء ده لازم يتبعت بـPOST مش في الرابط.'
    })).setMimeType(ContentService.MimeType.JSON);
  }
  return handle(e, params);
}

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
    else if (action === 'users.get' || action === 'user.get') result = ownerGetUser(params);
    else if (action === 'users.save' || action === 'user.save') result = ownerSaveUser(params);
    else if (action === 'users.delete' || action === 'user.delete') result = ownerDeleteUser(params);
    else if (action === 'orders.list' || action === 'orders' || action === 'listOrders') result = listOrders(params);
    else if (action === 'catalog' || action === 'catalog.all') result = catalogSlice('all', params);
    else if (action === 'items.list' || action === 'items' || action === 'products.list' || action === 'products' || action === 'listItems') result = catalogSlice('items', params);
    else if (action === 'categories.list' || action === 'categories' || action === 'listCategories') result = catalogSlice('categories', params);
    else if (action === 'offers.list' || action === 'offers' || action === 'listOffers') result = catalogSlice('offers', params);
    else if (action === 'ads.list' || action === 'ads' || action === 'listAds') result = catalogSlice('ads', params);
    else if (action === 'settings.get' || action === 'settings' || action === 'getSettings' || action === 'store.settings') result = catalogSlice('settings', params);
    // حفظ إعدادات المتجر وصورها: للمالك بس (تطبيق المالك بيحفظ اللوجو من هنا).
    else if (action === 'settings.save' || action === 'settings.set' || action === 'store.settings.save' || action === 'saveSettings') result = settingsSave(params);
    else if (action === 'settings.image.save' || action === 'settings.image' || action === 'settings.setImage') result = settingsImageSave(params);
    // هيدر المتجر: قراءة مفتوحة للعميل، وحفظ للمالك بس.
    // قياس أداء مؤقت للهاش (بيتشال بعد ما نحدد عدد اللفات).
    // مساعد اختبار: بيرجّع هاش بالطريقة القديمة عشان نتأكد إن الترقية شغالة (قراءة بس).
        else if (action === 'header.get' || action === 'header' || action === 'getHeader') result = headerGet(params);
    else if (action === 'header.save' || action === 'saveHeader') result = headerSave(params);
    else if (action === 'media.upload' || action === 'uploadMedia') result = mediaUpload(params);
    else if (action === 'media.get' || action === 'getMedia') result = mediaGet(params);
    // رفع صورة خلفية الهيدر (للمالك بس).
    else if (action === 'header.image.save' || action === 'header.image') result = headerImageSave(params);
    else if (action === 'header.video.save' || action === 'header.video') result = headerVideoSave(params);
    else if (action === 'myOrders') result = myOrders(params);
    else if (action === 'order.get' || action === 'order') result = orderGet(params);
    // الزبون بيدوس «تم التسليم» بنفسه بعد ما المالك يحوّلها «في الطريق».
    else if (action === 'order.deliver' || action === 'order.delivered' || action === 'deliverOrder') result = orderDeliver(params);
    else if (action === 'order.setPaymentStatus' || action === 'order.paymentStatus') result = orderSetPaymentStatus(params);
    // تغيير حالة الطلب من تطبيق المالك: بيقبل المفاتيح الإنجليزية والعربية،
    // وبيكتب في الشيت عربي دايمًا.
    else if (action === 'order.setStatus' || action === 'order.status' || action === 'setOrderStatus') result = orderSetStatus(params);
    // حذف طلب من تطبيق المالك: نسخة احتياطية أول، وبعدها مسح صفوف الطلب كلها.
    else if (action === 'order.delete' || action === 'orders.delete' || action === 'deleteOrder') result = orderDelete(params);
    // ===== أكشنات تطبيق المالك (كانت ناقصة) =====
    else if (action === 'orders.screen') result = ordersScreen(params);
    else if (action === 'items.save') result = itemsSave(params);
    else if (action === 'items.delete') result = itemsDelete(params);
    else if (action === 'categories.save') result = categoriesSave(params);
    else if (action === 'categories.delete') result = categoriesDelete(params);
    else if (action === 'offers.save') result = offersSave(params);
    else if (action === 'offers.delete') result = offersDelete(params);
    else if (action === 'ads.save') result = adsSave(params);
    else if (action === 'ads.delete') result = adsDelete(params);
    else if (action === 'areas.list') result = areasList(params);
    else if (action === 'areas.save') result = areasSave(params);
    else if (action === 'areas.delete') result = areasDelete(params);
    else if (action === 'couriers.list') result = couriersList(params);
    else if (action === 'couriers.save') result = couriersSave(params);
    else if (action === 'couriers.delete') result = couriersDelete(params);
    else if (action === 'order.setDriver' || action === 'order.driver') result = orderSetDriver(params);
    else if (action === 'order.clearDriver' || action === 'order.driver.clear') result = orderClearDriver(params);
    // قراءة أي تبويب من تبويبات المتجر المسموحة (تطبيق المالك).
    else if (action === 'sheet.read' || action === 'sheet') result = sheetRead(params);
    else if (action === 'order.setDelivery' || action === 'order.delivery') result = orderSetDelivery(params);
    // أسماء قديمة لتطبيق المالك لنفس أكشنات المستخدمين.
    else if (action === 'custlist') result = listUsers(params);
    else if (action === 'custget') result = ownerGetUser(params);
    else if (action === 'custprof') result = ownerSaveUser(params);
    else if (action === 'custdel') result = ownerDeleteUser(params);
    else if (action === 'myNotifications') result = myNotifications(params);
    else if (action === 'createOrder') result = createOrder(params);
    else if (action === 'createFeedback') result = createFeedback(params);
    else if (action === 'setupFeedback' || action === 'setup.feedback') result = setupFeedback(params);
    else if (action === 'listFeedback') result = listFeedback(params);
    else if (action === 'feedback.delete') result = deleteFeedback(params);
    else if (action === 'session.whoami') result = sessionWhoami(params);
    // خروج صريح: التوكن بيتبطل على السيرفر فورًا مش بس على الجهاز.
    else if (action === 'auth.logout' || action === 'logout' || action === 'session.logout') result = authLogout(params);
    // تجديد سلس: توكن ساري يدّي توكن جديد (والقديم بيتبطل).
    else if (action === 'auth.refresh' || action === 'session.refresh' || action === 'token.refresh') result = authRefresh(params);
    // ===== مساعدي: أوامر المدير على المتجر (assistant.gs) =====
    else if (action.indexOf('assistant.') === 0) result = assistantHandle(params);
    else if (action === 'version.info') result = versionInfo();
    // تحديث بيانات الحساب من صفحة «تعديل البيانات الشخصية».
    else if (action === 'updateProfile' || action === 'profile.update') result = updateProfile(params);
    else if (action === 'device.register') result = deviceRegister(params);
    else if (action === 'device.unregister') result = deviceUnregister(params);
    else if (action === 'push.scan') result = pushScanAction(params);
    else result = { ok: false, error: 'الخدمة مافيهاش الطلب ده. حدّث التطبيق لأحدث نسخة.' };
  } catch (err) {
    result = serviceError(err);
  }
  // مفيش JSONP: الرد JSON بس. الواجهة بتقرا بـfetch وCORS مش محتاج callback.
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

// تسجيل طلب جديد في تبويب «الطلبات»: صف لكل صنف في الطلب.
var ORDERS_SHEET = 'الطلبات';
var ORDER_HEADERS = ['الكود', 'التاريخ', 'اسم العميل', 'هاتف العميل', 'المدينة', 'العنوان', 'الدفع', 'الحالة',
  'كود الصنف', 'اسم الصنف', 'سعر الصنف', 'الكمية', 'هاتف المندوب', 'اسم المندوب', 'خط سير المندوب',
  'رقم التحويل', 'رابط الإيصال', 'هاتف الحساب', 'المنطقة', 'التوصيل', 'الإجمالي', 'كود الطلب',
  'حالة الدفع'];
// تاب مناطق التوصيل: area | price | active | order
var AREAS_SHEET = 'مناطق التوصيل';
var MAX_ORDER_LINES = 40;
var MAX_ORDER_QTY = 20;
var ORDER_PER_HOUR = 6;
var ORDER_PER_DAY = 25;

// مناطق التوصيل المفعّلة من تاب «مناطق التوصيل»، مرتبة حسب عمود order.
// مفيش تاب أو مفيش صفوف مفعّلة = مفيش مناطق (والخدمة بترجع للسلوك القديم).
function deliveryAreasList() {
  var book = null;
  try { book = SpreadsheetApp.getActiveSpreadsheet(); } catch (err) { book = null; }
  if (!book) book = SpreadsheetApp.openById(SPREADSHEET_ID);
  var tab = book.getSheetByName(AREAS_SHEET);
  if (!tab) return [];
  var last = tab.getLastRow();
  if (last < 2) return [];
  var width = Math.max(tab.getLastColumn(), 4);
  var rows = tab.getRange(2, 1, last - 1, width).getValues();
  var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
  var colArea = columnIndex(header, ['area', 'المنطقة', 'منطقة']);
  var colPrice = columnIndex(header, ['price', 'السعر', 'سعر التوصيل']);
  var colActive = columnIndex(header, ['active', 'مفعّل', 'مفعل', 'الحالة']);
  var colOrder = columnIndex(header, ['order', 'الترتيب']);
  if (colArea < 0 || colPrice < 0) return [];
  var out = [];
  for (var i = 0; i < rows.length; i += 1) {
    var name = String(rows[i][colArea] == null ? '' : rows[i][colArea]).trim();
    if (!name) continue;
    if (colActive >= 0) {
      var flag = String(rows[i][colActive] == null ? '' : rows[i][colActive]).trim().toLowerCase();
      if (flag && ['0', 'false', 'off', 'no', 'موقوف', 'متوقف', 'غير مفعّل', 'غير مفعل', 'inactive'].indexOf(flag) >= 0) continue;
    }
    var price = parseMoney(rows[i][colPrice]);
    if (price === null || price < 0) continue;
    var order = colOrder >= 0 ? Number(rows[i][colOrder]) : NaN;
    out.push({ area: name, price: price, order: isFinite(order) ? order : i + 1 });
  }
  out.sort(function (a, b) { return a.order - b.order; });
  return out;
}

// سعر التوصيل من المنطقة: بيرجع {ok, price, area} أو {ok:false, error}
function deliveryForArea(rawArea) {
  var areas = deliveryAreasList();
  var wanted = String(rawArea == null ? '' : rawArea).trim();
  if (!areas.length) {
    // التاب فاضي: السلوك القديم (سعر التوصيل من الإعدادات) والمنطقة فاضية.
    return { ok: true, price: deliveryFeeValue(), area: '', areas: areas };
  }
  if (!wanted) return { ok: false, code: 'area', error: 'اكتب منطقتك أو عنوانك الأول (حرفين على الأقل)', areas: areas };
  var norm = function (value) { return String(value || '').trim().toLowerCase().replace(/\s+/g, ' '); };
  for (var i = 0; i < areas.length; i += 1) {
    if (norm(areas[i].area) === norm(wanted)) return { ok: true, price: areas[i].price, area: areas[i].area, areas: areas, custom: false };
  }
  // عنوان مكتوب بإيد العميل: بيتقبل زي ما هو، وسعر التوصيل الافتراضي من الإعدادات
  // (والمالك يقدر يعدّله من لوحته).
  if (wanted.length >= 2 && wanted.length <= 120) {
    return { ok: true, price: deliveryFeeValue(), area: wanted.slice(0, 120), areas: areas, custom: true };
  }
  return { ok: false, code: 'area', error: 'اكتب منطقتك أو عنوانك الأول (حرفين على الأقل)', areas: areas };
}

// كود طلب مفهوم للعميل: ROS#0001 ويزيد لوحده. الرقم محفوظ في تاب «الإعدادات»
// تحت المفتاح order_seq، والقراءة والزيادة بيحصلوا جوه قفل التسجيل عشان
// طلبين في نفس اللحظة ما ياخدوش نفس الرقم.
function nextOrderCode() {
  var tab = bookOf().getSheetByName('الإعدادات');
  if (!tab) {
    tab = bookOf().insertSheet('الإعدادات');
    tab.appendRow(['المفتاح', 'القيمة']);
  }
  var last = tab.getLastRow();
  var rows = last >= 2 ? tab.getRange(2, 1, last - 1, 2).getValues() : [];
  var rowAt = 0;
  var current = 0;
  for (var r = 0; r < rows.length; r += 1) {
    if (String(rows[r][0] == null ? '' : rows[r][0]).trim() === 'order_seq') {
      rowAt = r + 2;
      current = Number(rows[r][1]) || 0;
      break;
    }
  }
  var next = Math.max(0, Math.floor(current)) + 1;
  if (rowAt) tab.getRange(rowAt, 1, 1, 2).setValues([['order_seq', next]]);
  else tab.appendRow(['order_seq', next]);
  return 'ROS#' + ('0000' + next).slice(-4);
}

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

// ---------- سعر الصنف على السيرفر (نفس منطق الواجهة) ----------
// العروض السارية بتتطبق على السيرفر كمان، عشان السعر اللي بيتسجل هو اللي العميل شافه.
function offerIsActive(offer, nowMs) {
  var status = String(offer.status == null ? '' : offer.status).trim();
  if (status && !/مفعّل|مفعل|active|yes|^1$|^true$/i.test(status)) return false;
  var today = Utilities.formatDate(new Date(nowMs), 'Africa/Cairo', 'yyyy-MM-dd');
  var start = String(offer.start == null ? '' : offer.start).trim();
  var end = String(offer.end == null ? '' : offer.end).trim();
  if (start && start > today) return false;
  if (end && end < today) return false;
  return true;
}

function offerKind(offer) {
  var scope = String(offer.scope == null ? '' : offer.scope).trim();
  var target = String(offer.target == null ? '' : offer.target).trim();
  if (/قسم|category/i.test(scope)) return { kind: 'category', target: target };
  if (/صنف|item|product/i.test(scope)) return { kind: 'item', target: target };
  if (/كل المتجر|الكل|all/i.test(scope) || (!scope && !target)) return { kind: 'all', target: '' };
  return { kind: 'target', target: scope };
}

function offerForItem(item, offers, categories, nowMs) {
  var isAllTarget = function (target) { return !target || /الكل|كل المتجر|all/i.test(target); };
  var category = null;
  for (var c = 0; c < categories.length; c += 1) {
    if (String(categories[c].code == null ? '' : categories[c].code) === String(item.category || '')) { category = categories[c]; break; }
  }
  var best = null;
  var bestRank = 99;
  for (var i = 0; i < offers.length; i += 1) {
    var offer = offers[i] || {};
    var value = parseMoney(offer.value);
    if (value === null || value <= 0) continue;
    if (!offerIsActive(offer, nowMs)) continue;
    var scope = offerKind(offer);
    var target = scope.target;
    var matches = false;
    if (scope.kind === 'all') matches = true;
    else if (scope.kind === 'item') matches = isAllTarget(target) || target === String(item.code) || target === String(item.name || '');
    else if (scope.kind === 'category') matches = Boolean(category) && (isAllTarget(target) || target === String(category.code) || target === String(category.name || ''));
    else matches = target === String(item.code) || target === String(item.name || '')
      || (Boolean(category) && (target === String(category.code) || target === String(category.name || '')));
    if (!matches) continue;
    var rank = scope.kind === 'item' ? 0 : (scope.kind === 'category' || scope.kind === 'target') ? 1 : 2;
    if (rank < bestRank) { best = offer; bestRank = rank; }
  }
  return best;
}

function serverUnitPrice(item, catalog, nowMs) {
  var base = parseMoney(item.price);
  if (base === null || base <= 0) return 0;
  var offers = (catalog.data && catalog.data.offers) || [];
  var categories = (catalog.data && catalog.data.categories) || [];
  var offer = offerForItem(item, offers, categories, nowMs);
  if (!offer) return base;
  var value = parseMoney(offer.value);
  if (value === null || value <= 0) return base;
  var type = String(offer.type == null ? '' : offer.type).trim();
  var isPercent = /نسب|percent|^%$/i.test(type);
  // القيمة الثابتة = المبلغ اللي بيتخصم من السعر، مش السعر الجديد.
  // (لو كانت السعر الجديد، عرض بـ٢٠ على صنف بـ١٠٠ كان يخليه بـ٢٠ — خطر على المحل.)
  var next = isPercent ? Math.round(base * (1 - value / 100) * 100) / 100 : Math.round((base - value) * 100) / 100;
  if (!isFinite(next) || next < 0 || next >= base) return base;
  return next;
}

// معلومات البناء: بتتقرا بعد كل نشر عشان نتأكد إن اللي شغال هو نفس الكود اللي اتختبر.
function versionInfo() {
  return { ok: true, build: BUILD_ID, time: new Date().toISOString() };
}

// أصناف الطلب بأسعار الخادم: العميل بيعرضها بدل أسعاره المحلية.
function pricedItemsOf(lines) {
  var out = [];
  for (var i = 0; i < lines.length; i += 1) {
    out.push({ id: lines[i].id, name: lines[i].name, price: lines[i].price, qty: lines[i].qty, total: lines[i].total });
  }
  return out;
}

// أصناف طلب مسجّل بالفعل (لما الطلب يتبعت مرتين بنفس المفتاح): بنرجع أسعار الصف المحفوظ.
// ملخص الطلب المحفوظ: الأسعار والتوصيل والإجمالي من صفوف الطلب نفسه،
// مش محسوبين من الكتالوج الحالي (الأسعار بتتغير والعرض ممكن يكون خلص).
function storedOrderSummary(id, account) {
  var tab = ordersSheet();
  var last = tab.getLastRow();
  if (last < 2) return null;
  var cols = orderColumns(tab);
  var values = tab.getRange(2, 1, last - 1, cols.width).getValues();
  var items = [];
  var delivery = null;
  var total = null;
  for (var i = 0; i < values.length; i += 1) {
    if (String(values[i][cols.map.id] == null ? '' : values[i][cols.map.id]).trim() !== String(id)) continue;
    var rowAccount = cols.map.account >= 0 ? normalizePhone(values[i][cols.map.account]) : '';
    var rowPhone = cols.map.phone >= 0 ? normalizePhone(values[i][cols.map.phone]) : '';
    if (rowAccount ? rowAccount !== account : rowPhone !== account) continue;
    items.push({
      id: String(values[i][cols.map.itemId] == null ? '' : values[i][cols.map.itemId]),
      name: String(values[i][cols.map.itemName] == null ? '' : values[i][cols.map.itemName]),
      price: Number(values[i][cols.map.itemPrice]) || 0,
      qty: Number(values[i][cols.map.itemQty]) || 0,
    });
    if (delivery === null && cols.map.delivery >= 0) {
      var dv = Number(values[i][cols.map.delivery]);
      if (isFinite(dv)) delivery = dv;
    }
    if (total === null && cols.map.total >= 0) {
      var tv = Number(values[i][cols.map.total]);
      if (isFinite(tv)) total = tv;
    }
  }
  if (!items.length) return null;
  var subtotal = 0;
  for (var k = 0; k < items.length; k += 1) subtotal += Math.round(items[k].price * items[k].qty * 100) / 100;
  subtotal = Math.round(subtotal * 100) / 100;
  if (total === null && delivery !== null) total = Math.round((subtotal + delivery) * 100) / 100;
  return { items: items, subtotal: subtotal, total: total, delivery: delivery };
}

function storedOrderItems(id, account) {
  var tab = ordersSheet();
  var last = tab.getLastRow();
  if (last < 2) return [];
  var cols = orderColumns(tab);
  var values = tab.getRange(2, 1, last - 1, cols.width).getValues();
  var items = [];
  for (var i = 0; i < values.length; i += 1) {
    if (String(values[i][cols.map.id] == null ? '' : values[i][cols.map.id]).trim() !== String(id)) continue;
    var rowAccount = cols.map.account >= 0 ? normalizePhone(values[i][cols.map.account]) : '';
    var rowPhone = cols.map.phone >= 0 ? normalizePhone(values[i][cols.map.phone]) : '';
    if (rowAccount ? rowAccount !== account : rowPhone !== account) continue;
    items.push({
      id: String(values[i][cols.map.itemId] == null ? '' : values[i][cols.map.itemId]),
      name: String(values[i][cols.map.itemName] == null ? '' : values[i][cols.map.itemName]),
      price: Number(values[i][cols.map.itemPrice]) || 0,
      qty: Number(values[i][cols.map.itemQty]) || 0,
    });
  }
  return items;
}

function createOrder(params) {
  // ١) الهوية: التوكن إجباري، ورقم الحساب هو مصدر الحقيقة مش رقم الفورم.
  var account = phoneFromToken(params.token);
  if (!account) return sessionExpired();
  var id = String(params.id || '').trim();
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(id)) return { ok: false, error: 'كود الطلب غير صحيح.' };
  var rawItems = [];
  try { rawItems = JSON.parse(String(params.items || '[]')); } catch (err) { rawItems = []; }
  if (!rawItems || !rawItems.length) return { ok: false, error: 'الطلب بلا أصناف.' };
  if (rawItems.length > MAX_ORDER_LINES) return { ok: false, error: 'الطلب فيه أصناف أكتر من الحد المسموح.' };

  // ٢) الأصناف والكميات بس من العميل؛ مفيش أسعار ولا أسماء من عنده.
  var wanted = [];
  var byCodeWanted = {};
  for (var r = 0; r < rawItems.length; r += 1) {
    var row = rawItems[r] || {};
    var code = String(row.id == null ? '' : row.id).trim();
    if (!code || code.length > 64) return { ok: false, error: 'فيه صنف بكود غير صحيح في الطلب.' };
    var qty = Number(row.qty == null ? 1 : row.qty);
    // الأصناف بالكيلو بتتطلب بنص كيلو، فبنقبل مضاعفات النص بس.
    var steps = Math.round(qty * 2);
    if (!isFinite(qty) || qty <= 0 || qty > MAX_ORDER_QTY || Math.abs(steps - qty * 2) > 1e-9) {
      return { ok: false, error: 'الكمية غير صحيحة (من ٠٫٥ لـ ' + MAX_ORDER_QTY + '، بخطوة نص).' };
    }
    qty = steps / 2;
    if (byCodeWanted[code]) byCodeWanted[code].qty = Math.min(MAX_ORDER_QTY, byCodeWanted[code].qty + qty);
    else { var entry = { id: code, qty: qty }; byCodeWanted[code] = entry; wanted.push(entry); }
  }

  // ٣) السعر والاسم من الكتالوج على السيرفر. لو الكتالوج مش متاح بنرفض الطلب
  //    بدل ما نسجّل أسعار من العميل أو أسعار من غير تحقق.
  var catalog = catalogPayload();
  if (!catalog) return { ok: false, error: 'تعذر التحقق من كتالوج المتجر دلوقتي. حاول تاني بعد لحظة.' };
  var catalogItems = (catalog.data && catalog.data.items) || [];
  var byCode = {};
  for (var c = 0; c < catalogItems.length; c += 1) {
    var item = catalogItems[c] || {};
    var itemCode = String(item.code == null ? '' : item.code).trim();
    if (itemCode) byCode[itemCode] = item;
  }
  var lines = [];
  var subtotal = 0;
  var unpriced = 0;
  for (var w = 0; w < wanted.length; w += 1) {
    var want = wanted[w];
    var found = byCode[want.id];
    if (!found) return { ok: false, error: 'فيه صنف مش موجود في المتجر. حدّث القائمة وحاول تاني.' };
    var itemName = String(found.name || '').trim();
    if (String(found.available == null ? '1' : found.available).trim() === '0') {
      return { ok: false, error: 'الصنف «' + itemName + '» غير متوفر حاليًا.' };
    }
    // السعر من الكتالوج بعد العروض السارية، مش من العميل.
    var unitPrice = serverUnitPrice(found, catalog, Date.now());
    if (unitPrice <= 0) unpriced += 1;
    var lineTotal = Math.round(unitPrice * want.qty * 100) / 100;
    subtotal += lineTotal;
    lines.push({ id: want.id, name: itemName, price: unitPrice, qty: want.qty, total: lineTotal });
  }
  subtotal = Math.round(subtotal * 100) / 100;

  // المحافظ (فودافون كاش / انستا باي): رقم التحويل إجباري، وصورة الإيصال اختيارية.
  var payMethod = String(params.payment || 'cod');
  if (payMethod !== 'cod' && payMethod !== 'cash') {
    var transferNo = String(params.transfer_number || '').replace(/[^0-9A-Za-z]/g, '');
    if (transferNo.length < 4) {
      return { ok: false, code: 'transfer', field: 'transfer', error: 'اكتب رقم التحويل من المحفظة قبل إرسال الطلب.' };
    }
  }

  // ٤) منع التكرار: مفتاح العميل (idempotency_key) هو الدليل الوحيد على إن دي نفس المحاولة.
  // إعادة إرسال نفس المحاولة بترجع نفس رقم الطلب من غير ما تتحسب طلب جديد
  // ومن غير ما تاخد من حد الطلبات. تشابه الأصناف مش دليل تكرار: طلبين شبه بعض بيتسجلوا عادي.
  // كود اتحذف قبل كده؟ ما ينفعش يرجع تاني بنفس الرقم مهما حاول العميل يبعته.
  // بنرجّع «مكرر» بنفس الشكل اللي العميل بيفهمه، ومن غير أي كتابة في الشيت.
  var tombstoned = tombstoneCodes_();
  if (tombstoned[id]) {
    return { ok: true, id: id, rows: 0, duplicate: true, deleted: true, subtotal: 0, total: 0, items: [] };
  }
  // تكرار الطلب بيرجّع اللي اتسجل فعلًا: نفس الأسعار ونفس التوصيل ونفس الإجمالي.
  var idemKey = String(params.idempotency_key || '').trim();
  var idemValid = idemKey.length >= 8 && idemKey.length <= 128;
  if (idemValid) {
    var knownBefore = idemLookup(account, idemKey);
    if (knownBefore) {
      var repeat = storedOrderSummary(knownBefore, account);
      return {
        ok: true, id: knownBefore, rows: 0, duplicate: true,
        subtotal: repeat ? repeat.subtotal : subtotal,
        total: repeat ? repeat.total : orderTotalOf(subtotal, unpriced),
        items: repeat ? repeat.items : storedOrderItems(knownBefore, account),
      };
    }
  }

  // اسم صاحب الطلب من سجل الحساب نفسه (مش من المتصفح): حد ما يقدرش يبعت طلب باسم حد تاني.
  // المدينة والعنوان عنوان توصيل لكل طلب، فبيتقبلوا من المتصفح بعد التقصير والحد،
  // ولو مش موجودين بنرجع لبيانات الحساب.
  var me = findUser(account) || {};
  var accountName = String(me.name || '').trim();
  var city = String(params.city || '').trim().slice(0, 60) || String(me.city || '').trim().slice(0, 60);
  var addressLine = String(params.address || '').trim().slice(0, 300) || String(me.address || '').trim().slice(0, 300);

  // ٤ب) التوصيل من المنطقة: الخدمة هي اللي تحسبه، والعميل بيبعت اسم المنطقة بس.
  // بيتحسب قبل القفل: قراءة إعدادات ومناطق، مش محتاجة تقفل الطلبات.
  var areaPick = deliveryForArea(params.area);
  if (!areaPick.ok) return { ok: false, code: areaPick.code || 'area', error: areaPick.error || 'اختار منطقة توصيل صحيحة' };
  // تنظيف مفاتيح الحدود القديمة برّه القفل كمان: مش بيانات طلبات.
  pruneRateLimits();

  var out = null;
  var receiptFileId = '';
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, code: 'busy', error: 'الخدمة مشغولة للحظة. جرّب ترسل الطلب تاني بعد ثانية.' }; }
  try {
    var tab = ordersSheet();
    var cols = orderColumns(tab);
    var width = cols.width;
    var last = tab.getLastRow();
    // نفس كود الطلب من نفس الحساب = نفس الطلب (مش تشابه محتوى).
    // بنقرا عمود الكود بس (مش الصف كامل) — القراءة الكاملة جوه القفل كانت بتاخد وقت كبير.
    var idColumn = last > 1 ? tab.getRange(2, cols.map.id + 1, last - 1, 1).getValues() : [];
    var sameId = false;
    for (var i = 0; i < idColumn.length; i += 1) {
      var rowId = String(idColumn[i][0] == null ? '' : idColumn[i][0]).trim();
      if (!rowId || rowId !== id) continue;
      // الصف كامل بيتقرا بس لما الكود يطابق (نادر) — مش لكل الصفوف.
      var rowCells = tab.getRange(i + 2, 1, 1, width).getValues()[0] || [];
      var rowAccount = cols.map.account >= 0 ? normalizePhone(rowCells[cols.map.account]) : '';
      var rowPhone = cols.map.phone >= 0 ? normalizePhone(rowCells[cols.map.phone]) : '';
      var mine = rowAccount ? rowAccount === account : rowPhone === account;
      if (mine) { sameId = true; break; }
    }
    if (sameId) {
      var same = storedOrderSummary(id, account);
      return {
        ok: true, id: id, rows: 0, duplicate: true,
        subtotal: same ? same.subtotal : subtotal,
        total: same ? same.total : orderTotalOf(subtotal, unpriced, areaPick.price),
        items: same ? same.items : storedOrderItems(id, account),
      };
    }
    // فحص المفتاح تاني جوه القفل: ممكن طلبين بنفس المفتاح يوصلوا في نفس اللحظة.
    if (idemValid) {
      var knownInside = idemLookup(account, idemKey);
      if (knownInside) {
        var inside = storedOrderSummary(knownInside, account);
        return {
          ok: true, id: knownInside, rows: 0, duplicate: true,
          subtotal: inside ? inside.subtotal : subtotal,
          total: inside ? inside.total : orderTotalOf(subtotal, unpriced, areaPick.price),
          items: inside ? inside.items : storedOrderItems(knownInside, account),
        };
      }
    }

    // ٥) حد الطلبات: بيتحسب للطلب الجديد بس، بعد ما نتأكد إنه مش إعادة إرسال.
    if (!rateLimit('order-h', account, ORDER_PER_HOUR, 3600).ok) {
      return { ok: false, code: 'rate', error: 'عدد طلباتك في الساعة الأخيرة وصل الحد. حاول بعد شوية أو كلّم المحل.' };
    }
    if (!rateLimit('order-d', account, ORDER_PER_DAY, 86400).ok) {
      return { ok: false, code: 'rate', error: 'عدد طلباتك النهاردة وصل الحد. كلّم المحل لو محتاج طلب تاني.' };
    }

    var receipt = saveReceipt(params.receipt_data, params.receipt_name, id);
    if (receipt.error) return { ok: false, error: receipt.error };
    // الإيصال بيترفع قبل الصفوف (لأن رابطه جزء من الصف). لو الكتابة فشلت بعد كده
    // الملف كان بيفضل يتيم في درايف — بنمسحه في مسار الفشل.
    receiptFileId = receipt.id || '';
    var deliveryPhone = normalizePhone(params.customer_phone) || account;
    var notes = String(params.notes || '').trim().slice(0, 200);
    var addressText = addressLine + (notes ? ' — ملاحظات: ' + notes : '');
    // وقت الطلب من السيرفر: وقت العميل ممكن يتلعب بيه في نافذة منع التكرار.
    var orderCode = nextOrderCode();
    var stamp = new Date().toISOString();
    var values = lines.map(function (line) {
      var cells = new Array(width);
      for (var k = 0; k < width; k += 1) cells[k] = '';
      cells[cols.map.id] = cellText(id);
      cells[cols.map.created] = cellText(stamp);
      cells[cols.map.name] = cellText(accountName);
      cells[cols.map.phone] = cellText(deliveryPhone);
      cells[cols.map.city] = cellText(city);
      cells[cols.map.address] = cellText(addressText);
      cells[cols.map.payment] = cellText(params.payment || 'cod');
      // قيمة واحدة ثابتة عربي في الشيت: «جديد». القراءة بتفهم new/جديد وكل المرادفات.
      cells[cols.map.status] = 'جديد';
      cells[cols.map.itemId] = cellText(line.id);
      cells[cols.map.itemName] = cellText(line.name);
      cells[cols.map.itemPrice] = line.price;
      cells[cols.map.itemQty] = line.qty;
      if (cols.map.transfer >= 0) cells[cols.map.transfer] = cellText(params.transfer_number || '');
      if (cols.map.receipt >= 0) cells[cols.map.receipt] = cellText(receipt.url || '');
      if (cols.map.account >= 0) cells[cols.map.account] = cellText(account);
      if (cols.map.area >= 0) cells[cols.map.area] = cellText(areaPick.area || '');
      // سعر التوصيل والإجمالي بيتخزنوا مع الطلب نفسه: أي شاشة بعد كده تقرأ الرقم اللي اتحسب فعلًا.
      if (cols.map.delivery >= 0) cells[cols.map.delivery] = areaPick.price === null ? '' : areaPick.price;
      if (cols.map.total >= 0) cells[cols.map.total] = orderTotalOf(subtotal, unpriced, areaPick.price);
      if (cols.map.orderCode >= 0) cells[cols.map.orderCode] = cellText(orderCode);
      // كاش = غير مدفوع لحد التسليم. أي دفع تاني = بانتظار تأكيد المحل.
      if (cols.map.paymentStatus >= 0) cells[cols.map.paymentStatus] = cellText((payMethod === 'cod' || payMethod === 'cash') ? 'unpaid' : 'pending');
      return cells;
    });
    var range = tab.getRange(tab.getLastRow() + 1, 1, values.length, width);
    range.setNumberFormat('@');
    range.setValues(values);
    if (idemValid) idemRemember(account, idemKey, id);
    out = { ok: true, id: id, code: orderCode, rows: values.length, subtotal: subtotal, delivery: areaPick.price, total: orderTotalOf(subtotal, unpriced, areaPick.price), area: areaPick.area || '', items: pricedItemsOf(lines) };
    return out;
  } catch (err) {
    // فشل الكتابة بعد رفع الإيصال: بنشيل الملف اليتيم قبل ما نرجّع الخطأ.
    if (receiptFileId) {
      try { DriveApp.getFileById(receiptFileId).setTrashed(true); } catch (ignore) { /* التنظيف اختياري */ }
    }
    return serviceError(err, 'تعذر تسجيل الطلب. حاول تاني.');
  } finally {
    lock.releaseLock();
    // الإشعار بعد فك القفل: أي تعطيل في خدمة الإشعارات مايقفلش الشيت على باقي العملاء.
    if (out) notifyNewOrder_(out);
  }
}

/**
 * إشعار المالك بطلب جديد — نداء خارجي مستقل.
 * لا يرمي استثناءً أبدًا: أي فشل هنا لا يمس الطلب ولا الرد.
 */
function notifyNewOrder_(out) {
  try {
    if (!out || out.ok !== true) return;
    var props = PropertiesService.getScriptProperties();
    var url = String(props.getProperty('OWNER_PUSH_URL') || '');
    var secret = String(props.getProperty('OWNER_PUSH_SECRET') || '');
    if (!url || !secret) return;
    var payload = {
      action: 'new.order',
      secret: secret,
      orderCode: String(out.id || out.code || ''),
      total: out.total == null ? '' : out.total,
      items: out.rows == null ? '' : out.rows
    };
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    // سطر تشخيصي: كود الرد بس، من غير أي سر أو بيانات عميل.
    try { console.log('owner-push ' + res.getResponseCode()); } catch (e2) {}
  } catch (e) {}
}

// ===== مخزن مفاتيح التكرار (تبويب مخفي في نفس الشيت) =====
// الكاش لوحده مش كفاية: ممكن يتشال، وساعتها إعادة إرسال نفس الطلب بتتحسب طلب جديد.
// التبويب ده هو المصدر الدائم، والكاش مجرد تسريع.
var IDEM_SHEET = 'مفاتيح التكرار';
var IDEM_HEADERS = ['المفتاح', 'الحساب', 'كود الطلب', 'الوقت'];
var IDEM_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function idemSheet() {
  var book = bookOf();
  var tab = book.getSheetByName(IDEM_SHEET);
  if (!tab) {
    tab = book.insertSheet(IDEM_SHEET);
    tab.appendRow(IDEM_HEADERS);
    try { tab.hideSheet(); } catch (err) { /* الإخفاء مش أساسي */ }
    return tab;
  }
  if (tab.getLastRow() === 0) tab.appendRow(IDEM_HEADERS);
  return tab;
}

// بيرجّع كود الطلب المسجل لنفس المفتاح، أو '' لو المفتاح جديد.
function idemLookup(account, key) {
  var wanted = String(key || '').trim();
  var owner = normalizePhone(account);
  if (!wanted || !owner) return '';
  try {
    var hit = CacheService.getScriptCache().get('idem:' + owner + ':' + wanted);
    if (hit) return String(hit);
  } catch (err) { /* الكاش اختياري */ }
  try {
    var tab = idemSheet();
    var last = tab.getLastRow();
    if (last < 2) return '';
    var rows = tab.getRange(2, 1, last - 1, IDEM_HEADERS.length).getValues();
    var now = Date.now();
    var stale = [];
    var found = '';
    for (var i = 0; i < rows.length; i += 1) {
      var rowKey = String(rows[i][0] || '').trim();
      var rowOwner = normalizePhone(rows[i][1]);
      var rowOrder = String(rows[i][2] || '').trim();
      var when = Date.parse(String(rows[i][3] || ''));
      if (!isNaN(when) && now - when > IDEM_TTL_MS) { stale.push(i + 2); continue; }
      if (!found && rowKey === wanted && rowOwner === owner) found = rowOrder;
    }
    // تنظيم: بنمسح المفاتيح القديمة من تحت لفوق عشان أرقام الصفوف ما تتغيّرش.
    for (var j = stale.length - 1; j >= 0; j -= 1) {
      try { tab.deleteRow(stale[j]); } catch (err) { /* التنظيم اختياري */ }
    }
    return found;
  } catch (err) {
    return '';
  }
}

function idemRemember(account, key, orderId) {
  var wanted = String(key || '').trim();
  var owner = normalizePhone(account);
  var code = String(orderId || '').trim();
  if (!wanted || !owner || !code) return false;
  try {
    var tab = idemSheet();
    var row = [cellText(wanted), cellText(owner), cellText(code), cellText(new Date().toISOString())];
    var range = tab.getRange(tab.getLastRow() + 1, 1, 1, row.length);
    range.setNumberFormat('@');
    range.setValues([row]);
  } catch (err) {
    return false;
  }
  try { CacheService.getScriptCache().put('idem:' + owner + ':' + wanted, code, 21600); } catch (err) { /* الكاش اختياري */ }
  return true;
}

function parseWhen(value) {
  if (value instanceof Date) return value.getTime();
  var parsed = Date.parse(String(value == null ? '' : value));
  return isFinite(parsed) ? parsed : null;
}

// إجمالي الطلب محسوب على السيرفر: null معناها فيه صنف سعره بيتحدد مع المحل.
function orderTotalOf(subtotal, unpriced, feeOverride) {
  if (unpriced > 0) return null;
  var fee = (typeof feeOverride === 'number' && isFinite(feeOverride)) ? feeOverride : deliveryFeeValue();
  if (fee === null) return null;
  return Math.round((subtotal + fee) * 100) / 100;
}

function deliveryFeeValue() {
  var settings = settingsMap();
  var raw = settings['delivery_fee'] || settings['سعر التوصيل'] || settings['قيمة التوصيل'] || '';
  var fee = parseMoney(raw);
  return fee === null ? null : fee;
}

// فهرس أعمدة تبويب الطلبات بالاسم (مع أسماء إنجليزية بديلة).
function columnIndex(header, names) {
  for (var i = 0; i < names.length; i += 1) {
    var at = header.indexOf(names[i]);
    if (at >= 0) return at;
  }
  return -1;
}

function orderColumns(tab) {
  var width = Math.max(tab.getLastColumn(), ORDER_HEADERS.length, 1);
  var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
  return {
    width: width,
    header: header,
    map: {
      id: columnIndex(header, ['الكود', 'id']),
      created: columnIndex(header, ['التاريخ', 'created_at']),
      name: columnIndex(header, ['اسم العميل', 'customer_name']),
      phone: columnIndex(header, ['هاتف العميل', 'رقم العميل', 'customer_phone']),
      city: columnIndex(header, ['المدينة', 'city']),
      address: columnIndex(header, ['العنوان', 'address']),
      payment: columnIndex(header, ['الدفع', 'payment']),
      status: columnIndex(header, ['الحالة', 'status']),
      itemId: columnIndex(header, ['كود الصنف', 'item_id']),
      itemName: columnIndex(header, ['اسم الصنف', 'item_name']),
      itemPrice: columnIndex(header, ['سعر الصنف', 'item_price']),
      itemQty: columnIndex(header, ['الكمية', 'item_qty']),
      driver: columnIndex(header, ['هاتف المندوب', 'driver_phone']),
      courier: columnIndex(header, ['اسم المندوب', 'courier_name']),
      courierRoute: columnIndex(header, ['خط سير المندوب', 'خط السير', 'courier_route']),
      transfer: columnIndex(header, ['رقم التحويل', 'transfer_number']),
      receipt: columnIndex(header, ['رابط الإيصال', 'receipt_url']),
      account: columnIndex(header, ['هاتف الحساب', 'account_phone']),
      area: columnIndex(header, ['المنطقة', 'area']),
      delivery: columnIndex(header, ['التوصيل', 'delivery']),
      total: columnIndex(header, ['الإجمالي', 'total']),
      orderCode: columnIndex(header, ['كود الطلب', 'order_code']),
      paymentStatus: columnIndex(header, ['حالة الدفع', 'payment_status']),
    },
  };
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

function userColumns(tab) {
  var width = Math.max(tab.getLastColumn(), HEADERS.length, 1);
  var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
  return {
    width: width,
    map: {
      phone: columnIndex(header, ['phone', 'رقم الموبايل', 'الهاتف']),
      name: columnIndex(header, ['name', 'الاسم']),
      role: columnIndex(header, ['role', 'الدور']),
      hash: columnIndex(header, ['password_hash']),
      salt: columnIndex(header, ['salt']),
      created: columnIndex(header, ['created_at']),
      status: columnIndex(header, ['status', 'الحالة']),
      attempts: columnIndex(header, ['failed_attempts']),
      city: columnIndex(header, ['city', 'المدينة']),
      address: columnIndex(header, ['address', 'العنوان']),
      lockUntil: columnIndex(header, ['lock_until']),
      lastFail: columnIndex(header, ['last_fail_at']),
    },
  };
}

function rows() {
  var tab = sheet();
  var last = tab.getLastRow();
  if (last < 2) return [];
  var cols = userColumns(tab);
  var width = cols.width;
  var map = cols.map;
  var values = tab.getRange(2, 1, last - 1, width).getValues();
  var pick = function (row, at) { return at >= 0 ? row[at] : ''; };
  var out = [];
  for (var i = 0; i < values.length; i += 1) {
    var row = values[i];
    if (!row[0]) continue;
    var rawPhone = String(pick(row, map.phone)).trim();
    if (/^1[0-9]{9}$/.test(rawPhone)) rawPhone = '0' + rawPhone;
    if (!rawPhone) continue;
    out.push({ rowIndex: i + 2, phone: rawPhone, name: String(pick(row, map.name) || ''),
      role: String(pick(row, map.role) || 'customer'),
      hash: String(pick(row, map.hash) || ''), salt: String(pick(row, map.salt) || ''),
      created_at: String(pick(row, map.created) || ''),
      status: String(pick(row, map.status) || 'active'), attempts: Number(pick(row, map.attempts) || 0),
      city: String(pick(row, map.city) || ''), address: String(pick(row, map.address) || ''),
      lockUntil: Number(pick(row, map.lockUntil) || 0), lastFailAt: Number(pick(row, map.lastFail) || 0) });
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

// ===== تشفير كلمات السر: PBKDF2-HMAC-SHA256 =====
// Apps Script ماعندهاش Web Crypto، فبنلف HMAC بنفسنا. الرقم ده اتظبط على سرعة الخدمة:
// دخول العميل لازم يفضل أقل من ثانية تقريباً.

var PBKDF2_PREFIX = 'pbkdf2';

function hexToBytes(hex) {
  var clean = String(hex == null ? '' : hex).replace(/[^0-9a-fA-F]/g, '');
  var bytes = [];
  for (var i = 0; i + 1 < clean.length; i += 2) {
    var value = parseInt(clean.substr(i, 2), 16);
    bytes.push(value > 127 ? value - 256 : value);
  }
  return bytes;
}

function bytesToHex(bytes) {
  var out = '';
  for (var i = 0; i < (bytes || []).length; i += 1) {
    out += ('0' + ((bytes[i] & 0xff)).toString(16)).slice(-2);
  }
  return out;
}

// كلمات السر بتتخزن بمفتاح مشتق بطيء: HMAC-SHA256 متكرر بملح فريد لكل مستخدم.
// ملاحظة مهمة: Utilities.computeHmacSha256Signature في Apps Script بياخد نصوص بس
// (بيرفض مصفوفات البايتات)، فالتكرار بيمشي على نصوص hex — نفس فكرة PBKDF2
// (ملح فريد + آلاف اللفات) بس بتفاصيل تنفيذ تسمح بيها المنصة.
// عدد لفات الهاش. ٦٠٠ كانت خفيفة؛ رفعناها لـ١٢٠٠ مع ترقية شفافة:
// الهاش القديم بيتحقق بعدد لفاتاته المخزّنة، وبعد أول دخول ناجح بيتكتب بالعدد الجديد.
// سقف عملي بسبب تكلفة اللفة على المنصة: ٥٠٠٠ لفة اتقاست ٨.٣ ثانية لدخول واحد (بطيء جدًا)،
// ١٢٠٠ لفة ≈ ٢ ثانية. أي رقم أعلى بيبقى مش مقبول على شاشة دخول.
var SLOW_ROUNDS = 1200;

function xorHex(a, b) {
  var out = '';
  for (var i = 0; i < a.length && i < b.length; i += 2) {
    var left = parseInt(a.substr(i, 2), 16);
    var right = parseInt(b.substr(i, 2), 16);
    out += ('0' + ((left ^ right) & 0xff).toString(16)).slice(-2);
  }
  return out;
}

function slowHashHex(password, saltHex, rounds) {
  var total = Math.max(1, Number(rounds) || 1);
  var key = String(password) + '|' + String(saltHex);
  var value = String(saltHex) + ':' + String(password);
  var acc = '';
  for (var i = 0; i < total; i += 1) {
    value = bytesToHex(Utilities.computeHmacSha256Signature(value, key));
    acc = acc ? xorHex(acc, value) : value;
  }
  return acc;
}

// ===== PBKDF2-HMAC-SHA256 معياري (RFC 2898) =====
// الفرق عن القديم: اللي فات كان سلسلة HMAC على نصوص hex (خلطة خاصة). ده PBKDF2
// بالبايتات زي المواصفة بالحرف، فبيتقدر يتحقق منه بأي مكتبة معيارية.
// Utilities.computeHmacSignature بتقبل Byte[]، ودي الطريقة الوحيدة للتعامل مع بايتات حقيقية.
var PBKDF2_STD_PREFIX = 'pbkdf2s';
// عدد اللفات محدد بالقياس على السيرفر (test deployment): ٦٠٠ لفة = ٥٢٨ مللي،
// ١٢٠٠ = ٨١١ مللي، ٢٤٠٠ = ١٣٤٦ مللي، ٤٨٠٠ = ١٩٢٢ مللي. هدف ~٢٥٠ مللي كان يعني
// ٤٠٠–٥٠٠ لفة بس، وده أقل من ١٢٠٠ اللي كانت مستخدمة قبل كده — يعني تقليل قوة الهاش.
// فخلّيناه ١٢٠٠ (≈٨١٠ مللي) لحد ما نقرر نرفعه. ملاحظة: ١٢٠٠ لفة برضه أقل بكتير من
// توصية OWASP (٦٠٠ ألف) لأن Apps Script بيحسب ~٢ لفة/مللي.
var PBKDF2_STD_ROUNDS = 1200;

function utf8Bytes(text) {
  return Utilities.newBlob(String(text == null ? '' : text)).getBytes();
}

function bytesToHexSigned(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i += 1) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    out += ('0' + b.toString(16)).slice(-2);
  }
  return out;
}

function hmacSha256Bytes(valueBytes, keyBytes) {
  return Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_256, valueBytes, keyBytes);
}

// بلوك واحد (٣٢ بايت) كفاية لهاش كلمة سر.
function pbkdf2Sha256Hex(password, saltHex, rounds) {
  var total = Math.max(1, Number(rounds) || 1);
  var passwordBytes = utf8Bytes(password);
  var saltBytes = hexToBytes(saltHex);
  var block = saltBytes.concat([0, 0, 0, 1]);
  var u = hmacSha256Bytes(block, passwordBytes);
  var acc = [];
  for (var i = 0; i < u.length; i += 1) acc.push(u[i] < 0 ? u[i] + 256 : u[i]);
  for (var r = 1; r < total; r += 1) {
    u = hmacSha256Bytes(u, passwordBytes);
    for (var j = 0; j < acc.length; j += 1) acc[j] = acc[j] ^ ((u[j] < 0 ? u[j] + 256 : u[j]));
  }
  return bytesToHexSigned(acc);
}





// هاش جديد لكلمة سر: pbkdf2$<عدد اللفات>$<الهاش> والملح في عمود الملح.
function newPasswordHash(password, salt) {
  var useSalt = salt || makeSalt();
  return { salt: useSalt, hash: PBKDF2_STD_PREFIX + '$' + PBKDF2_STD_ROUNDS + '$' + pbkdf2Sha256Hex(password, useSalt, PBKDF2_STD_ROUNDS) };
}

// التحقق: بيفهم الشكل الجديد (PBKDF2) والقديم (SHA-256 مرة واحدة) عشان محدش يتقفل بره حسابه.
function verifyPassword(password, user) {
  var stored = String((user && user.hash) || '');
  var salt = String((user && user.salt) || '');
  // الشكل المعياري الجديد
  if (stored.indexOf(PBKDF2_STD_PREFIX + '$') === 0) {
    var stdParts = stored.split('$');
    var stdRounds = Number(stdParts[1]) || 0;
    var stdWanted = String(stdParts[2] || '');
    if (stdRounds <= 0 || !stdWanted) return { ok: false, legacy: false };
    return {
      ok: safeEqual(pbkdf2Sha256Hex(password, salt, stdRounds), stdWanted),
      legacy: false,
      rounds: stdRounds,
      standard: true,
    };
  }
  if (stored.indexOf(PBKDF2_PREFIX + '$') === 0) {
    var parts = stored.split('$');
    var rounds = Number(parts[1]) || 0;
    var wanted = String(parts[2] || '');
    if (rounds <= 0 || !wanted) return { ok: false, legacy: false };
    return { ok: safeEqual(slowHashHex(password, salt, rounds), wanted), legacy: false, rounds: rounds };
  }
  // الشكل القديم: SHA-256 مع الملح. لو صح بنرقّيه لـPBKDF2 في نفس اللحظة.
  return { ok: safeEqual(hash(password, salt), stored), legacy: true };
}

function writeRow(user) {
  var tab = sheet();
  var cols = userColumns(tab);
  var map = cols.map;
  // حارس ضد كتابة صفوف وهمية: الشيت كان بياخد صفوف فاضية بعمودين «٠» بس،
  // لأن الكتابة كانت بتتنفذ حتى لو المستخدم فاضي أو الصف بتاع حد تاني.
  var phone = cellText(user && user.phone);
  var at = Number(user && user.rowIndex) || 0;
  if (!phone) return false;
  var maxRows = typeof tab.getMaxRows === 'function' ? tab.getMaxRows() : 0;
  if (at < 2 || (maxRows && at > maxRows)) return false;
  if (map.phone >= 0 && at <= tab.getLastRow()) {
    var stored = normalizeStoredPhone(tab.getRange(at, map.phone + 1).getValue());
    if (stored && stored !== normalizeStoredPhone(phone)) return false;
  }
  var row = new Array(cols.width);
  for (var i = 0; i < cols.width; i += 1) row[i] = '';
  var put = function (at, value) { if (at >= 0) row[at] = value; };
  put(map.phone, cellText(user.phone));
  put(map.name, cellText(user.name));
  put(map.role, user.role);
  put(map.hash, user.hash);
  put(map.salt, user.salt);
  put(map.created, cellText(user.created_at));
  put(map.status, user.status);
  put(map.attempts, user.attempts);
  put(map.city, cellText(user.city || ''));
  put(map.address, cellText(user.address || ''));
  put(map.lockUntil, user.lockUntil || 0);
  put(map.lastFail, user.lastFailAt || 0);
  var range = tab.getRange(at, 1, 1, cols.width);
  range.setNumberFormat('@');
  range.setValues([row]);
  return true;
}

// تحديث بيانات الحساب من الموقع: الاسم والمدينة والعنوان (والرقم لو اتغيّر).
function updateProfile(params) {
  var phone = phoneFromToken(params.token);
  if (!phone) return sessionExpired();
  var name = String(params.name == null ? '' : params.name).trim();
  var city = String(params.city == null ? '' : params.city).trim();
  var address = String(params.address == null ? '' : params.address).trim();
  var newPhone = normalizePhone(params.phone || phone);
  if (name.length < 2) return { ok: false, field: 'name', error: 'الاسم قصير جداً.' };
  if (!validPhone(newPhone)) return { ok: false, field: 'phone', error: 'رقم الهاتف غير صحيح (11 رقماً يبدأ بـ 010 أو 011 أو 012 أو 015).' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var user = findUser(phone);
    if (!user) return sessionExpired();
    var phoneNote = '';
    var phoneChanged = false;
    if (newPhone !== user.phone) {
      // رقم حساب المالك مقفول: بنسيب الرقم زي ما هو ونكمّل حفظ الاسم والمدينة والعنوان.
      if (isOwnerPhone(user.phone) || isOwnerPhone(newPhone)) {
        newPhone = user.phone;
        phoneNote = 'رقم حساب المالك مايتغيّرش من هنا، وباقي البيانات اتحفظت.';
      } else if (findUser(newPhone)) {
        return { ok: false, field: 'phone', error: 'الرقم ده مسجل بالفعل.' };
      } else {
        phoneChanged = true;
      }
    }
    user.name = name;
    user.city = city;
    user.address = address;
    if (phoneChanged) {
      // الصف الجديد بيتكتب الأول، وبعد ما ينجح بنمسح القديم — عشان الحساب ما يضيعش لو الكتابة فشلت.
      var oldIndex = user.rowIndex;
      var tab = sheet();
      var width = userColumns(tab).width;
      user.phone = newPhone;
      user.rowIndex = Math.max(tab.getLastRow() + 1, 2);
      writeRow(user);
      // الصف القديم بيتشال بالكامل بعد ما الصف الجديد اتكتب. لو الحذف فشل بنفضّيه كاحتياط.
      try {
        tab.deleteRow(oldIndex);
      } catch (deleteError) {
        var blank = [];
        for (var i = 0; i < width; i += 1) blank.push('');
        var clear = tab.getRange(oldIndex, 1, 1, width);
        clear.setNumberFormat('@');
        clear.setValues([blank]);
      }
      // الجلسة بتنتقل مع الرقم الجديد بدل ما العميل يطلع برة.
      renameTokensPhone(phone, newPhone);
    } else {
      writeRow(user);
    }
    var saved = { ok: true, user: { phone: user.phone, name: user.name, role: user.role, city: user.city, address: user.address } };
    if (phoneChanged) saved.phoneChanged = true;
    if (phoneNote) saved.note = phoneNote;
    return saved;
  } catch (err) {
    return serviceError(err, 'تعذر حفظ البيانات. حاول تاني.');
  } finally { lock.releaseLock(); }
}

function appendUser(user) {
  var tab = sheet();
  user.rowIndex = Math.max(tab.getLastRow() + 1, 2);
  writeRow(user);
}

function signup(params) {
  var phone = normalizePhone(params.phone);
  var name = String(params.name || '').trim();
  var password = String(params.password || '');
  if (!validPhone(phone)) return { ok: false, field: 'phone', error: 'رقم الموبايل لازم 11 رقماً ويبدأ بـ 010 أو 011 أو 012 أو 015.' };
  if (name.length < 2) return { ok: false, field: 'name', error: 'اكتب اسمك (حرفين على الأقل).' };
  if (password.length < 8) return { ok: false, field: 'password', error: 'كلمة السر قصيرة (8 أحرف على الأقل).' };
  // حد للتسجيل: 3 محاولات لكل رقم في الساعة و 20 تسجيل جديد للساعة على مستوى المتجر.
  pruneRateLimits();
  if (!rateLimit('signup-phone', phone, 3, 3600).ok) return { ok: false, field: 'phone', error: 'محاولات كثيرة على الرقم ده. جرّب بعد شوية.' };
  if (!rateLimit('signup-all', '-', 20, 3600).ok) return { ok: false, error: 'التسجيل مشغول دلوقتي. جرّب بعد شوية.' };
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (findUser(phone)) return { ok: false, field: 'phone', error: 'الرقم مسجل بالفعل.' };
    var fresh = newPasswordHash(password);
    appendUser({ phone: phone, name: name, role: 'customer', hash: fresh.hash, salt: fresh.salt,
      created_at: new Date().toISOString(), status: 'active', attempts: 0 });
    // التوكن بيرجع مع التسجيل نفسه: مفيش حساب بيتفتح من غير جلسة شغالة،
    // وبكده ما بيحصلش إن التسجيل ينجح والدخول بعده يقول «الرقم غير مسجل».
    return { ok: true, token: issueToken(phone), expiresAt: tokenExpiresAt(), user: { phone: phone, name: name, role: 'customer' } };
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
      // ممنوع نطبع رقم المالك في أي رسالة — الرسالة عامة وواضحة.
      return { ok: false, field: 'phone', error: 'الرقم ده مش حساب المالك. ادخل برقم حساب المحل.' };
    }
    // رسالة واحدة لكل فشل: ممنوع نعرف حد إن الرقم ده متسجل ولا لأ (كان بيسمح بحصر أرقام العملاء).
    var genericFail = { ok: false, field: 'password', error: 'الرقم أو كلمة السر غير صحيحة.' };
    if (!user) {
      // هاش وهمي بنفس التكلفة: الرد ما يبقاش أسرع لرقم مش مسجل (يمنع معرفة الأرقام بالتوقيت).
      slowHashHex(password, 'beefbeefbeefbeefbeefbeefbeefbeef', SLOW_ROUNDS);
      return genericFail;
    }
    if (user.status !== 'active') return { ok: false, field: 'phone', error: 'الحساب مش متاح. كلّم صاحب المحل.' };
    var now = Date.now();
    // القفل بمهلة: لو المهلة عدّت الحساب بيرجع يشتغل لوحده من غير تدخل حد.
    if (user.lockUntil && user.lockUntil > now) {
      var minutes = Math.max(1, Math.ceil((user.lockUntil - now) / 60000));
      return { ok: false, field: 'password', error: 'محاولات كثيرة. جرّب بعد ' + minutes + ' دقيقة.' };
    }
    var check = verifyPassword(password, user);
    if (!check.ok) {
      var attempts = (user.lockUntil && user.lockUntil <= now ? 0 : user.attempts) + 1;
      user.attempts = attempts;
      user.lastFailAt = now;
      user.lockUntil = 0;
      // قفل قصير (دقيقة) مش ربع ساعة: القفل الطويل كان بيسمح لأي حد يعطّل حساب عميل
      // بمجرد ما يعرف رقمه. وحساب المالك مش بيتقفل خالص عشان المحل ما يتوقفش.
      if (attempts >= MAX_ATTEMPTS && !isOwnerPhone(phone)) {
        user.attempts = 0;
        user.lockUntil = now + LOGIN_LOCK_MS;
      }
      writeRow(user);
      return genericFail;
    }
    // ترقية تدريجية: أول دخول ناجح بكلمة سر قديمة بيخزنها بـPBKDF2.
    if (check.legacy || user.attempts || user.lockUntil || !check.standard || (check.rounds && check.rounds < PBKDF2_STD_ROUNDS)) {
      if (check.legacy || !check.standard || (check.rounds && check.rounds < PBKDF2_STD_ROUNDS)) {
        var upgraded = newPasswordHash(password);
        user.hash = upgraded.hash;
        user.salt = upgraded.salt;
      }
      user.attempts = 0;
      user.lockUntil = 0;
      writeRow(user);
    }
    // توكن المالك ١٢ ساعة، وتوكن العميل ٣٠ يوم.
    var ttl = isOwnerPhone(user.phone) ? OWNER_TOKEN_TTL_MS : TOKEN_TTL_MS;
    return { ok: true, token: issueToken(user.phone, ttl), expiresAt: Date.now() + ttl, user: { phone: user.phone, name: user.name, role: user.role } };
  } finally { lock.releaseLock(); }
}

function setPassword(params) {
  var phone = normalizePhone(params.phone);
  var current = String(params.current || '');
  var next = String(params.next || '');
  if (!validPhone(phone)) return { ok: false, field: 'phone', error: 'رقم الهاتف غير صحيح.' };
  if (next.length < 8) return { ok: false, field: 'password', error: 'كلمة السر قصيرة (8 أحرف على الأقل).' };
  // الجلسة بتحدد مين اللي بيغيّر: صاحب الحساب، أو المالك وهو بيعمل إعادة تعيين لحساب عميل.
  // رمز المالك لوحده مبقاش يقدر يغيّر كلمة سر أي رقم.
  var caller = phoneFromToken(params.token);
  // توكن ساري إلزامي: كلمة السر الحالية لوحدها مش إثبات كفاية.
  if (!caller) return { ok: false, code: 'session', field: 'session', error: 'لازم تسجّل الدخول الأول عشان تغيّر كلمة السر.' };
  if (caller && caller !== phone && !isOwnerPhone(caller)) {
    return { ok: false, code: 'forbidden', field: 'session', error: 'مش مسموح تغيّر كلمة سر رقم مش بتاعك.' };
  }
  var ownerReset = Boolean(caller && caller !== phone && isOwnerPhone(caller));
  // حد للمحاولات على تغيير كلمة السر (بالرقم المستهدف) بمهلة مش قفل نهائي.
  pruneRateLimits();
  if (!rateLimit('pw', phone, MAX_ATTEMPTS, 15 * 60).ok) {
    return { ok: false, field: 'password', error: 'محاولات كثيرة على الرقم ده. جرّب بعد ربع ساعة.' };
  }
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var user = findUser(phone);
    if (!user) return { ok: false, field: 'phone', error: 'الرقم غير مسجل في التطبيق.' };
    if (!ownerReset) {
      // لازم كلمة السر الحالية دايمًا: التوكن لوحده مش إثبات كفاية،
      // لأن أي حد ماسك الموبايل مفتوح يقدر يغيّر كلمة السر من غير ما يعرفها.
      if (!verifyPassword(current, user).ok) return { ok: false, field: 'current', error: 'كلمة السر الحالية غير صحيحة.' };
    }
    var freshHash = newPasswordHash(next);
    user.salt = freshHash.salt;
    user.hash = freshHash.hash;
    user.attempts = 0;
    user.lockUntil = 0;
    writeRow(user);
    return { ok: true };
  } catch (err) {
    return serviceError(err, 'تعذر تغيير كلمة السر دلوقتي. حاول تاني.');
  } finally { lock.releaseLock(); }
}

// رمز المالك: بقى يتبعت كنص مرة واحدة على HTTPS والسيرفر بيهشّره بـsalt وحلقة تكرار.
// الهاش المحمول القديم (pinHash) لسه مقبول مؤقتًا عشان التطبيقات اللي ما اتحدّثتشش،
// وأي دخول ناجح بيرجّع توكن جلسة للمالك بينتهي لوحده.
var MAX_OWNER_FAILS = 5;
var OWNER_LOCK_MINUTES = 10;
var OWNER_PIN_ROUNDS = 2000;
var OWNER_TOKEN_HOURS = 2;

function ownerPinHash() { return PropertiesService.getScriptProperties().getProperty('OWNER_PIN_HASH') || ''; }
function ownerPinSalt() { return PropertiesService.getScriptProperties().getProperty('OWNER_PIN_SALT') || ''; }
function ownerPinV2() { return PropertiesService.getScriptProperties().getProperty('OWNER_PIN_V2') || ''; }
function ownerPinConfigured() { return Boolean(ownerPinV2() || ownerPinHash()); }

function ownerLockedUntil() { return Number(PropertiesService.getScriptProperties().getProperty('OWNER_LOCK_UNTIL') || 0); }
function ownerFails() { return Number(PropertiesService.getScriptProperties().getProperty('OWNER_FAILS') || 0); }

// مقارنة ثابتة الوقت عشان فرق الزمن ما يسرّبش أي حرف صح.
function safeEqual(a, b) {
  var left = String(a == null ? '' : a);
  var right = String(b == null ? '' : b);
  if (left.length !== right.length) return false;
  var diff = 0;
  for (var i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function pinDigest(pin, salt) {
  var digest = hash(String(pin), salt);
  for (var i = 0; i < OWNER_PIN_ROUNDS; i += 1) digest = hash(digest, salt);
  return digest;
}

function registerOwnerPin(params) {
  var props = PropertiesService.getScriptProperties();
  var pin = String(params.pin || '').trim();
  var legacy = String(params.pinHash || '').trim().toLowerCase();
  if (pin && !/^[0-9]{4,12}$/.test(pin)) return { ok: false, error: 'رمز المالك لازم يكون من 4 لـ 12 رقم.' };
  if (!pin && !legacy) return { ok: false, error: 'اكتب رمز المالك.' };
  if (legacy && !/^[0-9a-f]{16,128}$/.test(legacy)) return { ok: false, error: 'هاش غير صحيح.' };
  if (ownerPinConfigured()) {
    // إعادة تسجيل نفس الرمز مش تغيير: بنقبلها كانها فحص.
    var same = false;
    if (pin && ownerPinV2() && ownerPinSalt()) same = safeEqual(pinDigest(pin, ownerPinSalt()), ownerPinV2());
    if (!same && legacy && ownerPinHash()) same = safeEqual(legacy, ownerPinHash());
    if (same) return { ok: true, already: true };
    var gate = ownerGate({ token: params.token, pin: String(params.pin_old || ''), pinHash: String(params.pinHash_old || '') });
    if (!gate.ok) return { ok: false, error: 'لتغيير رمز المالك لازم تدخل بالرمز الحالي الأول.' };
  } else {
    // أول مرة: كود الإعداد اللي بيتحط من محرر السكربت (setOwnerCode).
    var code = String(params.setup_code || '').trim();
    if (!code || !safeEqual(code, ownerCode())) {
      return { ok: false, error: 'كود إعداد المالك غير صحيح. شغّل setOwnerCode من محرر السكربت وابعت نفس الكود.' };
    }
  }
  if (pin) {
    var salt = makeSalt();
    props.setProperty('OWNER_PIN_SALT', salt);
    props.setProperty('OWNER_PIN_V2', pinDigest(pin, salt));
  }
  // الهاش المحمول بيتحفظ للتوافق بس، ومش هيتقبل لو فيه رمز v2 وسابه.
  if (legacy) props.setProperty('OWNER_PIN_HASH', legacy);
  props.setProperty('OWNER_FAILS', '0');
  props.deleteProperty('OWNER_LOCK_UNTIL');
  return { ok: true, already: false, legacy: !pin };
}

// تصحيح لمرة واحدة: القفل اللي اتحط قبل إصلاح «الطلب من غير رمز بيتحسب فشل»
// كان بيقفل باب المالك على صاحبه. بنشيله مرة واحدة بس عند أول طلب بعد النشر.
function migrateOwnerLockOnce_() {
  try {
    var props = PropertiesService.getScriptProperties();
    if (props.getProperty('OWNER_LOCK_FIX_V1') === '1') return;
    props.deleteProperty('OWNER_LOCK_UNTIL');
    props.setProperty('OWNER_FAILS', '0');
    props.setProperty('OWNER_LOCK_FIX_V1', '1');
  } catch (err) { /* الترحيل اختياري */ }
}

function checkOwnerPinHash(params) {
  var props = PropertiesService.getScriptProperties();
  migrateOwnerLockOnce_();
  var lockedUntil = ownerLockedUntil();
  if (lockedUntil > Date.now()) {
    var minutes = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000));
    return { ok: false, locked: true, error: 'محاولات كثيرة. جرّب بعد ' + minutes + ' دقيقة، أو ادخل بتوكن المالك.' };
  }
  var pin = String(params.pin || '').trim();
  var incoming = String(params.pinHash || '').trim().toLowerCase();
  // طلب من غير رمز خالص (تطبيق المالك بيسأل/بيحدّث من غير ما يبعت رمز) مش محاولة تخمين،
  // فما يتحسبش فشل — وإلا التحديث التلقائي بيقفل باب المالك على صاحبه.
  if (!pin && !incoming) {
    return { ok: false, counted: false, needPin: true, error: 'محتاج رمز المالك أو توكن جلسة المالك.' };
  }
  var salt = ownerPinSalt();
  var v2 = ownerPinV2();
  var legacy = ownerPinHash();
  if (!v2 && !legacy) return { ok: false, error: 'رمز المالك مش متسجل بعد.' };
  var ok = false;
  var legacyUsed = false;
  if (pin && v2 && salt) ok = safeEqual(pinDigest(pin, salt), v2);
  if (!ok && incoming && legacy) { ok = safeEqual(incoming, legacy); legacyUsed = ok; }
  if (ok) {
    props.setProperty('OWNER_FAILS', '0');
    props.deleteProperty('OWNER_LOCK_UNTIL');
    var out = { ok: true, token: issueOwnerToken(), expiresAt: tokenExpiresAt() };
    if (legacyUsed) out.legacy = true;
    if (legacyUsed && !v2) out.upgrade = true;
    return out;
  }
  // تبطيء بسيط لكل محاولة فاشلة بدل ما نخلي التخمين مجاني.
  try { Utilities.sleep(600); } catch (ignore) { /* التبطيء اختياري */ }
  var fails = ownerFails() + 1;
  if (fails >= MAX_OWNER_FAILS) {
    props.setProperty('OWNER_FAILS', '0');
    props.setProperty('OWNER_LOCK_UNTIL', String(Date.now() + OWNER_LOCK_MINUTES * 60 * 1000));
    return { ok: false, error: 'محاولات كثيرة. الباب مقفول عشر دقايق وبعدها بيرجع لوحده.' };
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
  // عمود «كود الطلب» (ROS#0006): بيتقرا مرة واحدة ونحطه في كل طلب باسم newCode
  // جنب «الكود» القديم اللي بيفضل زي ما هو.
  var codeAt = columnIndex(header, ['كود الطلب', 'order_code']);
  var orders = values.map(function (row) {
    var obj = {};
    header.forEach(function (name, index) { if (name) obj[name] = row[index]; });
    obj.newCode = codeAt >= 0 ? String(row[codeAt] == null ? '' : row[codeAt]).trim() : '';
    return obj;
  });
  // group=code: طلب واحد لكل كود بدل صف لكل صنف (تطبيق المالك بيستخدمه).
  // من غير البارامتر ده الرد زي ما هو بالحرف، فالمتجر ما بيتأثرش.
  if (String(params.group || '').trim().toLowerCase() === 'code') orders = groupOrdersByCode_(orders);
  return { ok: true, orders: orders };
}

// ===================== أدوات مشتركة لأكشنات تطبيق المالك =====================

// يرجّع قيمة أول مفتاح موجود في السجل (التطبيق بيبعت أسماء مختلفة لنفس الحقل).
function pickAlias_(record, aliases) {
  if (!record) return undefined;
  for (var i = 0; i < aliases.length; i += 1) {
    var key = aliases[i];
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
}

function tabHeader_(tab) {
  var width = Math.max(tab.getLastColumn(), 1);
  return tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) {
    return String(cell == null ? '' : cell).trim();
  });
}

// رقم أول صف فيه القيمة دي في العمود، أو 0 لو مش موجود.
function findRowByValue_(tab, colIndexZero, value) {
  if (!tab || colIndexZero < 0) return 0;
  var last = tab.getLastRow();
  if (last < 2) return 0;
  var wanted = String(value == null ? '' : value).trim();
  if (!wanted) return 0;
  var values = tab.getRange(2, colIndexZero + 1, last - 1, 1).getValues();
  for (var i = 0; i < values.length; i += 1) {
    if (String(values[i][0] == null ? '' : values[i][0]).trim() === wanted) return i + 2;
  }
  return 0;
}

// أول رقم صحيح فاضي في عمود الكود (الأكواد في الشيت متسلسلة ١،٢،٣…).
function nextFreeCode_(tab, colIndexZero) {
  var used = {};
  var last = tab.getLastRow();
  if (last >= 2 && colIndexZero >= 0) {
    var values = tab.getRange(2, colIndexZero + 1, last - 1, 1).getValues();
    for (var i = 0; i < values.length; i += 1) {
      var n = parseInt(String(values[i][0] == null ? '' : values[i][0]).trim(), 10);
      if (!isNaN(n) && n > 0) used[n] = true;
    }
  }
  var next = 1;
  while (used[next]) next += 1;
  return next;
}

// بعد أي كتابة في الكتالوج بنمسح الكاش عشان القراءة الجديدة تبان فورًا.
function invalidateCatalog_() {
  try { CacheService.getScriptCache().remove('catalog:payload'); } catch (err) { /* الكاش اختياري */ }
}

// نسخة احتياطية لصف قبل أي مسح: نفس العناوين + عمود «وقت الحذف».
function backupRow_(tab, header, rowAt, tabName) {
  var name = 'نسخة احتياطية - ' + tabName;
  var book = bookOf();
  var backup = book.getSheetByName(name);
  if (!backup) backup = book.insertSheet(name);
  if (backup.getLastRow() === 0) backup.appendRow(header.concat(['وقت الحذف']));
  var row = tab.getRange(rowAt, 1, 1, header.length).getValues()[0].concat([new Date().toISOString()]);
  backup.getRange(backup.getLastRow() + 1, 1, 1, row.length).setValues([row]);
  SpreadsheetApp.flush();
  return name;
}

function parseFieldValue_(field, value) {
  var type = field.type || 'text';
  if (type === 'number' || type === 'int') {
    if (String(value).trim() === '') return { value: '' };
    var cleaned = String(value).replace(/[^0-9.\-]/g, '');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') return { error: '«' + field.label + '» لازم يكون رقم.' };
    var n = Number(cleaned);
    if (!isFinite(n)) return { error: '«' + field.label + '» لازم يكون رقم.' };
    if (type === 'int') {
      var i = Math.round(n);
      if (i < 0) return { error: '«' + field.label + '» لازم يكون رقم موجب.' };
      return { value: i };
    }
    if (n < 0) return { error: '«' + field.label + '» لازم يكون رقم موجب.' };
    return { value: n };
  }
  if (type === 'bool') {
    var raw = String(value).trim().toLowerCase();
    var on = raw === '1' || raw === 'true' || raw === 'on' || raw === 'yes' || raw === 'active'
      || raw === 'متوفر' || raw === 'مفعل' || raw === 'مفعّل' || raw === 'نشط';
    return { value: on ? '1' : '0' };
  }
  return { value: String(value) };
}

// حفظ عنصر (صنف/تصنيف/عرض/إعلان/منطقة/مندوب) في تبويبه.
// الكود موجود = تعديل نفس الصف. كود جديد = أول رقم فاضي. مفاتيح نصية (زي «المنطقة»)
// مطلوبة وبتبقى هي المفتاح.
function entitySave_(params, cfg) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  return entitySaveCore_(params, cfg);
}

// نفس الحفظ من غير بوابة: مساعدي بيدخل من assistant.gs بعد ما بيتأكد من مفتاحه،
// وبينادي نفس الدالة دي عشان البيانات تفضل في مسار واحد (مش نسخة تانية).
function entitySaveCore_(params, cfg) {
  var tab = bookOf().getSheetByName(cfg.tab);
  if (!tab) return { ok: false, error: 'تبويب «' + cfg.tab + '» مش موجود.' };
  var header = tabHeader_(tab);
  var keyAt = columnIndex(header, cfg.keyHeaders);
  if (keyAt < 0) return { ok: false, error: 'عمود المفتاح مش موجود في «' + cfg.tab + '».' };
  // بعض الأكشنات (زي مناطق التوصيل) بتبعت الحقول مسطّحة في نفس الطلب مش جوه كائن.
  var record = cfg.flat ? params : params[cfg.source];
  if (typeof record === 'string') {
    try { record = JSON.parse(record); } catch (err) { return { ok: false, error: 'بيانات غير مقروءة.' }; }
  }
  if (!record || typeof record !== 'object') return { ok: false, error: 'بيانات ' + cfg.label + ' ناقصة.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var cells = {};
    var firstError = '';
    cfg.fields.forEach(function (field) {
      var at = columnIndex(header, field.headers);
      if (at < 0) return;
      var value = pickAlias_(record, field.aliases || []);
      if (value === undefined) return;
      var parsed = parseFieldValue_(field, value);
      if (parsed.error) { if (!firstError) firstError = parsed.error; return; }
      // الصور بتوصل من التطبيق كـ«media:<id>»: لازم تتحول لرابط عام قبل الكتابة في الشيت.
      if (isImageField_(field)) {
        var resolvedImage = resolveMediaRefs_(parsed.value);
        if (resolvedImage.error) { if (!firstError) firstError = resolvedImage.error; return; }
        parsed.value = resolvedImage.value;
      }
      cells[at] = parsed.value;
    });
    if (firstError) return { ok: false, error: firstError };
    // حقل مطلوب اتبعت فاضي = مدخل غلط، حتى لو الصف موجود.
    for (var r = 0; r < (cfg.required || []).length; r += 1) {
      var requiredName = cfg.required[r];
      var requiredAt = columnIndex(header, [requiredName]);
      if (requiredAt >= 0 && cells[requiredAt] !== undefined && !String(cells[requiredAt]).trim()) {
        return { ok: false, error: '«' + requiredName + '» مطلوب.' };
      }
    }
    var wantedKey = String(cells[keyAt] == null ? '' : cells[keyAt]).trim();
    var rowAt = wantedKey ? findRowByValue_(tab, keyAt, wantedKey) : 0;
    var created = false;
    if (!rowAt) {
      if (cfg.keyType === 'text') {
        if (!wantedKey) return { ok: false, error: '«' + cfg.keyLabel + '» مطلوب.' };
      } else {
        if (!wantedKey) cells[keyAt] = nextFreeCode_(tab, keyAt);
        rowAt = tab.getLastRow() + 1;
        created = true;
      }
    }
    if (!rowAt) rowAt = tab.getLastRow() + 1;
    // صف جديد لازم يكون فيه الحقول المطلوبة كلها.
    if (created) {
      for (var q = 0; q < (cfg.required || []).length; q += 1) {
        var mustName = cfg.required[q];
        var mustAt = columnIndex(header, [mustName]);
        if (mustAt >= 0 && !String(cells[mustAt] == null ? '' : cells[mustAt]).trim()) {
          return { ok: false, error: '«' + mustName + '» مطلوب.' };
        }
      }
    }
    var touched = 0;
    var width = Math.max(tab.getLastColumn(), header.length, 1);
    var rowValues = rowAt <= tab.getLastRow()
      ? tab.getRange(rowAt, 1, 1, width).getValues()[0]
      : new Array(width).fill('');
    Object.keys(cells).forEach(function (key) {
      rowValues[Number(key)] = cells[key];
      touched += 1;
    });
    if (!touched) return { ok: false, error: 'مفيش أي حقل معروف في ' + cfg.label + '.' };
    // كتابة واحدة للصف كله: لو حصل خطأ في النص، مفيش صف بيكتب نصه.
    tab.getRange(rowAt, 1, 1, width).setValues([rowValues]);
    SpreadsheetApp.flush();
    invalidateCatalog_();
    var saved = {};
    header.forEach(function (name, index) { if (name && cells[index] !== undefined) saved[name] = cells[index]; });
    return { ok: true, saved: saved, code: cells[keyAt], created: created, row: rowAt };
  } catch (err) {
    return serviceError(err, 'مش قادرين نحفظ ' + cfg.label + ' دلوقتي. حاول تاني.');
  } finally { lock.releaseLock(); }
}

// مسح عنصر: نسخة احتياطية للصف الأول، وبعدها مسح الصف.
function entityDelete_(params, cfg) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  return entityDeleteCore_(params, cfg);
}

// نفس المسح من غير بوابة (نسخة احتياطية للصف الأول، وبعدها مسحه) — بيستخدمه مساعدي.
function entityDeleteCore_(params, cfg) {
  var tab = bookOf().getSheetByName(cfg.tab);
  if (!tab) return { ok: false, error: 'تبويب «' + cfg.tab + '» مش موجود.' };
  var header = tabHeader_(tab);
  var keyAt = columnIndex(header, cfg.keyHeaders);
  if (keyAt < 0) return { ok: false, error: 'عمود المفتاح مش موجود في «' + cfg.tab + '».' };
  var key = String(params[cfg.keyParam] == null ? '' : params[cfg.keyParam]).trim();
  if (!key) return { ok: false, error: '«' + cfg.keyLabel + '» مطلوب.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var rowAt = findRowByValue_(tab, keyAt, key);
    if (!rowAt) return { ok: false, code: 'notfound', error: cfg.label + ' مش موجود.' };
    var backup = backupRow_(tab, header, rowAt, cfg.tab);
    tab.deleteRow(rowAt);
    SpreadsheetApp.flush();
    invalidateCatalog_();
    return { ok: true, code: key, backup: backup };
  } catch (err) {
    return serviceError(err, 'مش قادرين نمسح ' + cfg.label + ' دلوقتي. حاول تاني.');
  } finally { lock.releaseLock(); }
}

function rowsAsObjects_(tab) {
  var header = tabHeader_(tab);
  var last = tab.getLastRow();
  var rows = [];
  if (last < 2) return rows;
  var values = tab.getRange(2, 1, last - 1, header.length).getValues();
  values.forEach(function (row) {
    var obj = {};
    var empty = true;
    header.forEach(function (name, index) {
      if (!name) return;
      obj[name] = row[index];
      if (String(row[index] == null ? '' : row[index]).trim() !== '') empty = false;
    });
    if (!empty) rows.push(obj);
  });
  return rows;
}

// ===== الأصناف =====
var ITEM_FIELDS = [
  { headers: ['الكود', 'code'], aliases: ['code', 'الكود', 'id'], type: 'int', label: 'الكود' },
  { headers: ['الاسم', 'name'], aliases: ['name', 'الاسم'], type: 'text', label: 'الاسم' },
  { headers: ['التصنيف', 'category'], aliases: ['category', 'categoryCode', 'التصنيف'], type: 'text', label: 'التصنيف' },
  { headers: ['السعر', 'price'], aliases: ['price', 'السعر'], type: 'number', label: 'السعر' },
  { headers: ['السعر القديم', 'old_price'], aliases: ['oldPrice', 'old_price', 'السعر القديم'], type: 'number', label: 'السعر القديم' },
  { headers: ['التقييم', 'rating'], aliases: ['rating', 'التقييم'], type: 'number', label: 'التقييم' },
  { headers: ['الوصف', 'description'], aliases: ['description', 'desc', 'الوصف'], type: 'text', label: 'الوصف' },
  { headers: ['الوحدة', 'unit'], aliases: ['unit', 'الوحدة'], type: 'text', label: 'الوحدة' },
  { headers: ['رابط الصورة', 'image'], aliases: ['image', 'imageUrl', 'photo', 'رابط الصورة'], type: 'text', label: 'رابط الصورة' },
  { headers: ['متوفر', 'available'], aliases: ['available', 'متوفر'], type: 'bool', label: 'متوفر' },
  { headers: ['صور إضافية', 'images'], aliases: ['images', 'صور إضافية'], type: 'text', label: 'صور إضافية' }
];

var ITEM_ENTITY_CFG = {
  tab: 'العناصر', label: 'الصنف', source: 'item', keyType: 'int',
  keyHeaders: ['الكود', 'code'], keyLabel: 'كود الصنف',
  fields: ITEM_FIELDS, required: ['الاسم']
};

function itemsSave(params) {
  return entitySave_(params, ITEM_ENTITY_CFG);
}

function itemsDelete(params) {
  return entityDelete_(params, {
    tab: 'العناصر', label: 'الصنف', keyParam: 'code', keyLabel: 'كود الصنف',
    keyHeaders: ['الكود', 'code']
  });
}

// ===== التصنيفات =====
function categoriesSave(params) {
  return entitySave_(params, {
    tab: 'التصنيفات', label: 'التصنيف', source: 'category', keyType: 'int',
    keyHeaders: ['الكود', 'code'], keyLabel: 'كود التصنيف',
    fields: [
      { headers: ['الكود', 'code'], aliases: ['code', 'الكود'], type: 'int', label: 'الكود' },
      { headers: ['الاسم', 'name'], aliases: ['name', 'الاسم'], type: 'text', label: 'الاسم' },
      { headers: ['الأيقونة', 'icon'], aliases: ['icon', 'الأيقونة'], type: 'text', label: 'الأيقونة' },
      { headers: ['اللون الأول', 'color1'], aliases: ['color1', 'color', 'اللون الأول'], type: 'text', label: 'اللون الأول' },
      { headers: ['اللون الثاني', 'color2'], aliases: ['color2', 'colorTwo', 'اللون الثاني'], type: 'text', label: 'اللون الثاني' },
      { headers: ['الترتيب', 'order'], aliases: ['order', 'sort', 'الترتيب'], type: 'int', label: 'الترتيب' }
    ],
    required: ['الاسم']
  });
}

function categoriesDelete(params) {
  return entityDelete_(params, {
    tab: 'التصنيفات', label: 'التصنيف', keyParam: 'code', keyLabel: 'كود التصنيف',
    keyHeaders: ['الكود', 'code']
  });
}

// ===== العروض =====
var OFFER_ENTITY_CFG = {
    tab: 'العروض', label: 'العرض', source: 'offer', keyType: 'int',
    keyHeaders: ['الكود', 'code'], keyLabel: 'كود العرض',
    fields: [
      { headers: ['الكود', 'code'], aliases: ['code', 'الكود'], type: 'int', label: 'الكود' },
      { headers: ['الاسم', 'name'], aliases: ['name', 'الاسم'], type: 'text', label: 'الاسم' },
      { headers: ['النوع', 'kind'], aliases: ['kind', 'type', 'النوع'], type: 'text', label: 'النوع' },
      { headers: ['القيمة', 'value'], aliases: ['value', 'القيمة'], type: 'number', label: 'القيمة' },
      { headers: ['ينطبق على', 'scope'], aliases: ['scope', 'ينطبق على'], type: 'text', label: 'ينطبق على' },
      { headers: ['الهدف', 'target'], aliases: ['target', 'الهدف'], type: 'text', label: 'الهدف' },
      { headers: ['يبدأ', 'start'], aliases: ['start', 'startsAt', 'يبدأ'], type: 'text', label: 'يبدأ' },
      { headers: ['ينتهي', 'end'], aliases: ['end', 'endsAt', 'ينتهي'], type: 'text', label: 'ينتهي' },
      { headers: ['الحالة', 'status'], aliases: ['status', 'الحالة'], type: 'text', label: 'الحالة' },
      { headers: ['الوصف', 'description'], aliases: ['description', 'desc', 'الوصف'], type: 'text', label: 'الوصف' },
      { headers: ['رابط الصورة', 'image'], aliases: ['image', 'photo', 'رابط الصورة'], type: 'text', label: 'رابط الصورة' }
    ],
    required: ['الاسم']
  };

function offersSave(params) {
  return entitySave_(params, OFFER_ENTITY_CFG);
}

function offersDelete(params) {
  return entityDelete_(params, {
    tab: 'العروض', label: 'العرض', keyParam: 'code', keyLabel: 'كود العرض',
    keyHeaders: ['الكود', 'code']
  });
}

// ===== الإعلانات =====
var AD_ENTITY_CFG = {
    tab: 'الإعلانات', label: 'الإعلان', source: 'ad', keyType: 'int',
    keyHeaders: ['الكود', 'code'], keyLabel: 'كود الإعلان',
    fields: [
      { headers: ['الكود', 'code'], aliases: ['code', 'الكود'], type: 'int', label: 'الكود' },
      { headers: ['النص', 'text'], aliases: ['text', 'title', 'النص'], type: 'text', label: 'النص' },
      { headers: ['رابط الصورة', 'image'], aliases: ['image', 'photo', 'رابط الصورة'], type: 'text', label: 'رابط الصورة' },
      { headers: ['الرابط', 'link'], aliases: ['link', 'url', 'الرابط'], type: 'text', label: 'الرابط' },
      { headers: ['الترتيب', 'order'], aliases: ['order', 'sort', 'الترتيب'], type: 'int', label: 'الترتيب' },
      { headers: ['يبدأ', 'start'], aliases: ['start', 'startsAt', 'يبدأ'], type: 'text', label: 'يبدأ' },
      { headers: ['ينتهي', 'end'], aliases: ['end', 'endsAt', 'ينتهي'], type: 'text', label: 'ينتهي' },
      { headers: ['الحالة', 'status'], aliases: ['status', 'الحالة'], type: 'text', label: 'الحالة' }
    ],
    required: ['النص']
  };

function adsSave(params) {
  return entitySave_(params, AD_ENTITY_CFG);
}

function adsDelete(params) {
  return entityDelete_(params, {
    tab: 'الإعلانات', label: 'الإعلان', keyParam: 'code', keyLabel: 'كود الإعلان',
    keyHeaders: ['الكود', 'code']
  });
}

// ===== مناطق التوصيل (المفتاح: اسم المنطقة) =====
function areasList(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var tab = bookOf().getSheetByName('مناطق التوصيل');
  if (!tab) return { ok: true, areas: [] };
  return { ok: true, areas: rowsAsObjects_(tab) };
}

function areasSave(params) {
  return entitySave_(params, {
    tab: 'مناطق التوصيل', label: 'المنطقة', source: 'area', keyType: 'text', flat: true,
    keyHeaders: ['area', 'المنطقة'], keyLabel: 'اسم المنطقة',
    fields: [
      { headers: ['area', 'المنطقة'], aliases: ['area', 'name', 'المنطقة'], type: 'text', label: 'المنطقة' },
      { headers: ['price', 'السعر'], aliases: ['price', 'fee', 'السعر'], type: 'number', label: 'سعر التوصيل' },
      { headers: ['active', 'الحالة'], aliases: ['active', 'status', 'الحالة'], type: 'text', label: 'الحالة' },
      { headers: ['order', 'الترتيب'], aliases: ['order', 'sort', 'الترتيب'], type: 'int', label: 'الترتيب' }
    ],
    required: ['area']
  });
}

function areasDelete(params) {
  return entityDelete_(params, {
    tab: 'مناطق التوصيل', label: 'المنطقة', keyParam: 'area', keyLabel: 'اسم المنطقة',
    keyHeaders: ['area', 'المنطقة']
  });
}

// ===== المناديب =====
function couriersList(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var tab = bookOf().getSheetByName('المناديب');
  if (!tab) return { ok: true, couriers: [] };
  return { ok: true, couriers: rowsAsObjects_(tab) };
}

function couriersSave(params) {
  return entitySave_(params, {
    tab: 'المناديب', label: 'المندوب', source: 'courier', keyType: 'int',
    keyHeaders: ['الكود', 'code'], keyLabel: 'كود المندوب',
    fields: [
      { headers: ['الكود', 'code'], aliases: ['code', 'الكود'], type: 'int', label: 'الكود' },
      { headers: ['الاسم', 'name'], aliases: ['name', 'الاسم'], type: 'text', label: 'الاسم' },
      { headers: ['الموبايل', 'phone'], aliases: ['phone', 'mobile', 'الموبايل'], type: 'text', label: 'الموبايل' },
      { headers: ['العنوان', 'address'], aliases: ['address', 'العنوان'], type: 'text', label: 'العنوان' },
      { headers: ['الحالة', 'status'], aliases: ['status', 'active', 'الحالة'], type: 'text', label: 'الحالة' },
      { headers: ['تاريخ الإضافة', 'created_at'], aliases: ['created_at', 'createdAt', 'تاريخ الإضافة'], type: 'text', label: 'تاريخ الإضافة' }
    ],
    required: ['الاسم']
  });
}

function couriersDelete(params) {
  return entityDelete_(params, {
    tab: 'المناديب', label: 'المندوب', keyParam: 'code', keyLabel: 'كود المندوب',
    keyHeaders: ['الكود', 'code']
  });
}

// ===== الطلبات: تعيين مندوب وسعر التوصيل =====
function orderRowsFor_(tab, id) {
  var cols = orderColumns(tab);
  var last = tab.getLastRow();
  if (last < 2) return { cols: cols, rows: [], values: [] };
  var values = tab.getRange(2, 1, last - 1, cols.width).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i += 1) {
    if (String(values[i][cols.map.id] == null ? '' : values[i][cols.map.id]).trim() === id) rows.push({ at: i + 2, row: values[i] });
  }
  return { cols: cols, rows: rows, values: values };
}

function orderSetDriver(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var id = String(params.code || params.orderCode || params.id || '').trim();
  if (!id) return { ok: false, error: 'كود الطلب مطلوب.' };
  var phone = normalizePhone(params.driverPhone || params.courierPhone || params.phone || '');
  var name = String(params.driverName || params.courierName || params.name || '').trim();
  if (!phone && !name) return { ok: false, error: 'اختار مندوب الأول.' };
  if (phone && !validPhone(phone)) return { ok: false, field: 'phone', error: 'رقم المندوب مش مظبوط.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = ordersSheet();
    if (!tab || tab.getLastRow() < 2) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var found = orderRowsFor_(tab, id);
    if (!found.rows.length) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var map = found.cols.map;
    var driverCode = String(params.driverCode || params.courierCode || params.driver_code || '').trim();
    // عمود «كود المندوب» مش موجود في تبويب الطلبات، فالكود بيتحط جنب الاسم في «اسم المندوب».
    var codeAt = columnIndex(found.cols.header, ['كود المندوب', 'driver_code', 'courier_code']);
    var nameText = driverCode ? (name ? name + ' (' + driverCode + ')' : '(' + driverCode + ')') : name;
    found.rows.forEach(function (entry) {
      // عمود «هاتف المندوب» = map.driver، وعمود «اسم المندوب» = map.courier.
      if (map.driver >= 0) tab.getRange(entry.at, map.driver + 1).setValue(phone);
      if (codeAt >= 0) tab.getRange(entry.at, codeAt + 1).setValue(driverCode);
      if (map.courier >= 0) tab.getRange(entry.at, map.courier + 1).setValue(nameText);
    });
    SpreadsheetApp.flush();
    return { ok: true, code: id, driverPhone: phone, driverName: nameText, driverCode: driverCode, rows: found.rows.length };
  } catch (err) {
    return serviceError(err, 'مش قادرين نعيّن المندوب دلوقتي. حاول تاني.');
  } finally { lock.releaseLock(); }
}

// تفريغ المندوب من طلب: بيمسح «هاتف المندوب» و«اسم المندوب» (وكود المندوب لو فيه عمود).
function orderClearDriver(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var id = String(params.code || params.orderCode || params.id || '').trim();
  if (!id) return { ok: false, error: 'كود الطلب مطلوب.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = ordersSheet();
    if (!tab || tab.getLastRow() < 2) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var found = orderRowsFor_(tab, id);
    if (!found.rows.length) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var map = found.cols.map;
    var codeAt = columnIndex(found.cols.header, ['كود المندوب', 'driver_code', 'courier_code']);
    found.rows.forEach(function (entry) {
      if (map.driver >= 0) tab.getRange(entry.at, map.driver + 1).setValue('');
      if (map.courier >= 0) tab.getRange(entry.at, map.courier + 1).setValue('');
      if (codeAt >= 0) tab.getRange(entry.at, codeAt + 1).setValue('');
    });
    SpreadsheetApp.flush();
    return { ok: true, code: id, cleared: true, rows: found.rows.length };
  } catch (err) {
    return serviceError(err, 'مش قادرين نفرّغ المندوب دلوقتي. حاول تاني.');
  } finally { lock.releaseLock(); }
}

// التبويبات المسموح قراءتها لتطبيق المالك. تبويبات الحسابات والجلسات ممنوعة تمامًا.
var SHEET_READ_TABS = ['الطلبات', 'العناصر', 'التصنيفات', 'العروض', 'الإعلانات', 'مناطق التوصيل', 'المناديب', 'الإعدادات'];

function sheetRead(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var tabName = String(params.tab == null ? '' : params.tab).trim();
  if (!tabName) return { ok: false, error: 'اسم التبويب مطلوب.' };
  if (SHEET_READ_TABS.indexOf(tabName) < 0) return { ok: false, error: 'التبويب ده مش متاح للقراءة.' };
  var tab = bookOf().getSheetByName(tabName);
  if (!tab) return { ok: false, error: 'التبويب مش موجود.' };
  var header = tabHeader_(tab);
  var last = tab.getLastRow();
  var rows = [];
  if (last >= 2) {
    var limit = parseInt(String(params.limit == null ? '' : params.limit).trim(), 10);
    var count = last - 1;
    if (!isNaN(limit) && limit > 0 && count > limit) count = limit;
    rows = tab.getRange(2, 1, count, header.length).getValues();
  }
  return { ok: true, sheet: { tab: tabName, headers: header, rows: rows } };
}

// سعر التوصيل: بيتغيّر معاه الإجمالي (مجموع الأصناف + التوصيل الجديد).
// لو مجموع الأصناف مش معروف، بنرفض بدل ما نخمّن رقم فلوس.
function orderSetDelivery(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var id = String(params.code || params.orderCode || params.id || '').trim();
  if (!id) return { ok: false, error: 'كود الطلب مطلوب.' };
  var fee = Number(String(params.fee == null ? '' : params.fee).replace(/[^0-9.]/g, ''));
  if (!isFinite(fee) || fee < 0 || String(params.fee == null ? '' : params.fee).trim() === '') {
    return { ok: false, error: 'سعر التوصيل لازم يكون رقم صفر أو أكتر.' };
  }
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = ordersSheet();
    if (!tab || tab.getLastRow() < 2) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var found = orderRowsFor_(tab, id);
    if (!found.rows.length) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var map = found.cols.map;
    var subtotal = 0;
    var unknown = false;
    found.rows.forEach(function (entry) {
      var price = map.itemPrice >= 0 ? parseMoney(entry.row[map.itemPrice]) : null;
      var qty = map.itemQty >= 0 ? parseMoney(entry.row[map.itemQty]) : null;
      if (price === null || qty === null) { unknown = true; return; }
      subtotal += price * qty;
    });
    if (unknown) return { ok: false, error: 'مجموع الأصناف مش معروف للطلب ده' };
    var total = Math.round((subtotal + fee) * 100) / 100;
    found.rows.forEach(function (entry) {
      if (map.delivery >= 0) tab.getRange(entry.at, map.delivery + 1).setValue(fee);
      if (map.total >= 0) tab.getRange(entry.at, map.total + 1).setValue(total);
    });
    SpreadsheetApp.flush();
    return { ok: true, code: id, delivery: fee, subtotal: Math.round(subtotal * 100) / 100, total: total, rows: found.rows.length };
  } catch (err) {
    return serviceError(err, 'مش قادرين نغيّر سعر التوصيل دلوقتي. حاول تاني.');
  } finally { lock.releaseLock(); }
}

// orders.screen: نفس orders.list مع حد أقصى للصفوف (تطبيق المالك بيبعته).
function ordersScreen(params) {
  var result = listOrders(params);
  if (!result || result.ok !== true) return result;
  var limit = parseInt(String(params.limit == null ? '' : params.limit).trim(), 10);
  if (!isNaN(limit) && limit > 0 && result.orders.length > limit) {
    result.orders = result.orders.slice(0, limit);
    result.truncated = true;
  }
  return result;
}

// تجميع صفوف الشيت في طلب واحد لكل كود: كل صف صنف، والطلب بياخد items[].
function groupOrdersByCode_(rows) {
  var byCode = {};
  var out = [];
  (rows || []).forEach(function (row, index) {
    var code = String(row['الكود'] == null ? '' : row['الكود']).trim();
    var key = code || ('__row' + index);
    var item = {
      id: row['كود الصنف'] == null ? '' : row['كود الصنف'],
      name: row['اسم الصنف'] == null ? '' : row['اسم الصنف'],
      price: row['سعر الصنف'] == null ? '' : row['سعر الصنف'],
      qty: row['الكمية'] == null ? '' : row['الكمية']
    };
    if (!byCode[key]) {
      var merged = {};
      for (var k in row) { if (row.hasOwnProperty(k)) merged[k] = row[k]; }
      merged.code = code;
      merged.items = [item];
      merged.lines = 1;
      byCode[key] = merged;
      out.push(merged);
    } else {
      byCode[key].items.push(item);
      byCode[key].lines += 1;
    }
  });
  return out;
}

// تبويب النسخة الاحتياطية للطلبات: بيتعمل لو مش موجود، وأول مرة بيتكتب فيه
// نفس عناوين «الطلبات» + عمود «وقت الحذف».
// شواهد الحذف: كل كود طلب اتحذف بيتسجل هنا نهائيًا، وأي محاولة إنشاء بنفس الكود
// بترجع «مكرر» من غير ما تكتب صف. السبب: العميل بيعيد إرسال الطلب بعد الحذف
// (نفس رقم الطلب) فكان بيرجع للشيت من جديد.
var TOMBSTONE_SHEET = 'الطلبات المحذوفة';
var TOMBSTONE_HEADERS = ['كود الطلب', 'الحساب', 'وقت الحذف'];

function tombstoneSheet_() {
  var book = bookOf();
  var tab = book.getSheetByName(TOMBSTONE_SHEET);
  if (!tab) tab = book.insertSheet(TOMBSTONE_SHEET);
  if (tab.getLastRow() === 0) tab.appendRow(TOMBSTONE_HEADERS);
  return tab;
}

function tombstoneCodes_() {
  var tab = bookOf().getSheetByName(TOMBSTONE_SHEET);
  if (!tab || tab.getLastRow() < 2) return {};
  var values = tab.getRange(2, 1, tab.getLastRow() - 1, 1).getValues();
  var out = {};
  for (var i = 0; i < values.length; i += 1) {
    var code = String(values[i][0] == null ? '' : values[i][0]).trim();
    if (code) out[code] = true;
  }
  return out;
}

function tombstoneAdd_(rows) {
  if (!rows || !rows.length) return 0;
  var tab = tombstoneSheet_();
  var stamp = new Date().toISOString();
  var payload = rows.map(function (row) { return [String(row.code || '').trim(), String(row.account || '').trim(), stamp]; })
    .filter(function (row) { return row[0]; });
  if (!payload.length) return 0;
  tab.getRange(tab.getLastRow() + 1, 1, payload.length, 3).setValues(payload);
  SpreadsheetApp.flush();
  return payload.length;
}

function orderBackupSheet_(orderHeader) {
  var name = 'نسخة احتياطية - طلبات';
  var book = bookOf();
  var tab = book.getSheetByName(name);
  if (!tab) tab = book.insertSheet(name);
  if (tab.getLastRow() === 0) tab.appendRow(orderHeader.concat(['وقت الحذف']));
  return { sheet: tab, name: name };
}

// حذف طلب (تطبيق المالك): بوابة مالك + كود الطلب.
// الترتيب مهم: نسخة احتياطية كاملة الأول في «نسخة احتياطية - طلبات»، وبعد ما تتكتب
// فعلًا بنمسح صفوف الطلب كلها. لو النسخة فشلت، مفيش مسح خالص.
function orderDelete(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var id = String(params.code || params.id || '').trim();
  if (!id) return { ok: false, error: 'كود الطلب مطلوب.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = bookOf().getSheetByName('الطلبات');
    if (!tab || tab.getLastRow() < 2) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var cols = orderColumns(tab);
    var width = Math.max(cols.width, 1);
    var header = tab.getRange(1, 1, 1, width).getValues()[0].map(cellText);
    var values = tab.getRange(2, 1, tab.getLastRow() - 1, width).getValues();
    var rowsAt = [];
    for (var r = 0; r < values.length; r += 1) {
      if (String(values[r][cols.map.id] == null ? '' : values[r][cols.map.id]).trim() !== id) continue;
      rowsAt.push(r + 2);
    }
    if (!rowsAt.length) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var backup = orderBackupSheet_(header);
    var stamp = new Date().toISOString();
    var payload = rowsAt.map(function (rowNumber) {
      return tab.getRange(rowNumber, 1, 1, width).getValues()[0].concat([stamp]);
    });
    backup.sheet.getRange(backup.sheet.getLastRow() + 1, 1, payload.length, payload[0].length).setValues(payload);
    SpreadsheetApp.flush();
    // المسح من تحت لفوق عشان أرقام الصفوف ما تتزحلقش.
    // الشواهد بتتكتب قبل المسح: بعد كده أي إعادة إرسال لنفس الكود بترفض من createOrder.
    var tombstones = rowsAt.map(function (rowNumber, index) {
      var rowValues = payload[index] || [];
      return { code: id, account: cols.map.account >= 0 ? String(rowValues[cols.map.account] || '') : '' };
    });
    for (var i = rowsAt.length - 1; i >= 0; i -= 1) tab.deleteRow(rowsAt[i]);
    SpreadsheetApp.flush();
    var marked = tombstoneAdd_(tombstones);
    return { ok: true, code: id, rows: rowsAt.length, backup: backup.name, deletedAt: stamp, tombstone: marked };
  } catch (err) {
    return serviceError(err, 'مش قادرين نحذف الطلب دلوقتي. حاول تاني.');
  } finally {
    lock.releaseLock();
  }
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
  // التطبيق ممكن يبعت التوكن بأسماء مختلفة — كلها بتقبل نفس التوكن الصالح.
  var token = String(params.token || params.owner_token || params.ownerToken
    || params.auth || params.session_token || params.access_token || '').trim();
  if (token) {
    var phone = phoneFromToken(token);
    if (phone && isOwnerPhone(phone)) return { ok: true, via: 'token' };
  }
  var gate = checkOwnerPinHash(params);
  if (gate.ok) return { ok: true, via: 'pin' };
  return { ok: false, error: gate.error || 'رمز المالك غير صحيح.' };
}

/** المالك بيجيب بيانات عميل واحد. */
function ownerGetUser(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var phone = normalizePhone(params.phone);
  if (!validPhone(phone)) return { ok: false, field: 'phone', error: 'رقم الهاتف غير صحيح.' };
  var user = findUser(phone);
  if (!user) return { ok: false, field: 'phone', error: 'الرقم غير مسجل في التطبيق.' };
  return { ok: true, user: { phone: user.phone, name: user.name, role: user.role, status: user.status, created_at: user.created_at, city: user.city, address: user.address } };
}

/** المالك بيعدّل بيانات عميل (الاسم/المدينة/العنوان). الرقم مايتغيّرش من هنا. */
function ownerSaveUser(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var phone = normalizePhone(params.phone);
  if (!validPhone(phone)) return { ok: false, field: 'phone', error: 'رقم الهاتف غير صحيح.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var user = findUser(phone);
    if (!user) return { ok: false, field: 'phone', error: 'الرقم غير مسجل في التطبيق.' };
    var name = String(params.name == null ? user.name : params.name).trim();
    if (name.length < 2) return { ok: false, field: 'name', error: 'الاسم قصير جداً.' };
    user.name = name;
    user.city = String(params.city == null ? user.city : params.city).trim();
    user.address = String(params.address == null ? user.address : params.address).trim();
    writeRow(user);
    return { ok: true, user: { phone: user.phone, name: user.name, role: user.role, status: user.status, created_at: user.created_at, city: user.city, address: user.address } };
  } finally { lock.releaseLock(); }
}

/** بيلغي كل جلسات رقم معيّن. */
function revokeUserSessions_(phone) {
  var clean = normalizePhone(phone);
  var tab = null;
  try { tab = bookOf().getSheetByName(SESSIONS_SHEET); } catch (err) { tab = null; }
  if (!tab || tab.getLastRow() < 2) return 0;
  var values = tab.getRange(2, 1, tab.getLastRow() - 1, 4).getValues();
  var count = 0;
  for (var i = 0; i < values.length; i += 1) {
    if (normalizeStoredPhone(values[i][1]) !== clean) continue;
    tab.getRange(i + 2, 4).setValue('0');
    try { CacheService.getScriptCache().remove('tok:' + String(values[i][0] || '')); } catch (err) { /* الكاش اختياري */ }
    count += 1;
  }
  return count;
}

/** المالك بيحذف حساب عميل ومعاه جلساته. حسابات المالك ما بتتمسحش من هنا. */
function ownerDeleteUser(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var phone = normalizePhone(params.phone);
  if (!validPhone(phone)) return { ok: false, field: 'phone', error: 'رقم الهاتف غير صحيح.' };
  if (isOwnerPhone(phone)) return { ok: false, error: 'حساب المالك مايتمسحش من هنا.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var user = findUser(phone);
    if (!user) return { ok: false, field: 'phone', error: 'الرقم غير مسجل في التطبيق.' };
    var tab = sheet();
    tab.deleteRow(user.rowIndex);
    var sessions = revokeUserSessions_(phone);
    SpreadsheetApp.flush();
    return { ok: true, phone: phone, deleted: 1, sessions: sessions };
  } finally { lock.releaseLock(); }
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
// مدة صلاحية التوكن على الخادم = نفس مدة الجلسة على العميل (SESSION_DAYS في assets/js/store.js).
// قبل كده كان ١٤ يوم والعميل ٣٠، فالتطبيق كان شايل توكن ميت ١٦ يوم.
var TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// توكن المالك أقصر بكتير من توكن العميل: ١٢ ساعة زي ما التطبيق بيستخدم،
// والتجديد بيحصل بـauth.refresh بتوكن ساري.
var OWNER_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
var SESSIONS_SHEET = 'الجلسات';
var SESSION_HEADERS = ['token', 'phone', 'created_at', 'expires_at'];

function sessionsSheet() {
  var book = bookOf();
  var tab = book.getSheetByName(SESSIONS_SHEET);
  if (!tab) {
    tab = book.insertSheet(SESSIONS_SHEET);
    tab.appendRow(SESSION_HEADERS);
  }
  if (tab.getLastRow() === 0) tab.appendRow(SESSION_HEADERS);
  return tab;
}

// بصمة التوكن: اللي بيتخزن في الشيت بصمة SHA-256 مش التوكن نفسه.
// أي حد يقرا التبويب ما يقدرش يستخدم الجلسات.
function tokenHash(token) {
  var clean = String(token || '').trim();
  if (!clean) return '';
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, clean, Utilities.Charset.UTF_8);
  return digest.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

// تاريخ انتهاء الجلسة بالميلي ثانية: العميل بيستخدمه هو نفسه، فالطرفين على نفس الميعاد.
function tokenExpiresAt() {
  return Date.now() + TOKEN_TTL_MS;
}

function issueToken(phone, ttlMs) {
  var ttl = Number(ttlMs) > 0 ? Number(ttlMs) : TOKEN_TTL_MS;
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var stored = tokenHash(token);
  var tab = sessionsSheet();
  pruneSessions(tab);
  appendRowAsText(tab, [stored, String(phone), new Date().toISOString(), String(Date.now() + ttl)]);
  try { CacheService.getScriptCache().put('tok:' + stored, String(phone), 21600); } catch (err) { /* الكاش اختياري */ }
  return token;
}

function issueOwnerToken() {
  return issueToken(ownerPhoneNumber(), OWNER_TOKEN_TTL_MS);
}

function phoneFromToken(token) {
  var clean = String(token || '').trim();
  if (!clean || clean.length < 16 || clean.length > 128) return '';
  var stored = tokenHash(clean);
  var cache = CacheService.getScriptCache();
  try {
    var hit = cache.get('tok:' + stored);
    if (hit) return String(hit);
  } catch (err) { /* لو الكاش وقع بنكمل من الشيت */ }
  var tab = null;
  try { tab = bookOf().getSheetByName(SESSIONS_SHEET); } catch (err) { tab = null; }
  if (!tab || tab.getLastRow() < 2) return '';
  var values = tab.getRange(2, 1, tab.getLastRow() - 1, 4).getValues();
  var now = Date.now();
  for (var i = 0; i < values.length; i += 1) {
    var cell = String(values[i][0] || '');
    // توافق: جلسة قديمة مخزّنة نص صريح بتتحول لبصمة أول ما صاحبها يستخدمها.
    var legacy = cell !== stored && cell === clean;
    if (cell !== stored && !legacy) continue;
    var expires = Number(values[i][3]);
    if (!isFinite(expires) || expires <= now) return '';
    var phone = normalizeStoredPhone(values[i][1]);
    if (phone) {
      if (legacy) {
        try { tab.getRange(i + 2, 1).setNumberFormat('@').setValue(stored); } catch (err) { /* الترقية اختيارية */ }
      }
      try { cache.put('tok:' + stored, phone, 21600); } catch (err) { /* الكاش اختياري */ }
    }
    return phone;
  }
  return '';
}

// إلغاء توكن واحد (خروج / انتهاء).
function revokeToken(token) {
  var clean = String(token || '').trim();
  if (!clean) return false;
  var stored = tokenHash(clean);
  try { CacheService.getScriptCache().remove('tok:' + stored); } catch (err) { /* الكاش اختياري */ }
  var tab = null;
  try { tab = bookOf().getSheetByName(SESSIONS_SHEET); } catch (err) { tab = null; }
  if (!tab || tab.getLastRow() < 2) return false;
  var values = tab.getRange(2, 1, tab.getLastRow() - 1, 4).getValues();
  for (var i = 0; i < values.length; i += 1) {
    var cell = String(values[i][0] || '');
    if (cell !== stored && cell !== clean) continue;
    tab.getRange(i + 2, 4).setValue('0');
    return true;
  }
  return false;
}

// رقم الحساب اتغيّر: الجلسات بتنتقل معاه بدل ما العميل يطلع برة.
function renameTokensPhone(oldPhone, newPhone) {
  var tab = null;
  try { tab = bookOf().getSheetByName(SESSIONS_SHEET); } catch (err) { tab = null; }
  if (!tab || tab.getLastRow() < 2) return 0;
  var values = tab.getRange(2, 1, tab.getLastRow() - 1, 4).getValues();
  var moved = 0;
  for (var i = 0; i < values.length; i += 1) {
    if (normalizePhone(values[i][1]) !== normalizePhone(oldPhone)) continue;
    var phoneCell = tab.getRange(i + 2, 2);
    phoneCell.setNumberFormat('@');
    phoneCell.setValue(String(newPhone));
    try { CacheService.getScriptCache().put('tok:' + String(values[i][0] || ''), String(newPhone), 21600); } catch (err) { /* الكاش اختياري */ }
    moved += 1;
  }
  return moved;
}

// كتابة صف كنص: أرقام الموبايل بتبدأ بصفر، ولو الخلية اتكتبت كرقم الصفر بيضيع
// (0100000155 بتتحول 100000155) وكل ربط بالرقم بعد كده يفشل.
function appendRowAsText(tab, values) {
  var rowIndex = Math.max(tab.getLastRow() + 1, 2);
  var range = tab.getRange(rowIndex, 1, 1, values.length);
  range.setNumberFormat('@');
  range.setValues([values]);
  return rowIndex;
}

// رقم مقروء من الشيت ممكن يكون اتحول لرقم: بنرجّع الصفر اللي في الأول.
function normalizeStoredPhone(value) {
  var raw = String(value == null ? '' : value).replace(/[^0-9]/g, '');
  if (/^1[0-9]{9}$/.test(raw)) return '0' + raw;
  return raw;
}

// تنشيف الجلسات المنتهية لما التبويب يكبر.
function pruneSessions(tab) {
  try {
    var last = tab.getLastRow();
    if (last < 300) return;
    var values = tab.getRange(2, 1, last - 1, 4).getValues();
    var now = Date.now();
    var expired = [];
    for (var i = 0; i < values.length; i += 1) {
      var expires = Number(values[i][3]);
      if (!isFinite(expires) || expires <= now) expired.push(i + 2);
    }
    // من تحت لفوق عشان أرقام الصفوف ما تتغيّرش.
    for (var j = expired.length - 1; j >= 0; j -= 1) tab.deleteRow(expired[j]);
  } catch (err) { /* التنشيف اختياري */ }
}

// خروج: بيبطل التوكن على السيرفر. لو التوكن مش موجود أصلاً، الرد برضه ok.
function authLogout(params) {
  var token = String(params.token == null ? '' : params.token).trim();
  if (!token) return { ok: true, revoked: false };
  var revoked = revokeToken(token);
  return { ok: true, revoked: revoked };
}

// تجديد سلس: توكن ساري يدّي توكن جديد بنفس نوع صاحبه (مالك = ١٢ ساعة، عميل = ٣٠ يوم)،
// والقديم بيتبطل في نفس اللحظة عشان ما يفضلش توكنين شغالين.
function authRefresh(params) {
  var token = String(params.token == null ? '' : params.token).trim();
  var phone = phoneFromToken(token);
  if (!phone) return { ok: false, code: 'session', sessionExpired: true, error: 'انتهت جلستك. سجّل الدخول تاني.' };
  var owner = isOwnerPhone(phone);
  var ttl = owner ? OWNER_TOKEN_TTL_MS : TOKEN_TTL_MS;
  var fresh = issueToken(phone, ttl);
  revokeToken(token);
  return { ok: true, token: fresh, expiresAt: Date.now() + ttl, owner: owner };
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
    var key = String(row[0] == null ? '' : row[0]).trim();
    // مهم: الخلية الرقمية اللي قيمتها ٠ لازم ترجع «0» مش نص فاضي.
    // (كان `row[1] || ''` بيحوّل الصفر لنص فاضي، فـ١٣ حقل افتراضهم ٠ كانوا بيرجعوا مختلفين.)
    var raw = row[1];
    var value = raw === null || raw === undefined ? '' : String(raw).trim();
    if (key) map[key] = value;
  });
  return map;
}

// ===== هيدر المتجر (محرر الهيدر في تطبيق المالك) =====
// الإعدادات بتتحفظ في تبويب «الإعدادات» (مفتاح/قيمة) زي باقي إعدادات المتجر،
// والمتجر بيقراها من هنا. أي قيمة مش مفهومة بترجع للافتراضي بدل ما تكسر الشكل.
var HEADER_SHEET = 'الإعدادات';
var HEADER_FONTS = ['cairo', 'tajawal', 'almarai', 'changa', 'reemkufi', 'lalezar', 'amiri'];
var HEADER_STICKERS = ['star', 'sparkle', 'rose', 'leaf', 'heart', 'crescent', 'dots', 'line', 'flourish', 'ribbon', 'snow', 'confetti'];
var HEADER_BUBBLES = ['none', 'pill', 'card', 'ribbon'];
var HEADER_WEIGHTS = ['normal', 'bold', 'black'];
var HEADER_ANIM_IN = ['none', 'fade', 'typewriter', 'bounce_up', 'spring', 'zoom_in', 'blur_reveal', 'split', 'fold', 'flip_up', 'slide_up', 'slide_side'];
var HEADER_ANIM_OUT = ['none', 'fade', 'slide_down', 'scale_down', 'blur_out', 'glitch'];
var HEADER_ANIM_LOOP = ['none', 'marquee', 'wave', 'pulse', 'neon_flicker', 'shine', 'gradient', 'shake', 'zoom_loop'];
var HEADER_PARTICLES = ['rain', 'snow', 'leaves', 'petals', 'fireworks', 'balloons', 'confetti', 'ramadan', 'stars'];
var HEADER_PARTICLES_DENSITY = ['low', 'medium', 'high'];
var HEADER_KEYS = ['header_line1', 'header_line2', 'header_line3', 'header_line4', 'header_line5',
  // نصوص الهيدر الحرة: المالك بيضيف أي عدد، وكل نص بإعداداته (JSON string).
  // كانفس محرر الهيدر الحر: نص JSON بيتحفظ زي ما هو (من غير تحقق ولا معالجة).
  'header_canvas',
  'header_texts', 'header_font', 'header_size',
  'header_size2', 'header_size3', 'header_size4', 'header_size5', 'header_v_offset',
  'header_line1_color', 'header_line2_color', 'header_line3_color', 'header_line4_color', 'header_line5_color',
  'header_line1_colors', 'header_line2_colors', 'header_line3_colors', 'header_line4_colors', 'header_line5_colors',
  'header_line1_dir', 'header_line2_dir', 'header_line3_dir', 'header_line4_dir', 'header_line5_dir',
  'header_line1_x', 'header_line1_y', 'header_line1_scale', 'header_line2_x', 'header_line2_y', 'header_line2_scale',
  'header_line3_x', 'header_line3_y', 'header_line3_scale', 'header_line4_x', 'header_line4_y', 'header_line4_scale',
  'header_line5_x', 'header_line5_y', 'header_line5_scale',
  'header_weight', 'header_italic', 'header_letter_spacing', 'header_opacity', 'header_direction', 'header_align', 'header_style',
  'header_typing', 'header_typing_speed', 'header_wave', 'header_wave_speed', 'header_sparkle', 'header_sparkle_speed',
  'header_rise', 'header_rise_speed', 'header_shake', 'header_shake_speed', 'header_fade', 'header_fade_speed',
  'header_ornament', 'header_stickers', 'header_bubble', 'header_bubble_color', 'header_bubble_alpha',
  'header_sticker_custom', 'header_sticker_custom2', 'header_sticker_custom3',
  'header_sticker_custom_size', 'header_sticker_custom_size2', 'header_sticker_custom_size3',
  'header_frame_width', 'header_frame_color', 'header_shadow_offset', 'header_shadow_color',
  'header_bg_image', 'header_bg_overlay', 'header_bg_color', 'header_extra_image', 'header_extra_where', 'header_extra_size',
  'header_bg_media', 'header_bg_media_type', 'header_extra_media', 'header_extra_media_type',
  'header_extra_x', 'header_extra_y', 'header_text_x', 'header_bg_fit',
  'header_anim_in', 'header_anim_in_ms', 'header_anim_in_delay',
  'header_anim_out', 'header_anim_out_ms', 'header_anim_out_delay',
  'header_anim_loop', 'header_anim_loop_ms', 'header_anim_loop_delay', 'header_anim_loop2', 'header_anim_loop2_ms',
  'header_anim_sequence',
  'header_marquee_dir', 'header_marquee_speed',
  'header_neon', 'header_neon_color', 'header_shadow_3d', 'header_shadow_3d_depth',
  'header_highlight', 'header_highlight_color', 'header_blend',
  'header_particles', 'header_particles_density', 'header_particles_speed', 'header_particles_size', 'header_particles_color',
  'header_updated'];

function headerSheet_() {
  var book = bookOf();
  var tab = book.getSheetByName(HEADER_SHEET);
  if (!tab) {
    tab = book.insertSheet(HEADER_SHEET);
    tab.appendRow(['المفتاح', 'القيمة']);
  }
  if (tab.getLastRow() === 0) tab.appendRow(['المفتاح', 'القيمة']);
  return tab;
}

// قراءة إعدادات الهيدر من الشيت زي ما هي (القيم الغايبة بترجع فاضية).
// نوع الهيدر اللي الطلب ده غيّره فعليًا: media (فيديو/GIF) أو image أو canvas، أو '' لو مفيش تغيير.
// المقارنة بالقيمة المحفوظة مش بمجرد وجود الحقل: تطبيق المالك بيبعت الصف كامل كل مرة،
// فلو حسبنا «الحقل موجود» كل حفظ عادي كان بيمسح الأنواع التانية من غير ما المالك يقصد.
function headerChangedKind_(params, values, existing) {
  var has = function (key) { return Object.prototype.hasOwnProperty.call(params, key); };
  var now = function (key) { return String(values[key] == null ? '' : values[key]).trim(); };
  var was = function (key) { return String(existing[key] == null ? '' : existing[key]).trim(); };
  if (has('header_bg_media') && now('header_bg_media') && now('header_bg_media') !== was('header_bg_media')) return 'media';
  if (has('header_bg_image') && now('header_bg_image') && now('header_bg_image') !== was('header_bg_image')) return 'image';
  return '';
}

function headerRead_() {
  var map = settingsMap();
  var out = {};
  for (var i = 0; i < HEADER_KEYS.length; i += 1) {
    var key = HEADER_KEYS[i];
    out[key] = map[key] === undefined ? '' : String(map[key]);
  }
  return out;
}

function headerLine_(value) {
  var text = String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.slice(0, 40);
}

function headerHex_(value, fallback) {
  var raw = String(value == null ? '' : value).trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(raw) ? raw : fallback;
}

function headerColors_(value) {
  var parts = String(value == null ? '' : value).split(',');
  var out = [];
  for (var i = 0; i < parts.length && out.length < 12; i += 1) {
    var raw = parts[i].trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(raw)) out.push(raw);
  }
  return out.join(',');
}

function headerNumber_(value, min, max, fallback) {
  var raw = String(value == null ? '' : value).replace(/[^0-9.-]/g, '');
  var number = Number(raw);
  if (!raw || !isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

// رقم اختياري في نطاق (مواضع بالنسب/البكسل): الفاضي = مفيش قيمة، والزيادة بتتحصر في الحد.
function headerRangeOrEmpty_(value, min, max) {
  var raw = String(value == null ? '' : value).replace(/[^0-9.-]/g, '');
  if (!raw) return '';
  var number = Number(raw);
  if (!isFinite(number)) return '';
  return String(Math.min(max, Math.max(min, Math.round(number))));
}

var HEADER_TRANSITION_MAX_MS = 4000;

// تسلسل الحركات: name:ms:delay مفصولة بفواصل — بنسيب الأسماء المعروفة بس وبنحصر الأرقام.
function headerAnimSequence_(value) {
  var parts = String(value == null ? '' : value).split(',');
  var out = [];
  for (var i = 0; i < parts.length && out.length < 8; i += 1) {
    var bits = parts[i].split(':');
    var name = String(bits[0] == null ? '' : bits[0]).trim().toLowerCase();
    if (!name || name === 'none') continue;
    var isTransition = HEADER_ANIM_IN.indexOf(name) >= 0 || HEADER_ANIM_OUT.indexOf(name) >= 0;
    if (!isTransition && HEADER_ANIM_LOOP.indexOf(name) < 0) continue;
    out.push(name + ':' + headerNumber_(bits[1], 150, isTransition ? HEADER_TRANSITION_MAX_MS : 3000, 600) + ':' + headerNumber_(bits[2], 0, 3000, 0));
  }
  return out.join(',');
}

// مقاس سطر/ملصق اختياري: فاضي = مفيش قيمة، والمتجر بيحسبها بنفسه.
function headerSizeOrEmpty_(value, max) {
  var raw = String(value == null ? '' : value).replace(/[^0-9.-]/g, '');
  if (!raw) return '';
  var number = Number(raw);
  if (!isFinite(number)) return '';
  return String(Math.min(max || 44, Math.max(18, Math.round(number))));
}

function headerFlag_(value, fallback) {
  var raw = String(value == null ? '' : value).trim().toLowerCase();
  if (raw === 'on' || raw === '1' || raw === 'true' || raw === 'شغال') return 'on';
  if (raw === 'off' || raw === '0' || raw === 'false' || raw === 'مقفول') return 'off';
  return fallback;
}

// قايمة بارتيكل: مفاتيح معروفة بس، بدون تكرار.
function headerParticles_(value) {
  var parts = String(value == null ? '' : value).split(',');
  var out = [];
  for (var i = 0; i < parts.length; i += 1) {
    var key = parts[i].trim().toLowerCase();
    if (HEADER_PARTICLES.indexOf(key) >= 0 && out.indexOf(key) < 0) out.push(key);
  }
  return out.join(',');
}

function headerEnum_(value, allowed, fallback) {
  var raw = String(value == null ? '' : value).trim().toLowerCase();
  return allowed.indexOf(raw) >= 0 ? raw : fallback;
}

// رابط صورة خلفية مسموح: درايف بس (الملف اللي الخدمة بترفعه بيتعمل له مشاركة بالرابط)، وبس https.
function headerImage_(value) {
  var raw = String(value == null ? '' : value).trim();
  if (!/^https:\/\//i.test(raw)) return '';
  var host = raw.replace(/^https:\/\//i, '').split('/')[0].toLowerCase();
  var ok = host === 'drive.google.com' || host === 'docs.google.com' || host === 'lh3.googleusercontent.com'
    || host.slice(-21) === '.googleusercontent.com';
  return ok ? raw.slice(0, 500) : '';
}

// رابط وسائط (صورة/فيديو/GIF) للهيدر: https بس، وبطول محدود.
function headerMediaUrl_(value) {
  var raw = String(value == null ? '' : value).trim();
  return /^https:\/\//i.test(raw) ? raw.slice(0, 500) : '';
}

// توحيد القيم الجاية من المحرر قبل ما تتكتب في الشيت.
// اسم خط جاي من التطبيق: بنقبل المفتاح أو اسم العائلة أو صيغة شائعة، وبيرجع null لو مش معروف.
function headerFontKey_(value) {
  var raw = String(value == null ? '' : value).trim().toLowerCase();
  if (!raw) return null;
  var clean = raw.replace(/["']/g, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  var families = {
    cairo: 'cairo', 'noto sans arabic': 'cairo', 'noto kufi arabic': 'cairo',
    tajawal: 'tajawal', tajawwal: 'tajawal',
    almarai: 'almarai', 'el messiri': 'almarai',
    changa: 'changa',
    'reem kufi': 'reemkufi', reemkufi: 'reemkufi',
    lalezar: 'lalezar',
    amiri: 'amiri'
  };
  if (HEADER_FONTS.indexOf(clean) >= 0) return clean;
  if (families[clean]) return families[clean];
  return null;
}

function headerValues_(params) {
  var fontRaw = String(params.header_font == null ? '' : params.header_font).trim();
  var font = headerFontKey_(fontRaw);
  var warnings = [];
  if (!font) {
    if (fontRaw) {
      warnings.push({ field: 'header_font', error: 'الخط «' + fontRaw + '» مش مدعوم. المتاح: ' + HEADER_FONTS.join(', ') + '.' });
    }
    font = 'cairo';
  }
  var stickers = [];
  var rawStickers = String(params.header_stickers == null ? '' : params.header_stickers).split(',');
  for (var i = 0; i < rawStickers.length && stickers.length < 6; i += 1) {
    var sticker = rawStickers[i].trim().toLowerCase();
    if (HEADER_STICKERS.indexOf(sticker) >= 0 && stickers.indexOf(sticker) < 0) stickers.push(sticker);
  }
  var values = {
    header_line1: headerLine_(params.header_line1),
    header_line2: headerLine_(params.header_line2),
    header_line3: headerLine_(params.header_line3),
    header_line4: headerLine_(params.header_line4),
    header_line5: headerLine_(params.header_line5),
    header_font: font,
    header_size: String(headerNumber_(params.header_size, 18, 44, 24)),
    header_size2: headerSizeOrEmpty_(params.header_size2),
    header_size3: headerSizeOrEmpty_(params.header_size3),
    header_size4: headerSizeOrEmpty_(params.header_size4),
    header_size5: headerSizeOrEmpty_(params.header_size5),
    header_v_offset: String(headerNumber_(params.header_v_offset, -40, 80, 0)),
    header_line1_color: headerHex_(params.header_line1_color, '#ffd36a'),
    header_line2_color: headerHex_(params.header_line2_color, '#fff3c4'),
    header_line3_color: headerHex_(params.header_line3_color, '#fff3c4'),
    header_line4_color: headerHex_(params.header_line4_color, '#fff3c4'),
    header_line5_color: headerHex_(params.header_line5_color, '#fff3c4'),
    header_line1_colors: headerColors_(params.header_line1_colors),
    header_line2_colors: headerColors_(params.header_line2_colors),
    header_line3_colors: headerColors_(params.header_line3_colors),
    header_line4_colors: headerColors_(params.header_line4_colors),
    header_line5_colors: headerColors_(params.header_line5_colors),
    header_line1_dir: headerEnum_(params.header_line1_dir, ['auto', 'rtl', 'ltr'], 'auto'),
    header_line2_dir: headerEnum_(params.header_line2_dir, ['auto', 'rtl', 'ltr'], 'auto'),
    header_line3_dir: headerEnum_(params.header_line3_dir, ['auto', 'rtl', 'ltr'], 'auto'),
    header_line4_dir: headerEnum_(params.header_line4_dir, ['auto', 'rtl', 'ltr'], 'auto'),
    header_line5_dir: headerEnum_(params.header_line5_dir, ['auto', 'rtl', 'ltr'], 'auto'),
    header_line1_x: headerRangeOrEmpty_(params.header_line1_x, -120, 120),
    header_line1_y: headerRangeOrEmpty_(params.header_line1_y, -120, 120),
    header_line1_scale: headerRangeOrEmpty_(params.header_line1_scale, 50, 200),
    header_line2_x: headerRangeOrEmpty_(params.header_line2_x, -120, 120),
    header_line2_y: headerRangeOrEmpty_(params.header_line2_y, -120, 120),
    header_line2_scale: headerRangeOrEmpty_(params.header_line2_scale, 50, 200),
    header_line3_x: headerRangeOrEmpty_(params.header_line3_x, -120, 120),
    header_line3_y: headerRangeOrEmpty_(params.header_line3_y, -120, 120),
    header_line3_scale: headerRangeOrEmpty_(params.header_line3_scale, 50, 200),
    header_line4_x: headerRangeOrEmpty_(params.header_line4_x, -120, 120),
    header_line4_y: headerRangeOrEmpty_(params.header_line4_y, -120, 120),
    header_line4_scale: headerRangeOrEmpty_(params.header_line4_scale, 50, 200),
    header_line5_x: headerRangeOrEmpty_(params.header_line5_x, -120, 120),
    header_line5_y: headerRangeOrEmpty_(params.header_line5_y, -120, 120),
    header_line5_scale: headerRangeOrEmpty_(params.header_line5_scale, 50, 200),
    header_weight: headerEnum_(params.header_weight, HEADER_WEIGHTS, 'black'),
    header_italic: headerFlag_(params.header_italic, 'off'),
    header_letter_spacing: String(headerNumber_(params.header_letter_spacing, -2, 8, 0)),
    header_opacity: String(headerNumber_(params.header_opacity, 40, 100, 100)),
    header_direction: headerEnum_(params.header_direction, ['rtl', 'ltr'], 'rtl'),
    header_align: headerEnum_(params.header_align, ['right', 'center', 'left'], 'center'),
    header_style: String(params.header_style == null ? 'classic' : params.header_style).replace(/[^a-z-]/g, '').slice(0, 24) || 'classic',
    header_typing: headerFlag_(params.header_typing, 'on'),
    header_typing_speed: String(headerNumber_(params.header_typing_speed, 30, 200, 90)),
    header_wave: headerFlag_(params.header_wave, 'on'),
    header_wave_speed: String(headerNumber_(params.header_wave_speed, 300, 6000, 3000)),
    header_sparkle: headerFlag_(params.header_sparkle, 'on'),
    header_sparkle_speed: String(headerNumber_(params.header_sparkle_speed, 300, 6000, 2600)),
    header_rise: headerFlag_(params.header_rise, 'off'),
    header_rise_speed: String(headerNumber_(params.header_rise_speed, 300, 6000, 900)),
    header_shake: headerFlag_(params.header_shake, 'off'),
    header_shake_speed: String(headerNumber_(params.header_shake_speed, 300, 6000, 1400)),
    header_fade: headerFlag_(params.header_fade, 'off'),
    header_fade_speed: String(headerNumber_(params.header_fade_speed, 300, 6000, 3600)),
    header_ornament: headerFlag_(params.header_ornament, 'on'),
    header_stickers: stickers.join(','),
    header_sticker_custom: headerMediaUrl_(params.header_sticker_custom),
    header_sticker_custom2: headerMediaUrl_(params.header_sticker_custom2),
    header_sticker_custom3: headerMediaUrl_(params.header_sticker_custom3),
    header_sticker_custom_size: String(headerNumber_(params.header_sticker_custom_size, 18, 64, 36)),
    header_sticker_custom_size2: headerSizeOrEmpty_(params.header_sticker_custom_size2, 64),
    header_sticker_custom_size3: headerSizeOrEmpty_(params.header_sticker_custom_size3, 64),
    header_bubble: headerEnum_(params.header_bubble, HEADER_BUBBLES, 'none'),
    header_bubble_color: headerHex_(params.header_bubble_color, '#12204a'),
    header_bubble_alpha: String(headerNumber_(params.header_bubble_alpha, 0, 100, 55)),
    header_frame_width: String(headerNumber_(params.header_frame_width, 0, 8, 0)),
    header_frame_color: headerHex_(params.header_frame_color, '#ffd36a'),
    header_shadow_offset: String(headerNumber_(params.header_shadow_offset, 0, 12, 0)),
    header_shadow_color: headerHex_(params.header_shadow_color, '#000000'),
    header_bg_image: headerImage_(params.header_bg_image),
    header_bg_overlay: String(headerNumber_(params.header_bg_overlay, 0, 90, 35)),
    header_bg_color: headerHex_(params.header_bg_color, ''),
    header_bg_fit: headerEnum_(params.header_bg_fit, ['contain', 'cover'], 'contain'),
    header_extra_image: headerImage_(params.header_extra_image),
    header_extra_where: headerEnum_(params.header_extra_where, ['above', 'beside'], 'above'),
    header_extra_size: String(headerNumber_(params.header_extra_size, 18, 160, 28)),
    header_extra_x: headerRangeOrEmpty_(params.header_extra_x, -120, 120),
    header_extra_y: headerRangeOrEmpty_(params.header_extra_y, -120, 120),
    header_text_x: headerRangeOrEmpty_(params.header_text_x, -120, 120),
    header_bg_media: headerMediaUrl_(params.header_bg_media),
    header_bg_media_type: headerEnum_(params.header_bg_media_type, ['image', 'video', 'gif'], 'image'),
    header_extra_media: headerMediaUrl_(params.header_extra_media),
    header_extra_media_type: headerEnum_(params.header_extra_media_type, ['image', 'video', 'gif'], 'image'),
    header_anim_in: headerEnum_(params.header_anim_in, HEADER_ANIM_IN, 'none'),
    header_anim_in_ms: String(headerNumber_(params.header_anim_in_ms, 150, HEADER_TRANSITION_MAX_MS, 600)),
    header_anim_in_delay: String(headerNumber_(params.header_anim_in_delay, 0, 3000, 0)),
    header_anim_out: headerEnum_(params.header_anim_out, HEADER_ANIM_OUT, 'none'),
    header_anim_out_ms: String(headerNumber_(params.header_anim_out_ms, 150, HEADER_TRANSITION_MAX_MS, 600)),
    header_anim_out_delay: String(headerNumber_(params.header_anim_out_delay, 0, 3000, 0)),
    header_anim_loop: headerEnum_(params.header_anim_loop, HEADER_ANIM_LOOP, 'none'),
    header_anim_loop_ms: String(headerNumber_(params.header_anim_loop_ms, 300, 6000, 3000)),
    header_anim_loop_delay: String(headerNumber_(params.header_anim_loop_delay, 0, 3000, 0)),
    header_anim_loop2: headerEnum_(params.header_anim_loop2, HEADER_ANIM_LOOP, 'none'),
    header_anim_loop2_ms: String(headerNumber_(params.header_anim_loop2_ms, 300, 6000, 3000)),
    header_anim_sequence: headerAnimSequence_(params.header_anim_sequence),
    header_marquee_dir: headerEnum_(params.header_marquee_dir, ['rtl', 'ltr'], 'rtl'),
    header_marquee_speed: String(headerNumber_(params.header_marquee_speed, 10, 200, 60)),
    header_neon: headerFlag_(params.header_neon, 'off'),
    header_neon_color: headerHex_(params.header_neon_color, '#ff4fd8'),
    header_shadow_3d: headerFlag_(params.header_shadow_3d, 'off'),
    header_shadow_3d_depth: String(headerNumber_(params.header_shadow_3d_depth, 0, 12, 4)),
    header_highlight: headerFlag_(params.header_highlight, 'off'),
    header_highlight_color: headerHex_(params.header_highlight_color, '#ffe066'),
    header_blend: String(headerNumber_(params.header_blend, 0, 100, 100)),
    header_particles: headerParticles_(params.header_particles),
    header_particles_density: headerEnum_(params.header_particles_density, HEADER_PARTICLES_DENSITY, 'medium'),
    header_particles_speed: String(headerNumber_(params.header_particles_speed, 1, 5, 3)),
    header_particles_size: String(headerNumber_(params.header_particles_size, 8, 24, 14)),
    header_particles_color: headerHex_(params.header_particles_color, ''),
    // نصوص الهيدر الحرة: بنحفظ الـJSON زي ما هو لو سليم، ولو مش سليم بنرفضه برسالة عربية.
    header_texts: headerTextsRaw_(params.header_texts)
  };
  // تحذيرات الحفظ (زي خط غير مدعوم): بترجع للمالك مع ok:true بدل ما تتجاهل بصمت.
  // قاعدة مهمة: أي حقل جاي فاضي يفضل فاضي في الشيت — مفيش تحويل لقيمة افتراضية.
  // السبب: تطبيق المالك بيبعت الصف كامل وبعد الحفظ بيقارن اللي رجع باللي بعت؛
  // لو الخدمة حوّلت الفاضي لافتراضي، التطبيق يعتبره اختلاف ويعرض إنذار كاذب.
  // الافتراضيات بقت مسؤولية الرسم (المتجر والتطبيق) مش مسؤولية التخزين.
  for (var w = 0; w < HEADER_KEYS.length; w += 1) {
    var fieldKey = HEADER_KEYS[w];
    if (fieldKey === 'header_updated') continue;
    var rawValue = params[fieldKey];
    if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') values[fieldKey] = '';
    // أي حقل في القايمة مش مذكور فوق صراحة (زي header_canvas) بيتحفظ زي ما هو.
    else if (values[fieldKey] === undefined) values[fieldKey] = String(rawValue);
  }
  values.__warnings = warnings;
  return values;
}

/** قراءة إعدادات الهيدر: نصوص وألوان المتجر بس — مفيش أي بيانات عملاء، عشان كده مفتوحة. */
// ===== صور تصميم الهيدر =====
// الصورة بتترفع على درايف من حساب الخدمة، وبتترجع للمتجر base64 من نفس الدومين
// (script.google.com) عشان مفيش مشكلة CSP ولا اعتماد على لينك درايف.
var MEDIA_FOLDER = 'هيدر المتجر';
var MEDIA_MAX_BYTES = 1500 * 1024;

function mediaFolder_() {
  var it = DriveApp.getFoldersByName(MEDIA_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(MEDIA_FOLDER);
}

function mediaUpload(params) {
  // صورتين مختلفتين تمامًا بيدخلوا من نفس الإجراء:
  //  • purpose=receipt: صورة تحويل من عميل مسجّل (مش المالك) — بتتحفظ في مجلد «وصلات الدفع».
  //  • غير كده: صورة هيدر من المالك بس.
  var purpose = String(params.purpose == null ? '' : params.purpose).trim().toLowerCase();
  if (purpose === 'receipt') return receiptUpload(params);
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var raw = String(params.data == null ? '' : params.data);
  var match = raw.match(/^data:([a-z0-9.+/-]+);base64,(.+)$/i);
  if (!match) return { ok: false, error: 'الصورة مش مقروءة. جرّب صورة تانية.' };
  var mime = match[1].toLowerCase();
  if (['image/png', 'image/jpeg', 'image/webp', 'image/gif'].indexOf(mime) < 0) {
    return { ok: false, error: 'نوع الصورة مش مدعوم. استخدم PNG أو JPG أو WEBP.' };
  }
  var bytes;
  try { bytes = Utilities.base64Decode(match[2]); } catch (decodeError) { bytes = null; }
  if (!bytes || !bytes.length) return { ok: false, error: 'الصورة مش مقروءة. جرّب صورة تانية.' };
  if (bytes.length > MEDIA_MAX_BYTES) return { ok: false, error: 'الصورة كبيرة. أقصى حجم ١.٥ ميجا.' };
  var blob = Utilities.newBlob(bytes, mime, 'header-' + Date.now() + '.' + mime.split('/')[1]);
  var file = mediaFolder_().createFile(blob);
  // الصورة دي بتترجع للتطبيق كـ«media:<id>» وبتتخزن في الأصناف/العروض/الإعلانات،
  // فلازم تكون مفتوحة لأي حد عنده اللينك زي باقي صور المتجر.
  var shared = makePublicFile_(file);
  return { ok: true, id: file.getId(), url: publicImageUrl_(file.getId()), public: shared, mime: mime, size: bytes.length };
}

// ===== مراجع الصور اللي جاية من التطبيق =====
// التطبيق بيرفع الصورة بـmedia.upload وبيحفظ مكانها «media:<id>» مش رابط.
// الحفظ لازم يحوّلها لرابط عام قبل ما تتكتب في الشيت، وإلا الكتالوج بيستلم نص مش صورة.
var MEDIA_REF_PATTERN = /^media:([A-Za-z0-9_-]{5,})$/;

function publicImageUrl_(fileId) {
  return 'https://drive.google.com/thumbnail?id=' + String(fileId || '') + '&sz=w900';
}

/** يفتح الملف لأي حد عنده اللينك (مرة أو مرتين لو درايف اتأخر). */
function makePublicFile_(file) {
  for (var attempt = 0; attempt < 2; attempt += 1) {
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (shareError) { /* بنجرب تاني تحت */ }
    try {
      var access = file.getSharingAccess();
      if (access === DriveApp.Access.ANYONE_WITH_LINK || access === DriveApp.Access.ANYONE) return true;
    } catch (accessError) { /* مفيش قراءة للصلاحية — منسيبش الحفظ يفشل */ }
    Utilities.sleep(300);
  }
  return false;
}

/**
 * بيحوّل «media:<id>» لرابط صورة عام. أي قيمة تانية بترجع زي ما هي.
 * القيمة ممكن تكون صورة واحدة أو أكتر (مفصولة بفاصلة أو سطر جديد).
 */
function resolveMediaRefs_(value) {
  var raw = String(value == null ? '' : value).trim();
  if (!raw) return { value: '' };
  var parts = raw.split(/[\n,]+/).map(function (part) { return part.trim(); }).filter(function (part) { return !!part; });
  var out = [];
  for (var i = 0; i < parts.length; i += 1) {
    var part = parts[i];
    var match = part.match(MEDIA_REF_PATTERN);
    if (!match) { out.push(part); continue; }
    var id = match[1];
    var file = null;
    try { file = DriveApp.getFileById(id); } catch (missingError) { file = null; }
    if (!file) {
      return { error: 'الصورة اللي اترفعت مش موجودة على درايف. ارفع الصورة تاني واحفظ.' };
    }
    makePublicFile_(file);
    out.push(publicImageUrl_(id));
  }
  return { value: out.join(', ') };
}

/** حقل صورة؟ (رابط الصورة / صور إضافية / صورة العرض / صورة الإعلان) */
function isImageField_(field) {
  var names = (field.headers || []).join(' ') + ' ' + String(field.label || '');
  return /صورة|صور|image|photo/i.test(names);
}

// ===== صورة تحويل العميل =====
// العميل بيعمل رفع لصورة التحويل قبل ما الطلب يتبعت، والطلب بياخد لينك قصير بس.
// الحماية: لازم توكن جلسة صالح (عميل مسجّل)، نوع صورة مسموح، سقف ١.٥ ميجا،
// وحد أقصى ٢٠ رفع في الساعة من نفس الرقم عشان مفيش حد يخم درايف المحل.
var RECEIPT_FOLDER = 'وصلات الدفع';
var RECEIPT_UPLOAD_MAX_BYTES = 1500 * 1024;
var RECEIPT_MAX_PER_HOUR = 20;

function receiptFolder_() {
  var it = DriveApp.getFoldersByName(RECEIPT_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(RECEIPT_FOLDER);
}

function receiptUpload(params) {
  var token = String(params.token == null ? '' : params.token).trim();
  if (!token) return { ok: false, code: 'session', error: 'لازم تسجّل الدخول الأول عشان ترفع صورة التحويل.' };
  var phone = normalizePhone(phoneFromToken(token) || '');
  if (!validPhone(phone)) return { ok: false, code: 'session', error: 'انتهت جلستك. سجّل الدخول تاني وجرّب.' };
  var cache = CacheService.getScriptCache();
  var key = 'rcpt-' + phone;
  var used = Number(cache.get(key) || 0);
  if (used >= RECEIPT_MAX_PER_HOUR) {
    return { ok: false, error: 'رفعت صور كتير في وقت قصير. استنى شوية وجرّب تاني.' };
  }
  var raw = String(params.data == null ? '' : params.data);
  var match = raw.match(/^data:(image\/[a-z0-9.+/-]+);base64,(.+)$/i);
  if (!match) return { ok: false, error: 'الصورة مش مقروءة. جرّب صورة تانية.' };
  var mime = match[1].toLowerCase();
  if (['image/png', 'image/jpeg', 'image/webp', 'image/gif'].indexOf(mime) < 0) {
    return { ok: false, error: 'نوع الصورة مش مدعوم. استخدم PNG أو JPG أو WEBP.' };
  }
  var bytes;
  try {
    bytes = Utilities.base64Decode(match[2]);
  } catch (error) {
    return { ok: false, error: 'الصورة مش مقروءة. جرّب صورة تانية.' };
  }
  if (bytes.length > RECEIPT_UPLOAD_MAX_BYTES) {
    return { ok: false, error: 'الصورة كبيرة. أقصى حجم ١.٥ ميجا.' };
  }
  var ext = mime.split('/')[1].replace('jpeg', 'jpg');
  var file = receiptFolder_().createFile(Utilities.newBlob(bytes, mime, 'receipt-' + phone + '-' + Date.now() + '.' + ext));
  var id = file.getId();
  cache.put(key, String(used + 1), 3600);
  return {
    ok: true,
    id: id,
    // اللينك اللي بيتخزن في خلية الشيت — قصير بدل ما الصورة نفسها تتحفظ في الشيت.
    url: 'https://drive.google.com/file/d/' + id + '/view',
    size: bytes.length,
    mime: mime
  };
}

// مجلدات صور الهيدر بتتقرا علنًا لأنها بتتعرض في واجهة المتجر لكل العملاء.
var PUBLIC_MEDIA_FOLDERS = ['هيدر المتجر', 'صور هيدر المتجر'];

function mediaGet(params) {
  var id = String(params.id == null ? '' : params.id).trim();
  if (!id) return { ok: false, error: 'الصورة مش موجودة.' };
  try {
    var file = DriveApp.getFileById(id);
    // الصورة مسموحة للعميل بس لو جوه مجلد صور الهيدر. أي ملف تاني
    // (زي صور التحويل) بيحتاج بوابة المالك.
    var isPublic = false;
    try {
      var parents = file.getParents();
      while (parents.hasNext()) {
        var parent = parents.next();
        if (PUBLIC_MEDIA_FOLDERS.indexOf(String(parent.getName() || '').trim()) >= 0) { isPublic = true; break; }
      }
    } catch (err) { isPublic = false; }
    if (!isPublic) {
      var gate = ownerGate(params);
      if (!gate.ok) return { ok: false, error: 'مش مسموح تقرا الصورة دي.' };
    }
    var blob = file.getBlob();
    return { ok: true, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
  } catch (error) {
    return { ok: false, error: 'الصورة مش موجودة.' };
  }
}

function headerGet() {
  return { ok: true, header: headerRead_() };
}

/**
 * رفع صورة خلفية للهيدر: المالك بس. الصورة بتتحفظ في درايف في مجلد «صور هيدر المتجر»
 * وبتتعمل مشاركة «أي حد عنده الرابط - عرض» عشان المتجر يقدر يعرضها للعميل،
 * وبترجع رابط صورة جاهز يتحفظ في header_bg_image.
 * الحدود: ٢ ميجا، وJPG/PNG/WEBP بس مع فحص أول بايتات الملف.
 */
function headerImageSave(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var saved = headerImageSave_(params);
  if (saved.error) return { ok: false, field: 'image', error: saved.error };
  return { ok: true, image: { fileId: saved.fileId, url: saved.url } };
}

var HEADER_VIDEO_TYPES = { 'video/mp4': true, 'video/webm': true };
// سقف الفيديو: ٢٥ ميجا. السبب في السقف مش اختياري: Apps Script بيرفض أي طلب أكبر من ٥٠ ميجا،
// والـData URL بيتحوّل base64 (يزيد ~٣٣٪)، ف٢٥ ميجا ملف = ~٣٣ ميجا طلب، وده آمن.
var HEADER_VIDEO_MAX_BYTES = 25 * 1024 * 1024;
var HEADER_VIDEO_MAX_PAYLOAD = Math.ceil(HEADER_VIDEO_MAX_BYTES * 4 / 3) + 4096;
var HEADER_VIDEO_LIMIT_TEXT = '٢٥ ميجا';

// فحص إن الملف فيديو فعلاً من أول بايتاته: MP4 فيه ftyp عند البايت ٤، وWEBM بيبدأ بـ1A45DFA3.
function videoMagicOk(bytes, mime) {
  if (!bytes || bytes.length < 16) return false;
  var at = function (i) { return bytes[i] & 0xff; };
  if (mime === 'video/mp4') {
    return at(4) === 0x66 && at(5) === 0x74 && at(6) === 0x79 && at(7) === 0x70;
  }
  if (mime === 'video/webm') {
    return at(0) === 0x1A && at(1) === 0x45 && at(2) === 0xDF && at(3) === 0xA3;
  }
  return false;
}

/**
 * رفع فيديو الهيدر: المالك بس. الفيديو بيتحفظ في درايف في مجلد «فيديوهات هيدر المتجر»،
 * بيتعمل له مشاركة «أي حد عنده الرابط - عرض»، وبيرجع رابط https يتحط في
 * header_bg_media أو header_extra_media (مع النوع video).
 * الحدود: ٢ ميجا، MP4 أو WEBM بس مع فحص أول بايتات الملف.
 */
function headerVideoSave(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var saved = headerVideoSave_(params);
  if (saved.error) return { ok: false, field: 'video', error: saved.error };
  return { ok: true, video: { fileId: saved.fileId, url: saved.url } };
}

function headerVideoSave_(params) {
  var raw = String(params.video == null ? '' : params.video);
  if (!raw) return { error: 'مفيش فيديو مرفوع.' };
  if (raw.length > HEADER_VIDEO_MAX_PAYLOAD) return { error: 'الفيديو كبير (الحد ' + HEADER_VIDEO_LIMIT_TEXT + '). قصّره وجرّب تاني.' };
  var match = raw.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return { error: 'صيغة الفيديو غير مدعومة.' };
  var mime = String(match[1] || '').toLowerCase();
  if (!HEADER_VIDEO_TYPES[mime]) return { error: 'نوع الفيديو مش مدعوم. ارفع MP4 أو WEBM.' };
  var bytes = null;
  try { bytes = Utilities.base64Decode(match[2].replace(/\s/g, '')); } catch (err) { bytes = null; }
  if (!bytes || !bytes.length) return { error: 'مش عارفين نقرا الفيديو ده. جرّب فيديو تاني.' };
  if (bytes.length > HEADER_VIDEO_MAX_BYTES) return { error: 'الفيديو كبير (الحد ' + HEADER_VIDEO_LIMIT_TEXT + ').' };
  if (!videoMagicOk(bytes, mime)) return { error: 'الملف ده مش فيديو فعلي.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var folderName = 'فيديوهات هيدر المتجر';
    var it = DriveApp.getFoldersByName(folderName);
    var folder = it.hasNext() ? it.next() : DriveApp.createFolder(folderName);
    var extension = mime === 'video/webm' ? '.webm' : '.mp4';
    var stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    var label = String(params.suffix || 'header').replace(/[^a-z]/g, '') || 'header';
    var blob = Utilities.newBlob(bytes, mime, label + '-' + stamp + extension);
    var file = folder.createFile(blob);
    // المشاركة مقصودة: ده فيديو واجهة المتجر اللي المالك عايز العملاء يشوفوه.
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    var id = file.getId();
    return { fileId: id, url: 'https://drive.google.com/uc?export=download&id=' + id };
  } catch (err) {
    try { console.error(err); } catch (ignore) { /* السجل اختياري */ }
    return { error: 'تعذر رفع الفيديو. جرّب تاني.' };
  } finally { lock.releaseLock(); }
}

// الرفع نفسه (من غير بوابة): بيرجع {url, fileId} أو {error}.
function headerImageSave_(params) {
  var raw = String(params.image == null ? '' : params.image);
  if (!raw) return { error: 'مفيش صورة مرفوعة.' };
  if (raw.length > RECEIPT_MAX_PAYLOAD) {
    return { error: 'الصورة كبيرة (الحد ٢ ميجا). صغّرها وجرّب تاني.' };
  }
  var match = raw.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return { error: 'صيغة الصورة غير مدعومة.' };
  var mime = String(match[1] || '').toLowerCase();
  if (!RECEIPT_TYPES[mime]) return { error: 'نوع الصورة مش مدعوم. ارفع JPG أو PNG أو WEBP.' };
  var bytes = null;
  try { bytes = Utilities.base64Decode(match[2].replace(/\s/g, '')); } catch (err) { bytes = null; }
  if (!bytes || !bytes.length) return { error: 'مش عارفين نقرا الصورة دي. جرّب صورة تانية.' };
  if (bytes.length > RECEIPT_MAX_BYTES) return { error: 'الصورة كبيرة (الحد ٢ ميجا).' };
  if (!receiptMagicOk(bytes, mime)) return { error: 'الملف ده مش صورة فعلية.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var folderName = 'صور هيدر المتجر';
    var it = DriveApp.getFoldersByName(folderName);
    var folder = it.hasNext() ? it.next() : DriveApp.createFolder(folderName);
    var extension = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
    var stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    var label = String(params.suffix || 'header').replace(/[^a-z]/g, '') || 'header';
    var blob = Utilities.newBlob(bytes, mime, label + '-' + stamp + extension);
    var file = folder.createFile(blob);
    // المشاركة مقصودة: دي صورة واجهة المتجر اللي المالك عايز العملاء يشوفوها.
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    var id = file.getId();
    return { fileId: id, url: 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1200' };
  } catch (err) {
    try { console.error(err); } catch (ignore) { /* السجل اختياري */ }
    return { error: 'تعذر رفع الصورة. جرّب تاني.' };
  } finally { lock.releaseLock(); }
}

// رفع صور الهيدر اللي جاية Data URL (خلفية + صورة زيادة) لمجلد درايف، وبرجّع روابطها.
function headerUploadImages_(params) {
  var out = {};
  var pairs = [['header_bg_image', 'bg'], ['header_extra_image', 'extra'],
    ['header_sticker_custom', 'stk1'], ['header_sticker_custom2', 'stk2'], ['header_sticker_custom3', 'stk3']];
  for (var i = 0; i < pairs.length; i += 1) {
    var raw = String(params[pairs[i][0]] == null ? '' : params[pairs[i][0]]);
    if (raw.indexOf('data:') !== 0) continue;
    var saved = headerImageSave_({ image: raw, suffix: pairs[i][1] });
    if (saved.error) return { error: saved.error, field: pairs[i][0] };
    out[pairs[i][1]] = saved.url;
  }
  return out;
}

// نصوص الهيدر الحرة: مصفوفة JSON، كل عنصر فيه text وfont وsize وcolor وalign وanimation وeffect وorder وvisible.
// أي حاجة مش سليمة بترجع فاضي (يعني «سيبه زي ما هو» مش «امسحه») عشان ما نضيّعش نصوص المالك.
function headerTextsRaw_(value) {
  if (value === undefined || value === null) return undefined;
  var raw = String(value).trim();
  if (!raw) return '';
  var parsed;
  try { parsed = JSON.parse(raw); } catch (err) { return undefined; }
  if (!Array.isArray(parsed)) return undefined;
  var out = [];
  for (var i = 0; i < parsed.length && out.length < 20; i += 1) {
    var row = parsed[i];
    if (!row || typeof row !== 'object') continue;
    var text = String(row.text == null ? '' : row.text).trim().slice(0, 120);
    if (!text) continue;
    var size = Number(row.size);
    var order = Number(row.order);
    out.push({
      text: text,
      font: String(row.font || 'cairo').trim().slice(0, 24),
      size: isFinite(size) && size > 0 ? Math.min(72, Math.max(10, Math.round(size))) : 22,
      color: /^#[0-9a-f]{3,8}$/i.test(String(row.color || '')) ? String(row.color) : '#ffd36a',
      align: ['right', 'center', 'left'].indexOf(String(row.align || '')) >= 0 ? String(row.align) : 'center',
      animation: String(row.animation || 'none').trim().slice(0, 20),
      effect: String(row.effect || 'none').trim().slice(0, 20),
      order: isFinite(order) ? order : i,
      visible: row.visible === false || row.visible === 'false' || row.visible === 0 ? false : true,
    });
  }
  return JSON.stringify(out);
}

/** حفظ إعدادات الهيدر: للمالك بس (توكن مالك أو رمز المالك). */
function headerSave(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  // الصور ممكن تيجي Data URL من التطبيق: بنرفعها درايف وبنحفظ رابط الصورة بدل النص الطويل.
  var images = headerUploadImages_(params);
  if (images.error) return { ok: false, field: images.field, error: images.error };
  var values = headerValues_(params);
  // الكانفس اتقفل نهائيًا (قرار وائل): بنكتبه فاضي مهما وصله، فما ينفعش يمسح صورة
  // ولا يرجع يظهر في المتجر. الصف بيفضل في تبويب الإعدادات فاضي ومش بيتقرا.
  values.header_canvas = '';
  if (images.bg) values.header_bg_image = images.bg;
  if (images.extra) values.header_extra_image = images.extra;
  if (images.stk1) values.header_sticker_custom = images.stk1;
  if (images.stk2) values.header_sticker_custom2 = images.stk2;
  if (images.stk3) values.header_sticker_custom3 = images.stk3;
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = headerSheet_();
    var last = tab.getLastRow();
    var width = Math.max(tab.getLastColumn(), 2);
    var rows = last >= 2 ? tab.getRange(2, 1, last - 1, width).getValues() : [];
    var at = {};
    for (var i = 0; i < rows.length; i += 1) {
      var key = String(rows[i][0] || '').trim();
      if (key) at[key] = i + 2;
    }
    var now = new Date().toISOString();
    // اللي جاي في الطلب بس هو اللي بيتكتب: الحقل الغايب معناه «سيبه زي ما هو»،
    // مش «رجّعه فاضي». ده اللي كان بيخلي حفظ جزئي من التطبيق يمسح نص الهيدر.
    var clearList = String(params.header_clear == null ? '' : params.header_clear).split(',');
    // الكانفس ميت: بنمسح خليته في كل حفظ عشان أي قيمة قديمة ما تفضلش في الشيت.
    if (clearList.indexOf('header_canvas') < 0) clearList.push('header_canvas');
    var clearAll = clearList.indexOf('all') >= 0;
    var existing = headerRead_();
    // قاعدة المالك: «الجديد يحذف القديم أوتوماتك» — مفتاح واحد فعّال في أي وقت.
    // رفع صورة بيمسح الكانفس والفيديو، ورفع فيديو بيمسح الكانفس والصورة،
    // وحفظ كانفس بيمسح الصورة والفيديو. التعديل في النصوص لوحده مش بيلمس أي وسائط.
    var changedKind = headerChangedKind_(params, values, existing);
    if (changedKind) {
      var killByKind = {
        media: ['header_canvas', 'header_bg_image'],
        image: ['header_canvas', 'header_bg_media', 'header_bg_media_type'],
          };
      var killList = killByKind[changedKind] || [];
      for (var q = 0; q < killList.length; q += 1) {
        if (clearList.indexOf(killList[q]) < 0) clearList.push(killList[q]);
      }
    }
    for (var k = 0; k < HEADER_KEYS.length; k += 1) {
      var name = HEADER_KEYS[k];
      var inClear = clearAll || clearList.indexOf(name) >= 0;
      // الحقل بيتكتب لو جاي في الطلب أو لو مطلوب مسحه صريح؛ غير كده بيتساب زي ما هو.
      if (name !== 'header_updated' && !inClear && !Object.prototype.hasOwnProperty.call(params, name)) continue;
      var value = name === 'header_updated' ? now : (inClear ? '' : (Object.prototype.hasOwnProperty.call(params, name) ? values[name] : ''));
      if (value === undefined) continue;
      var row = at[name] || ++last;
      var range = tab.getRange(row, 1, 1, 2);
      // نص صريح: عشان القيم زي ٠ و٣٠٠٠ تفضل نص وما تتخزنش كأرقام (اللي كانت بترجع مختلفة).
      range.setNumberFormat('@');
      range.setValues([[cellText(name), cellText(value)]]);
    }
    SpreadsheetApp.flush();
    var saved = { ok: true, header: headerRead_() };
    if (values.__warnings && values.__warnings.length) saved.warnings = values.__warnings;
    // تشخيص الاختلاف: التطبيق بيبعت قيمة وبعد الحفظ بيقارن اللي رجع بيها. لما الخدمة بتنضّف
    // (trim أو ضم المسافات أو قص عند ٤٠ حرف) اللي رجع مش زي اللي اتبعت، فيطلع إنذار «قيمة مختلفة»
    // ومش بيبان السبب. هنا بنرجّع بالحرف اللي اتبعت واللي اتحفظ لكل حقل اتغيّر، عشان الرسالة تبقى واضحة.
    var changed = [];
    for (var c = 0; c < HEADER_KEYS.length; c += 1) {
      var ck = HEADER_KEYS[c];
      if (ck === 'header_updated') continue;
      // الكانفس متقفل بقرار من المالك، فالاختلاف فيه مش خطأ يستاهل إنذار في التطبيق.
      if (ck === 'header_canvas') continue;
      if (!Object.prototype.hasOwnProperty.call(params, ck)) continue;
      var sentText = String(params[ck] == null ? '' : params[ck]);
      var savedText = String(saved.header[ck] == null ? '' : saved.header[ck]);
      if (sentText !== savedText) changed.push({ field: ck, sent: sentText, saved: savedText });
    }
    if (changed.length) saved.changed = changed;
    return saved;
  } finally { lock.releaseLock(); }
}

// ===== حفظ إعدادات المتجر (من تطبيق المالك) =====
// المفاتيح المسموح كتابتها من التطبيق بس — مفاتيح تبويب «الإعدادات» المعروفة.
// مفاتيح header_* ليها مسارها الخاص (header.save) عشان مايحصلش تعارض.
var STORE_SETTING_KEYS = ['اسم المتجر', 'وصف المتجر', 'لوجو المتجر', 'رقم واتساب الطلبات',
  'vodafone_cash_number', 'instapay_address', 'shop_phone', 'shop_address',
  'facebook', 'instagram', 'tiktok', 'delivery_fee', 'min_order', 'open_hours', 'closed_message', 'welcome_text'];

// أسماء بديلة بنفس معنى المفاتيح: camelCase (زي ما الخدمة بترجّع الإعدادات) وsnake_case.
var STORE_SETTING_ALIASES = {
  storeName: 'اسم المتجر', shopName: 'اسم المتجر', store_name: 'اسم المتجر', name: 'اسم المتجر',
  storeDesc: 'وصف المتجر', description: 'وصف المتجر', store_desc: 'وصف المتجر',
  logo: 'لوجو المتجر', logoUrl: 'لوجو المتجر', shopLogo: 'لوجو المتجر', shop_logo: 'لوجو المتجر',
  whatsapp: 'رقم واتساب الطلبات', orderWhatsapp: 'رقم واتساب الطلبات', order_whatsapp: 'رقم واتساب الطلبات',
  shopPhone: 'shop_phone', address: 'shop_address', shopAddress: 'shop_address',
  delivery: 'delivery_fee', deliveryFee: 'delivery_fee',
  instapay: 'instapay_address', instaPay: 'instapay_address',
  vodafoneCash: 'vodafone_cash_number',
  welcomeText: 'welcome_text', welcome_text: 'welcome_text'
};

function storeSettingValue_(key, value) {
  var text = String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 500);
  if (key === 'لوجو المتجر') {
    // صورة جاية من التليفون (Data URL): بنرفعها درايف ونحفظ الرابط.
    if (text.indexOf('data:') === 0) {
      var uploaded = headerImageSave_({ image: text, suffix: 'logo' });
      return uploaded.error ? { error: uploaded.error } : uploaded.url;
    }
    // رابط مش مسموح أو قيمة مش مفهومة: ما بنمسحش اللوجو القديم، بنقول للمالك السبب.
    if (text && !headerImage_(text)) return { error: 'اللوجو لازم يكون صورة مرفوعة أو رابط https من درايف.' };
    return text;
  }
  if (/^https?:/i.test(text) && !/^https:/i.test(text)) return '';
  return text;
}

/** حفظ إعدادات المتجر: المالك بس. بيرجع الإعدادات كلها بعد الحفظ. */
function settingsSave(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var incoming = [];
  for (var i = 0; i < STORE_SETTING_KEYS.length; i += 1) {
    var key = STORE_SETTING_KEYS[i];
    if (Object.prototype.hasOwnProperty.call(params, key)) incoming.push(key);
  }
  // حقول الهيدر (header_*) ممنوع تتكتب من مسار إعدادات المتجر: الكاتب الوحيد ليها هو
  // محرر الهيدر عبر header.save. أي حقل header_* بيوصل هنا بيترمي وبيتبلّغ عنه في الرد.
  var ignored = [];
  for (var name in params) {
    if (!Object.prototype.hasOwnProperty.call(params, name)) continue;
    if (String(name).indexOf('header_') === 0) ignored.push(String(name));
  }
  var ignoredNote = ignored.length ? { ignored: ignored } : {};
  // أسماء إنجليزية بديلة (camelCase وsnake_case) بتتحول لمفاتيح الشيت.
  for (var alias in STORE_SETTING_ALIASES) {
    if (!Object.prototype.hasOwnProperty.call(STORE_SETTING_ALIASES, alias)) continue;
    if (!Object.prototype.hasOwnProperty.call(params, alias)) continue;
    var target = STORE_SETTING_ALIASES[alias];
    if (Object.prototype.hasOwnProperty.call(params, target)) continue; // المفتاح الأصلي بيكسب
    params[target] = params[alias];
    if (incoming.indexOf(target) < 0) incoming.push(target);
  }
  if (!incoming.length) {
    if (ignored.length) {
      return { ok: false, ignored: ignored, error: 'حقول الهيدر بتتحفظ من محرر الهيدر بس (header.save)، مش من إعدادات المتجر.' };
    }
    return { ok: false, error: 'مفيش أي إعداد جاي للحفظ.' };
  }
  var written = writeStoreSettings_(params, incoming);
  if (written && written.ok && ignored.length) written.ignored = ignored;
  return written;
}

// الكتابة نفسها من غير بوابة: الأكشن بيتحقق من المالك مرة واحدة قبل ما يناديها.
function writeStoreSettings_(params, incoming) {
  // حزام أمان: أي مفتاح header_* بيتشال هنا كمان حتى لو حد نادى الدالة الداخلية مباشرة.
  var keys = [];
  for (var n = 0; n < incoming.length; n += 1) {
    if (String(incoming[n]).indexOf('header_') !== 0) keys.push(incoming[n]);
  }
  incoming = keys;
  if (!incoming.length) return { ok: false, error: 'مفيش أي إعداد جاي للحفظ.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = bookOf().getSheetByName('الإعدادات');
    if (!tab) {
      tab = bookOf().insertSheet('الإعدادات');
      tab.appendRow(['المفتاح', 'القيمة']);
    }
    var last = tab.getLastRow();
    var rows = last >= 2 ? tab.getRange(2, 1, last - 1, 2).getValues() : [];
    var at = {};
    for (var r = 0; r < rows.length; r += 1) {
      var name = String(rows[r][0] || '').trim();
      if (name) at[name] = r + 2;
    }
    for (var k = 0; k < incoming.length; k += 1) {
      var field = incoming[k];
      var value = storeSettingValue_(field, params[field]);
      if (value && typeof value === 'object' && value.error) return { ok: false, field: field, error: value.error };
      var row = at[field];
      if (row) tab.getRange(row, 1, 1, 2).setValues([[cellText(field), cellText(value)]]);
      else tab.appendRow([cellText(field), cellText(value)]);
    }
    SpreadsheetApp.flush();
    return { ok: true, settings: settingsMap() };
  } finally { lock.releaseLock(); }
}

/**
 * رفع صورة إعداد (لوجو المتجر): المالك بس. بيرفع درايف في مجلد «صور المتجر»
 * بمشاركة «أي حد عنده الرابط - عرض»، وبيرجع رابط صورة جاهز.
 * لو جاي معاها key، بتحفظ في نفس الخطوة. الحدود: ٢ ميجا، JPG/PNG/WEBP.
 */
function settingsImageSave(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  // المفتاح بيتفحص قبل رفع أي ملف: مفتاح غلط = رفض من غير رفع.
  var key = String(params.key == null ? '' : params.key).trim();
  if (key && STORE_SETTING_KEYS.indexOf(key) < 0) {
    var mapped = STORE_SETTING_ALIASES[key] || STORE_SETTING_ALIASES[key.toLowerCase()] || '';
    if (mapped) key = mapped;
  }
  if (key && STORE_SETTING_KEYS.indexOf(key) < 0) return { ok: false, field: 'key', error: 'الإعداد ده مش قابل للحفظ.' };
  var saved = headerImageSave_({ image: params.image, suffix: 'logo' });
  if (saved.error) return { ok: false, field: 'image', error: saved.error };
  if (key) {
    // الطلب اتوثق فوق، فالكتابة بتتم من غير إعادة فحص دخول (مسار pinHash كان بيفشل هنا).
    var payload = {};
    payload[key] = saved.url;
    var save = writeStoreSettings_(payload, [key]);
    if (!save.ok) return save;
    return { ok: true, image: { fileId: saved.fileId, url: saved.url }, settings: save.settings };
  }
  return { ok: true, image: { fileId: saved.fileId, url: saved.url } };
}

function driverPhone() {
  var settings = settingsMap();
  var raw = String(settings['رقم المندوب'] || settings['driver_phone'] || '').replace(/[^0-9+]/g, '');
  return raw.length >= 8 ? raw : '';
}

// الحالة في الشيت ممكن تتكتب عربي أو إنجليزي — بنطبعها للمفتاح اللي التطبيق بيفهمه.
// اسم طريقة الدفع اللي بيظهر للعميل والمحل (القيمة في الشيت بتفضل cod/vodafone/instapay/visa).
function paymentLabelOf(code) {
  var key = String(code || '').trim().toLowerCase();
  var map = { cod: 'كاش عند الاستلام', cash: 'كاش عند الاستلام', vodafone: 'فودافون كاش', instapay: 'إنستاباي', visa: 'فيزا / كارت' };
  return map[key] || String(code || '');
}

// المالك بيعيّن حالة الدفع: unpaid / pending / paid.
// الحالة اللي بتتخزن في الشيت: عربي دايمًا، قيمة واحدة لكل حالة.
// أي مفتاح إنجليزي جاي من تطبيق المالك بيتحوّل هنا قبل الكتابة.
var ORDER_STATUS_TEXT = {
  'new': 'جديد', 'طلب جديد': 'جديد', 'تم الاستلام': 'جديد', 'جديد': 'جديد', 'تم استلام الطلب': 'جديد', 'pending': 'جديد',
  'confirmed': 'مؤكد', 'مؤكد': 'مؤكد', 'تم التأكيد': 'مؤكد', 'تم تأكيد الطلب': 'مؤكد',
  'preparing': 'قيد التجهيز', 'قيد التحضير': 'قيد التجهيز', 'بيتجهز': 'قيد التجهيز', 'قيد التجهيز': 'قيد التجهيز', 'جاري التجهيز': 'قيد التجهيز',
  'تحت التجهيز': 'قيد التجهيز', 'processing': 'قيد التجهيز', 'in_progress': 'قيد التجهيز',
  'ready': 'جاهز', 'جاهز': 'جاهز', 'تم التجهيز': 'جاهز', 'جاهز للاستلام': 'جاهز', 'جاهز للاستلم': 'جاهز',
  'out': 'في الطريق', 'بالطريق': 'في الطريق', 'في الطريق للعميل': 'في الطريق', 'في الطريق': 'في الطريق', 'خرج للتوصيل': 'في الطريق', 'مع المندوب': 'في الطريق',
  'delivering': 'في الطريق', 'shipped': 'في الطريق', 'on_the_way': 'في الطريق',
  'delivered': 'تم التسليم', 'done': 'تم التسليم', 'completed': 'تم التسليم', 'تم التسليم': 'تم التسليم', 'تم التوصيل': 'تم التسليم', 'تم التسليم للعميل': 'تم التسليم',
  'cancelled': 'ملغي', 'مرفوض': 'ملغي', 'مرتجع': 'ملغي', 'canceled': 'ملغي', 'ملغي': 'ملغي', 'ملغى': 'ملغي', 'اتلغى': 'ملغي', 'تم الإلغاء': 'ملغي'
};

// مفتاح مقارنة مرن: بيتشيل التشكيل والتطويل وعلامات الاتجاه، ويوحّد
// الألف والياء والتاء المربوطة، ويحوّل كل المسافات لمسافة واحدة.
function orderStatusKey_(value) {
  return String(value == null ? '' : value).trim().toLowerCase()
    .replace(/[\u0640\u200e\u200f]/g, '')
    .replace(/[\u064b-\u0652\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

var ORDER_STATUS_NORM = null;

// بيرجّع النص العربي اللي بيتكتب في الشيت، أو '' لو الحالة مش معروفة.
// بيقبل العربي والإنجليزي، ومعاه دفاع تاني: «تم التسليم» و«تم التسليم» و«قيد التجهيز»
// بكل صور التشكيل والهمزات بيتقروا نفس الحالة.
function orderStatusText(value) {
  var key = orderStatusKey_(value);
  if (!key) return '';
  if (!ORDER_STATUS_NORM) {
    ORDER_STATUS_NORM = {};
    for (var k in ORDER_STATUS_TEXT) {
      if (ORDER_STATUS_TEXT.hasOwnProperty(k)) ORDER_STATUS_NORM[orderStatusKey_(k)] = ORDER_STATUS_TEXT[k];
    }
  }
  return ORDER_STATUS_NORM[key] || '';
}

// تغيير حالة الطلب (تطبيق المالك). بيقبل إنجليزي أو عربي، وبيخزّن عربي،
// ويرجّع العربي اللي اتخزن عشان التطبيق يعرضه صح.
function orderSetStatus(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var id = String(params.code || params.id || '').trim();
  if (!id) return { ok: false, error: 'كود الطلب مطلوب.' };
  var next = orderStatusText(params.status);
  if (!next) {
    return { ok: false, error: 'حالة غير معروفة. استخدم: جديد / مؤكد / قيد التجهيز / جاهز / في الطريق / تم التسليم / ملغي.' };
  }
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = bookOf().getSheetByName('الطلبات');
    if (!tab || tab.getLastRow() < 2) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var cols = orderColumns(tab);
    if (cols.map.id < 0 || cols.map.status < 0) return { ok: false, error: 'تبويب الطلبات فيه عمود ناقص.' };
    var values = tab.getRange(2, 1, tab.getLastRow() - 1, cols.width).getValues();
    var touched = 0;
    for (var r = 0; r < values.length; r += 1) {
      if (String(values[r][cols.map.id] == null ? '' : values[r][cols.map.id]).trim() !== id) continue;
      tab.getRange(r + 2, cols.map.status + 1).setValue(next);
      touched += 1;
    }
    if (!touched) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    SpreadsheetApp.flush();
    // الرد فيه العربي اللي اتخزن فعلًا (مش اللي التطبيق بعته) عشان العرض ما يتلخبطش.
    return { ok: true, code: id, status: next, stored: next, rows: touched };
  } catch (err) {
    return serviceError(err, 'مش قادرين نغيّر حالة الطلب دلوقتي. حاول تاني.');
  } finally {
    lock.releaseLock();
  }
}

function orderSetPaymentStatus(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var id = String(params.code || params.id || '').trim();
  if (!id) return { ok: false, error: 'كود الطلب مطلوب.' };
  var wanted = String(params.status || '').trim().toLowerCase();
  var allowed = { unpaid: 'unpaid', pending: 'pending', paid: 'paid', 'غير مدفوع': 'unpaid', 'بانتظار التأكيد': 'pending', 'مدفوع': 'paid' };
  var next = allowed[wanted] || '';
  if (!next) return { ok: false, error: 'حالة الدفع غير معروفة.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = bookOf().getSheetByName('الطلبات');
    if (!tab || tab.getLastRow() < 2) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    var cols = orderColumns(tab);
    if (cols.map.id < 0 || cols.map.paymentStatus < 0) return { ok: false, error: 'تبويب الطلبات فيه عمود ناقص.' };
    var values = tab.getRange(2, 1, tab.getLastRow() - 1, cols.width).getValues();
    var touched = 0;
    for (var r = 0; r < values.length; r += 1) {
      if (String(values[r][cols.map.id] == null ? '' : values[r][cols.map.id]).trim() !== id) continue;
      tab.getRange(r + 2, cols.map.paymentStatus + 1).setValue(next);
      touched += 1;
    }
    if (!touched) return { ok: false, code: 'notfound', error: 'الطلب مش موجود.' };
    SpreadsheetApp.flush();
    return { ok: true, code: id, paymentStatus: next, rows: touched };
  } catch (err) {
    return serviceError(err, 'مش قادرين نسجل حالة الدفع دلوقتي.');
  } finally {
    lock.releaseLock();
  }
}

function normalizeStatus(value) {
  var raw = String(value || '').trim();
  if (!raw) return 'new';
  var map = {
    'new': 'new', 'جديد': 'new', 'تم استلام الطلب': 'new',
    'preparing': 'preparing', 'قيد التجهيز': 'preparing', 'جاري التجهيز': 'preparing', 'تحت التجهيز': 'preparing',
    'ready': 'ready', 'جاهز': 'ready', 'تم التجهيز': 'ready', 'جاهز للاستلام': 'ready', 'جاهز للاستلم': 'ready',
    // تطبيق المالك بيكتب 'out' والحالة الرسمية في الخدمة 'delivering' — لازم يتقبلوا الاتنين.
    'delivering': 'delivering', 'out': 'delivering', 'في الطريق': 'delivering', 'خرج للتوصيل': 'delivering', 'مع المندوب': 'delivering', 'تم التسليم للمندوب': 'delivering',
    'confirmed': 'preparing', 'تم تأكيد الطلب': 'preparing', 'مؤكد': 'preparing',
    'cancelled': 'cancelled', 'canceled': 'cancelled', 'ملغي': 'cancelled', 'ملغى': 'cancelled', 'اتلغى': 'cancelled',
    'delivered': 'delivered', 'تم التسليم': 'delivered', 'تم التوصيل': 'delivered', 'تم التسليم للعميل': 'delivered'
  };
  return map[raw] || raw;
}

function myOrders(params) {
  var phone = phoneFromToken(params.token);
  if (!phone) return sessionExpired();
  var tab = bookOf().getSheetByName('الطلبات');
  if (!tab || tab.getLastRow() < 2) return { ok: true, orders: [] };
  var cols = orderColumns(tab);
  var map = cols.map;
  if (map.id < 0 || map.phone < 0) return { ok: false, error: 'تبويب الطلبات فيه عمود ناقص.' };
  var values = tab.getRange(2, 1, tab.getLastRow() - 1, cols.width).getValues();
  var wantedId = String(params.id || '').trim();
  var byId = {};
  values.forEach(function (row) {
    var id = String(row[map.id] == null ? '' : row[map.id]).trim();
    if (!id) return;
    if (wantedId && id !== wantedId) return;
    // الطلب بيتنسب لصاحب الحساب: عمود «هاتف الحساب» لو موجود، ولو مش موجود (صفوف قديمة)
    // بنرجع لرقم التوصيل عشان الطلبات القديمة ما تختفيش.
    var rowAccount = map.account >= 0 ? normalizePhone(row[map.account]) : '';
    var rowPhone = normalizePhone(row[map.phone]);
    var mine = rowAccount ? rowAccount === phone : rowPhone === phone;
    if (!mine) return;
    if (!byId[id]) {
      byId[id] = {
        id: id, createdAt: String(row[map.created] || ''), status: normalizeStatus(row[map.status]),
        // المنطقة وسعر التوصيل والإجمالي اللي اتسجلوا مع الطلب وقت إنشائه.
        area: map.area >= 0 ? String(row[map.area] || '').trim() : '',
        code: map.orderCode >= 0 ? String(row[map.orderCode] || '').trim() : '',
        // نفس الكود الجديد باسم واضح: تطبيق المالك بيدوّر على newCode الأول.
        newCode: map.orderCode >= 0 ? String(row[map.orderCode] || '').trim() : '',
        storedDelivery: map.delivery >= 0 ? parseMoney(row[map.delivery]) : null,
        storedTotal: map.total >= 0 ? parseMoney(row[map.total]) : null,
        payment: String(row[map.payment] || 'cash'),
        paymentRef: map.transfer >= 0 ? String(row[map.transfer] || '').trim() : '',
        paymentStatus: map.paymentStatus >= 0 ? String(row[map.paymentStatus] || '').trim() : ((String(row[map.payment] || 'cod') === 'cod') ? 'unpaid' : 'pending'),
        receiptUrl: map.receipt >= 0 ? String(row[map.receipt] || '').trim() : '',
        address: { name: String(row[map.name] || ''), phone: rowPhone, city: String(row[map.city] || ''), address: String(row[map.address] || '') },
        driverPhone: map.driver >= 0 ? String(row[map.driver] || '').replace(/[^0-9+]/g, '') : '',
        courierName: map.courier >= 0 ? String(row[map.courier] || '').trim() : '',
        courierRoute: map.courierRoute >= 0 ? String(row[map.courierRoute] || '').trim() : '',
        items: [], subtotal: 0, unpriced: 0,
      };
    }
    var order = byId[id];
    var itemName = String(row[map.itemName] || '').trim();
    if (!itemName) return;
    var unitPrice = parseMoney(row[map.itemPrice]);
    var qty = Number(row[map.itemQty] || 1);
    if (!isFinite(qty) || qty <= 0) qty = 1;
    if (unitPrice === null || unitPrice <= 0) { order.unpriced += 1; unitPrice = 0; }
    order.items.push({ id: String(row[map.itemId] || ''), name: itemName, price: unitPrice, qty: qty });
    order.subtotal = Math.round((order.subtotal + unitPrice * qty) * 100) / 100;
  });
  var fee = deliveryFeeValue();
  var list = Object.keys(byId).map(function (id) {
    var order = byId[id];
    var priceOnConfirm = order.unpriced > 0;
    // الرقم المسجل مع الطلب هو المصدر الوحيد. الطلبات القديمة اللي اتسجلت قبل الميزة
    // ملهاش رقم توصيل، فبنرجعها فاضية (مش بنخمّن سعر الإعدادات) عشان ما نعرضش رقم غلط.
    var stored = order.storedDelivery;
    order.delivery = stored === null || stored === undefined ? null : stored;
    order.deliveryKnown = order.delivery !== null && order.delivery !== undefined;
    order.priceOnConfirm = priceOnConfirm;
    if (order.storedTotal !== null && order.storedTotal !== undefined && !priceOnConfirm) {
      order.total = order.storedTotal;
    } else {
      order.total = priceOnConfirm || !order.deliveryKnown ? null : Math.round((order.subtotal + order.delivery) * 100) / 100;
    }
    delete order.unpriced;
    delete order.storedDelivery;
    delete order.storedTotal;
    return order;
  });
  // الأحدث الأول.
  list.sort(function (a, b) {
    var da = Date.parse(a.createdAt);
    var db = Date.parse(b.createdAt);
    if (isFinite(da) && isFinite(db) && da !== db) return db - da;
    return 0;
  });
  return { ok: true, orders: list };
}

// طلب واحد بالكود لصاحبه بس — صفحة تفاصيل الطلب بتقرا منه بدل الذاكرة المحلية.
function orderGet(params) {
  var id = String(params.id || '').trim();
  if (!id) return { ok: false, error: 'كود الطلب مطلوب.' };
  var result = myOrders({ token: params.token, id: id });
  if (!result.ok) return result;
  if (!result.orders.length) return { ok: false, code: 'notfound', error: 'الطلب مش موجود في حسابك.' };
  return { ok: true, order: result.orders[0] };
}

// «تم التسليم» من الزبون: مسموح بس لو الطلب «في الطريق» (المالك حوّله)،
// وبعد كده الحالة «تم التسليم» وتطبيق المالك بينقلها سلة المهملات.
// إعادة الضغط بعد ما الحالة اتسجلت بترجع نفس النتيجة من غير أي تغيير.
function orderDeliver(params) {
  var phone = phoneFromToken(params.token);
  if (!phone) return sessionExpired();
  var id = String(params.id || '').trim();
  if (!id) return { ok: false, error: 'كود الطلب مطلوب.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = bookOf().getSheetByName('الطلبات');
    if (!tab || tab.getLastRow() < 2) return { ok: false, code: 'notfound', error: 'الطلب مش موجود في حسابك.' };
    var cols = orderColumns(tab);
    var map = cols.map;
    if (map.id < 0 || map.status < 0) return { ok: false, error: 'تبويب الطلبات فيه عمود ناقص.' };
    var values = tab.getRange(2, 1, tab.getLastRow() - 1, cols.width).getValues();
    var rowsAt = [];
    var current = '';
    var orderCode = '';
    for (var r = 0; r < values.length; r += 1) {
      var rowId = String(values[r][map.id] == null ? '' : values[r][map.id]).trim();
      if (rowId !== id) continue;
      var rowAccount = map.account >= 0 ? normalizePhone(values[r][map.account]) : '';
      var rowPhone = map.phone >= 0 ? normalizePhone(values[r][map.phone]) : '';
      var mine = rowAccount ? rowAccount === phone : rowPhone === phone;
      if (!mine) continue;
      rowsAt.push(r + 2);
      if (!current) current = normalizeStatus(values[r][map.status]);
      if (!orderCode && map.orderCode >= 0) orderCode = String(values[r][map.orderCode] == null ? '' : values[r][map.orderCode]).trim();
    }
    if (!rowsAt.length) return { ok: false, code: 'notfound', error: 'الطلب مش موجود في حسابك.' };
    if (current === 'delivered') return { ok: true, id: id, code: orderCode || id, status: 'delivered', already: true };
    if (current !== 'delivering') {
      return { ok: false, code: 'not_on_the_way', error: 'الطلب لسه ما خرجش للتوصيل. استنى لما المحل يحوّله «في الطريق».' };
    }
    // قيمة واحدة ثابتة عربي في الشيت: «تم التسليم». القراءة بتفهم delivered/تم التسليم
    // وكل المرادفات، لكن اللي بيتكتب دايمًا القيمة العربية الواحدة.
    for (var i = 0; i < rowsAt.length; i += 1) tab.getRange(rowsAt[i], map.status + 1).setValue('تم التسليم');
    SpreadsheetApp.flush();
    return { ok: true, id: id, code: orderCode || id, status: 'delivered' };
  } catch (err) {
    return serviceError(err, 'مش قادرين نسجل التسليم دلوقتي. حاول تاني.');
  } finally {
    lock.releaseLock();
  }
}

function myNotifications(params) {
  var result = myOrders(params);
  if (!result.ok) return result;
  var labels = { new: 'تم استلام الطلب', preparing: 'طلبك قيد التجهيز', ready: 'طلبك جاهز', delivering: 'طلبك في الطريق', delivered: 'تم تسليم الطلب' };
  var list = result.orders.map(function (order) {
    var out = order.status === 'delivering';
    // بيانات المندوب بتظهر بس لما الطلب يبقى فعلاً في الطريق.
    var courier = out ? String(order.courierName || '') : '';
    var courierPhone = out ? String(order.driverPhone || '') : '';
    var courierRoute = out ? String(order.courierRoute || '') : '';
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


// حفظ صورة إيصال التحويل في Drive بتاع صاحب المحل. الملف بيفضل خاص (مش متشارك علنًا):
// صورة تحويل فيها اسم ورقم ورصيد مش حاجة تتفتح لأي حد عنده اللينك. صاحب المحل هو مالك الملف
// فبيقدر يفتحه من الشيت عادي.
var RECEIPT_MAX_BYTES = 2 * 1024 * 1024;
var RECEIPT_MAX_PAYLOAD = Math.ceil(RECEIPT_MAX_BYTES * 4 / 3) + 2048;
var RECEIPT_TYPES = { 'image/jpeg': true, 'image/png': true, 'image/webp': true };

function receiptMagicOk(bytes, mime) {
  if (!bytes || bytes.length < 12) return false;
  var at = function (i) { return bytes[i] & 0xff; };
  if (mime === 'image/jpeg') return at(0) === 0xFF && at(1) === 0xD8 && at(2) === 0xFF;
  if (mime === 'image/png') return at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4E && at(3) === 0x47;
  if (mime === 'image/webp') {
    return at(0) === 0x52 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x46
      && at(8) === 0x57 && at(9) === 0x45 && at(10) === 0x42 && at(11) === 0x50;
  }
  return false;
}

// صورة التحويل ممكن توصل بطريقتين: الصورة نفسها (data URL) زي النسخ القديمة،
// أو لينك جاهز رفعناه قبل كده من media.upload. الاتنين بينتهوا بنفس النتيجة:
// ملف في درايف + لينك قصير في خلية الشيت، مش صورة جوه الشيت.
var RECEIPT_ORDER_MAX_BYTES = 1500 * 1024;

function saveReceipt(dataUrl, name, orderId) {
  var raw = String(dataUrl || '');
  if (!raw) return { url: '' };
  if (/^https:\/\/[^\s]{8,400}$/.test(raw)) return { url: raw };
  if (raw.length > RECEIPT_MAX_PAYLOAD) {
    return { error: 'صورة التحويل كبيرة جداً (الحد ١.٥ ميجا). صغّرها أو ابعت التحويل على واتساب المحل.' };
  }
  var match = raw.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return { error: 'صيغة صورة التحويل غير مدعومة.' };
  var mime = String(match[1] || '').toLowerCase();
  if (!RECEIPT_TYPES[mime]) return { error: 'نوع الصورة مش مدعوم. ارفع صورة JPG أو PNG.' };
  var bytes = null;
  try { bytes = Utilities.base64Decode(match[2].replace(/\s/g, '')); } catch (err) { bytes = null; }
  if (!bytes || !bytes.length) return { error: 'مش عارفين نقرا الصورة دي. جرّب صورة تانية.' };
  if (bytes.length > RECEIPT_ORDER_MAX_BYTES) return { error: 'صورة التحويل كبيرة جداً (الحد ١.٥ ميجا).' };
  if (!receiptMagicOk(bytes, mime)) return { error: 'الملف ده مش صورة فعلية. ارفع صورة التحويل من المعرض.' };
  try {
    var folderName = 'إيصالات الطلبات';
    var it = DriveApp.getFoldersByName(folderName);
    var folder = it.hasNext() ? it.next() : DriveApp.createFolder(folderName);
    var extension = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
    var safeName = String(name || '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 60);
    if (!safeName) safeName = 'receipt-' + String(orderId || 'order').replace(/[^A-Za-z0-9_-]+/g, '') + extension;
    var blob = Utilities.newBlob(bytes, mime, safeName);
    var file = folder.createFile(blob);
    // مفيش setSharing هنا بقصد: الملف بيفضل لصاحب المحل بس.
    return { url: file.getUrl(), id: file.getId() };
  } catch (err) {
    try { console.error(err); } catch (ignore) { /* السجل اختياري */ }
    return { error: 'تعذر رفع صورة التحويل. جرّب تاني أو ابعت التحويل على واتساب المحل.' };
  }
}

// شكاوى واقتراحات العملاء في تبويب «الشكاوى والاقتراحات».
var FEEDBACK_SHEET = 'الشكاوى والاقتراحات';
var FEEDBACK_HEADERS = ['التاريخ', 'النوع', 'الاسم', 'الموبايل', 'النص', 'الكود'];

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
  // تبويب قديم من غير عمود «الكود»: بنضيف العنوان في آخر الشيت من غير ما نلمس أي بيانات.
  var width = Math.max(tab.getLastColumn(), 1);
  var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
  var nextColumn = width;
  FEEDBACK_HEADERS.forEach(function (name) {
    if (header.indexOf(name) >= 0) return;
    nextColumn += 1;
    tab.getRange(1, nextColumn, 1, 1).setValue(name);
  });
  return { tab: tab, created: false };
}

// كود ثابت لكل شكوى: العميل والمالك بيشاوروا عليه، والحذف بيمشي عليه.
function newFeedbackCode() {
  return 'F' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
}

// كود محسوب للشكاوى القديمة اللي اتسجلت قبل ما العمود يتضاف (ثابت ما دام النص زي ما هو).
function legacyFeedbackCode(date, type, phone, text) {
  var raw = [date, type, phone, text].join('|');
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return 'F' + bytesToHex(digest).slice(0, 10).toUpperCase();
}

// المسار الاحتياطي: أول رسالة بتعمل التبويب لوحده لو محدش شغّل الإعداد.
function feedbackSheet() {
  return ensureFeedbackSheet().tab;
}

// إجراء إعداد صريح: يتشغّل من صفحة الإعداد في التطبيق عشان التبويب يبقى موجود بالعناوين قبل أول رسالة.
function setupFeedback(params) {
  // إعداد التبويب إجراء مالك بس.
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, code: 'forbidden', error: gate.error };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var result = ensureFeedbackSheet();
    return { ok: true, sheet: FEEDBACK_SHEET, created: result.created, rows: result.tab.getLastRow(), headers: FEEDBACK_HEADERS };
  } catch (err) {
    return serviceError(err, 'تعذر تجهيز التبويب. حاول تاني.');
  } finally {
    lock.releaseLock();
  }
}

// قراءة الشكاوى لباب المالك بنفس تحقق رمز المالك (pinHash) اللي listUsers بيستخدمه. الأحدث الأول.
/**
 * إشعار المالك بشكوى/اقتراح جديد — نداء خارجي مستقل.
 * لا يرمي استثناءً أبدًا: أي فشل هنا لا يمس الحفظ ولا الرد.
 */
function notifyNewFeedback_(type, message, seed) {
  try {
    var props = PropertiesService.getScriptProperties();
    var url = String(props.getProperty('OWNER_PUSH_URL') || '');
    var secret = String(props.getProperty('OWNER_PUSH_SECRET') || '');
    if (!url || !secret) return;
    var snippet = String(message == null ? '' : message).replace(/\s+/g, ' ').slice(0, 120);
    // نفس الرسالة بنفس المفتاح = نفس الإشعار، فالخدمة بترجّعه skipped بدل ما تكرره.
    var digest = Utilities.base64EncodeWebSafe(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'fb|' + String(seed || snippet), Utilities.Charset.UTF_8)
    ).replace(/=+$/, '').slice(0, 24);
    var payload = {
      action: 'new.feedback',
      secret: secret,
      id: digest,
      type: String(type || ''),
      text: snippet
    };
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    try { console.log('owner-push-feedback ' + res.getResponseCode()); } catch (e2) {}
  } catch (e) {}
}

/** حذف شكوى/اقتراح من ناحية المالك (بالتاريخ + النص). */
function deleteFeedback(params) {
  var gate = ownerGate(params);
  if (!gate.ok) return { ok: false, error: gate.error };
  var wantedId = String(params.id || '').trim();
  var wantedDate = String(params.date || '').trim();
  var wantedText = String(params.text || '').trim();
  if (!wantedId && !wantedDate && !wantedText) return { ok: false, error: 'حدد الشكوى اللي عايز تحذفها' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = bookOf().getSheetByName(FEEDBACK_SHEET);
    if (!tab || tab.getLastRow() < 2) return { ok: false, error: 'مفيش شكاوى مسجلة' };
    var width = Math.max(tab.getLastColumn(), FEEDBACK_HEADERS.length);
    var header = tab.getRange(1, 1, 1, width).getValues()[0].map(function (cell) { return String(cell || '').trim(); });
    var codeCol = -1;
    ['الكود', 'code', 'id'].forEach(function (name) {
      var at = header.indexOf(name);
      if (codeCol < 0 && at >= 0) codeCol = at;
    });
    var values = tab.getRange(2, 1, tab.getLastRow() - 1, width).getValues();
    var rowNumber = 0;
    for (var i = 0; i < values.length; i += 1) {
      var rowDate = String(values[i][0] || '').trim();
      var rowType = String(values[i][1] || '').trim();
      var rowPhone = String(values[i][3] || '').trim();
      var rowText = String(values[i][4] || '').trim();
      var rowCode = codeCol >= 0 ? String(values[i][codeCol] || '').trim() : '';
      if (!rowCode) rowCode = legacyFeedbackCode(rowDate, rowType, rowPhone, rowText);
      if (wantedId) {
        if (rowCode === wantedId) { rowNumber = i + 2; break; }
        continue;
      }
      // توافق مع التطبيقات القديمة اللي بتبعت التاريخ والنص.
      var dateOk = !wantedDate || rowDate === wantedDate;
      var textOk = !wantedText || rowText === wantedText;
      if (dateOk && textOk) { rowNumber = i + 2; break; }
    }
    if (!rowNumber) return { ok: false, error: 'الشكوى مش موجودة — حدّث القائمة' };
    tab.deleteRow(rowNumber);
    SpreadsheetApp.flush();
    return { ok: true, deleted: 1, row: rowNumber, id: wantedId || '' };
  } catch (err) {
    return serviceError(err, 'تعذر حذف الشكوى. حاول تاني.');
  } finally {
    lock.releaseLock();
  }
}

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
    text: index(['النص', 'text']),
    code: index(['الكود', 'code', 'id'])
  };
  var rows = tab.getRange(2, 1, tab.getLastRow() - 1, width).getValues();
  var list = [];
  rows.forEach(function (row, at) {
    var text = col.text >= 0 ? String(row[col.text] || '').trim() : '';
    var phone = col.phone >= 0 ? String(row[col.phone] || '').trim() : '';
    if (!text && !phone) return;
    var date = col.date >= 0 ? String(row[col.date] || '').trim() : '';
    var type = col.type >= 0 ? String(row[col.type] || '').trim() : '';
    var code = col.code >= 0 ? String(row[col.code] || '').trim() : '';
    list.push({
      id: code || legacyFeedbackCode(date, type, phone, text),
      date: date,
      type: type,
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
  var name = String(params.name || '').trim();
  // لو العميل داخل بحساب، الاسم والرقم من الجلسة نفسها مش من اللي مكتوب في الفورم.
  var sessionPhone = phoneFromToken(params.token);
  if (sessionPhone) {
    phone = sessionPhone;
    var feedbackUser = findUser(sessionPhone);
    if (feedbackUser && feedbackUser.name) name = String(feedbackUser.name);
  }
  // حد معدل: 3 رسائل في الساعة للرقم أو الجلسة، و30 في الساعة للمتجر كله.
  // الشكاوى المجهولة مسموحة، فالمفتاح هنا الرقم اللي بيكتبه (أو رقم الجلسة لو داخل).
  pruneRateLimits();
  if (phone && !rateLimit('feedback-phone', phone, 3, 3600).ok) return { ok: false, error: 'بعثت ٣ رسائل في الساعة الأخيرة. جرّب بعد شوية.' };
  if (!rateLimit('feedback-all', '-', 30, 3600).ok) return { ok: false, error: 'الخدمة مشغولة دلوقتي. جرّب بعد شوية.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var tab = feedbackSheet();
    var code = newFeedbackCode();
    appendRowAsText(tab, [
      cellText(params.created_at || new Date().toISOString()),
      type,
      cellText(name),
      cellText(phone),
      cellText(text),
      cellText(code)
    ]);
    var saved = { ok: true, id: code };
    notifyNewFeedback_(type, text, code);
    return saved;
  } catch (err) {
    return serviceError(err, 'تعذر تسجيل الرسالة. حاول تاني.');
  } finally {
    lock.releaseLock();
  }
}


// ===== إشعارات الموبايل (FCM) =====
// التوكنات بتتخزن في تبويب مخفي، والإرسال بيتم من مسح دوري على الطلبات:
// أي طلب حالته اتغيّرت لـ«قيد التجهيز/جاهز/مع المندوب/تم التسليم» بيتبعت لصاحبه إشعار مرة واحدة بس.
var DEVICES_SHEET = 'الأجهزة';
var DEVICE_HEADERS = ['token', 'phone', 'platform', 'updated_at', 'enabled'];
var PUSH_LOG_SHEET = 'إشعارات مرسلة';
var PUSH_LOG_HEADERS = ['كود الطلب', 'الحالة', 'الوقت', 'عدد الأجهزة'];
var PUSH_STATUSES = { preparing: true, ready: true, delivering: true, delivered: true };

function hiddenSheet_(name, headers) {
  var book = bookOf();
  var tab = book.getSheetByName(name);
  if (!tab) {
    tab = book.insertSheet(name);
    tab.appendRow(headers);
    try { tab.hideSheet(); } catch (err) { /* الإخفاء مش أساسي */ }
    return tab;
  }
  if (tab.getLastRow() === 0) tab.appendRow(headers);
  return tab;
}

function devicesSheet() { return hiddenSheet_(DEVICES_SHEET, DEVICE_HEADERS); }
function pushLogSheet() { return hiddenSheet_(PUSH_LOG_SHEET, PUSH_LOG_HEADERS); }

// تسجيل توكن الجهاز على حساب العميل. التوكن الواحد بيتبع حساب واحد بس.
function deviceRegister(params) {
  var phone = phoneFromToken(params.token);
  if (!phone) return sessionExpired();
  var deviceToken = String(params.device_token || '').trim();
  if (deviceToken.length < 20 || deviceToken.length > 4096) {
    return { ok: false, field: 'device_token', error: 'توكن الجهاز غير صحيح.' };
  }
  var platform = String(params.platform || 'android').toLowerCase();
  if (platform !== 'android' && platform !== 'ios' && platform !== 'web') platform = 'android';
  var tab = devicesSheet();
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var now = new Date().toISOString();
    var values = tab.getLastRow() > 1 ? tab.getRange(2, 1, tab.getLastRow() - 1, DEVICE_HEADERS.length).getValues() : [];
    var at = -1;
    for (var i = 0; i < values.length; i += 1) {
      if (String(values[i][0]) === deviceToken) { at = i + 2; break; }
    }
    var row = [deviceToken, phone, platform, now, '1'];
    if (at > 0) tab.getRange(at, 1, 1, DEVICE_HEADERS.length).setValues([row]);
    else tab.appendRow(row);
    SpreadsheetApp.flush();
    return { ok: true, phone: phone, registered: true };
  } finally { lock.releaseLock(); }
}

// إلغاء التسجيل: بالتوكن لو اتبعت، أو بكل أجهزة الرقم عند تسجيل الخروج.
function deviceUnregister(params) {
  var phone = phoneFromToken(params.token);
  if (!phone) return sessionExpired();
  var deviceToken = String(params.device_token || '').trim();
  var tab = devicesSheet();
  if (!tab || tab.getLastRow() < 2) return { ok: true, removed: 0 };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return { ok: false, error: 'الخدمة مشغولة للحظة. جرّب تاني بعد ثانية.' }; }
  try {
    var values = tab.getRange(2, 1, tab.getLastRow() - 1, DEVICE_HEADERS.length).getValues();
    var removed = 0;
    for (var i = values.length - 1; i >= 0; i -= 1) {
      var samePhone = normalizeStoredPhone(values[i][1]) === normalizePhone(phone);
      var sameToken = deviceToken && String(values[i][0]) === deviceToken;
      if (sameToken || (!deviceToken && samePhone)) { tab.deleteRow(i + 2); removed += 1; }
    }
    SpreadsheetApp.flush();
    return { ok: true, removed: removed };
  } finally { lock.releaseLock(); }
}

function deviceTokensFor(phone) {
  var clean = normalizePhone(phone);
  var tab = devicesSheet();
  if (!tab || tab.getLastRow() < 2) return [];
  var values = tab.getRange(2, 1, tab.getLastRow() - 1, DEVICE_HEADERS.length).getValues();
  var out = [];
  for (var i = 0; i < values.length; i += 1) {
    if (String(values[i][4]) === '0') continue;
    if (normalizeStoredPhone(values[i][1]) !== clean) continue;
    var token = String(values[i][0] || '').trim();
    if (token) out.push(token);
  }
  return out;
}

function disableDevice_(deviceToken) {
  var tab = devicesSheet();
  if (!tab || tab.getLastRow() < 2) return;
  var values = tab.getRange(2, 1, tab.getLastRow() - 1, DEVICE_HEADERS.length).getValues();
  for (var i = 0; i < values.length; i += 1) {
    if (String(values[i][0]) === deviceToken) { tab.getRange(i + 2, 5).setValue('0'); return; }
  }
}

// إعدادات الإرسال من خصائص السكربت (مش في الريبو ولا في الشيت).
// الإرسال نفسه بيتم من خدمة الإشعارات بتاعة تطبيق المالك: مسار محمي بسر،
// فمش محتاجين مفتاح حساب خدمة ولا أي سر من Firebase عندنا.
// مسار الإرسال بتاع خدمة إشعارات تطبيق المالك (مش سر).
var PUSH_RELAY_URL_DEFAULT = 'https://script.google.com/macros/s/AKfycbxVpb5Cibw6SRNR4TsJzCFLdfS4hJ27sE3PYoPqF397YbqXv2iTMoisQV3icUor_PQb/exec';

function pushConfig() {
  var props = PropertiesService.getScriptProperties();
  var url = String(props.getProperty('PUSH_RELAY_URL') || PUSH_RELAY_URL_DEFAULT).trim();
  // نفس السر المشترك اللي بنبعته لخدمة المالك (new.order / new.feedback).
  var secret = String(props.getProperty('PUSH_RELAY_SECRET') || props.getProperty('OWNER_PUSH_SECRET') || '').trim();
  if (!url || !secret) {
    return { ok: false, error: 'إشعارات الموبايل مش متظبطة على السيرفر بعد.' };
  }
  return { ok: true, url: url, secret: secret };
}

// نداء واحد لكل طلب: بيبعت التوكنات كلها مرة واحدة، والخدمة هي اللي تتولى FCM.
// بيرجع { ok, sent, invalid[] } — والتوكنات اللي الخدمة تقول إنها ميتة بنوقفها عندنا.
function relaySend_(conf, tokens, title, body, data) {
  var res = UrlFetchApp.fetch(conf.url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      action: 'push.send',
      secret: conf.secret,
      tokens: tokens,
      title: title,
      body: body,
      data: data || {}
    }),
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  var payload = {};
  try { payload = JSON.parse(res.getContentText() || '{}'); } catch (err) { payload = {}; }
  if (code !== 200 || payload.ok === false) {
    return { ok: false, code: code, sent: 0, invalid: [] };
  }
  // الخدمة بترجّع التوكنات الميتة في dead (وساعات invalid في نسخة أقدم) — بنوقفها عندنا.
  var invalid = [];
  var dead = payload.dead || payload.invalid || [];
  for (var i = 0; i < dead.length; i += 1) invalid.push(String(dead[i]));
  var sent = typeof payload.sent === 'number' ? payload.sent : tokens.length;
  return { ok: true, code: code, sent: sent, invalid: invalid };
}

function pushText(status, orderId) {
  if (status === 'preparing') return { title: 'طلبك قيد التجهيز', body: 'طلب ' + orderId + ' بدأ التجهيز.' };
  if (status === 'ready') return { title: 'طلبك جاهز', body: 'طلب ' + orderId + ' جاهز للاستلام.' };
  if (status === 'delivering') return { title: 'طلبك في الطريق', body: 'المندوب خد طلب ' + orderId + '.' };
  return { title: 'تم تسليم طلبك', body: 'طلب ' + orderId + ' اتسلّم. بالهنا والشفا.' };
}

// المسح: بيبعت إشعار لكل (طلب + حالة) مرة واحدة بس، وبيسجّل في تبويب «إشعارات مرسلة».
function pushScan() {
  var conf = pushConfig();
  if (!conf.ok) return { ok: false, code: 'push_not_configured', error: conf.error };
  var orders = bookOf().getSheetByName(ORDERS_SHEET);
  if (!orders || orders.getLastRow() < 2) return { ok: true, checked: 0, sent: 0, skipped: 0, failed: 0 };
  var map = orderColumns(orders).map;
  if (map.id < 0 || map.phone < 0) return { ok: false, error: 'تبويب الطلبات فيه عمود ناقص.' };
  var log = pushLogSheet();
  var sentKeys = {};
  if (log.getLastRow() > 1) {
    var logValues = log.getRange(2, 1, log.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < logValues.length; i += 1) {
      sentKeys[String(logValues[i][0]) + '|' + String(logValues[i][1])] = true;
    }
  }
  var values = orders.getRange(2, 1, orders.getLastRow() - 1, orders.getLastColumn()).getValues();
  var checked = 0, sent = 0, skipped = 0, failed = 0;
  for (var r = 0; r < values.length; r += 1) {
    var row = values[r];
    var orderId = String(row[map.id] || '').trim();
    var status = normalizeStatus(map.status >= 0 ? row[map.status] : '');
    if (!orderId || !PUSH_STATUSES[status]) continue;
    checked += 1;
    var key = orderId + '|' + status;
    if (sentKeys[key]) { skipped += 1; continue; }
    var tokens = deviceTokensFor(row[map.phone]);
    var delivered = 0;
    if (tokens.length) {
      var text = pushText(status, orderId);
      var result = relaySend_(conf, tokens, text.title, text.body, { orderId: orderId, status: status });
      if (!result.ok) {
        // فشل الإرسال كله: بنوقف هنا من غير ما نسجّل الحالة، عشان نحاول تاني في المسح اللي بعده.
        return { ok: false, code: 'push_relay_failed', error: 'خدمة الإشعارات مش راضية تبعت دلوقتي.', checked: checked, sent: sent, skipped: skipped, failed: failed };
      }
      delivered = result.sent;
      sent += result.sent;
      if (result.invalid.length) {
        for (var t = 0; t < result.invalid.length; t += 1) disableDevice_(result.invalid[t]);
      }
      failed += Math.max(0, tokens.length - result.sent);
    }
    log.appendRow([orderId, status, new Date().toISOString(), delivered]);
    sentKeys[key] = true;
  }
  SpreadsheetApp.flush();
  return { ok: true, checked: checked, sent: sent, skipped: skipped, failed: failed };
}

// مسار إداري بس: بيتنادى بسر من خصائص السكربت (للفحص والتشغيل اليدوي).
function pushScanAction(params) {
  var secret = String(PropertiesService.getScriptProperties().getProperty('PUSH_SCAN_SECRET') || '');
  if (!secret || String(params.secret || '') !== secret) return { ok: false, error: 'مش مسموح.' };
  return pushScan();
}

// بيتشغّل مرة واحدة عشان يثبّت المسح الدوري كل ٥ دقايق.
function installPushTrigger() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i += 1) {
    if (existing[i].getHandlerFunction() === 'pushScanCron') return { ok: true, created: false };
  }
  ScriptApp.newTrigger('pushScanCron').timeBased().everyMinutes(5).create();
  return { ok: true, created: true };
}

function pushScanCron() { return pushScan(); }
