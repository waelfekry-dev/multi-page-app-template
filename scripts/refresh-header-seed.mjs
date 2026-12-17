// تحديث نسخة الهيدر المحفوظة (assets/data/header-seed.json) من خدمة المستخدمين.
// الملف ده بيخلي البانر يظهر من أول لحظة حتى على نت ضعيف أو أول زيارة من غير كاش.
// التشغيل: node scripts/refresh-header-seed.mjs
import { writeFile } from 'node:fs/promises';
import { USERS_URL } from '../assets/js/config.js';

const response = await fetch(`${USERS_URL}?action=header.get`, { method: 'GET' });
if (!response.ok) throw new Error(`خدمة المستخدمين رجّعت ${response.status}`);
const payload = await response.json();
const header = payload && payload.header;
if (!header || typeof header !== 'object') throw new Error('رد الهيدر غير مفهوم');
const hasImage = Boolean(String(header.header_bg_image || '').trim());
const hasText = ['1', '2', '3', '4', '5'].some((n) => String(header[`header_line${n}`] || '').replace(/[\u200b-\u200d\ufeff]/g, '').trim());
if (!hasImage && !hasText) throw new Error('الهيدر فاضي (مفيش صورة ولا نص) — مش هنكتب نسخة فاضية');
await writeFile(new URL('../assets/data/header-seed.json', import.meta.url), `${JSON.stringify({ header, savedAt: new Date().toISOString() })}\n`, 'utf8');
console.log(`اتحدّثت نسخة الهيدر: صورة=${hasImage} نص=${hasText}`);
