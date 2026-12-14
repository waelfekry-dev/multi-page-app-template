import { CATEGORIES } from '../data/categories.js';
import { ITEMS } from '../data/items.js';
import { boot, escapeHtml, icon, loadDelay, renderItemGrid, showSkeleton, hideSkeleton, wireCardActions } from '../ui.js';
import { liveAds, liveOffers, liveSettings, prepareData } from '../data/live.js';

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
    tile.innerHTML = `<span class="cat-ico" style="background:linear-gradient(135deg, ${category.a}, ${category.b || category.a})">${icon(category.icon)}</span><span>${category.name}</span>`;
    container.appendChild(tile);
  });
  return container.children.length;
}

// الشريط الأصفر: نص الترحيب ورقم المحل من تبويب «الإعدادات» في الشيت.
export function renderStrip(doc, container, settings = {}) {
  if (!container) return { text: '', phone: '' };
  const text = String(settings.welcome_text || '').trim() || DEFAULT_STRIP_TEXT;
  const phoneRaw = String(settings.shop_phone || '').trim();
  const phone = phoneRaw.replace(/[^0-9+]/g, '');
  const label = container.querySelector('[data-field="strip-text"]');
  if (label) label.textContent = text;
  const link = container.querySelector('[data-field="strip-phone"]');
  if (link) {
    if (phone.length >= 8) {
      link.href = `tel:${phone}`;
      link.textContent = phoneRaw;
      link.hidden = false;
    } else {
      link.removeAttribute('href');
      link.textContent = '';
      link.hidden = true;
    }
  }
  return { text, phone: phone.length >= 8 ? phone : '' };
}

// البانرات = إعلانات تبويب «الإعلانات»: الصورة والنص، والضغط يروح لقسم أو رابط خارجي.
export function renderAdSlides(doc, track, ads, categories = []) {
  if (!track) return 0;
  const active = (ads || []).filter((ad) => ad && (ad.text || ad.photo));
  if (active.length === 0) {
    // مفيش إعلانات في الشيت: تفضل بانرات التطبيق نفسها (٣) وبتتقلب عادي.
    return track.children.length;
  }
  track.innerHTML = '';
  active.forEach((ad) => {
    const raw = String(ad.link || '').trim();
    const category = (categories || []).find((entry) => raw && (entry.id === raw || entry.name === raw));
    const external = /^https?:\/\//i.test(raw);
    const href = category ? `category.html?id=${category.id}` : (external ? raw : '');
    const slide = doc.createElement(href ? 'a' : 'div');
    slide.className = 'slide' + (ad.photo ? ' has-img' : '');
    if (href) {
      slide.href = href;
      if (category) { slide.dataset.nav = ''; slide.dataset.page = 'category'; }
      else { slide.rel = 'noopener'; slide.target = '_blank'; }
    }
    slide.innerHTML = [
      ad.photo
        ? `<span class="slide-bg" style="background-image:url('${escapeHtml(ad.photo)}')"></span>`
        : `<span class="slide-art" style="--a:#2a3f8e;--b:#132055">${icon('tag')}</span>`,
      '<span class="slide-body">',
      ad.text ? `<h3>${escapeHtml(ad.text)}</h3>` : '',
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
    if (index === 0) dot.className = 'on';
    container.appendChild(dot);
  }
  return count;
}

// الشريط الأصفر ماركي: بنكرر النص كفاية عشان اللف يبقى سلس من غير قطع.
export function wireMarquee(doc, strip, text) {
  const box = strip && strip.querySelector('.strip-marquee');
  const track = strip && strip.querySelector('[data-field="strip-track"]');
  const first = track && track.querySelector('[data-field="strip-text"]');
  if (!box || !track || !first) return 0;
  first.textContent = text;
  [...track.querySelectorAll('.strip-item')].slice(1).forEach((item) => item.remove());
  const copyWidth = first.offsetWidth || 0;
  const boxWidth = box.clientWidth || 0;
  const copies = copyWidth > 0 && boxWidth > 0
    ? Math.max(2, Math.ceil(boxWidth / copyWidth) + 1)
    : 2;
  for (let index = 1; index < copies; index += 1) {
    const clone = doc.createElement('span');
    clone.className = 'strip-item';
    clone.setAttribute('aria-hidden', 'true');
    clone.textContent = text;
    track.appendChild(clone);
  }
  if (copyWidth > 0) {
    track.style.setProperty('--strip-shift', `-${copyWidth}px`);
    track.style.animationDuration = `${Math.max(10, Math.round(copyWidth / 26))}s`;
  }
  return copies;
}

// البانرات: كاروسيل بيتحرك بـtransform، بانر بعد بانر، ويرجع للأول، وبيقف لما المستخدم يلمسه.
export function wireCarousel(doc, slider, track, dots, options = {}) {
  if (!slider || !track) return false;
  const slides = [...track.children];
  if (slides.length < 2) return false;
  const interval = options.interval || 4000;
  const view = doc.defaultView;
  const reduce = view && typeof view.matchMedia === 'function'
    && view.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    if (reduce || slides.length < 2) return;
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
  apply();
  start();
  return true;
}

export function renderAds(doc, container, ads) {
  if (!container) return 0;
  const active = (ads || []).filter((ad) => ad && (ad.text || ad.photo));
  container.innerHTML = '';
  container.hidden = active.length === 0;
  active.forEach((ad) => {
    const card = doc.createElement(ad.link ? 'a' : 'div');
    card.className = 'ad-card';
    if (ad.link) { card.href = ad.link; card.rel = 'noopener'; card.target = '_blank'; }
    card.innerHTML = [
      ad.photo ? `<img class="ad-img" src="${ad.photo}" alt="" loading="lazy">` : '',
      ad.text ? `<span class="ad-text">${ad.text}</span>` : '',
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
    const badge = offer.kind === 'percent' ? `${offer.value}%` : `${offer.value} ج.م`;
    chip.innerHTML = `<span class="offer-badge">${badge}</span><span class="offer-name">${offer.name || offer.desc}</span>`;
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

  const slider = doc.querySelector('#home-slider');
  const track = doc.querySelector('#home-track');
  const dots = doc.querySelector('#home-dots');
  const slides = renderAdSlides(doc, track, liveAds(), CATEGORIES);
  renderDots(doc, dots, slides);
  wireCarousel(doc, slider, track, dots);

  const stripBox = doc.querySelector('#home-strip');
  const strip = renderStrip(doc, stripBox, liveSettings());
  wireMarquee(doc, stripBox, strip.text);
  const grid = doc.querySelector('#home-items');
  const cards = renderItemGrid(doc, grid, ITEMS, CATEGORIES, storage);
  wireCardActions(doc, grid, storage);
  return { slides, cards, strip, copies: stripBox ? stripBox.querySelectorAll('.strip-item').length : 0 };
}

if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) init();
