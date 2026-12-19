/**
 * مساعدي — أوامر المدير على المتجر.
 *
 * الفكرة: مساعدي (اللي بيسمع وائل ويتكلم معاه) بينفّذ شغل المدير على المتجر من غير
 * ما يفتح تطبيق المالك: يضيف صنف، يعدّل صنف، يمسح صنف بعد تأكيد، ينزّل عرض، ينزّل إعلان.
 *
 * قواعد ثابتة في الملف ده:
 *  • الكتابة بتمشي على نفس دوال تطبيق المالك (entitySaveCore_ / entityDeleteCore_)
 *    بنفس إعدادات الحقول (ITEM_ENTITY_CFG / OFFER_ENTITY_CFG / AD_ENTITY_CFG) —
 *    مفيش نسخة تانية من البيانات ولا من الشكل.
 *  • كل أمر بيتأكد من مفتاح مساعدي الأول؛ مفيش أمر واحد بيفتح للعميل.
 *  • أي رفض بيرجع {ok:false, code, error} برسالة عربية توضح السبب بالظبط.
 *  • التحقق كله بيحصل قبل أي كتابة، والكتابة نفسها صف واحد في setValues واحدة (مفيش نص كتابة).
 *  • المسح مبيحصلش بكلمة واحدة: خطوتين — prepare بيرجّع رمز تأكيد + ملخص،
 *    و confirm لازم يبعت الرمز + اسم الصنف نفسه في نفس المحادثة، والرمز بيستخدم مرة واحدة.
 *
 * عقد الأوامر مكتوب في docs/ASSISTANT.md.
 */

var ASSISTANT_KEY_HASH = 'assistant.key.hash';
var ASSISTANT_KEY_SALT = 'assistant.key.salt';
var ASSISTANT_KEY_CREATED = 'assistant.key.created';
var ASSISTANT_KEY_USED = 'assistant.key.lastUsed';
var ASSISTANT_MAX_PER_HOUR = 120;
var ASSISTANT_CONFIRM_TTL_SEC = 600;
var ASSISTANT_MAX_IMAGES = 4;
var ASSISTANT_MAX_TEXT = 60;

/* ===== المدخل ===== */

function assistantHandle(params) {
  var p = params || {};
  var action = String(p.action || '').replace(/^assistant\./, '');
  // أوامر المفتاح نفسه بتتحكم من تطبيق المالك (توكن المالك أو رمزه)، مش بمفتاح مساعدي.
  if (action === 'key.create' || action === 'key.status' || action === 'key.revoke') {
    var owner = ownerGate(p);
    if (!owner.ok) return assistantFail_('auth', owner.error || 'رمز المالك غير صحيح.');
    if (action === 'key.create') return assistantKeyCreate_();
    if (action === 'key.status') return assistantKeyStatus_();
    return assistantKeyRevoke_();
  }
  var gate = assistantGate_(p);
  if (!gate.ok) return gate;
  switch (action) {
    case 'ping': return assistantPing_();
    case 'items.find': return assistantItemsFind_(p);
    case 'item.get': return assistantItemGet_(p);
    case 'item.save': return assistantItemSave_(p);
    case 'item.delete.prepare': return assistantItemDeletePrepare_(p);
    case 'item.delete.confirm': return assistantItemDeleteConfirm_(p);
    case 'offer.save': return assistantOfferSave_(p);
    case 'offer.delete.prepare': return assistantEntityDeletePrepare_('offer', p);
    case 'offer.delete.confirm': return assistantEntityDeleteConfirm_('offer', p);
    case 'ad.save': return assistantAdSave_(p);
    case 'ad.delete.prepare': return assistantEntityDeletePrepare_('ad', p);
    case 'ad.delete.confirm': return assistantEntityDeleteConfirm_('ad', p);
    default:
      return assistantFail_('unknown', 'الأمر «' + action + '» مش معروف. الأوامر المتاحة: '
        + 'ping, items.find, item.get, item.save, item.delete.prepare, item.delete.confirm, '
        + 'offer.save, offer.delete.prepare, offer.delete.confirm, ad.save, ad.delete.prepare, ad.delete.confirm.');
  }
}

function assistantFail_(code, error) {
  return { ok: false, code: code, error: error };
}

/* ===== المفتاح ===== */

function assistantProps_() {
  return PropertiesService.getScriptProperties();
}

function assistantHash_(value, salt) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(salt || '') + '|' + String(value || ''),
    Utilities.Charset.UTF_8
  );
  return bytesToHex(digest);
}

