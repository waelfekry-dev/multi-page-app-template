# جدول الأزرار والصفحات

هذا الملف مُولَّد آلياً بأمر `npm run build` من ملفات الصفحات نفسها. لا تعدّله بيدك: أي تعديل يدوي سيمسحه البناء التالي، والاختبار `tests/docs.test.mjs` سيفشل إذا كان الملف غير مطابق.

عدد الصفحات: 26 — أزرار التنقل المشترك: 3 — أزرار داخل الصفحات: 46

## الصفحات

| الصفحة | المسار | العنوان | ملف الصفحة | ملف الكود | ملف الاختبار |
| --- | --- | --- | --- | --- | --- |
| `home` | / | الرئيسية | `index.html` | `assets/js/pages/home.js` | `tests/pages/home.test.mjs` |
| `about` | /about.html | حول | `about.html` | `assets/js/pages/about.js` | `tests/pages/about.test.mjs` |
| `account` | /account.html | الحساب | `account.html` | `assets/js/pages/account.js` | `tests/pages/account.test.mjs` |
| `cart` | /cart.html | السلة | `cart.html` | `assets/js/pages/cart.js` | `tests/pages/cart.test.mjs` |
| `categories` | /categories.html | التصنيفات | `categories.html` | `assets/js/pages/categories.js` | `tests/pages/categories.test.mjs` |
| `category` | /category.html | التصنيف | `category.html` | `assets/js/pages/category.js` | `tests/pages/category.test.mjs` |
| `checkout` | /checkout.html | إتمام الطلب | `checkout.html` | `assets/js/pages/checkout.js` | `tests/pages/checkout.test.mjs` |
| `driver-delivery` | /driver-delivery.html | تفاصيل التوصيل | `driver-delivery.html` | `assets/js/pages/driver-delivery.js` | `tests/pages/driver-delivery.test.mjs` |
| `driver-home` | /driver-home.html | توصيلاتي | `driver-home.html` | `assets/js/pages/driver-home.js` | `tests/pages/driver-home.test.mjs` |
| `favorites` | /favorites.html | المفضلة | `favorites.html` | `assets/js/pages/favorites.js` | `tests/pages/favorites.test.mjs` |
| `help` | /help.html | المساعدة | `help.html` | `assets/js/pages/help.js` | `tests/pages/help.test.mjs` |
| `item` | /item.html | تفاصيل العنصر | `item.html` | `assets/js/pages/item.js` | `tests/pages/item.test.mjs` |
| `items` | /items.html | العناصر | `items.html` | `assets/js/pages/items.js` | `tests/pages/items.test.mjs` |
| `login` | /login.html | تسجيل الدخول | `login.html` | `assets/js/pages/login.js` | `tests/pages/login.test.mjs` |
| `notifications` | /notifications.html | الإشعارات | `notifications.html` | `assets/js/pages/notifications.js` | `tests/pages/notifications.test.mjs` |
| `order-confirmation` | /order-confirmation.html | تم الطلب | `order-confirmation.html` | `assets/js/pages/order-confirmation.js` | `tests/pages/order-confirmation.test.mjs` |
| `order` | /order.html | تفاصيل الطلب | `order.html` | `assets/js/pages/order.js` | `tests/pages/order.test.mjs` |
| `orders` | /orders.html | طلباتي | `orders.html` | `assets/js/pages/orders.js` | `tests/pages/orders.test.mjs` |
| `owner-dashboard` | /owner-dashboard.html | لوحة التحكم | `owner-dashboard.html` | `assets/js/pages/owner-dashboard.js` | `tests/pages/owner-dashboard.test.mjs` |
| `owner-items` | /owner-items.html | أصناف المحل | `owner-items.html` | `assets/js/pages/owner-items.js` | `tests/pages/owner-items.test.mjs` |
| `owner-orders` | /owner-orders.html | طلبات المحل | `owner-orders.html` | `assets/js/pages/owner-orders.js` | `tests/pages/owner-orders.test.mjs` |
| `owner-users` | /owner-users.html | المستخدمون | `owner-users.html` | `assets/js/pages/owner-users.js` | `tests/pages/owner-users.test.mjs` |
| `owner` | /owner.html | باب صاحب المحل | `owner.html` | `assets/js/pages/owner.js` | `tests/pages/owner.test.mjs` |
| `search` | /search.html | البحث | `search.html` | `assets/js/pages/search.js` | `tests/pages/search.test.mjs` |
| `settings` | /settings.html | الإعدادات | `settings.html` | `assets/js/pages/settings.js` | `tests/pages/settings.test.mjs` |
| `signup` | /signup.html | إنشاء حساب | `signup.html` | `assets/js/pages/signup.js` | `tests/pages/signup.test.mjs` |

## التنقل المشترك (يظهر في كل الصفحات)

