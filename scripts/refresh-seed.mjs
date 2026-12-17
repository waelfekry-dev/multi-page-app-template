// تحديث نسخة النشر المحفوظة (assets/data/catalog-seed.json) من كتالوج الخدمة الحي.
// الملف ده هو أول حاجة المتجر بيرسمها قبل ما الشبكة ترد، فلو أسعاره فاضية
// العميل بيشوف «عند الطلب» في كل صنف لحد ما الصفحة تتحدّث.
// التشغيل: node scripts/refresh-seed.mjs
import { writeFile } from 'node:fs/promises';
import { DATA } from '../assets/js/config.js';

const url = `${DATA.catalog}${DATA.catalog.indexOf('?') >= 0 ? '&' : '?'}action=public.catalog`;
const response = await fetch(url, { method: 'GET' });
if (!response.ok) throw new Error(`الكتالوج رجّع ${response.status}`);
const payload = await response.json();
if (!payload || payload.ok !== true || !payload.data) throw new Error('رد الكتالوج غير مفهوم');
const items = payload.data.items || [];
const priced = items.filter((item) => String(item.price == null ? '' : item.price).trim() !== '').length;
if (!items.length) throw new Error('الكتالوج فاضي — مش هنكتب ملف من غير أصناف');
if (priced === 0) throw new Error('مفيش ولا صنف بسعر — مش هنكتب نسخة كلها «عند الطلب»');
const text = JSON.stringify(payload);
await writeFile(new URL('../assets/data/catalog-seed.json', import.meta.url), `${text}\n`, 'utf8');
console.log(`اتحدّثت نسخة النشر: ${items.length} صنف، ${priced} منهم بسعر، و${(payload.data.offers || []).length} عرض.`);
