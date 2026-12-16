// محرر هيدر المتجر (للمالك): نص السطر الأول والتاني، الخط، الحجم، لون كل كلمة،
// وسرعة الكتابة والموج والبريق والزخرفة — بمعاينة حية بعرض 390 قبل الحفظ.
// الرسم في المعاينة هو نفسه اللي المتجر بيرسمه (نفس الدالة)، فالشكل اللي بيتشاف هو اللي بيتنشر.
import {
  HEADER_DEFAULTS,
  HEADER_FONTS,
  HEADER_LIMITS,
  colorForWord,
  normalizeHeader,
  splitWords,
} from '../header-config.js';
import { ensureHeaderFont, renderHeaderCard } from '../header-render.js';
import { fetchHeader, readHeaderCache, saveHeader as saveHeaderRequest, writeHeaderCache } from '../data/header.js';
import { readSession, readSessionToken } from '../store.js';
import { boot, escapeHtml, toast } from '../ui.js';

const PREVIEW_WIDTH = 390;

export function isOwner(storage) {
  const session = readSession(storage);
  return Boolean(session && session.role === 'owner');
}

export function blankHeader() {
  return normalizeHeader({});
}

// قيم الفورم الحالية (بنقراها من العناصر نفسها عشان مايبقاش فيه مصدرين للحقيقة).
export function readForm(doc, base = blankHeader()) {
  const value = (selector) => {
    const field = doc.querySelector(selector);
    return field ? String(field.value || '') : '';
  };
  const checked = (selector) => {
    const field = doc.querySelector(selector);
    return Boolean(field && field.checked);
  };
  const colors = (selector) => {
    const fields = [...doc.querySelectorAll(selector)];
    return fields.map((field) => String(field.value || '').toLowerCase());
  };
  return normalizeHeader({
    line1: value('#he-line1'),
    line2: value('#he-line2'),
    line3: value('#he-line3'),
    line4: value('#he-line4'),
    line5: value('#he-line5'),
    font: value('#he-font') || base.font,
    size: value('#he-size') || base.size,
    size2: value('#he-size2'),
    size3: value('#he-size3'),
    size4: value('#he-size4'),
    size5: value('#he-size5'),
    vOffset: value('#he-voffset'),
    line1Color: value('#he-c1') || base.line1Color,
    line2Color: value('#he-c2') || base.line2Color,
    line3Color: value('#he-c3') || base.line3Color,
    line4Color: value('#he-c4') || base.line4Color,
    line5Color: value('#he-c5') || base.line5Color,
    line1Colors: colors('#he-words1 input[type="color"]').join(','),
    line2Colors: colors('#he-words2 input[type="color"]').join(','),
    line3Colors: colors('#he-words3 input[type="color"]').join(','),
    line4Colors: colors('#he-words4 input[type="color"]').join(','),
    line5Colors: colors('#he-words5 input[type="color"]').join(','),
    stickerCustom: value('#he-stk1'),
    stickerCustom2: value('#he-stk2'),
    stickerCustom3: value('#he-stk3'),
    stickerCustomSize: value('#he-stk-size') || base.stickerCustomSize,
    bgMedia: value('#he-bg-media'),
    bgMediaType: value('#he-bg-media-type') || base.bgMediaType,
    extraMedia: value('#he-extra-media'),
    extraMediaType: value('#he-extra-media-type') || base.extraMediaType,
    typing: checked('#he-typing'),
    speed: value('#he-speed') || base.speed,
    wave: checked('#he-wave'),
    sparkle: checked('#he-sparkle'),
    ornament: checked('#he-ornament'),
  });
}

