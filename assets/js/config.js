// إعدادات القالب العامة. لا يوجد اسم تطبيق مكتوب هنا: أضفه بنفسك عند الحاجة.
export const APP = {
  version: '2.0.0',
  description: 'قالب تطبيق متجر بصفحات مستقلة: تصفح، بحث، مفضلة، سلة، طلب، حساب وإعدادات.',
};

// مصدر البيانات: انشر أوراق Google Sheets بصيغة CSV وضع روابطها هنا.
// اتركها فارغة ليعمل التطبيق ببيانات العرض المرفقة في assets/js/data/.
export const DATA = {
  products: 'https://docs.google.com/spreadsheets/d/1Pkq5VKQTyhsFTS2hBEpx-DTDASsppVMHpSpWgNhfk60/gviz/tq?tqx=out:csv&gid=1735729201',
  categories: 'https://docs.google.com/spreadsheets/d/1Pkq5VKQTyhsFTS2hBEpx-DTDASsppVMHpSpWgNhfk60/gviz/tq?tqx=out:csv&gid=68984251',
  orders: 'https://docs.google.com/spreadsheets/d/1Pkq5VKQTyhsFTS2hBEpx-DTDASsppVMHpSpWgNhfk60/gviz/tq?tqx=out:csv&gid=841767070',
  cacheMinutes: 10,
};