function assistantKeyCreate_() {
  var props = assistantProps_();
  var key = assistantRandomKey_();
  var salt = assistantRandomKey_();
  props.setProperty(ASSISTANT_KEY_HASH, assistantHash_(key, salt));
  props.setProperty(ASSISTANT_KEY_SALT, salt);
  props.setProperty(ASSISTANT_KEY_CREATED, new Date().toISOString());
  props.deleteProperty(ASSISTANT_KEY_USED);
  // المفتاح الخام بيترجع مرة واحدة بس ومش بيتخزن على الخادم؛ بعد كده مفيش طريقة تجيبه.
  return {
    ok: true,
    key: key,
    qr: assistantQrPayload_(key),
    created: props.getProperty(ASSISTANT_KEY_CREATED),
    note: 'الكود ده بيظهر مرة واحدة وبس. مساعدي يمسحه بكاميرته وبيخزّن المفتاح مشفّر. أي مفتاح قديم بقى ملغي.'
  };
}

/**
 * كود الربط اللي بيتعرض كـQR في شاشة «ربط مساعدي».
 * JSON قصير بمفاتيح ثابتة — العقد مع تطبيق مساعدي:
 *   v    رقم نسخة العقد (1)
 *   app  ثابت: rose-assistant
 *   shop اسم المحل للعرض في شاشة المسح
 *   url  عنوان الخدمة اللي مساعدي بيبعت عليها أوامره (/exec)
 *   key  المفتاح (64 حرف hex) — بيتخزن مشفّر عند مساعدي ومش بيظهر تاني
 *   made وقت الإنشاء ISO
 */
var ASSISTANT_QR_APP = 'rose-assistant';
// عنوان الخدمة الحقيقية — مش سر، وبيتكتب في كود الربط لو ScriptApp مش متاح.
var ASSISTANT_SERVICE_URL = 'https://script.google.com/macros/s/AKfycby93UxpyayDz17ykYzN3a6VRN8nj-2pi3AnBsqgd_ofhW5Gt5AXwdij_bkJIihSyiwx/exec';
var ASSISTANT_QR_VERSION = 1;

function assistantQrPayload_(key) {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (err) { url = ''; }
  if (!url) url = ASSISTANT_SERVICE_URL;
  var shop = '';
  try { shop = assistantText_(settingsMap()['اسم المتجر']); } catch (err3) { shop = ''; }
  return JSON.stringify({
    v: ASSISTANT_QR_VERSION,
    app: ASSISTANT_QR_APP,
    shop: shop,
    url: url,
    key: String(key || ''),
    made: new Date().toISOString()
  });
}

function assistantKeyStatus_() {
  var props = assistantProps_();
  return {
    ok: true,
    exists: !!props.getProperty(ASSISTANT_KEY_HASH),
    paired: !!props.getProperty(ASSISTANT_KEY_HASH),
    created: props.getProperty(ASSISTANT_KEY_CREATED) || '',
    lastUsed: props.getProperty(ASSISTANT_KEY_USED) || ''
  };
}

function assistantKeyRevoke_() {
  var props = assistantProps_();
  props.deleteProperty(ASSISTANT_KEY_HASH);
  props.deleteProperty(ASSISTANT_KEY_SALT);
  props.deleteProperty(ASSISTANT_KEY_CREATED);
  props.deleteProperty(ASSISTANT_KEY_USED);
  return { ok: true, revoked: true };
}

function assistantRandomKey_() {
  return String(Utilities.getUuid()).replace(/-/g, '') + String(Utilities.getUuid()).replace(/-/g, '');
}

function assistantGate_(params) {
  var key = String(params.assistantKey || params.assistant_key || params.key || '').trim();
  var props = assistantProps_();
  var hash = props.getProperty(ASSISTANT_KEY_HASH);
  if (!hash) {
    return assistantFail_('no_key', 'مساعدي مش مربوط بالمتجر. اربطه من تطبيق المالك: شاشة «ربط مساعدي» ← امسح الكود اللي بيظهر. مفيش حاجة اتنفذت.');
  }
  if (!key) return assistantFail_('auth', 'مفتاح مساعدي مطلوب مع كل أمر.');
  if (assistantHash_(key, props.getProperty(ASSISTANT_KEY_SALT)) !== hash) {
    return assistantFail_('auth', 'مفتاح مساعدي غلط أو اتلغى.');
  }
  var cache = CacheService.getScriptCache();
  var bucket = 'asst:' + Math.floor(Date.now() / 3600000);
  var used = Number(cache.get(bucket) || 0);
  if (used >= ASSISTANT_MAX_PER_HOUR) {
    return assistantFail_('rate', 'مساعدي بعت أوامر كتير في وقت قصير (' + ASSISTANT_MAX_PER_HOUR + ' في الساعة). استنى شوية وجرّب تاني.');
  }
  cache.put(bucket, String(used + 1), 3700);
  props.setProperty(ASSISTANT_KEY_USED, new Date().toISOString());
  return { ok: true };
}

