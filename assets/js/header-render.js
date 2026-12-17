// رسم هيدر المتجر من الإعدادات: نفس الدالة بتستخدمها الصفحة الرئيسية وكل الصفحات،
// وبستخدمها محرر الهيدر في المعاينة — عشان اللي بيتشاف قبل الحفظ هو اللي يظهر بعد الحفظ.
// كل الزخارف SVG محلي في الكود، ومفيش أي مكتبة أو صورة خارجية غير صورة الخلفية اللي المالك يختارها.
import {
  HEADER_ANIM_IN,
  HEADER_ANIM_LOOP,
  HEADER_ANIM_OUT,
  HEADER_DEFAULTS,
  HEADER_FONTS,
  PARTICLE_COUNTS,
  colorForWord,
  headerFont,
  headerFontLink,
  headerTextsFontLink,
  headerSticker,
  headerWeight,
  lineDirection,
  normalizeHeader,
  splitWords,
  wordTimings,
} from './header-config.js';

// إزاحة وتكبير كل سطر لوحده: transform على السطر نفسه (مش إعادة تخطيط)،
// والفاضي معناه مكانه الطبيعي و١٠٠٪. القيمة اللي بيحددها المالك بتتحول لبكسل/نسبة.
// ملاحظة: إزاحة/تكبير كل سطر واتجاه كل سطر وملاءمة الصورة (contain) لسه مش موجودة في محرر
// تطبيق المالك، فأي قيم قديمة ليها في الشيت بتتجاهل هنا لحد ما المحرر يدعمها.
function applyLineBox(element, index, config) {
  const x = config.lineX[index];
  const y = config.lineY[index];
  const scale = config.lineScale[index];
  if (x == null && y == null && scale == null) return element;
  const parts = [];
  if (x != null || y != null) parts.push(`translate(${x == null ? 0 : x}px, ${y == null ? 0 : y}px)`);
  if (scale != null) parts.push(`scale(${(scale / 100).toFixed(3)})`);
  element.style.transform = parts.join(' ');
  element.style.transformOrigin = 'center center';
  element.classList.add('hdr-line-moved');
  return element;
}

// اتجاه السطر: لاتيني بيتعرض شمال-يمين من غير قلب ترتيب الكلمات، وعربي يمين-شمال.
// ده بيحل مشكلة «Rose sweets» اللي كانت بتظهر «SWEETS ROSE» جوه هيدر rtl.
function applyDirection(element, setting, text) {
  const dir = lineDirection(setting, text);
  if (!dir) return element;
  element.setAttribute('dir', dir);
  element.classList.add(dir === 'ltr' ? 'is-ltr' : 'is-rtl');
  return element;
}

const FONT_LINK_ID = 'store-header-font';
const BG_RATIO_KEY = 'demo-app:hdr-bg-ratio';
const SPARK_POSITIONS = [[12, 22], [78, 16], [88, 68], [22, 74], [52, 8]];
const STICKER_POSITIONS = [[6, 16], [86, 10], [90, 72], [8, 76], [44, 2], [68, 88]];

