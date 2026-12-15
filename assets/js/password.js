// تخزين كلمة السر: ملح عشوائي + SHA-256. ممنوع أي كلمة سر نص صريح على الجهاز.
// المسار ده للمستخدمين المحليين (وضع من غير خدمة)؛ في الإنتاج الحسابات على السيرفر.

function toHex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function passwordSalt() {
  const bytes = new Uint8Array(16);
  const crypto = globalThis.crypto;
  if (crypto && typeof crypto.getRandomValues === 'function') crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return toHex(bytes);
}

// احتياطي بسيط لو المتصفح من غير Web Crypto (مش بيحصل في الواقع: كل المتصفحات فيها).
function fallbackHash(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 = (h1 ^ code) * 16777619 >>> 0;
    h2 = (h2 + code * (i + 1)) >>> 0;
    h2 = (h2 ^ (h2 >>> 13)) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export async function hashPassword(password, salt) {
  const text = `${salt}:${String(password == null ? '' : password)}`;
  const crypto = globalThis.crypto;
  if (!crypto || !crypto.subtle || typeof TextEncoder === 'undefined') return `f1:${fallbackHash(text)}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return toHex(new Uint8Array(digest));
}

// مقارنة كلمة سر بكلمة مخزّنة (hash) — وبتفهم الصيغة القديمة النص الصريح مرة واحدة.
export async function checkPassword(entry, password) {
  const value = String(password == null ? '' : password);
  if (!entry) return false;
  if (entry.hash) return (await hashPassword(value, entry.salt || '')) === entry.hash;
  if (typeof entry.password === 'string') return entry.password === value;
  return false;
}
