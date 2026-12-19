# نسخ رجوع (rollback)

## users.gs — v110 (١٩ ديسمبر ٢٠٢٦)
- الملف: `users.gs-v110-2026-12-19.gs`
- ده **نفس** الكود اللي كان منشور على السيرفر الحي (نسخة ١١٠) وقت إصلاح صور الأصناف.
  اتأكدنا قبلها إن نسخة ١١٠ المنشورة مطابقة لـHEAD في الريبو، فالملف ده = الحي بالبايت.
- الـdeployment اللي التطبيق بيستخدمه: `AKfycby93UxpyayDz17ykYzN3a6VRN8nj-2pi3AnBsqgd_ofhW5Gt5AXwdij_bkJIihSyiwx`
- الرجوع: انسخ الملف ده مكان `apps-script/users.gs` واعمل push وdeploy جديد على نفس الـdeployment.

## users.gs + assistant.gs — v112 (١٩ ديسمبر ٢٠٢٦)
- الملفين: `users.gs-v112-2026-12-19.gs` و`assistant.gs-v112-2026-12-19.gs` (build `eacf65a`).
- دي النسخة اللي كانت على الحي قبل نشر ١١٣ (مسح العرض/الإعلان + كود الربط).
- الرجوع: انسخ الملفين مكان `apps-script/users.gs` و`apps-script/assistant.gs`، وبعدين
  `scripts/deploy-users.sh test` → فحص → `scripts/deploy-users.sh live <رقم النسخة>`.
