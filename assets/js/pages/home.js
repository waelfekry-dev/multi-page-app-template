import { CATEGORIES, ITEMS, findItem } from '../data/catalog.js';
import { boot, emptyState, escapeHtml, icon, loadDelay, railIconHtml, renderItemGrid, safeHttpUrl, showSkeleton, hideSkeleton, toArabicDigits, wireCardActions } from '../ui.js';
import { liveAds, liveOffers, liveSettings, prepareData } from '../data/live.js';
import { warmAccountCache } from '../data/prefetch.js';
import { isActiveRow, offerScope } from '../data/sheet.js';

// النص الافتراضي للشريط الأصفر لما مفيش نص في الإعدادات.
export const DEFAULT_STRIP_TEXT = 'توصيل للمنازل أو استلام من المحل';

// شبكة التصنيفات (صفحة التصنيفات بتستخدمها).
export function renderCategoryStrip(doc, container, categories) {
  if (!container) return 0;
  container.innerHTML = '';
  categories.forEach((category) => {
    const tile = doc.createElement('a');
    tile.className = 'cat-tile';
    tile.href = `category.html?id=${category.id}`;
    tile.dataset.nav = '';
    tile.dataset.page = 'category';
    tile.innerHTML = `<span class="cat-ico-wrap">${railIconHtml(category)}</span><span>${escapeHtml(category.name)}</span>`;
    container.appendChild(tile);
  });
  return container.children.length;
}

// الشريط الأصفر = نصوص تبويب «الإعلانات» بالترتيب، ولو مفيش إعلانات يختفي الشريط.
export function renderStrip(doc, container, ads, settings = {}) {
  if (!container) return { text: '', phone: '', count: 0 };
  const texts = (ads || [])
    .filter((ad) => ad && String(ad.text || '').trim())
    .map((ad) => String(ad.text).trim());
  const track = container.querySelector('[data-field="strip-track"]');
  const label = container.querySelector('[data-field="strip-text"]');
  const link = container.querySelector('[data-field="strip-phone"]');
  const phoneRaw = String(settings.shop_phone || '').trim();
  const phone = phoneRaw.replace(/[^0-9+]/g, '');
  if (link) {
    if (phone.length >= 8 && texts.length > 0) {
      link.href = `tel:${phone}`;
      link.textContent = phoneRaw;
      link.hidden = false;
    } else {
      link.removeAttribute('href');
      link.textContent = '';
      link.hidden = true;
    }
  }
  if (texts.length === 0) {
    container.hidden = true;
    if (track) track.innerHTML = '';
    return { text: '', phone: '', count: 0 };
  }
  container.hidden = false;
  // فاصل مدعوم في كل الخطوط: الرمز ✦ كان بيطلع مربع فاضي على بعض الأجهزة.
  const text = texts.join('   •   ');
  if (label) label.textContent = text;
  return { text, phone: phone.length >= 8 ? phone : '', count: texts.length };
}