function hexToRgba(hex, alpha) {
  const clean = String(hex || '').replace('#', '');
  if (clean.length !== 6) return `rgba(18, 32, 74, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// طبقة النصوص الحرة: كل نص بخطه وحجمه ولونه ومحاذاته وحركته.
export function headerTextsLayer(doc, texts = []) {
  const box = doc.createElement('div');
  box.className = 'hdr-texts';
  texts.forEach((row) => {
    const line = doc.createElement('span');
    line.className = 'hdr-text';
    line.dataset.animation = row.animation || 'none';
    line.dataset.effect = row.effect || 'none';
    line.setAttribute('dir', 'auto');
    line.style.fontFamily = `'${(HEADER_FONTS.find((font) => font.key === row.font) || HEADER_FONTS[0]).family}', system-ui, sans-serif`;
    line.style.fontSize = `${row.size}px`;
    line.style.color = row.color;
    line.style.textAlign = row.align;
    line.style.display = 'block';
    line.textContent = row.text;
    if (row.effect === 'glow') line.style.textShadow = `0 0 12px ${row.color}`;
    if (row.effect === 'shadow') line.style.textShadow = '0 3px 6px rgba(0,0,0,.45)';
    if (row.effect === 'outline') line.style.webkitTextStroke = '1px rgba(0,0,0,.45)';
    if (row.animation === 'wave') line.style.animation = 'hdrWave 3s ease-in-out infinite';
    if (row.animation === 'pulse') line.style.animation = 'hdrPulse 2.2s ease-in-out infinite';
    if (row.animation === 'slide') line.style.animation = 'hdrRise .9s ease-out both';
    if (row.animation === 'fade') line.style.animation = 'hdrFade 1.2s ease-in both';
    box.appendChild(line);
  });
  return box;
}

export function headerStyleText(config) {
  const value = normalizeHeader(config);
  const font = headerFont(value.font);
  const weight = headerWeight(value.weight);
  const alpha = Math.min(1, Math.max(0, value.bubbleAlpha / 100));
  const overlay = Math.min(0.95, Math.max(0, value.bgOverlay / 100));
  const parts = [
    `--hdr-font: "${font.family}", "Noto Sans Arabic", system-ui, sans-serif`,
    `--hdr-size: ${value.size}px`,
    `--hdr-c2: ${value.line2Color}`,
    `--hdr-c3: ${value.line3Color}`,
    `--hdr-c4: ${value.line4Color}`,
    `--hdr-c5: ${value.line5Color}`,
    `--hdr-v-offset: ${value.vOffset}px`,
    `--hdr-weight: ${weight.value}`,
    `--hdr-ls: ${value.letterSpacing}px`,
    `--hdr-op: ${value.opacity / 100}`,
    `--hdr-bubble-bg: ${hexToRgba(value.bubbleColor, alpha)}`,
    `--hdr-frame-w: ${value.frameWidth}px`,
    `--hdr-frame-c: ${value.frameColor}`,
    `--hdr-shadow: ${value.shadowOffset}px ${value.shadowOffset}px ${Math.max(2, value.shadowOffset * 2)}px ${value.shadowColor}`,
    `--hdr-ov: ${overlay}`,
    `--hdr-bg-color: ${value.bgColor || 'transparent'}`,
    `--hdr-extra-size: ${value.extraSize}px`,
    `--hdr-neon: ${value.neonColor}`,
    `--hdr-hl: ${value.highlightColor}`,
    `--hdr-blend: ${value.blend / 100}`,
    `--hdr-pt-size: ${value.particlesSize}px`,
    `--hdr-pt-color: ${value.particlesColor || 'currentColor'}`,
    `--hdr-stk-size: ${value.stickerCustomSize}px`,
    `--hdr-text-x: ${value.textX}px`,
    // ملاءمة الصورة من إعداد المالك نفسه: cover يغطي، contain يظهر الصورة كاملة.
    // زمان كانت مثبتة cover هنا، فالإعداد في المحرر ما كانش بيفرق حاجة.
    `--hdr-bg-fit: ${value.bgFit === 'cover' ? 'cover' : 'contain'}`,
  ];
  if (value.bgImage) parts.push(`--hdr-bg-img: url("${value.bgImage}")`);
  // خلفية وسائط (صورة/GIF): بتتحط كخلفية CSS، والفيديو ليه عنصر <video> في الكارت.
  if (value.bgMedia && value.bgMediaType !== 'video') parts.push(`--hdr-bg-media: url("${value.bgMedia}")`);
  // مقاسات السطور ٢–٥: بتتحط بس لو المالك حددها؛ غير كده CSS بيحسبها نسبةً من حجم السطر الأول.
  if (value.size2 != null) parts.push(`--hdr-size2: ${value.size2}px`);
  if (value.size3 != null) parts.push(`--hdr-size3: ${value.size3}px`);
  if (value.size4 != null) parts.push(`--hdr-size4: ${value.size4}px`);
  if (value.size5 != null) parts.push(`--hdr-size5: ${value.size5}px`);
  return `${parts.join('; ')};`;
}

// لينك الخط: خط واحد بس (اللي اتختار)، وبيتحمّل مرة واحدة للصفحة.
// لو الإعدادات رجعت للتصميم الحالي، اللينك بيتشال عشان مفيش تحميل زيادة على العميل.
export function ensureHeaderFont(doc, config = {}) {
  if (!doc || !doc.head) return '';
  const existing = doc.getElementById(FONT_LINK_ID);
  const value = normalizeHeader(config);
  if (!value.enabled) {
    if (existing) existing.remove();
    return '';
  }
  // النصوص الحرة ممكن تستخدم أكتر من خط: بنحمّل خطوطها كلها.
  const href = (value.texts && value.texts.length ? headerTextsFontLink(value.texts) : '') || headerFontLink(value);
  if (!existing) {
    const link = doc.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = href;
    doc.head.appendChild(link);
    return href;
  }
  if (existing.getAttribute('href') !== href) existing.setAttribute('href', href);
  return href;
}

// حركات الكلمة: لمعة / كتابة حرف حرف / موجة / ظهور من تحت / اهتزاز / تلاشي.
// كل واحدة ليها سرعتها، والترتيب هنا هو ترتيب الأولوية لو أكتر من حركة بتغيّر نفس الخاصية.
export function wordAnimations(config, timing) {
  const value = normalizeHeader(config);
  const list = [];
  // حركة الدخول: مرة واحدة، بمدة وتأخير من الإعدادات.
  if (value.animIn !== 'none') {
    list.push(`hdrIn-${value.animIn} ${value.animInMs}ms cubic-bezier(.2,.9,.25,1.05) ${value.animInDelay}ms both`);
  }
  // حركة الخروج: بتشتغل بعد الدخول ووقفة قصيرة، وبتلف رايحة جاية عشان الهيدر يفضل ظاهر.
  if (value.animOut !== 'none') {
    const start = value.animInDelay + value.animInMs + 1200 + value.animOutDelay;
    list.push(`hdrOut-${value.animOut} ${value.animOutMs}ms ease-in-out ${start}ms infinite alternate`);
  }
  // لوبين ممكن يشتغلوا مع بعض.
  // الماركي بيتحرك على صندوق النص كله (مش على كل كلمة)، فمش بيدخل في قايمة الكلمة.
  if (value.animLoop !== 'none' && value.animLoop !== 'marquee') {
    list.push(`hdrLoop-${value.animLoop} ${value.animLoopMs}ms ease-in-out ${value.animLoopDelay}ms infinite`);
  }
  if (value.animLoop2 !== 'none' && value.animLoop2 !== 'marquee') {
    list.push(`hdrLoop-${value.animLoop2} ${value.animLoop2Ms}ms ease-in-out ${value.animLoopDelay}ms infinite`);
  }
  if (value.sparkle) list.push(`brandSheen ${value.sparkleSpeed}ms linear infinite`);
  if (value.typing) list.push(`wordType ${timing.typing}ms steps(${timing.letters}) ${timing.start}ms both`);
  if (value.rise) list.push(`hdrRise ${value.riseSpeed}ms ease-out ${timing.start}ms both`);
  if (value.shake) list.push(`hdrShake ${value.shakeSpeed}ms ease-in-out ${timing.start}ms infinite`);
  if (value.fade) list.push(`hdrFade ${value.fadeSpeed}ms ease-in-out ${timing.waveStart}ms infinite`);
  if (value.wave) list.push(`seaWave ${value.waveSpeed}ms ease-in-out ${timing.waveStart}ms infinite`);
  return list;
}

function wordSpan(doc, word, index, timing, color, className, config) {
  const span = doc.createElement('span');
  span.className = className;
  span.textContent = word;
  span.style.setProperty('--i', String(index));
  span.style.setProperty('--n', String(timing.letters));
  span.style.setProperty('--wc', color);
  span.style.setProperty('--type', `${timing.typing}ms`);
  span.style.setProperty('--td', `${timing.start}ms`);
  span.style.setProperty('--td2', `${timing.waveStart}ms`);
  const animations = wordAnimations(config, timing);
  if (animations.length) span.style.animation = animations.join(', ');
  return span;
}

function wordsOf(doc, text, colors, baseColor, config, className, animated) {
  const words = splitWords(text);
  const timings = wordTimings(words, config.typingSpeed);
  return words.map((word, index) => wordSpan(
    doc,
    word,
    index,
    timings[index],
    colorForWord(colors, baseColor, index),
    className,
    animated ? config : { ...config, sparkle: false, typing: false, wave: false, rise: false, shake: false, fade: false },
  ));
}

// تسلسل الحركات: بيشغّل خطوة ورا خطوة بالترتيب وبيكرّر من الأول.
// أسماء الحركات هي نفسها القديمة (anim_in/anim_out/anim_loop) عشان مفيش كود جديد للحركات.
function sequenceKeyframes(name) {
  if (HEADER_ANIM_LOOP.includes(name) && name !== 'none' && name !== 'marquee') return `hdrLoop-${name}`;
  if (HEADER_ANIM_IN.includes(name) && name !== 'none') return `hdrIn-${name}`;
  if (HEADER_ANIM_OUT.includes(name) && name !== 'none') return `hdrOut-${name}`;
  return '';
}

export function playSequence(element, steps) {
  if (!element || !Array.isArray(steps) || !steps.length) return null;
  let index = 0;
  let timer = null;
  let stopped = false;
  let everConnected = false;
  const schedule = (fn, ms) => {
    const handle = setTimeout(fn, ms);
    // في الاختبارات (Node) المؤقت ده مش المفروض يخلّي العملية مستنية.
    if (handle && typeof handle.unref === 'function') handle.unref();
    return handle;
  };
  const run = () => {
    if (stopped) return;
    // بنكمل حتى لو الكارت لسه ما اتضافش للصفحة، وبنسكت بس لما يتشال منها.
    if (element.isConnected) everConnected = true;
    else if (everConnected) { stopped = true; return; }
    // التسلسل بيلعب مرة واحدة ويثبت على آخر خطوة. زمان كان بيلف على نفسه
    // (index % length)، فخطوة دخول واحدة زي slide_up:150 كانت بتتعاد كل ١٩٠ مللي
    // والنص يفضل بيرف طول الوقت بدل ما يظهر ويستقر.
    const step = steps[index];
    if (!step) { stopped = true; return; }
    index += 1;
    const frames = sequenceKeyframes(step.name);
    if (!frames) { timer = schedule(run, 0); return; }
    element.style.animation = 'none';
    void element.offsetWidth; // إعادة تشغيل الحركة من الأول
    element.style.animation = `${frames} ${step.ms}ms ease-in-out ${step.delay}ms 1 both`;
    timer = schedule(run, step.delay + step.ms + 40);
  };
  run();
  return () => { stopped = true; if (timer) clearTimeout(timer); };
}

function ornament(doc) {
  const span = doc.createElement('span');
  span.className = 'orn';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = '✦';
  return span;
}

// الزخارف حوالين النص: SVG محلي، وبيتحرك مع الموج بنفس سرعته.
function stickerLayer(doc, config) {
  if (!config.stickers.length) return null;
  const layer = doc.createElement('span');
  layer.className = 'hdr-stickers';
  layer.setAttribute('aria-hidden', 'true');
  if (config.wave) {
    layer.style.animation = `seaWave ${config.waveSpeed}ms ease-in-out infinite`;
  }
  config.stickers.forEach((key, index) => {
    const sticker = headerSticker(key);
    if (!sticker) return;
    const [left, top] = STICKER_POSITIONS[index % STICKER_POSITIONS.length];
    const box = doc.createElement('span');
    box.className = `hdr-sticker hdr-sticker--${sticker.key}`;
    box.setAttribute('style', `left:${left}%;top:${top}%;animation-delay:${index * 0.4}s`);
    box.innerHTML = `<svg viewBox="0 0 24 24" fill="${sticker.fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${sticker.path}"/></svg>`;
    layer.appendChild(box);
  });
  return layer;
}

// مؤثرات متحركة فوق الهيدر (مطر/تلج/بالونات/...): عناصر خفيفة، وكلها pointer-events:none
// فما بتعطّلش أي زرار. العدد بيتحدد من الكثافة، والسرعة والمقاس من الإعدادات.
export function particleLayer(doc, config) {
  if (!config.particles.length) return null;
  const count = PARTICLE_COUNTS[config.particlesDensity] || PARTICLE_COUNTS.medium;
  const layer = doc.createElement('span');
  layer.className = 'hdr-particles';
  layer.setAttribute('aria-hidden', 'true');
  config.particles.forEach((type) => {
    for (let index = 0; index < count; index += 1) {
      const dot = doc.createElement('i');
      dot.className = `hdr-pt hdr-pt--${type}`;
      const left = Math.round((index / count) * 100 + (index % 3) * 3);
      const delay = ((index * 7) % 20) / 10;
      const duration = Math.max(1.2, 6 - config.particlesSpeed) + ((index % 5) / 4);
      // النجوم بتلمع في مكانها، فبنوزّعها عموديًا بدل ما تتكدّس على الحافة.
      const top = type === 'stars' ? `top:${8 + ((index * 13) % 78)}%;` : '';
      dot.setAttribute('style', `${top}left:${left}%;animation-delay:${delay}s;animation-duration:${duration.toFixed(2)}s;--pt-rot:${(index * 37) % 360}deg`);
      layer.appendChild(dot);
    }
  });
  return layer;
}

// ملصقات المالك المرفوعة (حتى ٣): طبقة زخرفة فوق النص، pointer-events: none،
// ومش صورة صنف ولا رابط لصفحة صنف — مجرد ديكور بيلف مع الموج زي باقي الزخارف.
const CUSTOM_STICKER_POSITIONS = [[4, 6], [92, 10], [88, 78]];

function customStickerLayer(doc, config) {
  const items = [
    [config.stickerCustom, config.stickerCustomSize],
    [config.stickerCustom2, config.stickerCustomSize2 == null ? config.stickerCustomSize : config.stickerCustomSize2],
    [config.stickerCustom3, config.stickerCustomSize3 == null ? config.stickerCustomSize : config.stickerCustomSize3],
  ].filter(([url]) => Boolean(url));
  if (!items.length) return null;
  const layer = doc.createElement('span');
  layer.className = 'hdr-custom-stickers';
  layer.setAttribute('aria-hidden', 'true');
  items.forEach(([url, size], index) => {
    const img = doc.createElement('img');
    img.className = 'hdr-custom-sticker';
    img.src = url;
    img.alt = '';
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.setAttribute('decoding', 'async');
    // لو المصدر المباشر فشل لأي سبب، بنرجع للينك الأصلي بدل ما تظهر صورة مكسورة.
    const original = String(layer.url || '').trim();
    if (original && original !== url) img.onerror = () => { img.onerror = null; img.src = original; };
    img.setAttribute('loading', 'lazy');
    const [left, top] = CUSTOM_STICKER_POSITIONS[index % CUSTOM_STICKER_POSITIONS.length];
    img.setAttribute('style', `left:${left}%;top:${top}%;width:${size}px;height:${size}px;animation-delay:${index * 0.5}s`);
    layer.appendChild(img);
  });
  return layer;
}

// خلفية فيديو: من غير صوت، بيلف لوحده، ومش بيعطّل الصفحة (preload=metadata + poster لو فيه صورة).
function backgroundVideo(doc, config) {
  if (!config.bgMedia || config.bgMediaType !== 'video') return null;
  const video = doc.createElement('video');
  video.className = 'hdr-bg-video';
  video.src = config.bgMedia;
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.autoplay = true;
  video.playsInline = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('preload', 'metadata');
  video.setAttribute('disablepictureinpicture', '');
  video.setAttribute('aria-hidden', 'true');
  video.setAttribute('tabindex', '-1');
  if (config.bgImage) video.setAttribute('poster', config.bgImage);
  return video;
}

// نسبة صورة الخلفية: الكارت بياخد نفس نسبة الصورة، فالصورة تظهر كاملة من غير أي قص
// حتى لو ملاءمتها cover. النسبة بتتحفظ على الجهاز عشان التحميل الجاي يرسم من أول لحظة.
function fitCardToBanner(doc, config, box) {
  const url = config.bgMedia && config.bgMediaType !== 'video' ? config.bgMedia : config.bgImage;
  if (!url) return;
  let storage = null;
  try { storage = (doc.defaultView && doc.defaultView.localStorage) || null; } catch (error) { storage = null; }
  const apply = (ratio) => {
    if (!(ratio > 0)) return;
    box.style.setProperty('--hdr-bg-ar', String(ratio));
  };
  let cached = null;
  try { cached = storage ? JSON.parse(storage.getItem(BG_RATIO_KEY) || 'null') : null; } catch (error) { cached = null; }
  if (cached && cached.url === url && Number(cached.ratio) > 0) apply(Number(cached.ratio));
  const view = doc.defaultView;
  if (!view || typeof view.Image !== 'function') return;
  const probe = new view.Image();
  probe.setAttribute('referrerpolicy', 'no-referrer');
  probe.onload = () => {
    const ratio = probe.naturalWidth / probe.naturalHeight;
    if (!(ratio > 0)) return;
    apply(ratio);
    try { if (storage) storage.setItem(BG_RATIO_KEY, JSON.stringify({ url, ratio })); } catch (error) { /* الكاش اختياري */ }
  };
  probe.src = url;
}

// كارت الهيدر: السطر الأول (اسم المتجر) بكلمات ملوّنة، وتحته السطر التاني.
export function renderHeaderCard(doc, rawConfig = {}) {
  const config = normalizeHeader(rawConfig);
  // الكانفس اتشال نهائيًا من المتجر (قرار وائل): المتجر بيرسم اللي المالك رفعه —
  // صورة متحركة/فيديو (header_bg_media) أو صورة الخلفية (header_bg_image) — وبعدهم النص.
  // لو مفيش صورة ولا وسائط، بيترسم النص بس. مفيش أي مسار بيرجّع الكانفس للشاشة.
  // (دوال الكانفس لسه مصدّرة تحت عشان صفحة معاينة المحرر بتستخدمها.)
  const box = doc.createElement('div');
  box.id = 'store-line';
  box.className = 'store-line store-line--festive hdr';
  box.classList.toggle('is-sparkle', config.sparkle);
  box.classList.toggle('is-typing', config.typing);
  box.classList.toggle('is-wave', config.wave);
  box.classList.toggle('is-plain', !config.ornament);
  box.classList.toggle('has-bg', Boolean(config.bgImage) && !config.bgMedia);
  box.classList.toggle('bg-fit-cover', config.bgFit === 'cover');
  box.classList.toggle('has-bg-media', Boolean(config.bgMedia) && config.bgMediaType !== 'video');
  box.classList.toggle('has-bg-video', Boolean(config.bgMedia) && config.bgMediaType === 'video');
  box.classList.toggle('has-bgcolor', Boolean(config.bgColor) && !config.bgImage && !config.bgMedia);
  box.classList.toggle('is-neon', config.neon);
  box.classList.toggle('is-3d', config.shadow3d);
  box.classList.toggle('is-highlight', config.highlight);
  box.classList.add(`bubble-${config.bubble}`);
  if (config.extraImage) box.classList.add(`extra-${config.extraWhere}`);
  if (config.extraMedia) box.classList.add(`extra-${config.extraWhere}`);
  box.classList.add(`align-${config.align}`);
  box.setAttribute('style', headerStyleText(config));
  if (config.bgImage || (config.bgMedia && config.bgMediaType !== 'video')) fitCardToBanner(doc, config, box);
  // إزاحة الكلام بقت حشو على الكارت نفسه (مش top/left على النص): الحشو بيكبّر الكارت
  // وبيزوّد المساحة في الاتجاه اللي الكلام بيتحرك ناحيته، فالنص ما يتقطعش من أي حد.
  const basePad = { top: 12, bottom: 12, inline: 14 };
  if (config.vOffset > 0) box.style.paddingBottom = `${basePad.bottom + config.vOffset}px`;
  if (config.vOffset < 0) box.style.paddingTop = `${basePad.top + Math.abs(config.vOffset)}px`;
  if (config.textX < 0) box.style.paddingInlineStart = `${basePad.inline + Math.abs(config.textX)}px`;
  if (config.textX > 0) box.style.paddingInlineEnd = `${basePad.inline + config.textX}px`;
  if (config.direction === 'ltr') box.setAttribute('dir', 'ltr');
  if (config.opacity < 100) box.classList.add('is-faded');

  const video = backgroundVideo(doc, config);
  if (video) {
    box.appendChild(video);
    // طبقة تعتيم فوق الفيديو عشان الكلام يفضل مقروء (نسبة التعتيم من الإعدادات).
    const veil = doc.createElement('span');
    veil.className = 'hdr-bg-veil';
    veil.setAttribute('aria-hidden', 'true');
    box.appendChild(veil);
  }

  if (config.sparkle) {
    SPARK_POSITIONS.forEach(([left, top], index) => {
      const spark = doc.createElement('span');
      spark.className = 'brand-spark';
      spark.setAttribute('aria-hidden', 'true');
      spark.setAttribute('style', `left:${left}%;top:${top}%;animation-delay:${index * 0.6}s;animation-duration:${config.sparkleSpeed}ms`);
      box.appendChild(spark);
    });
  }

  const particles = particleLayer(doc, config);
  if (particles) box.appendChild(particles);

  const stickers = stickerLayer(doc, config);
  if (stickers) box.appendChild(stickers);

  const customStickers = customStickerLayer(doc, config);
  if (customStickers) box.appendChild(customStickers);

  const body = doc.createElement('span');
  body.className = 'hdr-body';
  // الإزاحة (رأسي/أفقي) بتتحرك بـtop/left، ولوحدها الكارت ما بيكبرش فالنص بيتقطع من الحد.
  // عشان كده بنضيف حشو بنفس مقدار الإزاحة في الاتجاه المقابل، فالكارت بيكبر والنص بيفضل جوّه.

  // صورة زيادة: لوجو أو صورة صنف، فوق النص أو جنبه (حجمها من الإعدادات).
  // لو فيه وسائط متحركة (GIF/فيديو) هي اللي بتتعرض بدل الصورة الثابتة.
  const extraTag = config.extraMedia
    ? (config.extraMediaType === 'video' ? 'video' : 'img')
    : (config.extraImage ? 'img' : null);
  const extra = extraTag ? doc.createElement(extraTag) : null;
  if (extra) {
    extra.className = 'hdr-extra';
    if (extraTag === 'video') {
      extra.src = config.extraMedia;
      extra.muted = true;
      extra.defaultMuted = true;
      extra.loop = true;
      extra.autoplay = true;
      extra.playsInline = true;
      extra.setAttribute('muted', '');
      extra.setAttribute('playsinline', '');
      extra.setAttribute('preload', 'metadata');
      extra.setAttribute('aria-hidden', 'true');
    } else {
      extra.src = config.extraMedia || config.extraImage;
      extra.alt = '';
    }
    extra.setAttribute('referrerpolicy', 'no-referrer');
    extra.setAttribute('decoding', 'async');
  }
  // موضع حر: لو المالك حدد إحداثيات، الصورة بتتحط في مكانها جوه الكارت مش فوق/جنب النص.
  const extraFree = Boolean(extra) && (config.extraX != null || config.extraY != null);
  if (extraFree) {
    const layer = doc.createElement('span');
    layer.className = 'hdr-extra-free';
    layer.setAttribute('aria-hidden', 'true');
    const x = config.extraX == null ? 50 : config.extraX;
    const y = config.extraY == null ? 50 : config.extraY;
    layer.setAttribute('style', `left:${x}%;top:${y}%`);
    layer.appendChild(extra);
    box.appendChild(layer);
  } else if (extra && config.extraWhere === 'above') {
    body.appendChild(extra);
  }
  const textBox = extra && !extraFree && config.extraWhere === 'beside' ? doc.createElement('span') : body;
  if (textBox !== body) {
    textBox.className = 'hdr-text';
    body.appendChild(extra);
    body.appendChild(textBox);
  }

  // نصوص الهيدر الحرة: لو المالك ضاف نصوص في المحرر، هي اللي بتترسم بالترتيب
  // وبإعداداتها، والسطور القديمة بتفضل احتياطي لما الحقل يكون فاضي.
  if (Array.isArray(config.texts) && config.texts.length) {
    textBox.appendChild(headerTextsLayer(doc, config.texts));
  } else if (config.line1) {
    const title = doc.createElement('span');
    title.className = 'store-title';
    if (config.ornament) title.appendChild(ornament(doc));
    applyDirection(title, 'auto', config.line1);
    const name = doc.createElement('span');
    name.className = 'store-name hdr-line1';
    wordsOf(doc, config.line1, config.line1Colors, config.line1Color, config, 'w', true)
      .forEach((span) => name.appendChild(span));
    title.appendChild(name);
    if (config.ornament) title.appendChild(ornament(doc));
    textBox.appendChild(title);
  }

  // السطور من التاني للخامس: ثابتة (من غير حركة) عشان تفضل مقروءة، وبس ألوانها ومقاسها بيتغيروا.
  const extraLines = (!Array.isArray(config.texts) || !config.texts.length) ? [
    [config.line2, config.line2Colors, config.line2Color, 'hdr-line2', 'w2', config.line2Dir, 1],
    [config.line3, config.line3Colors, config.line3Color, 'hdr-line3', 'w3', config.line3Dir, 2],
    [config.line4, config.line4Colors, config.line4Color, 'hdr-line4', 'w4', config.line4Dir, 3],
    [config.line5, config.line5Colors, config.line5Color, 'hdr-line5', 'w5', config.line5Dir, 4],
  ] : [];
  extraLines.forEach(([text, colors, color, className, wordClass, dir, lineIndex]) => {
    if (!text) return;
    const line = doc.createElement('span');
    line.className = className;
    applyDirection(line, 'auto', text);
    wordsOf(doc, text, colors, color, config, wordClass, false).forEach((span) => line.appendChild(span));
    textBox.appendChild(line);
  });

  // تسلسل الحركات: لو موجود هو الأساس، والحركات القديمة تفضل شغالة لو مش موجود.
  if (config.animSequence.length) {
    playSequence(body, config.animSequence);
  }
  // الماركي: النص بيمشي أفقي بسرعة البكسل/ثانية المختارة.
  const marquee = !config.animSequence.length && [config.animLoop, config.animLoop2].includes('marquee');
  if (marquee) {
    const duration = Math.max(1200, Math.round((390 / Math.max(10, config.marqueeSpeed)) * 1000));
    body.style.animation = `hdrMarquee-${config.marqueeDir} ${duration}ms linear infinite`;
  }
  box.appendChild(body);
  // من غير أي سطر نص: الكارت بيفضل (عشان البانر يبان) بس كتلة النص بتتشال،
  // عشان ما تسيبش حشو فاضي ولا مساحة زيادة في نص الكارت.
  const hasFreeTexts = Array.isArray(config.texts) && config.texts.length > 0;
  if (!hasFreeTexts && !config.line1 && !config.line2 && !config.line3 && !config.line4 && !config.line5 && !extra) {
    body.remove();
  }
  // صورة الخلفية اللي المالك بيستخدمها كلوجو: النص ما يقعدش فوقها.
  // الصورة بتتزح ناحية بداية السطر، ومنطقة النص بتبدأ بعد عرض اللوجو الفعلي،
  // والسطر الأول بيرسم بلونه السادة (مش جراديينت) عشان ما يبهتش على الصورة.
  if (config.bgImage && !config.bgMedia) {
    box.classList.add('hdr-solid-l1');
    try {
      const ImageCtor = doc.defaultView && doc.defaultView.Image;
      if (ImageCtor) {
        const probe = new ImageCtor();
        probe.onload = function measureLogo() {
          try {
            const rect = box.getBoundingClientRect();
            const aspect = probe.naturalWidth && probe.naturalHeight ? probe.naturalWidth / probe.naturalHeight : 1;
            // اللوجو ما ياخدش أكتر من ٤٢٪ من عرض الكارت، عشان النص يبقى عنده مساحة سطر كامل.
            const logoW = Math.max(48, Math.min(rect.width * 0.42, rect.height * aspect));
            box.style.setProperty('--hdr-logo-w', `${Math.round(logoW)}px`);
          } catch (error) { /* القياس اختياري، والافتراضي في CSS كفاية */ }
        };
        probe.src = config.bgImage;
      }
    } catch (error) { /* ignore */ }
  }

  return box;
}

export { HEADER_DEFAULTS };

/* ===== كانفس الهيدر الحر =====
   المالك بيرتّب العناصر في محرر كانفس (تطبيق المالك)، وبيتخزن JSON في حقل
   header_canvas. القواعد: كانفس نسبة 1.954 ومرجع عرض ٣٩٠، والمواضع نسب 0..1،
   والقياسات بتتحوّل لمقاس الكارت الحقيقي في المتصفح بـcqw. لو الحقل فاضي أو
   مش سليم، الرسم بيرجع للطريقة القديمة بالحرف — الكارت ما يبوظش أبدًا. */

const CANVAS_RATIO = 1.954;
const CANVAS_REF_WIDTH = 390;
const HEX_RE = /^#[0-9a-f]{6}$/i;

function canvasColor(value, fallback = '') {
  const text = String(value == null ? '' : value).trim();
  return HEX_RE.test(text) ? text : fallback;
}

function canvasNum(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

// قراءة حقل الكانفس: بترجع null لو مش موجود أو مش JSON سليم.
export function parseHeaderCanvas(raw) {
  let value = raw;
  if (value && typeof value === 'object' && !Array.isArray(value) && 'header_canvas' in value) {
    value = value.header_canvas;
  }
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return null;
    try { value = JSON.parse(text); } catch (error) { return null; }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (!Array.isArray(value.layers)) return null;
  const layers = value.layers.filter((layer) => layer && typeof layer === 'object'
    && (layer.kind === 'text' || layer.kind === 'image' || layer.kind === 'shape'));
  if (!layers.length) return null;
  // طبقات مكررة بالحرف في نفس المكان (عيب محرر): بترسم مرة واحدة.
  const seen = new Set();
  const unique = layers.filter((layer) => {
    const key = [layer.kind, layer.shape, layer.x, layer.y, layer.w, layer.h, layer.rot,
      layer.text, layer.url, layer.color, layer.size].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    bg: value.bg && typeof value.bg === 'object' ? value.bg : {},
    flare: value.flare && typeof value.flare === 'object' ? value.flare : null,
    layers: unique,
    height: String(value.height || 'medium'),
  };
}

function canvasBackground(bg = {}) {
  const kind = String(bg.kind || 'solid').toLowerCase();
  if (kind === 'image') {
    const url = String(bg.url || '').trim();
    return url ? { backgroundImage: `url("${url.replace(/"/g, '%22')}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : {};
  }
  if (kind === 'gradient') {
    const from = canvasColor(bg.from, '#f7c6da');
    const to = canvasColor(bg.to, '#e07aa6');
    const dir = String(bg.dir || 'v').toLowerCase();
    const line = dir === 'h' ? '90deg' : (dir === 'd' ? '135deg' : '180deg');
    return { backgroundImage: `linear-gradient(${line}, ${from} 0%, ${to} 100%)` };
  }
  return { backgroundColor: canvasColor(bg.color, '#0b1f3a') };
}

