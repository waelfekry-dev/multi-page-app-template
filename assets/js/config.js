// إعدادات القالب العامة. لا يوجد اسم تطبيق مكتوب هنا: أضفه بنفسك عند الحاجة.
export const APP = {
  // مصدر الإصدار الوحيد: ارفع الرقمين دول مع كل تحديث، والبناء بيكتب version.json منهم.
  version: '1.1.0',
  versionCode: 2,
  releasedAt: '2026-12-15',
  releaseNotes: [
    'المتجر بيقرا المنتجات والأقسام والعروض والإعلانات من كتالوج الـAPI بدل الشيت.',
    'التنقل بين الأقسام بقى فوري: الصفحات بترسم من نسخة محفوظة وبتحدّث في الخلفية.',
    'صفحة «الشكاوى والاقتراحات».',
    'أزرار واتساب ومشاركة وروابط المتابعة.',
    'إصلاح الشريط الأصفر (بيظهر نصه ويتحرك) وإصلاح الشاشة السوداء.',
  ],
  // ملف الإصدار المنشور للواجهة (بيتولد من البناء) — التطبيق بيقارن نفسه بيه.
  webVersionUrl: 'version.json',
  // ملف الإصدار المنشور: بيتقرأ عشان صفحة الحساب تقول «فيه تحديث جديد» لما ينزل إصدار.
  versionUrl: 'https://waelfekry-dev.github.io/multi-page-app-template/android/version.json',
  // تطبيق المالك: زرار بيظهر للمالك بس في صفحة الحساب.
  ownerApp: {
    scheme: 'roseowner',
    deepLink: 'roseowner://open',
    packageName: '',   // اسم حزمة تطبيق المالك على أندرويد (يتحط لما يحدده وكيل تطبيق المالك)
    apkUrl: '',        // رابط تنزيل الـAPK لو التطبيق مش متثبت
  },
  description: 'متجر إلكتروني: تصفح التصنيفات، بحث، مفضلة، سلة، إتمام طلب، حساب وإعدادات.',
};

// مصدر البيانات: انشر أوراق Google Sheets بصيغة CSV وضع روابطها هنا.
// اتركها فارغة ليعمل التطبيق ببيانات العرض المرفقة في assets/js/data/.
export const DATA = {
  // كتالوج المتجر من خدمة الـAPI (منتجات، أقسام، عروض، إعلانات، نصوص المتجر).
  // المتجر ما بيقراش تبويب «الطلبات» ولا أي تبويب في الشيت مباشرة.
  catalog: 'https://script.google.com/macros/s/AKfycbwOyPUIAkYYDoHBXk7xQOrtvqbVWdb7NSmu-QSaflAN_R9t9hWDslJtEmMelJnkOLeU/exec',
  cacheMinutes: 10,
};

// خدمة المستخدمين (Apps Script web app). اتركها فارغة ليعمل التطبيق بحسابات محلية على الجهاز.
export const USERS_URL = 'https://script.google.com/macros/s/AKfycby93UxpyayDz17ykYzN3a6VRN8nj-2pi3AnBsqgd_ofhW5Gt5AXwdij_bkJIihSyiwx/exec';

// حسابات المحل الحقيقية. رقم الواتساب بالصيغة الدولية، واللينك الجاهز من أداة اللينكات
// (بيضمن الترميز الصحيح للرسالة الجاهزة) — متكتبهوش بإيدك.
export const SOCIAL = {
  whatsappNumber: '+201013983753',
  whatsappText: 'السلام عليكم، عايز أستفسر عن طلب من المتجر',
  whatsappUrl: 'https://wa.me/201013983753?text=%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85+%D8%B9%D9%84%D9%8A%D9%83%D9%85%D8%8C+%D8%B9%D8%A7%D9%8A%D8%B2+%D8%A3%D8%B3%D8%AA%D9%81%D8%B3%D8%B1+%D8%B9%D9%86+%D8%B7%D9%84%D8%A8+%D9%85%D9%86+%D8%A7%D9%84%D9%85%D8%AA%D8%AC%D8%B1',
  facebook: 'https://www.facebook.com/rosemeteldeba',
  instagram: 'https://www.instagram.com/rosemeteldeba',
  tiktok: 'https://www.tiktok.com/@rose.sweets43',
};
