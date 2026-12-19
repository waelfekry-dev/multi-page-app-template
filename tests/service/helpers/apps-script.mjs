// محاكي صغير لخدمات Apps Script عشان نشغّل apps-script/users.gs في Node ونختبره
// من غير ما نلمس الشيت الحقيقي. كل حاجة في الذاكرة: الورقة، الخصائص، الكاش، درايف.
import { createHash, createHmac, createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

class FakeRange {
  constructor(sheet, row, col, numRows, numCols) {
    this.sheet = sheet;
    this.row = row;
    this.col = col;
    this.numRows = numRows;
    this.numCols = numCols;
  }

  getValues() {
    const out = [];
    for (let i = 0; i < this.numRows; i += 1) {
      const source = this.sheet.data[this.row - 1 + i] || [];
      const line = [];
      for (let j = 0; j < this.numCols; j += 1) {
        const value = source[this.col - 1 + j];
        line.push(value === undefined ? '' : value);
      }
      out.push(line);
    }
    return out;
  }

  setValues(values) {
    values.forEach((line, i) => {
      const at = this.row - 1 + i;
      if (!this.sheet.data[at]) this.sheet.data[at] = [];
      line.forEach((value, j) => { this.sheet.data[at][this.col - 1 + j] = value; });
    });
    return this;
  }

  setValue(value) { return this.setValues([[value]]); }
  getValue() { return this.getValues()[0][0]; }
  setNumberFormat() { return this; }
}

export class FakeSheet {
  constructor(name) { this.name = name; this.data = []; }

  getLastRow() {
    let last = 0;
    this.data.forEach((row, index) => {
      if (row && row.some((cell) => cell !== '' && cell !== null && cell !== undefined)) last = index + 1;
    });
    return last;
  }

  getLastColumn() {
    return this.data.reduce((max, row) => Math.max(max, row ? row.length : 0), 0);
  }

  getRange(row, col, numRows = 1, numCols = 1) { return new FakeRange(this, row, col, numRows, numCols); }
  appendRow(values) { this.data.push(values.slice()); }
  deleteRow(index) { this.data.splice(index - 1, 1); }
}

export class FakeBook {
  constructor() { this.sheets = new Map(); }

  getSheetByName(name) { return this.sheets.get(name) || null; }
  insertSheet(name) { const sheet = new FakeSheet(name); this.sheets.set(name, sheet); return sheet; }
  seed(name, rows) { const sheet = this.insertSheet(name); sheet.data = rows.map((row) => row.slice()); return sheet; }
}

export const CATALOG = {
  ok: true,
  data: {
    items: [
      { code: '1', name: 'إكلير', price: '15', unit: 'قطعة', available: '1' },
      { code: '2', name: 'كنافة', price: '', unit: 'كيلو', available: '1' },
      { code: '3', name: 'تورتة', price: '120.5', unit: 'قطعة', available: '0' },
    ],
    categories: [],
    offers: [],
    ads: [],
    settings: { delivery_fee: '20' },
  },
};

const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export function pngDataUrl(extra = 0) {
  const padding = extra ? 'A'.repeat(extra) : '';
  return `data:image/png;base64,${PNG_BASE64}${padding}`;
}

export function loadService(options = {}) {
  const book = options.book || new FakeBook();
  const properties = new Map(Object.entries(options.properties || {}));
  const cache = new Map();
  const createdFiles = [];
  const shares = [];
  const logs = [];
  const fetchCalls = [];

  const SpreadsheetApp = {
    flush() {},
    getActiveSpreadsheet() { throw new Error('not bound'); },
    openById(id) {
      if (id !== '17IAsALyEN1lth5oSQzo8CnSUtIaGtMm2oMMUGnIvZlw') throw new Error('unknown spreadsheet');
      return book;
    },
  };

  const PropertiesService = {
    getScriptProperties() {
      return {
        getProperty(key) { return properties.has(key) ? properties.get(key) : null; },
        setProperty(key, value) { properties.set(key, String(value)); },
        deleteProperty(key) { properties.delete(key); },
        getKeys() { return [...properties.keys()]; },
      };
    },
  };

  const CacheService = {
    getScriptCache() {
      return {
        get(key) { return cache.has(key) ? cache.get(key) : null; },
        put(key, value) { cache.set(key, String(value)); },
        remove(key) { cache.delete(key); },
      };
    },
  };

  const Utilities = {
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    Charset: { UTF_8: 'UTF_8' },
    computeDigest(algorithm, value) {
      const digest = createHash('sha256').update(String(value), 'utf8').digest();
      const out = [...digest].map((byte) => (byte > 127 ? byte - 256 : byte));
      Object.defineProperty(out, '__platformBytes', { value: true, enumerable: false });
      return out;
    },
    getUuid() { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, () => Math.floor(Math.random() * 16).toString(16)); },
    // توقيع RS256 (زي المنصة): بيستخدم مفتاح حساب الخدمة نفسه.
    computeRsaSha256Signature(value, key) {
      const signer = createSign('RSA-SHA256');
      signer.update(String(value));
      const digest = signer.sign(String(key));
      return [...digest].map((byte) => (byte > 127 ? byte - 256 : byte));
    },
    base64Encode(value) {
      const buffer = typeof value === 'string'
        ? Buffer.from(value, 'utf8')
        : Buffer.from((value || []).map((byte) => (byte < 0 ? byte + 256 : byte)));
      return buffer.toString('base64');
    },
    base64EncodeWebSafe(value) {
      const buffer = typeof value === 'string'
        ? Buffer.from(value, 'utf8')
        : Buffer.from((value || []).map((byte) => (byte < 0 ? byte + 256 : byte)));
      return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
    },
    // HMAC-SHA256: المنصة الحقيقية بترفض أي مصفوفة أرقام عادية (number[]) —
    // بتقبل نصوص أو Byte[] راجعة من دوالها هي بس. المحاكي بيقلّدها بالظبط
    // عشان الاختبار يفشل هنا بدل ما يفشل على الخدمة الحقيقية.
    // PBKDF2 المعياري بيمر من هنا: بياخد Byte[] (زي المنصة الحقيقية في overload ده).
    MacAlgorithm: { HMAC_SHA_256: 'HMAC_SHA_256', HMAC_SHA_1: 'HMAC_SHA_1' },
    computeHmacSignature(algorithm, value, key) {
      const toBuffer = (input) => {
        if (typeof input === 'string') return Buffer.from(input, 'utf8');
        return Buffer.from((input || []).map((byte) => (byte < 0 ? byte + 256 : byte)));
      };
      const digest = createHmac('sha256', toBuffer(key)).update(toBuffer(value)).digest();
      return [...digest].map((byte) => (byte > 127 ? byte - 256 : byte));
    },
    newBlob(text) {
      const str = String(text == null ? '' : text);
      return { getBytes: () => [...Buffer.from(str, 'utf8')].map((b) => (b > 127 ? b - 256 : b)) };
    },
    computeHmacSha256Signature(value, key) {
      const looksLikePlainArray = (input) => Array.isArray(input) && !input.__platformBytes;
      if (looksLikePlainArray(value) || looksLikePlainArray(key)) {
        throw new Error('The parameters (number[],String) don\'t match the method signature for Utilities.computeHmacSha256Signature.');
      }
      const toBuffer = (input) => {
        if (typeof input === 'string') return Buffer.from(input, 'utf8');
        return Buffer.from((input || []).map((byte) => (byte < 0 ? byte + 256 : byte)));
      };
      const digest = createHmac('sha256', toBuffer(key)).update(toBuffer(value)).digest();
      const out = [...digest].map((byte) => (byte > 127 ? byte - 256 : byte));
      Object.defineProperty(out, '__platformBytes', { value: true, enumerable: false });
      return out;
    },
    base64Decode(text) {
      const buffer = Buffer.from(String(text), 'base64');
      if (!buffer.length) throw new Error('bad base64');
      return [...buffer].map((byte) => (byte > 127 ? byte - 256 : byte));
    },
    newBlob(bytes, mime, name) {
      return { bytes, mime, name, getBytes() { return bytes; }, getContentType() { return mime; }, getName() { return name; } };
    },
    sleep() {},
    formatDate(date, timezone, pattern) {
      const value = date instanceof Date ? date : new Date(date);
      const pad = (n) => String(n).padStart(2, '0');
      if (pattern === 'yyyy-MM-dd') {
        return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
      }
      return value.toISOString();
    },
  };

  const DriveApp = {
    Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
    Permission: { VIEW: 'VIEW' },
    getFoldersByName() {
      return { hasNext: () => false, next: () => null };
    },
    createFolder(name) {
      return {
        createFile(blob) {
          const fileId = `file-${createdFiles.length + 1}`;
          const record = { id: fileId, name: blob.name, mime: blob.mime, size: blob.bytes.length, bytes: blob.bytes, folder: name, shared: '' };
          const file = {
            name: blob.name,
            mime: blob.mime,
            getUrl() { return `https://drive.google.com/file/d/${fileId}/view`; },
            getId() { return fileId; },
            setSharing(access, permission) { record.shared = access; shares.push({ access, permission, name: blob.name }); },
            getSharingAccess() { return record.shared; },
          };
          createdFiles.push(record);
          return file;
        },
      };
    },
    // الملفات المرفوعة في الاختبارات بتترجع بمعرّفها ومجلدها عشان بوابة media.get تتفحص.
    getFileById(id) {
      const found = createdFiles.find((row) => row.id === id);
      if (!found) throw new Error('not found');
      return {
        getId() { return found.id; },
        setSharing(access, permission) { found.shared = access; shares.push({ access, permission, name: found.name }); },
        getSharingAccess() { return found.shared || ''; },
        getBlob() {
          return { getContentType: () => found.mime, getBytes: () => found.bytes };
        },
        getParents() {
          let used = false;
          return {
            hasNext: () => !used && Boolean(found.folder),
            next: () => { used = true; return { getName: () => found.folder }; },
          };
        },
      };
    },
  };

  const UrlFetchApp = {
    fetch(url, params) {
      fetchCalls.push({ url: String(url), params: params || {} });
      const target = String(url);
      // توكن حساب الخدمة (JWT → access token).
      if (target.indexOf('oauth2.googleapis.com/token') >= 0) {
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ access_token: 'test-access-token' }) };
      }
      // مسار الإرسال (خدمة إشعارات تطبيق المالك): بيرد بالكود والجسم اللي في options.relayResponses.
      if (target.indexOf('notify.example') >= 0 || target.indexOf('AKfycbxVpb5Cibw6') >= 0) {
        const next = options.relayResponses && options.relayResponses.length
          ? options.relayResponses.shift()
          : { status: 200, body: { ok: true } };
        return { getResponseCode: () => next.status, getContentText: () => JSON.stringify(next.body || {}) };
      }
      return { getResponseCode: () => 200, getContentText() { return JSON.stringify(options.catalog || CATALOG); } };
    },
  };

  const LockService = { getScriptLock() { return { waitLock() {}, releaseLock() {} }; } };

  const ContentService = {
    MimeType: { JSON: 'application/json', JAVASCRIPT: 'application/javascript' },
    createTextOutput(text) {
      return { text, setMimeType() { return this; }, getContent() { return this.text; } };
    },
  };

  const clock = { now: options.now || Date.parse('2026-12-15T12:00:00.000Z') };
  class FakeDate extends Date {
    constructor(...args) { if (args.length === 0) super(clock.now); else super(...args); }
    static now() { return clock.now; }
  }

  const context = vm.createContext({
    SpreadsheetApp, PropertiesService, CacheService, Utilities, DriveApp, UrlFetchApp,
    LockService, ContentService, console: {
      error: (...args) => logs.push(args.map((value) => (value && value.stack ? value.stack : String(value))).join(' ')),
      log: (...args) => logs.push(args.join(' ')),
    },
    Date: FakeDate,
  });

  const source = readFileSync(path.resolve(import.meta.dirname, '../../../apps-script/users.gs'), 'utf8');
  vm.runInContext(source, context, { filename: 'users.gs' });

  // مساعدي ملف تاني في نفس المشروع — بنحمّله في نفس السياق عشان يستخدم نفس الدوال.
  try {
    const assistant = readFileSync(path.resolve(import.meta.dirname, '../../../apps-script/assistant.gs'), 'utf8');
    vm.runInContext(assistant, context, { filename: 'assistant.gs' });
  } catch (err) {
    if (err && err.code !== 'ENOENT') throw err;
  }

  return { context, book, properties, cache, createdFiles, shares, logs, fetchCalls, clock, run: (fn, params) => context[fn](params) };
}