export function fillForm(doc, config) {
  const value = normalizeHeader(config);
  const set = (selector, next) => {
    const field = doc.querySelector(selector);
    if (field) field.value = next;
  };
  set('#he-font', value.font);
  set('#he-line1', value.line1);
  set('#he-line2', value.line2);
  set('#he-line3', value.line3);
  set('#he-line4', value.line4);
  set('#he-line5', value.line5);
  set('#he-size', String(value.size));
  set('#he-size2', value.size2 == null ? '' : String(value.size2));
  set('#he-size3', value.size3 == null ? '' : String(value.size3));
  set('#he-size4', value.size4 == null ? '' : String(value.size4));
  set('#he-size5', value.size5 == null ? '' : String(value.size5));
  set('#he-voffset', String(value.vOffset));
  set('#he-c1', value.line1Color);
  set('#he-c2', value.line2Color);
  set('#he-c3', value.line3Color);
  set('#he-c4', value.line4Color);
  set('#he-c5', value.line5Color);
  set('#he-stk1', value.stickerCustom);
  set('#he-stk2', value.stickerCustom2);
  set('#he-stk3', value.stickerCustom3);
  set('#he-stk-size', String(value.stickerCustomSize));
  set('#he-bg-media', value.bgMedia);
  set('#he-bg-media-type', value.bgMediaType);
  set('#he-extra-media', value.extraMedia);
  set('#he-extra-media-type', value.extraMediaType);
  set('#he-speed', String(value.speed));
  const check = (selector, on) => {
    const field = doc.querySelector(selector);
    if (field) field.checked = Boolean(on);
  };
  check('#he-typing', value.typing);
  check('#he-wave', value.wave);
  check('#he-sparkle', value.sparkle);
  check('#he-ornament', value.ornament);
  return value;
}

// أزرار الخطوط: كل خط مكتوب بخطه هو، عشان يبان شكله قبل ما يختاره.
export function renderFonts(doc, activeKey) {
  const box = doc.querySelector('#he-fonts');
  if (!box) return 0;
  const field = doc.querySelector('#he-font');
  if (field) field.value = activeKey;
  box.innerHTML = HEADER_FONTS.map((font) => `<button type="button" class="he-font${font.key === activeKey ? ' is-on' : ''}" data-action="pickFont" data-font="${escapeHtml(font.key)}" style="font-family:'${escapeHtml(font.family)}','Noto Sans Arabic',sans-serif" aria-pressed="${font.key === activeKey}">${escapeHtml(font.label)}</button>`).join('');
  return HEADER_FONTS.length;
}

// لون كل كلمة: مربع لون تحت كل كلمة في السطرين.
export function renderWordColors(doc, config) {
  const build = (selector, line, colors, baseColor, lineKey) => {
    const box = doc.querySelector(selector);
    if (!box) return 0;
    const words = splitWords(line);
    box.innerHTML = words.map((word, index) => {
      const color = colorForWord(colors, baseColor, index);
      return `<label class="he-word"><input type="color" value="${escapeHtml(color)}" data-line="${lineKey}" data-index="${index}" aria-label="لون كلمة ${escapeHtml(word)}"><b>${escapeHtml(word)}</b></label>`;
    }).join('');
    return words.length;
  };
  const value = normalizeHeader(config);
  const first = build('#he-words1', value.line1, value.line1Colors, value.line1Color, '1');
  const second = build('#he-words2', value.line2, value.line2Colors, value.line2Color, '2');
  const third = build('#he-words3', value.line3, value.line3Colors, value.line3Color, '3');
  const fourth = build('#he-words4', value.line4, value.line4Colors, value.line4Color, '4');
  const fifth = build('#he-words5', value.line5, value.line5Colors, value.line5Color, '5');
  return first + second + third + fourth + fifth;
}

// المعاينة: كارت الهيدر الحقيقي جوه إطار بعرض 390، مصغّر لو الشاشة أضيق.
export function renderPreview(doc, config) {
  const host = doc.querySelector('#he-preview');
  if (!host) return null;
  const card = renderHeaderCard(doc, config);
  host.innerHTML = '';
  host.appendChild(card);
  ensureHeaderFont(doc, normalizeHeader(config));
  scalePreview(doc);
  return card;
}

export function scalePreview(doc) {
  const wrap = doc.querySelector('.he-preview-wrap');
  const phone = doc.querySelector('.he-phone');
  if (!wrap || !phone) return 1;
  const width = Number(wrap.clientWidth) || PREVIEW_WIDTH;
  const scale = Math.min(1, width / PREVIEW_WIDTH);
  phone.style.transform = scale < 1 ? `scale(${scale})` : '';
  // الإطار المصغّر بياخد ارتفاع الكارت بعد التصغير، عشان ميتقصّش ولا يسيب فراغ تحته.
  if (scale < 1) {
    const card = phone.firstElementChild;
    const height = card ? card.offsetHeight : 0;
    wrap.style.height = height ? `${Math.round(height * scale)}px` : '';
  } else {
    wrap.style.height = '';
  }
  return scale;
}

