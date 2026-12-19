# عقد أوامر مساعدي على المتجر (manager commands)

آخر تحديث: ١٩ ديسمبر ٢٠٢٦.

مساعدي بيتكلم مع وائل، ولما يطلب شغل مدير على المتجر بينفّذه من هنا. الملف اللي بيستقبل
الأوامر: `apps-script/assistant.gs` (ملف تاني في نفس مشروع خدمة المستخدمين، من غير أي نسخة
تانية من البيانات). الكتابة بتمشي على نفس دوال تطبيق المالك بالحرف:

- أصناف: `entitySaveCore_` + `ITEM_ENTITY_CFG`
- عروض: `entitySaveCore_` + `OFFER_ENTITY_CFG`
- إعلانات: `entitySaveCore_` + `AD_ENTITY_CFG`
- مسح: `entityDeleteCore_` (نسخة احتياطية للصف الأول، وبعدها مسح)

`entitySave_`/`entityDelete_` القديمين بقوا: بوابة مالك + نفس الدوال دي. يعني تطبيق المالك
ومساعدي بيدخلوا من نفس الباب ونفس التحقق.

## الشكل العام

كل الأوامر POST على نفس رابط الخدمة (`/exec`) بجسم JSON:

```json
{ "action": "assistant.item.save", "assistantKey": "<المفتاح>", "...": "..." }
```

كل رد فيه `ok`. لو `false` فيه كمان `code` و`error` بالعربي:

```json
{ "ok": false, "code": "invalid", "error": "مفيش تصنيف بالاسم «حلويات». التصنيفات: ..." }
```

أكواد الرفض: `auth` · `no_key` · `rate` · `unknown` · `invalid` · `notfound` · `confirm_required` ·
`confirm_expired` · `confirm_mismatch` · `save_failed` · `delete_failed`.

## المفتاح (Auth)

- مفتاح مساعدي بيتعمل من تطبيق المالك: `assistant.key.create` — ومحتاج **توكن المالك** (أو رمزه).
  بيرجّع المفتاح الخام **مرة واحدة بس**؛ الخادم بيحفظ sha256 مع salt في Script Properties
  (مش في الشيت، ومش ظاهر لأي حد).
- كل أمر تاني لازم يبعت `assistantKey`. المقارنة بالهاش، ومفيش أي أمر مفتوح للعميل.
- `assistant.key.status` (توكن المالك): `{ok, exists, created, lastUsed}`.
- `assistant.key.revoke` (توكن المالك): بيلغي المفتاح فورًا.
- حد الاستخدام: ١٢٠ أمر في الساعة (`code: rate`) عشان أي لوب ما يضربش الخدمة.
- تدوير المفتاح = `key.create` جديد، وأي مفتاح قديم بيبقى ملغي في نفس اللحظة.

## الأوامر

### ١) `assistant.ping`
مفيش مدخلات. بيرجّع صحة الخدمة وأعداد المتجر:
```json
{ "ok": true,
  "shop": { "name": "روز سويتس", "whatsapp": "01013983753" },
  "counts": { "items": 74, "available": 60, "categories": 9, "offers": 3, "ads": 2 },
  "limits": { "maxImagesPerItem": 4, "maxPerHour": 120, "confirmTtlSec": 600 } }
```

### ٢) `assistant.items.find`
مدخلات: `query?` (اسم أو كود، بيتجاهل التشكيل والهمزات)، `category?` (اسم أو كود)،
`available?` (`"1"`/`"0"`)، `limit?` (١–٥٠، افتراضي ٢٠).
```json
{ "ok": true, "count": 1, "items": [
  { "code": "2", "name": "كنافة كريمة", "category": "3", "price": "120", "oldPrice": "",
    "unit": "كيلو", "description": "", "imageUrl": "https://...", "images": ["https://..."], "available": "1" } ] }
```

### ٣) `assistant.item.get`
مدخلات: `code` (إجباري). بيرجّع نفس شكل الصنف + `categoryName`. لو مش موجود:
`{ok:false, code:"notfound", error:"مفيش صنف بالكود 99."}`.

### ٤) `assistant.item.save`
مدخلات: `item` كائن — `code?` (لو موجود = تعديل، لو فاضي = صنف جديد)، `name` (إجباري، ≤ ٦٠ حرف)،
`category` (إجباري، اسم أو كود)، `price?`، `oldPrice?`، `unit?` (`قطعة` افتراضي / `كيلو`)،
`description?`، `imageUrl?`، `images?` (روابط http)، `available?` (`"1"`/`"0"`).

