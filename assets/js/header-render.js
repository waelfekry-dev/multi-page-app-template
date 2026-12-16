// رسم هيدر المتجر من الإعدادات: نفس الدالة بتستخدمها الصفحة الرئيسية وكل الصفحات،
// وبستخدمها محرر الهيدر في المعاينة — عشان اللي بيتشاف قبل الحفظ هو اللي يظهر بعد الحفظ.
// كل الزخارف SVG محلي في الكود، ومفيش أي مكتبة أو صورة خارجية غير صورة الخلفية اللي المالك يختارها.
import {
  HEADER_DEFAULTS,
  PARTICLE_COUNTS,
  colorForWord,
  headerFont,
  headerFontLink,
  headerSticker,
  headerWeight,
  normalizeHeader,
  splitWords,
  wordTimings,
} from './header-config.js';

const FONT_LINK_ID = 'store-header-font';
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
  ];
  if (value.bgImage) parts.push(`--hdr-bg-img: url("${value.bgImage}")`);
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
  const href = headerFontLink(value);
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

// كارت الهيدر: السطر الأول (اسم المتجر) بكلمات ملوّنة، وتحته السطر التاني.
export function renderHeaderCard(doc, rawConfig = {}) {
  const config = normalizeHeader(rawConfig);
  const box = doc.createElement('div');
  box.id = 'store-line';
  box.className = 'store-line store-line--festive hdr';
  box.classList.toggle('is-sparkle', config.sparkle);
  box.classList.toggle('is-typing', config.typing);
  box.classList.toggle('is-wave', config.wave);
  box.classList.toggle('is-plain', !config.ornament);
  box.classList.toggle('has-bg', Boolean(config.bgImage));
  box.classList.toggle('has-bgcolor', Boolean(config.bgColor) && !config.bgImage);
  box.classList.toggle('is-neon', config.neon);
  box.classList.toggle('is-3d', config.shadow3d);
  box.classList.toggle('is-highlight', config.highlight);
  box.classList.add(`bubble-${config.bubble}`);
  if (config.extraImage) box.classList.add(`extra-${config.extraWhere}`);
  box.classList.add(`align-${config.align}`);
  box.setAttribute('style', headerStyleText(config));
  if (config.direction === 'ltr') box.setAttribute('dir', 'ltr');
  if (config.opacity < 100) box.classList.add('is-faded');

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

  const body = doc.createElement('span');
  body.className = 'hdr-body';

  // صورة زيادة: لوجو أو صورة صنف، فوق النص أو جنبه (حجمها من الإعدادات).
  const extra = config.extraImage ? doc.createElement('img') : null;
  if (extra) {
    extra.className = 'hdr-extra';
    extra.src = config.extraImage;
    extra.alt = '';
    extra.setAttribute('referrerpolicy', 'no-referrer');
    extra.setAttribute('decoding', 'async');
    if (config.extraWhere === 'above') body.appendChild(extra);
  }
  const textBox = extra && config.extraWhere === 'beside' ? doc.createElement('span') : body;
  if (textBox !== body) {
    textBox.className = 'hdr-text';
    body.appendChild(extra);
    body.appendChild(textBox);
  }

  if (config.line1) {
    const title = doc.createElement('span');
    title.className = 'store-title';
    if (config.ornament) title.appendChild(ornament(doc));
    const name = doc.createElement('span');
    name.className = 'store-name hdr-line1';
    wordsOf(doc, config.line1, config.line1Colors, config.line1Color, config, 'w', true)
      .forEach((span) => name.appendChild(span));
    title.appendChild(name);
    if (config.ornament) title.appendChild(ornament(doc));
    textBox.appendChild(title);
  }

  if (config.line2) {
    const line = doc.createElement('span');
    line.className = 'hdr-line2';
    // السطر التاني ثابت (من غير حركة) عشان يفضل مقروء، وبس ألوانه بتتغيّر.
    wordsOf(doc, config.line2, config.line2Colors, config.line2Color, config, 'w2', false)
      .forEach((span) => line.appendChild(span));
    textBox.appendChild(line);
  }

  // الماركي: النص بيمشي أفقي بسرعة البكسل/ثانية المختارة.
  const marquee = [config.animLoop, config.animLoop2].includes('marquee');
  if (marquee) {
    const duration = Math.max(1200, Math.round((390 / Math.max(10, config.marqueeSpeed)) * 1000));
    body.style.animation = `hdrMarquee-${config.marqueeDir} ${duration}ms linear infinite`;
  }
  box.appendChild(body);
  return box;
}

export { HEADER_DEFAULTS };