export function status(doc, message, kind = '') {
  const box = doc.querySelector('#he-status');
  if (!box) return false;
  box.textContent = message;
  box.className = `he-status${kind ? ` ${kind}` : ''}`;
  return true;
}

export function refresh(doc, base = blankHeader()) {
  const state = readForm(doc, base);
  renderWordColors(doc, state);
  renderPreview(doc, state);
  const sizeOut = doc.querySelector('#he-size-out');
  if (sizeOut) sizeOut.textContent = `${state.size}px`;
  const vOut = doc.querySelector('#he-voffset-out');
  if (vOut) vOut.textContent = `${state.vOffset}px`;
  const stkOut = doc.querySelector('#he-stk-size-out');
  if (stkOut) stkOut.textContent = `${state.stickerCustomSize}px`;
  const speedOut = doc.querySelector('#he-speed-out');
  if (speedOut) speedOut.textContent = `${state.speed} مللي/حرف`;
  return state;
}

export function pickFont(doc, key, base = blankHeader()) {
  const next = normalizeHeader({ ...readForm(doc, base), font: key });
  renderFonts(doc, next.font);
  return refresh(doc, next);
}

// الحفظ: بيتبعت للخدمة بتوكن المالك، وبعد النجاح الكاش المحلي بيتحدّث
// فالمتجر على نفس الجهاز بيعرض الهيدر الجديد فورًا.
export async function save(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const session = readSession(storage);
  if (!session || session.role !== 'owner') {
    status(doc, 'الصفحة دي للمالك بس. سجّل دخول بحساب المالك الأول.', 'err');
    return { ok: false, code: 'owner' };
  }
  const token = readSessionToken(storage);
  if (!token) {
    status(doc, 'الجلسة انتهت. سجّل دخول تاني وبعدها احفظ.', 'err');
    return { ok: false, code: 'session' };
  }
  const state = readForm(doc);
  status(doc, 'بيتحفظ…');
  const result = await saveHeaderRequest(state, token, { storage, fetchImpl: env.fetchImpl });
  if (!result.ok) {
    status(doc, result.error || 'الحفظ ما تمّش. جرّب تاني.', 'err');
    return result;
  }
  fillForm(doc, result.config);
  refresh(doc, result.config);
  status(doc, '✓ اتحفظ، والمتجر هيعرض الشكل ده على طول.', 'ok');
  toast(doc, 'اتحفظ');
  return result;
}

export async function load(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const cached = readHeaderCache(storage);
  const first = fillForm(doc, cached ? cached.values : blankHeader());
  renderFonts(doc, first.font);
  refresh(doc, first);
  const fetchImpl = env.fetchImpl
    || (doc.defaultView && typeof doc.defaultView.fetch === 'function' ? doc.defaultView.fetch.bind(doc.defaultView) : null);
  if (!fetchImpl) return { ok: true, cached: Boolean(cached), config: first };
  const result = await fetchHeader({ storage, fetchImpl });
  if (!result.ok) {
    status(doc, 'مقدرتش أجيب الإعدادات من السيرفر دلوقتي — دي آخر نسخة محفوظة على الجهاز.', 'err');
    return { ok: false, config: first };
  }
  writeHeaderCache(storage, result.values);
  const next = fillForm(doc, result.values);
  renderFonts(doc, next.font);
  refresh(doc, next);
  return { ok: true, config: next };
}

// «رجّع التصميم الحالي»: بيفضّي النص في الفورم بس — الحفظ هو اللي بيغيّر المتجر.
export function resetHeader(doc = globalThis.document) {
  ['#he-line1', '#he-line2', '#he-line3', '#he-line4', '#he-line5'].forEach((selector) => {
    const field = doc.querySelector(selector);
    if (field) field.value = '';
  });
  const state = refresh(doc);
  status(doc, 'النص اتشال من الفورم. دوس «حفظ» عشان المتجر يرجع للتصميم الحالي.', 'ok');
  return state;
}