| الزر (النص الظاهر) | النوع | المسار | ملف الكود |
| --- | --- | --- | --- |
| الرئيسية | رابط صفحة | `index.html` | HTML في كل صفحة |
| الحساب | رابط صفحة | `account.html` | HTML في كل صفحة |

## أزرار كل صفحة

| الصفحة | الزر (النص الظاهر) | النوع | المسار / الوظيفة | ملف الكود |
| --- | --- | --- | --- | --- |
| `index.html` | ابحث باسم العنصر… | رابط صفحة | `search.html` | `index.html` |
| `index.html` | توصيل للمنازل | رابط صفحة | `items.html` | `index.html` |
| `index.html` | حلويات طازة | رابط صفحة | `items.html` | `index.html` |
| `index.html` | كل التصنيفات | رابط صفحة | `categories.html` | `index.html` |
| `index.html` | الكل | رابط صفحة | `categories.html` | `index.html` |
| `index.html` | الكل | رابط صفحة | `items.html` | `index.html` |
| `index.html` |  | رابط صفحة | `item.html` | `index.html` |
| `index.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `index.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `about.html` | المساعدة والأسئلة الشائعة‹ | رابط صفحة | `help.html` | `about.html` |
| `account.html` | تسجيل الدخول | رابط صفحة | `login.html?next=account.html` | `account.html` |
| `cart.html` | إتمام الطلب | رابط صفحة | `checkout.html` | `cart.html` |
| `cart.html` | تفريغ السلة | إجراء داخل الصفحة | `clearAll()` | `assets/js/pages/cart.js` |
| `cart.html` | تقليل | إجراء داخل الصفحة | `decLine()` | `assets/js/pages/cart.js` |
| `cart.html` | زيادة | إجراء داخل الصفحة | `incLine()` | `assets/js/pages/cart.js` |
| `cart.html` | إزالة | إجراء داخل الصفحة | `removeLine()` | `assets/js/pages/cart.js` |
| `category.html` |  | رابط صفحة | `item.html` | `category.html` |
| `category.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `category.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `checkout.html` | تأكيد الطلب | إجراء داخل الصفحة | `placeOrder()` | `assets/js/pages/checkout.js` |
| `favorites.html` |  | رابط صفحة | `item.html` | `favorites.html` |
| `favorites.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `favorites.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `help.html` | تصفح العناصر | رابط صفحة | `items.html` | `help.html` |
| `help.html` | حول القالب | رابط صفحة | `about.html` | `help.html` |
| `items.html` |  | رابط صفحة | `item.html` | `items.html` |
| `items.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `items.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `login.html` | إنشاء حساب جديد | رابط صفحة | `signup.html` | `login.html` |
| `login.html` | دخول | إجراء داخل الصفحة | `submitLogin()` | `assets/js/pages/login.js` |
| `notifications.html` | تعليم الكل كمقروء | إجراء داخل الصفحة | `markAllRead()` | `assets/js/pages/notifications.js` |
| `order.html` | دخول | رابط صفحة | `login.html?next=orders.html` | `order.html` |
| `orders.html` | دخول | رابط صفحة | `login.html?next=orders.html` | `orders.html` |
| `owner-dashboard.html` | إدارة الطلبات | رابط صفحة | `owner-orders.html` | `owner-dashboard.html` |
| `owner-dashboard.html` | إدارة الأصناف | رابط صفحة | `owner-items.html` | `owner-dashboard.html` |
| `owner-dashboard.html` | المستخدمون وكلمات السر | رابط صفحة | `owner-users.html` | `owner-dashboard.html` |
| `owner.html` | دخول العملاء والمندوبين | رابط صفحة | `login.html` | `owner.html` |
| `search.html` |  | رابط صفحة | `item.html` | `search.html` |
| `search.html` | مسح | إجراء داخل الصفحة | `clearSearch()` | `assets/js/pages/search.js` |
| `search.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `search.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `settings.html` | تغيير كلمة السر‹ | رابط صفحة | `account.html` | `settings.html` |
| `settings.html` | حفظ | إجراء داخل الصفحة | `saveSettings()` | `assets/js/pages/settings.js` |
| `settings.html` | إعادة الضبط | إجراء داخل الصفحة | `resetSettings()` | `assets/js/pages/settings.js` |
| `signup.html` | ادخل من هنا | رابط صفحة | `login.html` | `signup.html` |
| `signup.html` | إنشاء الحساب | إجراء داخل الصفحة | `submitSignup()` | `assets/js/pages/signup.js` |

ملاحظة: الأزرار المعرَّفة داخل `<template>` في صفحتها تُبنى مرة لكل عنصر أو سطر، ومسارها يتغيّر بالمعرّف (مثل `item.html?id=demo-1`).