function canvasTextShadow(layer) {
  const shadows = [];
  if (layer.glow) {
    const glow = canvasColor(layer.glowColor, '#ffd36a');
    shadows.push(`0 0 10px ${glow}`, `0 0 22px ${glow}`);
  }
  if (layer.shadow) {
    const color = canvasColor(layer.shadowColor, '#000000');
    const opacity = Math.min(1, Math.max(0, canvasNum(layer.shadowOpacity, 0.6)));
    const dist = Math.max(0, canvasNum(layer.shadowDist, 6));
    const rgba = `rgba(${parseInt(color.slice(1, 3), 16)}, ${parseInt(color.slice(3, 5), 16)}, ${parseInt(color.slice(5, 7), 16)}, ${opacity})`;
    shadows.push(`${dist}px ${dist}px ${dist * 2}px ${rgba}`);
  }
  return shadows.join(', ');
}

// صور الهيدر المرفوعة على خدمتنا: بتيجي base64 من نفس الدومين، فبتتحوّل data URL.
// (مفيش اعتماد على درايف ولا مشكلة CSP.)
export function mediaIdOf(url) {
  const raw = String(url == null ? '' : url).trim();
  const match = raw.match(/[?&]action=media\.get[^#]*?[?&]id=([A-Za-z0-9_-]{6,})/i)
    || raw.match(/^media:([A-Za-z0-9_-]{6,})$/i);
  return match ? match[1] : '';
}

// كاش في الذاكرة لكل صورة اترفعت على خدمتنا: الرسم بيتكرر كتير، والنداء غالي.
const MEDIA_CACHE = new Map();

async function hydrateCanvasMedia(doc, box) {
  const imgs = box.querySelectorAll('.hdr-canvas-img[data-media]');
  if (!imgs.length) return;
  let callUsers = null;
  try { ({ callUsers } = await import('./data/users-api.js')); } catch (error) { return; }
  for (const img of imgs) {
    const id = img.dataset.media;
    if (!id) continue;
    if (MEDIA_CACHE.has(id)) { img.src = MEDIA_CACHE.get(id); img.classList.remove('is-media-pending'); continue; }
    try {
      const reply = await callUsers('media.get', { id });
      if (reply && reply.ok && reply.data) {
        const src = `data:${reply.mime || 'image/jpeg'};base64,${reply.data}`;
        MEDIA_CACHE.set(id, src);
        img.src = src;
        img.classList.remove('is-media-pending');
      } else {
        // فشل النداء: مربع رمادي هادي بدل أيقونة الصورة المكسورة.
        img.classList.add('is-media-failed');
        img.classList.remove('is-media-pending');
        if (globalThis.console && globalThis.console.warn) globalThis.console.warn('media.get failed', id, reply && reply.error);
      }
    } catch (error) {
      img.classList.add('is-media-failed');
      img.classList.remove('is-media-pending');
      if (globalThis.console && globalThis.console.warn) globalThis.console.warn('media.get error', id, error && error.message);
    }
  }
}

// صور الهيدر: لينك درايف بيتحوّل للرابط المباشر على lh3 (المسموح في CSP)،
// عشان الصورة ما تعتمدش على تحويل من drive.google.com جوه الصفحة.
export function canvasImageUrl(url) {
  const raw = String(url == null ? '' : url).trim();
  const match = raw.match(/drive\.google\.com\/(?:thumbnail\?id=|file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([A-Za-z0-9_-]{10,})/i);
  if (match) return `https://lh3.googleusercontent.com/d/${match[1]}=w1200`;
  return raw;
}

function canvasLayerStyle(layer) {
  const x = canvasNum(layer.x, 0.5);
  const y = canvasNum(layer.y, 0.5);
  const w = Math.max(0.02, canvasNum(layer.w, 0.5));
  const rot = Math.max(-180, Math.min(180, canvasNum(layer.rot, 0)));
  const opacity = Math.min(1, Math.max(0, canvasNum(layer.opacity, 1)));
  const flips = [];
  if (layer.flipX) flips.push('scaleX(-1)');
  if (layer.flipY) flips.push('scaleY(-1)');
  const transform = [`translate(-50%, -50%)`, `rotate(${rot}deg)`, ...flips].join(' ');
  return {
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    width: `${w * 100}%`,
    transform,
    opacity: String(opacity),
    zIndex: String(canvasNum(layer.z, 1)),
  };
}

// عنصر واحد من الكانفس (نص أو صورة).
export function canvasLayer(doc, layer) {
  const style = canvasLayerStyle(layer);
  if (layer.kind === 'image') {
    // صورة مرفوعة على خدمتنا (media:<id>): ممنوع تتحط في src مباشرة — بتتجاب
    // base64 من الخدمة وتتحوّل data URL بعد الرسم.
    const mediaId = mediaIdOf(layer.url);
    const url = mediaId ? '' : canvasImageUrl(layer.url);
    if (!url && !mediaId) return null;
    const img = doc.createElement('img');
    img.className = 'hdr-canvas-layer hdr-canvas-img';
    if (mediaId) {
      img.dataset.media = mediaId;
      img.classList.add('is-media-pending');
    } else {
      img.src = url;
    }
    img.alt = '';
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.setAttribute('decoding', 'async');
    Object.assign(img.style, style, { height: 'auto' });
    return img;
  }
  if (layer.kind === 'shape') {
    const shape = String(layer.shape || 'rect').toLowerCase();
    const node = doc.createElement('span');
    node.className = `hdr-canvas-layer hdr-canvas-shape shape-${['rect', 'round', 'circle', 'line', 'triangle', 'star', 'heart'].includes(shape) ? shape : 'rect'}`;
    const h = Math.max(0.01, Math.min(1, canvasNum(layer.h, 0.2)));
    const color = canvasColor(layer.color, '#ffd36a');
    const glow = layer.glow ? `0 0 14px ${canvasColor(layer.glowColor, color)}` : 'none';
    Object.assign(node.style, style, {
      height: `${h * 100 * (1 / CANVAS_RATIO) * 100 / 100}%`,
      background: shape === 'line' ? color : (shape === 'rect' || shape === 'round' || shape === 'circle' ? color : 'transparent'),
      borderRadius: shape === 'circle' ? '50%' : (shape === 'round' ? '18%' : '0'),
      boxShadow: glow,
      filter: shape === 'triangle' || shape === 'star' || shape === 'heart' ? 'drop-shadow(0 0 10px currentColor)' : 'none',
      color,
    });
    if (['triangle', 'star', 'heart'].includes(shape)) node.appendChild(shapeSvg(doc, shape, color));
    return node;
  }
  const text = String(layer.text == null ? '' : layer.text);
  if (!text.trim()) return null;
  const span = doc.createElement('span');
  span.className = 'hdr-canvas-layer hdr-canvas-text';
  span.textContent = text;
  const font = headerFont(layer.font);
  const size = Math.max(6, Math.min(200, canvasNum(layer.size, 32)));
  const align = ['right', 'center', 'left'].includes(String(layer.align || '')) ? String(layer.align) : 'center';
  Object.assign(span.style, style, {
    fontFamily: `"${font.family}", "Noto Sans Arabic", system-ui, sans-serif`,
    fontWeight: layer.bold ? '800' : '400',
    fontStyle: layer.italic ? 'italic' : 'normal',
    textDecoration: [layer.underline ? 'underline' : '', layer.strike ? 'line-through' : ''].filter(Boolean).join(' ') || 'none',
    textAlign: align,
    color: canvasColor(layer.color, '#ffffff'),
    // المقاس بالبكسل على مرجع ٣٩٠، وبيتحوّل لمقاس الكارت الفعلي بوحدات حاوية الكانفس.
    fontSize: `calc(100cqw * ${(size / CANVAS_REF_WIDTH).toFixed(5)})`,
    lineHeight: '1.25',
  });
  const shadow = canvasTextShadow(layer);
  if (shadow) span.style.textShadow = shadow;
  return span;
}

// كارت الهيدر من الكانفس.
// ارتفاع الهيدر: قصير/متوسط/طويل — نسب عرض:ارتفاع ثابتة، والافتراضي متوسط.
// الهيدر عمره ما ياخد أكتر من ربع ارتفاع الشاشة على الموبايل.
const CANVAS_HEIGHTS = { short: 3.8, medium: 3, tall: 2.4 };

export function renderCanvasCard(doc, canvas) {
  const box = doc.createElement('div');
  box.id = 'store-line';
  box.className = 'store-line hdr hdr-canvas';
  const sizeKey = String((canvas && canvas.height) || 'medium').toLowerCase();
  const ratio = CANVAS_HEIGHTS[sizeKey] || CANVAS_HEIGHTS.medium;
  box.style.setProperty('--hdr-canvas-ar', String(ratio));
  Object.assign(box.style, canvasBackground(canvas.bg));
  const layers = canvas.layers.slice().sort((a, b) => canvasNum(a.z, 1) - canvasNum(b.z, 1));
  const flare = canvasFlare(doc, canvas.flare);
  if (flare) box.appendChild(flare);
  layers.forEach((layer) => {
    const node = canvasLayer(doc, layer);
    if (node) box.appendChild(node);
  });
  fitCanvasText(doc, box);
  hydrateCanvasMedia(doc, box);
  return box;
}

// أشكال مرسومة SVG (مثلث/نجمة/قلب) — محلية في الكود، مفيش صور.
function shapeSvg(doc, shape, color) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  const paths = {
    triangle: 'M50 4 L96 96 L4 96 Z',
    star: 'M50 4 L61 38 L97 38 L68 59 L79 94 L50 72 L21 94 L32 59 L3 38 L39 38 Z',
    heart: 'M50 92 C18 70 6 52 6 36 C6 20 18 10 32 10 C40 10 47 14 50 20 C53 14 60 10 68 10 C82 10 94 20 94 36 C94 52 82 70 50 92 Z',
  };
  const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', paths[shape] || paths.star);
  path.setAttribute('fill', color);
  svg.appendChild(path);
  return svg;
}

// لمعة/وهج على مستوى الكانفس (flare): دايرة ضوء ناعمة بتلمع في مكانها.
function canvasFlare(doc, flare) {
  if (!flare || !flare.on) return null;
  const node = doc.createElement('span');
  node.className = 'hdr-canvas-flare';
  const color = canvasColor(flare.color, '#ffffff');
  const size = Math.max(0.05, Math.min(2, canvasNum(flare.size, 0.4)));
  Object.assign(node.style, {
    left: `${canvasNum(flare.x, 0.5) * 100}%`,
    top: `${canvasNum(flare.y, 0.5) * 100}%`,
    width: `${size * 100}%`,
    height: `${size * 100}%`,
    background: `radial-gradient(circle, ${color} 0%, rgba(255,255,255,0) 70%)`,
  });
  return node;
}

// زحزحة عنصر جوه حدود الكارت لو خرج عنها (النص الطويل أو صورة كبيرة).
function keepInside(box, node) {
  if (!box.getBoundingClientRect || !node.getBoundingClientRect) return;
  const card = box.getBoundingClientRect();
  if (!card.width || !card.height) return;
  const rect = node.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  let dx = 0;
  let dy = 0;
  if (rect.left < card.left) dx = card.left - rect.left;
  else if (rect.right > card.right) dx = card.right - rect.right;
  if (rect.top < card.top) dy = card.top - rect.top;
  else if (rect.bottom > card.bottom) dy = card.bottom - rect.bottom;
  if (!dx && !dy) return;
  const left = parseFloat(node.style.left) || 0;
  const top = parseFloat(node.style.top) || 0;
  node.style.left = `${left + (dx / card.width) * 100}%`;
  node.style.top = `${top + (dy / card.height) * 100}%`;
}

// مقاس تلقائي: أي نص أعرض من إطاره بيتصغّر لحد ما يدخل (وبيلفّ على سطرين لو لزم).
// القياس بيحصل بعد ما الكارت يتحط في الصفحة، ولو مفيش عرض متاح بنسيب المقاس المحسوب.
export function fitCanvasText(doc, box) {
  const run = () => {
    const texts = box.querySelectorAll('.hdr-canvas-text');
    for (const node of texts) {
      let size = parseFloat(node.style.fontSize) || 0;
      const px = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
      if (!px || !px.width) continue;
      // بنقرا المقاس الحالي من المتصفح ونصغّره لحد ما النص يدخل في عرض العنصر.
      let current = parseFloat(globalThis.getComputedStyle ? globalThis.getComputedStyle(node).fontSize : '') || 0;
      let guard = 0;
      while (current > 8 && node.scrollWidth > node.clientWidth + 1 && guard < 40) {
        current -= Math.max(1, current * 0.08);
        node.style.fontSize = `${current}px`;
        guard += 1;
      }
      if (!size) size = current;
      // ممنوع أي نص يخرج برّه إطار الكانفس: بنزحزحه لحد ما يرجع جوه.
      keepInside(box, node);
    }
    box.querySelectorAll('.hdr-canvas-img, .hdr-canvas-shape').forEach((node) => keepInside(box, node));
  };
  if (doc && doc.defaultView && typeof doc.defaultView.requestAnimationFrame === 'function') {
    doc.defaultView.requestAnimationFrame(run);
  } else {
    run();
  }
}
