// إعدادات القالب العامة. لا يوجد اسم تطبيق مكتوب هنا: أضفه بنفسك عند الحاجة.
export const APP = {
  version: '1.0.0',
  versionCode: 1,
  // ملف الإصدار المنشور: بيتقرأ عشان صفحة الحساب تقول «فيه تحديث جديد» لما ينزل إصدار.
  versionUrl: 'https://waelfekry-dev.github.io/multi-page-app-template/android/version.json',
  description: 'متجر إلكتروني: تصفح التصنيفات، بحث، مفضلة، سلة، إتمام طلب، حساب وإعدادات.',
};

// مصدر البيانات: انشر أوراق Google Sheets بصيغة CSV وضع روابطها هنا.
// اتركها فارغة ليعمل التطبيق ببيانات العرض المرفقة في assets/js/data/.
export const DATA = {
  products: 'https://docs.google.com/spreadsheets/d/17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw/gviz/tq?tqx=out:csv&gid=895020995',
  categories: 'https://docs.google.com/spreadsheets/d/17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw/gviz/tq?tqx=out:csv&gid=1005415248',
  orders: 'https://docs.google.com/spreadsheets/d/17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw/gviz/tq?tqx=out:csv&gid=579636179',
  offers: 'https://docs.google.com/spreadsheets/d/17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw/gviz/tq?tqx=out:csv&sheet=%D8%A7%D9%84%D8%B9%D8%B1%D9%88%D8%B6',
  ads: 'https://docs.google.com/spreadsheets/d/17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw/gviz/tq?tqx=out:csv&sheet=%D8%A7%D9%84%D8%A5%D8%B9%D9%84%D8%A7%D9%86%D8%A7%D8%AA',
  settings: 'https://docs.google.com/spreadsheets/d/17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw/gviz/tq?tqx=out:csv&sheet=%D8%A7%D9%84%D8%A5%D8%B9%D8%AF%D8%A7%D8%AF%D8%A7%D8%AA',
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
