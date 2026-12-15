# تطبيق أندرويد (غلاف WebView)

`android/` فيه تطبيق أندرويد صغير يعرض الموقع داخل WebView، وفيه رقم إصدار ظاهر وزر تحديث ذاتي. لا يحتاج Gradle ولا Android Studio.

## البنية

| الملف | الوظيفة |
| --- | --- |
| `app/AndroidManifest.xml` | صلاحيات الإنترنت وتثبيت التحديث، ونشاط واحد يفتح التطبيق |
| `app/java/app/template/webview/MainActivity.java` | WebView + شارة الإصدار + فحص التحديث وتنزيله وتثبيته |
| `app/java/app/template/webview/ApkProvider.java` | يشارك ملف التحديث مع مثبّت الحزم بأمان (content:// بدل مسار ملف) |
| `app/res/` | الاسم والأيقونة |
| `build-apk.sh` | البناء الكامل: aapt2 ثم javac ثم d8 ثم zipalign ثم apksigner |
| `version.json` | آخر إصدار منشور: `versionCode` و`versionName` ورابط الـAPK |
| `app.apk` | آخر ملف مبني وجاهز للتنزيل |
| مفتاح التوقيع | **برّه الريبو** في `~/.rose-keys/release.jks`، وكلمة السر في `~/.rose-keys/pass.txt` (صلاحية 600). البناء بيقرا مسارات من `ROSE_KEYSTORE` و`ROSE_KEY_PASS_FILE`، ومفيش أي مفتاح أو كلمة سر جوه الريبو |

## بناء نسخة جديدة

```bash
cd android
JAVA_HOME=/path/to/jdk ./build-apk.sh 2 1.0.1     # رقم الإصدار ثم اسمه
cp out/app.apk app.apk
```

ثم عدّل `version.json` بنفس `versionCode` و`versionName` الجديدين، وادفع الملفين. زر ⟳ داخل التطبيق يقرأ `version.json`، ولو لقى `versionCode` أعلى ينزّل `apkUrl` ويثبّته فوق النسخة الحالية بدون حذف.

## شروط التحديث الذاتي

1. نفس `applicationId` (`app.template.webview`) في كل نسخة.
2. نفس مفتاح التوقيع (`~/.rose-keys/release.jks`) — أي تغيير في المفتاح معناه إعادة تثبيت يدوية مرة واحدة.
3. `versionCode` أعلى من المثبّت.

أي اختلاف في واحدة من الثلاثة يجعل أندرويد يرفض التثبيت فوق القديم.

## ملاحظات

- أول مرة يضغط المستخدم ⟳ سيطلب أندرويد السماح بتثبيت التطبيقات من هذا المصدر، ثم يعيد المحاولة.
- مفتاح التوقيع **مش** في المستودع. اتشال هو وكلمة السر من الريبو ومن تاريخ الـgit، والمفتاح القديم اتلغى.
- كل تحديث بيتأكد من بصمة SHA-256 للـAPK (`sha256` في `android/version.json`) قبل التثبيت، ولو مش مطابقة التطبيق بيرفض.
- `allowBackup=false` عشان توكن الجلسة ما يتسحبش بـadb backup، والنشاط `singleTop` مع `taskAffinity=""` ضد اختطاف المهمة.
- الـWebView بيفتح نطاق الموقع بس؛ أي رابط تاني بيتفتح برّه، وأي مخطط غير http/https/tel/mailto/sms/whatsapp بيترفض.
- الرابط الذي يفتحه التطبيق داخل `MainActivity.START_URL`، ورقم الإصدار يظهر في شارة أعلى الشاشة ويمكن رؤيته بالضغط المطوّل عليها.