// البانرات = عروض تبويب «العروض»: صورة العرض واسمه وقيمة الخصم، والضغط يروح للصنف أو القسم.
export function renderOfferSlides(doc, track, offers, categories = [], today = new Date()) {
  if (!track) return 0;
  const active = (offers || []).filter((offer) => offer
    && (offer.name || offer.photo)
    && Number(offer.value) > 0
    && isActiveRow(offer, today));
  track.innerHTML = '';
  active.forEach((offer) => {
    const { kind, target } = offerScope(offer);
    const category = (categories || []).find((entry) => target && (entry.id === target || entry.name === target));
    // البانر لازم يفتح صفحة المنتج نفسه: بالكود لو موجود، وإلا بالاسم، وإلا اسم العرض نفسه.
    const norm = (value) => String(value || '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim();
    // مطابقة اسم المنتج: بالظبط الأول، وبعدها الأطول اللي اسمه جوه اسم العرض.
    const byName = (value) => {
      const text = norm(value);
      if (!text) return null;
      const exact = (ITEMS || []).find((item) => norm(item.name) === text);
      if (exact) return exact;
      return (ITEMS || [])
        .filter((item) => {
          const name = norm(item.name);
          return name.length > 1 && (text.includes(name) || name.includes(text));
        })
        .sort((a, b) => String(b.name).length - String(a.name).length)[0] || null;
    };
    const product = (kind === 'item' && (findItem(target) || byName(target)))
      || byName(offer.name)
      || byName(target);
    let href = 'items.html';
    let page = 'items';
    if (kind === 'category' && category) { href = `category.html?id=${category.id}`; page = 'category'; }
    else if (product) { href = `item.html?id=${encodeURIComponent(product.id)}`; page = 'item'; }
    const slide = doc.createElement('a');
    slide.className = 'slide offer-slide' + (offer.photo ? ' has-img' : '');
    slide.href = href;
    slide.dataset.nav = '';
    slide.dataset.page = page;
    // الشارة بأرقام عربية-هندية زي باقي الموقع، وبعلامة النسبة العربية «٪»
    // عشان تظهر على يمين الرقم مش مقلوبة في نص عربي.
    const badge = offer.kind === 'percent'
      ? `خصم ${toArabicDigits(offer.value)}٪`
      : `${toArabicDigits(offer.value)} ج.م`;
    slide.innerHTML = [
      offer.photo
        ? `<img class="slide-photo" src="${escapeHtml(offer.photo)}" alt="" loading="eager" referrerpolicy="no-referrer">`
        : `<span class="slide-art" style="--a:#7a2d48;--b:#3d1526">${icon('gift')}</span>`,
      '<span class="slide-body">',
      `<span class="slide-badge">${escapeHtml(badge)}</span>`,
      offer.name ? `<h3>${escapeHtml(offer.name)}</h3>` : '',
      offer.desc ? `<p>${escapeHtml(offer.desc)}</p>` : '',
      '<span class="slide-cta">اطلب دلوقتي</span>',
      '</span>',
    ].join('');
    track.appendChild(slide);
  });
  return track.children.length;
}

export function renderDots(doc, container, count) {
  if (!container) return 0;
  container.innerHTML = '';
  if (count < 2) { container.hidden = true; return 0; }
  container.hidden = false;
  for (let index = 0; index < count; index += 1) {
    const dot = doc.createElement('i');
    dot.dataset.index = String(index);
    dot.setAttribute('role', 'button');
    dot.setAttribute('aria-label', `بانر ${index + 1}`);
    if (index === 0) dot.className = 'on';
    container.appendChild(dot);
  }
  return count;
}

// الشريط الأصفر ماركي: نسختين من النص ونحرّكهم بسلاسة من غير قطع، بسرعة هادية.
export function wireMarquee(doc, strip, text) {
  const box = strip && strip.querySelector('.strip-marquee');
  const track = strip && strip.querySelector('[data-field="strip-track"]');
  if (!box || !track) return 0;
  const clean = String(text == null ? '' : text).trim();
  if (!clean) { track.innerHTML = ''; track.classList.remove('strip-run'); return 0; }
  // نسختين بالظبط: الحركة بتبدأ من أول النص وبترجع لنفس النقطة بالظبط.
  track.innerHTML = '';
  for (let i = 0; i < 2; i += 1) {
    const item = doc.createElement('span');
    item.className = 'strip-item';
    item.textContent = clean;
    if (i > 0) item.setAttribute('aria-hidden', 'true');
    track.appendChild(item);
  }
  const reduce = globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) {
    // احترام إعداد تقليل الحركة: نص ثابت في سطر واحد.
    track.classList.remove('strip-run');
    track.style.removeProperty('--strip-dur');
    return 1;
  }
  track.classList.add('strip-run');
  // السرعة: 42 بكسل في الثانية — بتلف النص من غير ما يبقى سريع أو مزعج.
  const width = (track.scrollWidth || 0) / 2;
  const seconds = Math.max(8, Math.round(width / 42));
  track.style.setProperty('--strip-dur', seconds + 's');
  return 1;
}

// البانرات: كاروسيل بيتحرك بـtransform، بانر بعد بانر، ويرجع للأول، وبيقف لما المستخدم يلمسه.
export function wireCarousel(doc, slider, track, dots, options = {}) {
  if (!slider || !track) return false;
  const slides = [...track.children];
  if (slides.length < 2) return false;
  const interval = options.interval || 4000;
  let index = 0;
  let timer = null;
  let resume = null;
  const step = () => (slides[0].offsetWidth || 0) + 10;
  const maxShift = () => {
    const total = track.scrollWidth || 0;
    const windowWidth = slider.clientWidth || 0;
    return Math.max(0, total - windowWidth);
  };
  const apply = () => {
    const shift = Math.min(index * step(), maxShift());
    track.style.transform = `translate3d(${Math.round(shift)}px, 0, 0)`;
    if (dots) [...dots.children].forEach((dot, position) => dot.classList.toggle('on', position === index));
  };
  const go = (delta) => {
    index = (index + delta + slides.length) % slides.length;
    apply();
  };
  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
  const start = () => {
    stop();
    if (slides.length < 2) return;
    timer = setInterval(() => go(1), interval);
    if (typeof timer.unref === 'function') timer.unref();
  };
  // لمس/سحب: وقفة قصيرة وبعدها يكمل لوحده تاني.
  let startX = null;
  const hold = () => {
    stop();
    if (resume) clearTimeout(resume);
    resume = setTimeout(start, 6000);
    if (typeof resume.unref === 'function') resume.unref();
  };
  slider.addEventListener('pointerdown', (event) => {
    startX = typeof event.clientX === 'number' ? event.clientX : null;
    hold();
  }, { passive: true });
  slider.addEventListener('pointerup', (event) => {
    if (startX == null || typeof event.clientX !== 'number') { start(); return; }
    const delta = event.clientX - startX;
    startX = null;
    if (Math.abs(delta) > 40) go(delta > 0 ? -1 : 1);
    hold();
  }, { passive: true });
  slider.addEventListener('touchstart', hold, { passive: true });
  if (dots) {
    dots.addEventListener('click', (event) => {
      const dot = event.target.closest('[data-index]');
      if (!dot) return;
      const next = Number(dot.dataset.index);
      if (Number.isFinite(next) && next >= 0 && next < slides.length) {
        index = next;
        apply();
        hold();
      }
    });
  }
  apply();
  // إعداد تقليل الحركة في النظام: مفيش تقليب تلقائي، المستخدم بيقلّب بنفسه.
  const reduceMotion = globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) start();
  return true;
}