// «لون واحد لكل الكلمات»: بيرجّع ألوان الكلمات للون السطر.
export function sameColor(doc = globalThis.document) {
  const base = readForm(doc);
  const pairs = [
    ['#he-words1', base.line1Color],
    ['#he-words2', base.line2Color],
    ['#he-words3', base.line3Color],
    ['#he-words4', base.line4Color],
    ['#he-words5', base.line5Color],
  ];
  pairs.forEach(([selector, color]) => {
    [...doc.querySelectorAll(`${selector} input[type="color"]`)]
      .forEach((field) => { field.value = color; });
  });
  const state = refresh(doc, base);
  status(doc, 'كل الكلمات بقت بلون السطر. دوس «حفظ» عشان يثبت.', 'ok');
  return state;
}

// «امسح الملصق»: بيفضّي الصورة المرفوعة من الفورم (الحفظ هو اللي بيشيلها من المتجر).
export function clearSticker(doc, targetId) {
  const field = doc.querySelector(`#${targetId}`);
  if (field) field.value = '';
  const file = doc.querySelector(`#${targetId}-file`);
  if (file) file.value = '';
  const state = refresh(doc);
  status(doc, 'الملصق اتشال من الفورم. دوس «حفظ» عشان يختفي من المتجر.', 'ok');
  return state;
}

// قراءة صورة من تليفون المالك كـData URL وتخزينها في الحقل المخفي (الخدمة بترفعها درايف وقت الحفظ).
export function readStickerFile(doc, input) {
  const target = input && input.id ? input.id.replace(/-file$/, '') : '';
  const file = input && input.files ? input.files[0] : null;
  if (!target || !file) return Promise.resolve(null);
  const view = doc.defaultView || globalThis;
  if (typeof view.FileReader !== 'function') return Promise.resolve(null);
  return new Promise((resolve) => {
    const reader = new view.FileReader();
    reader.onload = () => {
      const field = doc.querySelector(`#${target}`);
      if (field) field.value = String(reader.result || '');
      resolve(refresh(doc));
    };
    reader.onerror = () => {
      status(doc, 'مقدرتش أقرا الصورة دي. جرّب صورة تانية.', 'err');
      resolve(null);
    };
    reader.readAsDataURL(file);
  });
}

// اسم الإجراء اللي في الصفحة (data-action="saveHeader") بيفضل زي ما هو، والدالة هنا.
export async function saveHeader(env = {}) {
  return save(env);
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  boot(doc, storage, 'header-editor', { catalog: false, rail: false, storeHeader: false });
  const owner = isOwner(storage);
  const form = doc.querySelector('#he-form');
  const guard = doc.querySelector('#he-guard');
  if (form) form.hidden = !owner;
  if (guard) guard.hidden = owner;
  if (!owner) return { ok: true, owner: false };
  await load({ document: doc, storage, fetchImpl: env.fetchImpl });
  doc.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'pickFont') {
      pickFont(doc, button.dataset.font);
    } else if (action === 'saveHeader') {
      saveHeader({ document: doc, storage, fetchImpl: env.fetchImpl });
    } else if (action === 'resetHeader') {
      resetHeader(doc);
    } else if (action === 'sameColor') {
      sameColor(doc);
    } else if (action === 'clearSticker') {
      clearSticker(doc, button.dataset.target);
    }
  });
  const onInput = (event) => {
    const target = event.target;
    if (!target || !target.closest || !target.closest('#he-form')) return;
    if (target.id === 'he-line1' || target.id === 'he-line2' || target.id === 'he-line3'
      || target.id === 'he-line4' || target.id === 'he-line5') {
      const state = refresh(doc);
      renderFonts(doc, state.font);
      return;
    }
    if (target.type === 'file' && target.id && target.id.endsWith('-file')) {
      readStickerFile(doc, target);
      return;
    }
    if (target.type === 'color' && target.dataset && target.dataset.line) {
      // لون كلمة: بنحتفظ بألوان الكلمات التانية زي ما هي.
      refresh(doc);
      return;
    }
    refresh(doc);
  };
  doc.addEventListener('input', onInput);
  doc.addEventListener('change', onInput);
  if (doc.defaultView && typeof doc.defaultView.addEventListener === 'function') {
    doc.defaultView.addEventListener('resize', () => scalePreview(doc));
  }
  return { ok: true, owner: true };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__ && window.document.body?.dataset?.page === 'header-editor') init();