export function seedUsers(book, users) {
  const headers = ['phone', 'name', 'role', 'password_hash', 'salt', 'created_at', 'status', 'failed_attempts', 'city', 'address', 'lock_until', 'last_fail_at'];
  const rows = [headers];
  users.forEach((user) => {
    const row = new Array(headers.length).fill('');
    row[0] = user.phone;
    row[1] = user.name || 'عميل';
    row[2] = user.role || 'customer';
    row[3] = user.hash;
    row[4] = user.salt;
    row[5] = '2026-01-01T00:00:00.000Z';
    row[6] = user.status || 'active';
    row[7] = user.attempts || 0;
    rows.push(row);
  });
  return book.seed('المستخدمين', rows);
}

export function seedOrders(book, orders, options = {}) {
  const headers = options.headers || ['الكود', 'التاريخ', 'اسم العميل', 'هاتف العميل', 'المدينة', 'العنوان', 'الدفع', 'الحالة',
    'كود الصنف', 'اسم الصنف', 'سعر الصنف', 'الكمية', 'هاتف المندوب', 'اسم المندوب', 'خط سير المندوب',
    'رقم التحويل', 'رابط الإيصال', 'هاتف الحساب'];
  const rows = [headers];
  orders.forEach((order) => rows.push(order));
  return book.seed('الطلبات', rows);
}

export function seedSettings(book, map) {
  const rows = [['المفتاح', 'القيمة']];
  Object.entries(map).forEach(([key, value]) => rows.push([key, value]));
  return book.seed('الإعدادات', rows);
}