```json
{ "ok": true, "action": "created", "code": "76", "item": { "...": "..." },
  "message": "اتضاف صنف جديد: كنافة مانجو — 150 جنيه — قسم قسم الكنافة." }
```

قواعد:
- التصنيف لازم يكون موجود فعلًا؛ لو مش موجود الرد بيعرض أسماء التصنيفات المتاحة.
- السعر رقم (بيتقبل أرقام عربية) أو فاضي = «السعر عند التأكيد». مفيش سالب.
- التعديل بيغيّر الحقول اللي اتبعتت بس — «عدّل سعر الكنافة» ميمسحش الوصف ولا الصور.
- `code` لصنف مش موجود = رفض `notfound` (مش صنف جديد بالغلط).
- الكتابة صف واحد في `setValues` واحدة: لو حصل خطأ، مفيش نص صف.
- الصور: مساعدي بياخد روابط http بس. الصور المرفوعة (base64) بترفع من تطبيق المالك —
  الرد بيقول كده بالعربي لو اتبعتله `data:`.

### ٥) `assistant.item.delete.prepare`
مدخلات: `code`. **مبيمسحش أي حاجة** — بيجهّز تأكيد:
```json
{ "ok": true,
  "confirm": { "token": "a1b2c3d4e5f6", "expiresInSec": 600, "mustSay": "إكلير",
    "item": { "code": "1", "name": "إكلير", "categoryName": "شيكولاتة", "price": "10", "images": 1, "available": "1" },
    "offers": [ { "code": "4", "name": "خصم على الإكلير", "status": "مفعّل" } ],
    "warning": "المسح نهائي... لازم تأكيد في نفس المحادثة..." } }
```

### ٦) `assistant.item.delete.confirm`
مدخلات: `confirmToken` + `name` (اسم الصنف نفسه كما هو).
```json
{ "ok": true, "deleted": { "code": "1", "name": "إكلير" }, "backup": "نسخة احتياطية - العناصر",
  "message": "اتمسح الصنف «إكلير» (كود 1) واتحفظت نسخة منه في «نسخة احتياطية - العناصر»." }
```
- من غير `prepare` أو برمز مستهلك/منتهي: `confirm_expired` (ومفيش مسح).
- الاسم مختلف: `confirm_mismatch` (ومفيش مسح) — «أيوه» لوحدها مش تأكيد.
- الرمز بيتستهلك قبل المسح: لو المسح فشل، لازم `prepare` جديد.

### ٧) `assistant.offer.save`
مدخلات: `offer` — `code?`، `name` (إجباري)، `kind` (`percent`/`نسبة` أو `amount`/`مبلغ`)،
`value` (> ٠، والنسبة ≤ ١٠٠)، `scope` (`all`/`item`/`category` — أو الكلمات العربية)،
`target?` (كود الصنف أو اسم/كود القسم حسب `scope`)، `start?`، `end?` (`YYYY-MM-DD` أو `DD/MM/YYYY`)،
`status?` (افتراضي «مفعّل»)، `description?`، `image?`.
```json
{ "ok": true, "action": "created", "code": "5", "offer": { "...": "..." },
  "message": "اتنزّل عرض جديد: خصم ١٠٪ على الكنافة — 10٪ خصم على الصنف 2." }
```

### ٨) `assistant.ad.save`
مدخلات: `ad` — `code?`، `text` (إجباري، ≤ ١٢٠ حرف)، `imageUrl?` (http)، `link?` (http)،
`order?` (رقم)، `start?`، `end?`، `status?`.
```json
{ "ok": true, "action": "created", "code": "3", "ad": { "...": "..." },
  "message": "اتنزّل إعلان جديد: وصل كوفرينا وورم" }
```

### ٩) `assistant.offer.delete.prepare` / ١٠) `assistant.offer.delete.confirm`
زي مسح الصنف بالحرف: `prepare` بـ`code` → بيرجّع `confirm.token` + `confirm.mustSay` (اسم العرض)
+ `confirm.entity`، وما بيمسحش حاجة. `confirm` بـ`code` + `confirmToken` + `name` (الاسم زي ما هو)
→ بياخد نسخة احتياطية في «نسخة احتياطية - العروض» وبعدين يمسح.
رفض: `confirm_required` / `confirm_mismatch` / `confirm_expired` / `notfound` / `delete_failed`.

### ١١) `assistant.ad.delete.prepare` / ١٢) `assistant.ad.delete.confirm`
نفس الخطوتين للإعلان، والفرق الوحيد: **الإعلان ملهوش اسم**، فاللي بيتقال في التأكيد هو
أول ٦٠ حرف من نص الإعلان (`confirm.mustSay`). النسخة الاحتياطية في «نسخة احتياطية - الإعلانات».

