# جدول الأزرار والصفحات

هذا الملف مُولَّد آلياً بأمر `npm run build` من ملفات الصفحات نفسها. لا تعدّله بيدك: أي تعديل يدوي سيمسحه البناء التالي، والاختبار `tests/docs.test.mjs` سيفشل إذا كان الملف غير مطابق.

عدد الصفحات: 30 — أزرار التنقل المشترك: 8 — أزرار داخل الصفحات: 67

## الصفحات

| الصفحة | المسار | العنوان | ملف الصفحة | ملف الكود | ملف الاختبار |
| --- | --- | --- | --- | --- | --- |
| `home` | / | الرئيسية | `index.html` | `assets/js/pages/home.js` | `tests/pages/home.test.mjs` |
| `about` | /about.html | حول | `about.html` | `assets/js/pages/about.js` | `tests/pages/about.test.mjs` |
| `account` | /account.html | الحساب | `account.html` | `assets/js/pages/account.js` | `tests/pages/account.test.mjs` |
| `cart` | /cart.html | السلة | `cart.html` | `assets/js/pages/cart.js` | `tests/pages/cart.test.mjs` |
| `categories` | /categories.html | التصنيفات | `categories.html` | `assets/js/pages/categories.js` | `tests/pages/categories.test.mjs` |
| `category` | /category.html | التصنيف | `category.html` | `assets/js/pages/category.js` | `tests/pages/category.test.mjs` |
| `change-password` | /change-password.html | تغيير كلمة السر | `change-password.html` | `assets/js/pages/change-password.js` | `tests/pages/change-password.test.mjs` |
| `checkout` | /checkout.html | إتمام الطلب | `checkout.html` | `assets/js/pages/checkout.js` | `tests/pages/checkout.test.mjs` |
| `cod` | /cod.html | الدفع عند الاستلام | `cod.html` | `assets/js/pages/cod.js` | `tests/pages/cod.test.mjs` |
| `delete-data` | /delete-data.html | حذف البيانات | `delete-data.html` | `assets/js/pages/delete-data.js` | `tests/pages/delete-data.test.mjs` |
| `edit-profile` | /edit-profile.html | تعديل البيانات الشخصية | `edit-profile.html` | `assets/js/pages/edit-profile.js` | `tests/pages/edit-profile.test.mjs` |
| `favorites` | /favorites.html | المفضلة | `favorites.html` | `assets/js/pages/favorites.js` | `tests/pages/favorites.test.mjs` |
| `feedback` | /feedback.html | الشكاوى والاقتراحات | `feedback.html` | `assets/js/pages/feedback.js` | `tests/pages/feedback.test.mjs` |
| `help` | /help.html | المساعدة | `help.html` | `assets/js/pages/help.js` | `tests/pages/help.test.mjs` |
| `instapay` | /instapay.html | انستا باي | `instapay.html` | `assets/js/pages/instapay.js` | `tests/pages/instapay.test.mjs` |
| `item` | /item.html | تفاصيل العنصر | `item.html` | `assets/js/pages/item.js` | `tests/pages/item.test.mjs` |
| `items` | /items.html | العناصر | `items.html` | `assets/js/pages/items.js` | `tests/pages/items.test.mjs` |
| `login` | /login.html | تسجيل الدخول | `login.html` | `assets/js/pages/login.js` | `tests/pages/login.test.mjs` |
| `notifications` | /notifications.html | الإشعارات | `notifications.html` | `assets/js/pages/notifications.js` | `tests/pages/notifications.test.mjs` |
| `order-confirmation` | /order-confirmation.html | تم الطلب | `order-confirmation.html` | `assets/js/pages/order-confirmation.js` | `tests/pages/order-confirmation.test.mjs` |
| `order` | /order.html | تفاصيل الطلب | `order.html` | `assets/js/pages/order.js` | `tests/pages/order.test.mjs` |
| `orders` | /orders.html | طلباتي | `orders.html` | `assets/js/pages/orders.js` | `tests/pages/orders.test.mjs` |
| `payment-method` | /payment-method.html | طريقة الدفع | `payment-method.html` | `assets/js/pages/payment-method.js` | `tests/pages/payment-method.test.mjs` |
| `privacy` | /privacy.html | سياسة الخصوصية | `privacy.html` | `assets/js/pages/privacy.js` | `tests/pages/privacy.test.mjs` |
| `release` | /release.html | الإصدار | `release.html` | `assets/js/pages/release.js` | `tests/pages/release.test.mjs` |
| `search` | /search.html | البحث | `search.html` | `assets/js/pages/search.js` | `tests/pages/search.test.mjs` |
| `settings` | /settings.html | الإعدادات | `settings.html` | `assets/js/pages/settings.js` | `tests/pages/settings.test.mjs` |
| `signup` | /signup.html | إنشاء حساب | `signup.html` | `assets/js/pages/signup.js` | `tests/pages/signup.test.mjs` |
| `unavailable` | /unavailable.html | غير متوفر | `unavailable.html` | `assets/js/pages/unavailable.js` | `tests/pages/unavailable.test.mjs` |
| `vodafone-cash` | /vodafone-cash.html | فودافون كاش | `vodafone-cash.html` | `assets/js/pages/vodafone-cash.js` | `tests/pages/vodafone-cash.test.mjs` |

