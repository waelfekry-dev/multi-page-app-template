// إعدادات القالب العامة. لا يوجد اسم تطبيق مكتوب هنا: أضفه بنفسك عند الحاجة.
export const APP = {
  version: '2.0.0',
  description: 'قالب تطبيق متجر بصفحات مستقلة: تصفح، بحث، مفضلة، سلة، طلب، حساب وإعدادات.',
};

// مصدر البيانات: انشر أوراق Google Sheets بصيغة CSV وضع روابطها هنا.
// اتركها فارغة ليعمل التطبيق ببيانات العرض المرفقة في assets/js/data/.
export const DATA = {
  products: 'https://docs.google.com/spreadsheets/d/17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw/gviz/tq?tqx=out:csv&gid=895020995',
  categories: 'https://docs.google.com/spreadsheets/d/17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw/gviz/tq?tqx=out:csv&gid=1005415248',
  orders: 'https://docs.google.com/spreadsheets/d/17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw/gviz/tq?tqx=out:csv&gid=579636179',
  cacheMinutes: 10,
};

// خدمة المستخدمين (Apps Script web app). اتركها فارغة ليعمل التطبيق بحسابات محلية على الجهاز.
export const USERS_URL = 'https://script.google.com/macros/s/AKfycbwrPq-29Zrkw-MczqOD56Sajc3B_itn9ZFoP3gg5WnWx0HMuQ7BKlMCi0cUtyTrmw2-/exec';
