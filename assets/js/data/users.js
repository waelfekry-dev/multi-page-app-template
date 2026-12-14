// مستخدمو التطبيق التجريبيون: الرقم والاسم والدور وكلمة السر.
// كلمات السر هنا للعرض فقط (لا يوجد تحقق حقيقي ولا خادم)، ولا تُكتب أي بيانات حقيقية.
export const DEFAULT_USERS = [
  { phone: '01000000001', name: 'عميل تجريبي', role: 'customer', password: '1234' },
  { phone: '01000000002', name: 'صاحب المحل', role: 'owner', password: '1234' },
  { phone: '01000000003', name: 'مندوب التوصيل', role: 'driver', password: '1234' },
];

export const ROLE_LABEL = { customer: 'عميل', owner: 'صاحب المحل', driver: 'مندوب' };