## التنقل المشترك (يظهر في كل الصفحات)

| الزر (النص الظاهر) | النوع | المسار | ملف الكود |
| --- | --- | --- | --- |
| الرئيسية | رابط صفحة | `index.html` | HTML في كل صفحة |
| الإشعارات | رابط صفحة | `notifications.html` | HTML في كل صفحة |
| الحساب | رابط صفحة | `account.html` | HTML في كل صفحة |
| التصنيفات | رابط صفحة | `categories.html` | HTML في كل صفحة |
| البحث | رابط صفحة | `search.html` | HTML في كل صفحة |
| المفضلة | رابط صفحة | `favorites.html` | HTML في كل صفحة |
| السلة | رابط صفحة | `cart.html` | HTML في كل صفحة |

## أزرار كل صفحة

| الصفحة | الزر (النص الظاهر) | النوع | المسار / الوظيفة | ملف الكود |
| --- | --- | --- | --- | --- |
| `index.html` | ابحث باسم العنصر… | رابط صفحة | `search.html` | `index.html` |
| `index.html` | الكل | رابط صفحة | `items.html` | `index.html` |
| `index.html` | شوف الكل | رابط صفحة | `items.html` | `index.html` |
| `index.html` |  | رابط صفحة | `item.html` | `index.html` |
| `index.html` | مشاركة | إجراء داخل الصفحة | `shareStore()` | `assets/js/ui.js` |
| `index.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `index.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `about.html` | المساعدة والأسئلة الشائعة‹ | رابط صفحة | `help.html` | `about.html` |
| `account.html` | تسجيل الدخول | رابط صفحة | `login.html?next=account.html` | `account.html` |
| `account.html` | مشاركة | إجراء داخل الصفحة | `shareStore()` | `assets/js/ui.js` |
| `cart.html` | إتمام الطلب | رابط صفحة | `checkout.html` | `cart.html` |
| `cart.html` | تفريغ السلة | إجراء داخل الصفحة | `clearAll()` | `assets/js/pages/cart.js` |
| `cart.html` | تقليل | إجراء داخل الصفحة | `decLine()` | `assets/js/pages/cart.js` |
| `cart.html` | زيادة | إجراء داخل الصفحة | `incLine()` | `assets/js/pages/cart.js` |
| `cart.html` | إزالة | إجراء داخل الصفحة | `removeLine()` | `assets/js/pages/cart.js` |
| `category.html` |  | رابط صفحة | `item.html` | `category.html` |
| `category.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `category.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `change-password.html` | إلغاء | رابط صفحة | `account.html` | `change-password.html` |
| `change-password.html` | حفظ | إجراء داخل الصفحة | `savePassword()` | `assets/js/pages/change-password.js` |
| `checkout.html` | تعديل | رابط صفحة | `edit-profile.html` | `checkout.html` |
| `checkout.html` | اختيار طريقة الدفع | رابط صفحة | `payment-method.html` | `checkout.html` |
| `checkout.html` | تأكيد العنوان | إجراء داخل الصفحة | `confirmAddress()` | `assets/js/pages/checkout.js` |
| `checkout.html` | الطلب على متجر المحل | إجراء داخل الصفحة | `placeOrder()` | `assets/js/pages/checkout.js` |
| `checkout.html` | الطلب عبر واتساب | إجراء داخل الصفحة | `orderWhatsapp()` | `assets/js/pages/checkout.js` |
| `cod.html` | تسجيل الدخول | رابط صفحة | `login.html?next=checkout.html` | `cod.html` |
| `delete-data.html` | حذف بيانات المستخدم | إجراء داخل الصفحة | `askDelete()` | `assets/js/pages/delete-data.js` |
| `delete-data.html` | تأكيد الحذف | إجراء داخل الصفحة | `confirmDelete()` | `assets/js/pages/delete-data.js` |
| `delete-data.html` | إلغاء | إجراء داخل الصفحة | `cancelDelete()` | `assets/js/pages/delete-data.js` |
| `delete-data.html` | مسح ذاكرة التخزين المؤقت | إجراء داخل الصفحة | `askCache()` | `assets/js/pages/delete-data.js` |
| `delete-data.html` | تأكيد المسح | إجراء داخل الصفحة | `confirmCache()` | `assets/js/pages/delete-data.js` |
| `delete-data.html` | إلغاء | إجراء داخل الصفحة | `cancelCache()` | `assets/js/pages/delete-data.js` |
| `edit-profile.html` | إلغاء | رابط صفحة | `account.html` | `edit-profile.html` |
| `edit-profile.html` | حفظ | إجراء داخل الصفحة | `saveProfile()` | `assets/js/pages/edit-profile.js` |
| `favorites.html` |  | رابط صفحة | `item.html` | `favorites.html` |
| `favorites.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `favorites.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `feedback.html` | رجوع للرئيسية | رابط صفحة | `index.html` | `feedback.html` |
| `help.html` | تصفح العناصر | رابط صفحة | `items.html` | `help.html` |
| `help.html` | الشكاوى والاقتراحات | رابط صفحة | `feedback.html` | `help.html` |
| `instapay.html` | تسجيل الدخول | رابط صفحة | `login.html?next=checkout.html` | `instapay.html` |
| `item.html` | مشاركة | إجراء داخل الصفحة | `shareStore()` | `assets/js/ui.js` |
| `items.html` |  | رابط صفحة | `item.html` | `items.html` |
| `items.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `items.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `login.html` | إنشاء حساب جديد | رابط صفحة | `signup.html` | `login.html` |
| `login.html` | دخول | إجراء داخل الصفحة | `submitLogin()` | `assets/js/pages/login.js` |
| `notifications.html` | تعليم الكل كمقروء | إجراء داخل الصفحة | `markAllRead()` | `assets/js/pages/notifications.js` |
| `order.html` | دخول | رابط صفحة | `login.html?next=orders.html` | `order.html` |
| `orders.html` | دخول | رابط صفحة | `login.html?next=orders.html` | `orders.html` |
| `payment-method.html` | ◆دفع عن طريق فودافون كاشحوّل المبلغ وارفع صورة التحويل‹ | رابط صفحة | `vodafone-cash.html?method=vodafone` | `payment-method.html` |
| `payment-method.html` | ◆دفع عن طريق انستا بايحوّل المبلغ وارفع صورة التحويل‹ | رابط صفحة | `instapay.html?method=instapay` | `payment-method.html` |
| `payment-method.html` | ◆الدفع عند الاستلامتدفع للمندوب لما الطلب يوصل‹ | رابط صفحة | `cod.html?method=cod` | `payment-method.html` |
| `privacy.html` | حذف البيانات | رابط صفحة | `delete-data.html` | `privacy.html` |
| `search.html` |  | رابط صفحة | `item.html` | `search.html` |
| `search.html` | مسح | إجراء داخل الصفحة | `clearSearch()` | `assets/js/pages/search.js` |
| `search.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `search.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `settings.html` | تغيير كلمة السر‹ | رابط صفحة | `account.html` | `settings.html` |
| `settings.html` | حفظ | إجراء داخل الصفحة | `saveSettings()` | `assets/js/pages/settings.js` |
| `settings.html` | إعادة الضبط | إجراء داخل الصفحة | `resetSettings()` | `assets/js/pages/settings.js` |
| `signup.html` | ادخل من هنا | رابط صفحة | `login.html` | `signup.html` |
| `signup.html` | إنشاء الحساب | إجراء داخل الصفحة | `submitSignup()` | `assets/js/pages/signup.js` |
| `unavailable.html` |  | رابط صفحة | `item.html` | `unavailable.html` |
| `unavailable.html` | المفضلة | إجراء داخل الصفحة | `toggleFavoriteFromCard()` | `assets/js/ui.js` |
| `unavailable.html` | أضف للسلة | إجراء داخل الصفحة | `addToCartFromCard()` | `assets/js/ui.js` |
| `vodafone-cash.html` | تسجيل الدخول | رابط صفحة | `login.html?next=checkout.html` | `vodafone-cash.html` |

ملاحظة: الأزرار المعرَّفة داخل `<template>` في صفحتها تُبنى مرة لكل عنصر أو سطر، ومسارها يتغيّر بالمعرّف (مثل `item.html?id=demo-1`).