/* ===== قراءة الأصناف/التصنيفات ===== */

function assistantItems_() {
  var tab = bookOf().getSheetByName(ITEM_ENTITY_CFG.tab);
  if (!tab) return [];
  return rowsAsObjects_(tab).map(assistantItemOut_);
}

function assistantCategories_() {
  var tab = bookOf().getSheetByName('التصنيفات');
  if (!tab) return [];
  return rowsAsObjects_(tab).map(function (row) {
    return { code: assistantText_(row['الكود']), name: assistantText_(row['الاسم']) };
  }).filter(function (row) { return row.code || row.name; });
}

function assistantItemOut_(row) {
  var extras = assistantText_(row['صور إضافية']);
  return {
    code: assistantText_(row['الكود']),
    name: assistantText_(row['الاسم']),
    category: assistantText_(row['التصنيف']),
    price: assistantText_(row['السعر']),
    oldPrice: assistantText_(row['السعر القديم']),
    unit: assistantText_(row['الوحدة']) || 'قطعة',
    description: assistantText_(row['الوصف']),
    imageUrl: assistantText_(row['رابط الصورة']),
    images: extras ? extras.split(',').map(assistantText_).filter(Boolean) : [],
    available: String(row['متوفر'] === '' || row['متوفر'] === null || row['متوفر'] === undefined ? '1' : row['متوفر']) === '0' ? '0' : '1'
  };
}

function assistantText_(value) {
  return String(value == null ? '' : value).trim();
}

