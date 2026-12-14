# جدول الأزرار والصفحات

هذا الملف مُولَّد آلياً بأمر `npm run build` من ملفات الصفحات نفسها. لا تعدّله بيدك: أي تعديل يدوي سيمسحه البناء التالي، والاختبار `tests/docs.test.mjs` سيفشل إذا كان الملف غير مطابق.

عدد الصفحات: 8 — أزرار التنقل المشترك: 7 — أزرار داخل الصفحات: 24

## الصفحات

| الصفحة | المسار | العنوان | ملف الصفحة | ملف الكود | ملف الاختبار |
| --- | --- | --- | --- | --- | --- |
| `home` | / | الرئيسية · Demo App | `index.html` | `assets/js/pages/home.js` | `tests/pages/home.test.mjs` |
| `about` | /about.html | حول · Demo App | `about.html` | `assets/js/pages/about.js` | `tests/pages/about.test.mjs` |
| `cart` | /cart.html | السلة · Demo App | `cart.html` | `assets/js/pages/cart.js` | `tests/pages/cart.test.mjs` |
| `help` | /help.html | المساعدة · Demo App | `help.html` | `assets/js/pages/help.js` | `tests/pages/help.test.mjs` |
| `item` | /item.html | تفاصيل العنصر · Demo App | `item.html` | `assets/js/pages/item.js` | `tests/pages/item.test.mjs` |
| `items` | /items.html | العناصر · Demo App | `items.html` | `assets/js/pages/items.js` | `tests/pages/items.test.mjs` |
| `search` | /search.html | البحث · Demo App | `search.html` | `assets/js/pages/search.js` | `tests/pages/search.test.mjs` |
| `settings` | /settings.html | الإعدادات · Demo App | `settings.html` | `assets/js/pages/settings.js` | `tests/pages/settings.test.mjs` |

## التنقل المشترك (يظهر في كل الصفحات)

| الزر (النص الظاهر) | النوع | المسار | ملف الكود |
| --- | --- | --- | --- |
| Demo App | رابط صفحة | `index.html` | HTML في كل صفحة |
| العناصر | رابط صفحة | `items.html` | HTML في كل صفحة |
| البحث | رابط صفحة | `search.html` | HTML في كل صفحة |
| السلة | رابط صفحة | `cart.html` | HTML في كل صفحة |
| الإعدادات | رابط صفحة | `settings.html` | HTML في كل صفحة |
| المساعدة | رابط صفحة | `help.html` | HTML في كل صفحة |
| حول | رابط صفحة | `about.html` | HTML في كل صفحة |

## أزرار كل صفحة

| الصفحة | الزر (النص الظاهر) | النوع | المسار / الوظيفة | ملف الكود |
| --- | --- | --- | --- | --- |
| `index.html` | تصفح العناصر | رابط صفحة | `items.html` | `index.html` |
| `index.html` | البحث | رابط صفحة | `search.html` | `index.html` |
| `index.html` | السلة | رابط صفحة | `cart.html` | `index.html` |
| `index.html` | الإعدادات | رابط صفحة | `settings.html` | `index.html` |
| `index.html` | المساعدة | رابط صفحة | `help.html` | `index.html` |
| `index.html` | حول | رابط صفحة | `about.html` | `index.html` |
| `about.html` | المساعدة | رابط صفحة | `help.html` | `about.html` |
| `about.html` | الرئيسية | رابط صفحة | `index.html` | `about.html` |
| `cart.html` | تصفح العناصر | رابط صفحة | `items.html` | `cart.html` |
| `cart.html` | إتمام الطلب | إجراء داخل الصفحة | `checkout()` | `assets/js/pages/cart.js` |
| `cart.html` | تفريغ السلة | إجراء داخل الصفحة | `clearAll()` | `assets/js/pages/cart.js` |
| `cart.html` | إزالة | إجراء داخل الصفحة | `removeLine()` | `assets/js/pages/cart.js` |
| `help.html` | تصفح العناصر | رابط صفحة | `items.html` | `help.html` |
| `help.html` | الرئيسية | رابط صفحة | `index.html` | `help.html` |
| `item.html` | العناصر | رابط صفحة | `items.html` | `item.html` |
| `item.html` | الرجوع إلى العناصر | رابط صفحة | `items.html` | `item.html` |
| `item.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromDetail()` | `assets/js/pages/item.js` |
| `items.html` | التفاصيل | رابط صفحة | `item.html` | `items.html` |
| `items.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/pages/items.js` |
| `search.html` | ابحث | إجراء داخل الصفحة | `runSearch()` | `assets/js/pages/search.js` |
| `settings.html` | حفظ الإعدادات | إجراء داخل الصفحة | `saveSettings()` | `assets/js/pages/settings.js` |
| `settings.html` | إعادة الضبط | إجراء داخل الصفحة | `resetSettings()` | `assets/js/pages/settings.js` |

ملاحظة: الأزرار المعرَّفة داخل `<template>` في صفحتها تُبنى مرة لكل عنصر أو سطر، ومسارها يتغيّر بالمعرّف (مثل `item.html?id=demo-1`).