export function renderAds(doc, container, ads) {
  if (!container) return 0;
  const active = (ads || []).filter((ad) => ad && (ad.text || ad.photo));
  container.innerHTML = '';
  container.hidden = active.length === 0;
  active.forEach((ad) => {
    // لينك الإعلان بيتفحص: http/https بس، عشان javascript: ما يشتغلش من محتوى الشيت.
    const link = safeHttpUrl(ad.link);
    const card = doc.createElement(link ? 'a' : 'div');
    card.className = 'ad-card';
    if (link) { card.href = link; card.rel = 'noopener'; card.target = '_blank'; }
    card.innerHTML = [
      ad.photo ? `<img class="ad-img" src="${escapeHtml(safeHttpUrl(ad.photo))}" alt="" loading="lazy">` : '',
      ad.text ? `<span class="ad-text">${escapeHtml(ad.text)}</span>` : '',
    ].join('');
    container.appendChild(card);
  });
  return active.length;
}

export function renderOffers(doc, container, offers) {
  if (!container) return 0;
  const active = (offers || []).filter((offer) => offer && (offer.name || offer.desc));
  container.innerHTML = '';
  container.hidden = active.length === 0;
  active.forEach((offer) => {
    const chip = doc.createElement('div');
    chip.className = 'offer-chip';
    const badge = offer.kind === 'percent' ? `${escapeHtml(offer.value)}%` : `${escapeHtml(offer.value)} ج.م`;
    chip.innerHTML = `<span class="offer-badge">${badge}</span><span class="offer-name">${escapeHtml(offer.name || offer.desc)}</span>`;
    container.appendChild(chip);
  });
  return active.length;
}

export async function init(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const load = env.load ?? loadDelay;
  await prepareData(env);
  boot(doc, storage, 'home');

  const skeleton = doc.querySelector('#home-skeleton');
  const content = doc.querySelector('#home-content');
  showSkeleton(doc, skeleton, { cards: 2, lines: 1 });
  content.hidden = true;
  await load();

  hideSkeleton(skeleton);
  content.hidden = false;
  // تسخين الإشعارات والطلبات في الخلفية عشان صفحتهم تفتح فورًا بعد كده.
  warmAccountCache(storage, { fetchImpl: env.fetchImpl });

  const slider = doc.querySelector('#home-slider');
  const track = doc.querySelector('#home-track');
  const dots = doc.querySelector('#home-dots');
  const slides = renderOfferSlides(doc, track, liveOffers(), CATEGORIES);
  renderDots(doc, dots, slides);
  if (slider) slider.hidden = slides === 0;
  wireCarousel(doc, slider, track, dots);

  const stripBox = doc.querySelector('#home-strip');
  const strip = renderStrip(doc, stripBox, liveAds(), liveSettings());
  if (strip.count > 0) wireMarquee(doc, stripBox, strip.text);
  const grid = doc.querySelector('#home-items');
  // «التشكيلة» في الرئيسية = أصناف تصنيف «التشكيلة» من تبويب التصنيفات، أول ٨ بس.
  const takkila = CATEGORIES.find((category) => /تشكيل/.test(String(category.name || '')));
  const list = takkila ? ITEMS.filter((item) => item.category === takkila.id) : ITEMS;
  const cards = renderItemGrid(doc, grid, list.slice(0, 8), CATEGORIES, storage);
  if (cards === 0) {
    grid.appendChild(emptyState(doc, {
      ico: 'box',
      title: 'مفيش أصناف معروضة دلوقتي',
      text: 'جرّب تحديث الصفحة بعد شوية، أو كلّم المحل على واتساب.',
      actionLabel: 'إعادة المحاولة',
      actionHref: 'index.html',
      actionPage: 'home',
    }));
  }
  const viewAll = doc.querySelector('#home-view-all');
  if (viewAll) {
    viewAll.href = takkila ? `category.html?id=${takkila.id}` : 'items.html';
    viewAll.dataset.page = takkila ? 'category' : 'items';
  }
  wireCardActions(doc, grid, storage);
  return { slides, cards, strip, category: takkila ? takkila.id : '', copies: stripBox ? stripBox.querySelectorAll('.strip-item').length : 0 };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