function assistantNorm_(value) {
  return assistantText_(value)
    .replace(/[\u064B-\u0652\u0670]/g, '')
    .replace(/[أإآا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function assistantFindItem_(code) {
  var wanted = assistantText_(code);
  if (!wanted) return null;
  var items = assistantItems_();
  for (var i = 0; i < items.length; i += 1) {
    if (items[i].code === wanted) return items[i];
  }
  return null;
}

function assistantFindCategory_(value) {
  var wanted = assistantNorm_(value);
  if (!wanted) return null;
  var categories = assistantCategories_();
  for (var i = 0; i < categories.length; i += 1) {
    if (assistantNorm_(categories[i].code) === wanted || assistantNorm_(categories[i].name) === wanted) return categories[i];
  }
  return null;
}

/* ===== الأوامر ===== */

function assistantPing_() {
  var items = assistantItems_();
  var settings = settingsMap();
  return {
    ok: true,
    shop: { name: assistantText_(settings['اسم المتجر']), whatsapp: assistantText_(settings['رقم واتساب الطلبات']) },
    counts: {
      items: items.length,
      available: items.filter(function (item) { return item.available === '1'; }).length,
      categories: assistantCategories_().length,
      offers: assistantRows_('العروض').length,
      ads: assistantRows_('الإعلانات').length
    },
    limits: { maxImagesPerItem: ASSISTANT_MAX_IMAGES, maxPerHour: ASSISTANT_MAX_PER_HOUR, confirmTtlSec: ASSISTANT_CONFIRM_TTL_SEC }
  };
}

function assistantRows_(tabName) {
  var tab = bookOf().getSheetByName(tabName);
  return tab ? rowsAsObjects_(tab) : [];
}

function assistantItemsFind_(params) {
  var query = assistantNorm_(params.query);
  var category = assistantNorm_(params.category);
  var onlyAvailable = String(params.available == null ? '' : params.available).trim();
  var limit = Math.max(1, Math.min(50, Number(params.limit) || 20));
  var items = assistantItems_();
  var out = items.filter(function (item) {
    if (query && assistantNorm_(item.name).indexOf(query) < 0 && assistantNorm_(item.code) !== query) return false;
    if (category) {
      var cat = assistantFindCategory_(params.category);
      if (!cat || cat.code !== item.category) return false;
    }
    if (onlyAvailable === '1' || onlyAvailable === 'true') return item.available === '1';
    if (onlyAvailable === '0' || onlyAvailable === 'false') return item.available === '0';
    return true;
  });
  return { ok: true, count: out.length, items: out.slice(0, limit) };
}

function assistantItemGet_(params) {
  var code = assistantText_(params.code);
  if (!code) return assistantFail_('invalid', 'لازم كود الصنف.');
  var item = assistantFindItem_(code);
  if (!item) return assistantFail_('notfound', 'مفيش صنف بالكود ' + code + '.');
  var category = assistantFindCategory_(item.category);
  item.categoryName = category ? category.name : '';
  return { ok: true, item: item };
}

function assistantItemSave_(params) {
  var incoming = params.item;
  if (typeof incoming === 'string') {
    try { incoming = JSON.parse(incoming); } catch (err) { return assistantFail_('invalid', 'بيانات الصنف مش مقروءة.'); }
  }
  if (!incoming || typeof incoming !== 'object') return assistantFail_('invalid', 'بيانات الصنف ناقصة.');

  var code = assistantText_(incoming.code);
  var editing = !!code;
  var existing = editing ? assistantFindItem_(code) : null;
  if (editing && !existing) return assistantFail_('notfound', 'مفيش صنف بالكود ' + code + ' — للتصحيح ابعت كود موجود، أو سيب الكود فاضي عشان يبقى صنف جديد.');

  var name = assistantText_(incoming.name);
  if (!name) return assistantFail_('invalid', 'اسم الصنف مطلوب.');
  if (name.length > ASSISTANT_MAX_TEXT) return assistantFail_('invalid', 'اسم الصنف أطول من ' + ASSISTANT_MAX_TEXT + ' حرف.');
  if (!editing && name === (existing && existing.name)) return assistantFail_('invalid', 'الاسم مش واضح. قول الاسم تاني.');

  var categoryValue = assistantText_(incoming.category);
  if (!categoryValue) return assistantFail_('invalid', 'التصنيف مطلوب.');
  var category = assistantFindCategory_(categoryValue);
  if (!category) {
    var names = assistantCategories_().map(function (row) { return row.name; }).filter(Boolean).join('، ');
    return assistantFail_('invalid', 'مفيش تصنيف بالاسم «' + categoryValue + '». التصنيفات: ' + names + '.');
  }

  var price = assistantMoney_(incoming.price, 'السعر');
  if (price.error) return assistantFail_('invalid', price.error);
  var oldPrice = assistantMoney_(incoming.oldPrice, 'السعر القديم');
  if (oldPrice.error) return assistantFail_('invalid', oldPrice.error);

  var unit = assistantText_(incoming.unit) || (existing ? existing.unit : 'قطعة');
  if (unit !== 'قطعة' && unit !== 'كيلو') return assistantFail_('invalid', 'الوحدة لازم تكون «قطعة» أو «كيلو».');

  var images = assistantImageList_(incoming.images, incoming.imageUrl);
  if (images.error) return assistantFail_('invalid', images.error);

  var available = incoming.available == null || assistantText_(incoming.available) === ''
    ? (existing ? existing.available : '1')
    : (assistantText_(incoming.available) === '0' ? '0' : '1');

  // بنكتب الحقول اللي جاية بس: «عدّل سعر الكنافة» ميمسحش الوصف ولا الصور.
  var item = { name: name, category: category.code, price: price.value, unit: unit, available: available };
  if (incoming.oldPrice != null) item.oldPrice = oldPrice.value;
  if (incoming.description != null) item.description = assistantText_(incoming.description);
  if (incoming.images != null || incoming.imageUrl != null) {
    item.images = images.list.join(',');
    if (images.list.length) item.imageUrl = images.list[0];
  }
  if (editing) item.code = code;

  var result = entitySaveCore_({ item: item }, ITEM_ENTITY_CFG);
  if (!result || result.ok !== true) {
    return assistantFail_('save_failed', (result && result.error) || 'مقدرتش أحفظ الصنف. جرّب تاني.');
  }
  var saved = assistantFindItem_(assistantText_(result.code));
  return {
    ok: true,
    action: result.created ? 'created' : 'updated',
    code: assistantText_(result.code),
    item: saved || null,
    message: (result.created ? 'اتضاف صنف جديد: ' : 'اتعدّل الصنف: ') + name + ' — ' + (price.value === '' ? 'السعر عند التأكيد' : price.value + ' جنيه') + ' — قسم ' + category.name + '.'
  };
}

function assistantItemDeletePrepare_(params) {
  var code = assistantText_(params.code);
  if (!code) return assistantFail_('invalid', 'لازم كود الصنف المطلوب مسحه.');
  var item = assistantFindItem_(code);
  if (!item) return assistantFail_('notfound', 'مفيش صنف بالكود ' + code + '.');
  var category = assistantFindCategory_(item.category);
  var offers = assistantOffersTargeting_(item.code);
  var token = String(Utilities.getUuid()).replace(/-/g, '').slice(0, 12);
  var cache = CacheService.getScriptCache();
  cache.put('asstdel:' + token, JSON.stringify({ code: item.code, name: item.name, at: Date.now() }), ASSISTANT_CONFIRM_TTL_SEC);
  return {
    ok: true,
    confirm: {
      token: token,
      expiresInSec: ASSISTANT_CONFIRM_TTL_SEC,
      mustSay: item.name,
      item: {
        code: item.code,
        name: item.name,
        category: item.category,
        categoryName: category ? category.name : '',
        price: item.price,
        unit: item.unit,
        images: item.images.length + (item.imageUrl ? 1 : 0),
        available: item.available
      },
      offers: offers,
      warning: 'المسح نهائي والصف بيتنقل لنسخة احتياطية الأول. عشان يتم، لازم تأكيد في نفس المحادثة: ابعت الأمر assistant.item.delete.confirm ومعاه الرمز واسم الصنف «' + item.name + '» زي ما هو.'
    }
  };
}

function assistantItemDeleteConfirm_(params) {
  var token = assistantText_(params.confirmToken || params.token);
  var said = assistantNorm_(params.name);
  if (!token) return assistantFail_('confirm_required', 'محتاج رمز التأكيد من خطوة التحضير الأول (assistant.item.delete.prepare).');
  if (!said) return assistantFail_('confirm_required', 'محتاج اسم الصنف نفسه مع رمز التأكيد — مش كلمة «أيوه» لوحدها.');
  var cache = CacheService.getScriptCache();
  var raw = cache.get('asstdel:' + token);
  if (!raw) return assistantFail_('confirm_expired', 'رمز التأكيد انتهى أو اتستخدم. اعمل prepare من جديد.');
  var pending;
  try { pending = JSON.parse(raw); } catch (err) { return assistantFail_('confirm_expired', 'رمز التأكيد مش صالح. اعمل prepare من جديد.'); }
  if (assistantNorm_(pending.name) !== said) {
    return assistantFail_('confirm_mismatch', 'الاسم اللي اتبعت مش مطابق للصنف المطلوب مسحه («' + pending.name + '»). مفيش حاجة اتغيرت.');
  }
  // استهلاك الرمز قبل المسح: لو المسح فشل، لازم prepare جديد — مش تأكيد مكرر.
  cache.remove('asstdel:' + token);
  var result = entityDeleteCore_({ code: pending.code }, {
    tab: ITEM_ENTITY_CFG.tab,
    label: ITEM_ENTITY_CFG.label,
    keyParam: 'code',
    keyLabel: ITEM_ENTITY_CFG.keyLabel,
    keyHeaders: ITEM_ENTITY_CFG.keyHeaders
  });
  if (!result || result.ok !== true) {
    return assistantFail_('delete_failed', (result && result.error) || 'مقدرتش أمسح الصنف. جرّب تاني.');
  }
  return {
    ok: true,
    deleted: { code: pending.code, name: pending.name },
    backup: 'نسخة احتياطية - ' + ITEM_ENTITY_CFG.tab,
    message: 'اتمسح الصنف «' + pending.name + '» (كود ' + pending.code + ') واتحفظت نسخة منه في «نسخة احتياطية - العناصر».'
  };
}

/** مسح عرض/إعلان: نفس مسار الصنف — prepare بيرجّع رمز وملخص، وconfirm لازم الاسم نفسه. */
function assistantEntityDeletePrepare_(kind, params) {
  var cfg = kind === 'offer' ? OFFER_ENTITY_CFG : AD_ENTITY_CFG;
  var code = assistantText_(params.code);
  if (!code) return assistantFail_('invalid', 'لازم كود ' + cfg.label + ' المطلوب مسحه.');
  var found = assistantFindEntity_(cfg, code);
  if (!found) return assistantFail_('notfound', 'مفيش ' + cfg.label + ' بالكود ' + code + '.');
  var token = String(Utilities.getUuid()).replace(/-/g, '').slice(0, 12);
  CacheService.getScriptCache().put('asstdel:' + kind + ':' + token,
    JSON.stringify({ kind: kind, code: found.code, name: found.name, at: Date.now() }), ASSISTANT_CONFIRM_TTL_SEC);
  return {
    ok: true,
    confirm: {
      token: token,
      expiresInSec: ASSISTANT_CONFIRM_TTL_SEC,
      mustSay: found.name,
      entity: { code: found.code, name: found.name, detail: found.detail },
      warning: 'المسح نهائي والصف بيتنقل لنسخة احتياطية الأول. عشان يتم: ابعت assistant.' + kind
        + '.delete.confirm ومعاه الرمز واسم «' + found.name + '» زي ما هو.'
    }
  };
}

function assistantEntityDeleteConfirm_(kind, params) {
  var cfg = kind === 'offer' ? OFFER_ENTITY_CFG : AD_ENTITY_CFG;
  var token = assistantText_(params.confirmToken || params.token);
  var said = assistantNorm_(params.name);
  if (!token) return assistantFail_('confirm_required', 'محتاج رمز التأكيد من خطوة التحضير الأول.');
  if (!said) return assistantFail_('confirm_required', 'محتاج اسم ' + cfg.label + ' نفسه مع رمز التأكيد — مش كلمة «أيوه» لوحدها.');
  var cache = CacheService.getScriptCache();
  var key = 'asstdel:' + kind + ':' + token;
  var raw = cache.get(key);
  if (!raw) return assistantFail_('confirm_expired', 'رمز التأكيد انتهى أو اتستخدم. اعمل prepare من جديد.');
  var pending;
  try { pending = JSON.parse(raw); } catch (err) { return assistantFail_('confirm_expired', 'رمز التأكيد مش صالح. اعمل prepare من جديد.'); }
  if (assistantNorm_(pending.name) !== said) {
    return assistantFail_('confirm_mismatch', 'الاسم اللي اتبعت مش مطابق لـ«' + pending.name + '». مفيش حاجة اتغيرت.');
  }
  cache.remove(key);
  var result = entityDeleteCore_({ code: pending.code }, {
    tab: cfg.tab, label: cfg.label, keyParam: 'code', keyLabel: cfg.keyLabel, keyHeaders: cfg.keyHeaders
  });
  if (!result || result.ok !== true) {
    return assistantFail_('delete_failed', (result && result.error) || 'مقدرتش أمسح ' + cfg.label + '. جرّب تاني.');
  }
  return {
    ok: true,
    deleted: { code: pending.code, name: pending.name },
    backup: 'نسخة احتياطية - ' + cfg.tab,
    message: 'اتمسح ' + cfg.label + ' «' + pending.name + '» (كود ' + pending.code + ') واتحفظت نسخة منه في «نسخة احتياطية - ' + cfg.tab + '».'
  };
}

function assistantFindEntity_(cfg, code) {
  var tab = bookOf().getSheetByName(cfg.tab);
  if (!tab) return null;
  var header = tabHeader_(tab);
  var codeAt = columnIndex(header, cfg.keyHeaders);
  var nameAt = columnIndex(header, ['الاسم', 'name']);
  var last = tab.getLastRow();
  if (last < 2 || codeAt < 0) return null;
  var values = tab.getRange(2, 1, last - 1, Math.max(tab.getLastColumn(), header.length)).getValues();
  for (var i = 0; i < values.length; i += 1) {
    if (assistantText_(values[i][codeAt]) !== code) continue;
    var name = nameAt >= 0 ? assistantText_(values[i][nameAt]) : '';
    var detail = '';
    if (cfg === AD_ENTITY_CFG) {
      // الإعلان ملهوش اسم: اللي بيتقال في التأكيد أول ٦٠ حرف من نصه.
      var textAt = columnIndex(header, ['النص', 'text']);
      name = textAt >= 0 ? assistantText_(values[i][textAt]).slice(0, 60) : ('إعلان ' + code);
      detail = name;
    }
    return { code: code, name: name || (cfg.label + ' ' + code), detail: detail };
  }
  return null;
}

function assistantOfferSave_(params) {
  var incoming = params.offer;
  if (typeof incoming === 'string') {
    try { incoming = JSON.parse(incoming); } catch (err) { return assistantFail_('invalid', 'بيانات العرض مش مقروءة.'); }
  }
  if (!incoming || typeof incoming !== 'object') return assistantFail_('invalid', 'بيانات العرض ناقصة.');

  var code = assistantText_(incoming.code);
  var name = assistantText_(incoming.name);
  if (!name) return assistantFail_('invalid', 'اسم العرض مطلوب (مثال: خصم ١٠٪ على الكنافة).');

  var kind = assistantKind_(incoming.kind);
  if (!kind) return assistantFail_('invalid', 'نوع العرض لازم يكون نسبة («percent» أو «نسبة») أو مبلغ («amount» أو «مبلغ»).');
  var value = assistantMoney_(incoming.value, 'قيمة العرض');
  if (value.error) return assistantFail_('invalid', value.error);
  if (value.value === '' || Number(value.value) <= 0) return assistantFail_('invalid', 'قيمة العرض لازم تكون أكبر من صفر.');
  if (kind === 'percent' && Number(value.value) > 100) return assistantFail_('invalid', 'النسبة مش ممكن تزيد عن ١٠٠٪.');

  var scope = assistantScope_(incoming.scope);
  if (!scope) return assistantFail_('invalid', 'العرض ينطبق على إيه؟ «all» لكل المتجر، أو «item» صنف معيّن، أو «category» قسم.');
  var target = assistantText_(incoming.target);
  if (scope === 'item') {
    if (!target) return assistantFail_('invalid', 'لازم تحدد كود الصنف اللي عليه العرض.');
    var item = assistantFindItem_(target);
    if (!item) return assistantFail_('notfound', 'مفيش صنف بالكود ' + target + '.');
    target = item.code;
  } else if (scope === 'category') {
    var category = assistantFindCategory_(target);
    if (!category) return assistantFail_('invalid', 'لازم تحدد القسم اللي عليه العرض (اسمه أو كوده).');
    target = category.code;
  } else {
    target = '';
  }

  var start = assistantDate_(incoming.start);
  if (start.error) return assistantFail_('invalid', start.error);
  var end = assistantDate_(incoming.end);
  if (end.error) return assistantFail_('invalid', end.error);
  if (start.value && end.value && end.value < start.value) return assistantFail_('invalid', 'تاريخ النهاية قبل البداية.');

  var offer = {
    name: name,
    kind: kind,
    value: value.value,
    scope: scope,
    target: target,
    start: start.value,
    end: end.value,
    status: assistantText_(incoming.status) || 'مفعّل',
    description: assistantText_(incoming.description),
    image: assistantText_(incoming.image)
  };
  if (code) offer.code = code;

  var result = entitySaveCore_({ offer: offer }, OFFER_ENTITY_CFG);
  if (!result || result.ok !== true) {
    return assistantFail_('save_failed', (result && result.error) || 'مقدرتش أحفظ العرض. جرّب تاني.');
  }
  return {
    ok: true,
    action: result.created ? 'created' : 'updated',
    code: assistantText_(result.code),
    offer: offer,
    message: (result.created ? 'اتنزّل عرض جديد: ' : 'اتعدّل العرض: ') + name
      + ' — ' + (kind === 'percent' ? value.value + '٪ خصم' : value.value + ' جنيه خصم')
      + ' على ' + (scope === 'all' ? 'كل المتجر' : scope === 'item' ? 'الصنف ' + target : 'القسم ' + target) + '.'
  };
}

function assistantAdSave_(params) {
  var incoming = params.ad;
  if (typeof incoming === 'string') {
    try { incoming = JSON.parse(incoming); } catch (err) { return assistantFail_('invalid', 'بيانات الإعلان مش مقروءة.'); }
  }
  if (!incoming || typeof incoming !== 'object') return assistantFail_('invalid', 'بيانات الإعلان ناقصة.');

  var text = assistantText_(incoming.text || incoming.title);
  if (!text) return assistantFail_('invalid', 'نص الإعلان مطلوب.');
  if (text.length > 120) return assistantFail_('invalid', 'نص الإعلان أطول من ١٢٠ حرف — اختصره.');

  var image = assistantText_(incoming.imageUrl || incoming.image);
  if (image && !/^https?:\/\//i.test(image)) {
    return assistantFail_('invalid', 'رابط صورة الإعلان لازم يبدأ بـhttp أو https. الصور بتترفع من تطبيق المالك.');
  }
  var link = assistantText_(incoming.link);
  if (link && !/^https?:\/\//i.test(link)) return assistantFail_('invalid', 'رابط الإعلان لازم يبدأ بـhttp أو https.');

  var order = assistantText_(incoming.order);
  if (order && !/^\d+$/.test(order)) return assistantFail_('invalid', 'ترتيب الإعلان لازم يكون رقم صحيح.');

  var ad = { text: text, image: image, link: link, order: order, start: assistantDate_(incoming.start).value, end: assistantDate_(incoming.end).value, status: assistantText_(incoming.status) || 'مفعّل' };
  var startCheck = assistantDate_(incoming.start);
  if (startCheck.error) return assistantFail_('invalid', startCheck.error);
  var endCheck = assistantDate_(incoming.end);
  if (endCheck.error) return assistantFail_('invalid', endCheck.error);
  var code = assistantText_(incoming.code);
  if (code) ad.code = code;

  var result = entitySaveCore_({ ad: ad }, AD_ENTITY_CFG);
  if (!result || result.ok !== true) {
    return assistantFail_('save_failed', (result && result.error) || 'مقدرتش أحفظ الإعلان. جرّب تاني.');
  }
  return {
    ok: true,
    action: result.created ? 'created' : 'updated',
    code: assistantText_(result.code),
    ad: ad,
    message: (result.created ? 'اتنزّل إعلان جديد: ' : 'اتعدّل الإعلان: ') + text
  };
}

/* ===== تحقق مساعد ===== */

function assistantMoney_(value, label) {
  var raw = assistantText_(value).replace(/[٠-٩]/g, function (digit) { return String(digit.charCodeAt(0) - 1632); }).replace(/,/g, '.');
  if (!raw) return { value: '' };
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return { error: label + ' لازم يكون رقم صحيح (مثال: 120 أو 99.50).' };
  var number = Number(raw);
  if (!isFinite(number) || number < 0) return { error: label + ' مش ممكن يكون سالب.' };
  return { value: number % 1 === 0 ? String(number) : number.toFixed(2) };
}

function assistantKind_(value) {
  var raw = assistantNorm_(value);
  if (!raw) return '';
  if (raw === 'percent' || raw === 'نسبه' || raw === 'نسبة' || raw === 'نسبه مئويه') return 'percent';
  if (raw === 'amount' || raw === 'مبلغ' || raw === 'قيمه' || raw === 'قيمة') return 'amount';
  return '';
}

function assistantScope_(value) {
  var raw = assistantNorm_(value);
  if (!raw) return '';
  if (raw === 'all' || raw === 'الكل' || raw === 'كل المتجر' || raw === 'المتجر') return 'all';
  if (raw === 'item' || raw === 'صنف' || raw === 'منتج') return 'item';
  if (raw === 'category' || raw === 'قسم' || raw === 'تصنيف') return 'category';
  return '';
}

function assistantDate_(value) {
  var raw = assistantText_(value);
  if (!raw) return { value: '' };
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { value: raw };
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
    var parts = raw.split('/');
    return { value: parts[2] + '-' + parts[1] + '-' + parts[0] };
  }
  return { error: 'التاريخ لازم يكون بالشكل 2026-12-20 أو 20/12/2026.' };
}

function assistantImageList_(images, mainImage) {
  var list = [];
  var raw = images;
  if (typeof raw === 'string') {
    raw = raw.split(',');
  }
  if (Object.prototype.toString.call(raw) === '[object Array]') {
    raw.forEach(function (value) {
      var url = assistantText_(value);
      if (!url) return;
      if (/^data:/i.test(url)) return;
      if (!/^https?:\/\//i.test(url)) return;
      if (list.indexOf(url) < 0) list.push(url);
    });
  }
  var main = assistantText_(mainImage);
  if (main) {
    if (/^data:/i.test(main)) return { error: 'الصور بتترفع من تطبيق المالك؛ مساعدي بيقبل رابط صورة جاهز بس (http).' };
    if (!/^https?:\/\//i.test(main)) return { error: 'رابط الصورة لازم يبدأ بـhttp أو https.' };
    if (list.indexOf(main) < 0) list.unshift(main);
  }
  if (list.length > ASSISTANT_MAX_IMAGES) return { error: 'أقصى عدد صور للصنف ' + ASSISTANT_MAX_IMAGES + ' صور.' };
  return { list: list };
}

function assistantOffersTargeting_(code) {
  var tab = bookOf().getSheetByName(OFFER_ENTITY_CFG.tab);
  if (!tab) return [];
  return rowsAsObjects_(tab).map(function (row) {
    return {
      code: assistantText_(row['الكود']),
      name: assistantText_(row['الاسم']),
      scope: assistantText_(row['ينطبق على']),
      target: assistantText_(row['الهدف']),
      status: assistantText_(row['الحالة'])
    };
  }).filter(function (offer) {
    return assistantNorm_(offer.scope) === 'item' || assistantNorm_(offer.scope) === 'صنف'
      ? assistantText_(offer.target) === assistantText_(code)
      : false;
  });
}
