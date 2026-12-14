# خدمة المستخدمين (Apps Script)

خطوات النشر مرة واحدة:
1. افتح ورقة «بيانات المتجر - عربي» ← Extensions ← Apps Script.
2. الصق محتوى `users.gs`.
3. شغّل الدالة `setOwnerCode` مرة واحدة واكتب الرمز اللي هيكوّن رمز المالك.
4. Deploy ← New deployment ← Web app، Execute as: **Me**، Who has access: **Anyone**.
5. انسخ رابط الـweb app (`https://script.google.com/macros/s/.../exec`).
6. حطّه في `assets/js/config.js` عند `USERS_URL`.

التبويب «المستخدمين» فيه الأعمدة: phone, name, role, password_hash, salt, created_at, status, failed_attempts.
كلمات السر تتخزن مُهشّرة بـ SHA-256 مع salt لكل مستخدم، ومفيش أي هاش بيرجع للمتصفح.