### ١٣–١٥) أوامر المفتاح والربط
`assistant.key.create` → `{ok, key, qr, created, note}` · `assistant.key.status` →
`{ok, exists, paired, created, lastUsed}` · `assistant.key.revoke` → `{ok, revoked:true}`.
التلاتة بيتحكموا بتوكن المالك مش بمفتاح مساعدي.

## كود الربط (QR) — العقد مع تطبيق مساعدي

شاشة «ربط مساعدي» في تطبيق المالك بتنادي `assistant.key.create` بتوكن المالك، وبتعرض
`qr` كـQR على الشاشة **مرة واحدة**. مساعدي بيقراه بكاميرته، بيخزّن `url` + `key` مشفّرين
بـAndroid Keystore، وبعد كده بيبعت كل أمر ومعاه `assistantKey`.

`qr` نص JSON بمفاتيح ثابتة (ترتيبها زي ما هو):

| المفتاح | النوع | المعنى |
| --- | --- | --- |
| `v` | رقم | نسخة العقد = `1` |
| `app` | نص | ثابت `rose-assistant` (مساعدي يرفض أي حاجة غيره) |
| `shop` | نص | اسم المحل للعرض في شاشة المسح |
| `url` | نص | عنوان خدمة المتجر اللي مساعدي بيبعت عليها (`…/exec`) |
| `key` | نص | المفتاح، ٦٤ حرف hex |
| `made` | نص | وقت الإنشاء ISO 8601 |

مثال:
```json
{"v":1,"app":"rose-assistant","shop":"روز ميت الديبه","url":"https://script.google.com/macros/s/AKfycby93…/exec","key":"<64 hex>","made":"2026-12-19T06:45:00.000Z"}
```

قواعد على مساعدي:
- مفيش `key` مخزّن → **مش بيبعت أي أمر**، وبيقول لوائل سطر واحد: «مساعدي مش مربوط. اربطه من
  تطبيق المالك ← ربط مساعدي ← امسح الكود.» من غير إعادة محاولة ولا رسايل خطأ إنجليزي.
- `assistant.key.create` جديد = المفتاح القديم بيبقى لاغي في نفس اللحظة (شاشة تطبيق المالك
  لازم تحذّر: «المفتاح الجديد بيلغي القديم»).
- أي `auth` راجع من الخدمة → مساعدي يمسح المفتاح المخزّن ويطلب ربط جديد، مش يعيد المحاولة.

## «مفيش كتابة جزئية» — إزاي مضمونة

1. كل التحقق (الاسم، التصنيف، السعر، الوحدة، الروابط، التواريخ) بيحصل قبل أي لمس للشيت.
2. الحفظ صف واحد في `setValues` واحدة (كان قبل كده خلية خلية، فلو وقع في النص كان بيسيب صف نصه مكتوب).
3. المسح: نسخة احتياطية للصف في «نسخة احتياطية - <التبويب>» الأول، وبعدها `deleteRow`، والقفل
   (`LockService`) ماسك العملية.
4. أي استثناء بيرجع `{ok:false, code:'save_failed'|'delete_failed', error}` من غير ما يعدّي كنجاح.

## المتجر ما اتغيّرش

- مفيش أمر واحد جديد مفتوح للعميل، ومفيش تغيير في `catalog`/`items.list` أو أي مسار بيقراه المتجر.
- اختبارات الخدمة: `node --test tests/service/assistant.test.mjs` (١٤ اختبار) + باقي الاختبارات
  (المجموع ٦٨٤ ناجح) — منها اختبار إن مسار تطبيق المالك القديم لسه شغال زي ما هو.

## النشر

- **الحي:** الإصدار ١١٢ (build `eacf65a`) — فيه `assistant.gs` وأوامر الإضافة والمسح، والمفتاح
  بيتعمل من تطبيق المالك. أوامر `offer.delete`/`ad.delete` وكود الربط محتاجين إصدار أحدث.
- الطريق: `scripts/deploy-users.sh test` → `node scripts/smoke-users.mjs <test-url> --build <sha>`
  → `scripts/deploy-users.sh live <version>` → فحص فوري على الحي.
- `scripts/deploy-users.sh` بيدخل `assistant.gs` مع كل نسخة — مش هيتشال بالغلط.
- اختبارات: `node --test tests/service/assistant.test.mjs` (٢٠ اختبار) + باقي الاختبارات (المجموع ٦٩٧).
