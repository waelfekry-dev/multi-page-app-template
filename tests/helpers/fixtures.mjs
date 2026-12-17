// بيانات اختبار بس — مش جزء من التطبيق.
// الكتالوج الحقيقي بييجي من الشيت؛ دي عيّنة مستقلة بتستخدمها الاختبارات
// عشان تختبر التطبيق من غير شبكة ومن غير ما تعتمد على بيانات المتجر الحقيقية.
const FIXTURE_CATEGORIES = [
  { id: 'clothes', name: 'ملابس', icon: 'shirt', a: '#c7d2fe', b: '#a5b4fc' },
  { id: 'shoes', name: 'أحذية', icon: 'shoe', a: '#bfdbfe', b: '#93c5fd' },
  { id: 'bags', name: 'حقائب', icon: 'bag', a: '#fbcfe8', b: '#f9a8d4' },
  { id: 'watches', name: 'ساعات', icon: 'watch', a: '#fde68a', b: '#fcd34d' },
  { id: 'perfumes', name: 'عطور', icon: 'bottle', a: '#bbf7d0', b: '#86efac' },
  { id: 'accessories', name: 'إكسسوارات', icon: 'glasses', a: '#e9d5ff', b: '#d8b4fe' },
];

const FIXTURE_ITEMS = [
  { id: 'p-01', name: 'قميص قطن كلاسيكي', category: 'clothes', price: 320, oldPrice: 400, rating: 4.6, desc: 'قميص قطن خفيف بقصة مريحة، مناسب للاستخدام اليومي.' },
  { id: 'p-02', name: 'تيشيرت أساسي', category: 'clothes', price: 180, rating: 4.4, desc: 'تيشيرت بسيط بخامة ناعمة.' },
  { id: 'p-03', name: 'جاكيت خفيف', category: 'clothes', price: 650, oldPrice: 780, rating: 4.7, desc: 'جاكيت خفيف لطقس متغير.' },
  { id: 'p-04', name: 'بنطلون قماش', category: 'clothes', price: 430, rating: 4.2, desc: 'بنطلون قماش بقصة مستقيمة.' },
  { id: 'p-05', name: 'حذاء رياضي خفيف', category: 'shoes', price: 720, rating: 4.5, desc: 'حذاء رياضي مريح للمشي اليومي.' },
  { id: 'p-06', name: 'حذاء كلاسيكي', category: 'shoes', price: 890, oldPrice: 990, rating: 4.3, desc: 'حذاء كلاسيكي بلمسة بسيطة.' },
  { id: 'p-07', name: 'صندل صيفي', category: 'shoes', price: 240, rating: 4.0, desc: 'صندل خفيف للصيف.' },
  { id: 'p-08', name: 'حذاء جري', category: 'shoes', price: 980, rating: 4.8, desc: 'حذاء جري بنعل مرن.' },
  { id: 'p-09', name: 'حقيبة ظهر عملية', category: 'bags', price: 540, rating: 4.5, desc: 'حقيبة ظهر بجيوب متعددة.' },
  { id: 'p-10', name: 'حقيبة يد صغيرة', category: 'bags', price: 460, oldPrice: 520, rating: 4.1, desc: 'حقيبة يد بحجم مناسب للخروج السريع.' },
  { id: 'p-11', name: 'حقيبة سفر متوسطة', category: 'bags', price: 1150, rating: 4.6, desc: 'حقيبة سفر متينة بعجلات هادئة.' },
  { id: 'p-12', name: 'محفظة جيب', category: 'bags', price: 210, rating: 3.9, desc: 'محفظة صغيرة للجيب.' },
  { id: 'p-13', name: 'ساعة يد بسيطة', category: 'watches', price: 1350, rating: 4.7, desc: 'ساعة بمينا بسيط وسوار معدني.' },
  { id: 'p-14', name: 'ساعة رقمية', category: 'watches', price: 690, oldPrice: 850, rating: 4.2, desc: 'ساعة رقمية بواجهة واضحة.' },
  { id: 'p-15', name: 'ساعة رياضية', category: 'watches', price: 1780, rating: 4.4, desc: 'ساعة رياضية مقاومة للعرق.' },
  { id: 'p-16', name: 'ساعة كلاسيكية', category: 'watches', price: 2250, rating: 4.9, desc: 'ساعة كلاسيكية بسوار جلد.' },
  { id: 'p-17', name: 'عطر شرقي خفيف', category: 'perfumes', price: 610, rating: 4.5, desc: 'عطر شرقي بتركيز خفيف.' },
  { id: 'p-18', name: 'عطر منعش', category: 'perfumes', price: 480, rating: 4.1, desc: 'عطر منعش للاستخدام اليومي.' },
  { id: 'p-19', name: 'بخور', category: 'perfumes', price: 150, rating: 3.8, desc: 'عبوة بخور صغيرة.' },
  { id: 'p-20', name: 'مجموعة عطور صغيرة', category: 'perfumes', price: 890, oldPrice: 1050, rating: 4.6, desc: 'ثلاث عبوات صغيرة للتجربة.' },
  { id: 'p-21', name: 'نظارة شمسية', category: 'accessories', price: 380, rating: 4.2, desc: 'نظارة شمسية بعدسة داكنة.' },
  { id: 'p-22', name: 'حزام جلد', category: 'accessories', price: 260, rating: 4.0, desc: 'حزام جلد بإبزيم بسيط.' },
  { id: 'p-23', name: 'قبعة قطن', category: 'accessories', price: 140, rating: 3.9, desc: 'قبعة قطن قابلة للتعديل.' },
  { id: 'p-24', name: 'طقم إكسسوارات', category: 'accessories', price: 520, oldPrice: 600, rating: 4.3, desc: 'طقم بسيط من عدة قطع.' },
];

export { FIXTURE_ITEMS, FIXTURE_CATEGORIES };
