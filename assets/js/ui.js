import { addToCart, cartCount, favoriteCount, readSettings, readSession, isFavorite, toggleFavorite, unreadNotifications } from './store.js';
import { unavailableItems } from './data/availability.js';
import { APP, DATA } from './config.js';
import { t } from './i18n.js';
import { CATEGORIES, ITEMS, findItem, itemsByCategory } from './data/catalog.js';
import { dataSourceState, isDemoItem, onSettingsApplied, prepareData, renderDataSourceBanner, storeInfo, whatsappLink } from './data/live.js';
import { refreshOutboxView } from './pages/outbox-view.js';
import { autoFlush, pendingCount } from './data/outbox.js';
import { checkAppUpdate, refreshNow, restoreScroll, wirePullToRefresh } from './refresh.js';
import { celebrate } from './fx.js';
import { headerConfig, refreshHeader } from './data/header.js';
import { ensureHeaderFont, renderHeaderCard } from './header-render.js';

// صفحات مش بتقرا الكتالوج بنفسها: ريلها بيتصلح بعد ما الكتالوج يتحمّل.
const RAIL_REFRESH_PAGES = new Set([
  'settings', 'save-settings', 'reset-settings', 'delete-data', 'delete-data-confirm',
  'clear-cache', 'clear-cache-confirm', 'release', 'order',
]);

const PATHS = {
  home: '<path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 10.5V20h11v-9.5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.8C19 15.6 12 20 12 20Z"/>',
  cart: '<path d="M4 5h2l2.2 9.4h9.4L20 8H7"/><circle cx="10" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2.5H4.5L6 16Z"/><path d="M10 21h4"/>',
  user: '<circle cx="12" cy="9" r="3.5"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/>',
  box: '<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5v-7Z"/><path d="M4 8.5 12 13l8-4.5"/><path d="M12 13v7"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2.5"/><path d="M8.5 10V8a3.5 3.5 0 0 1 7 0v2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  alert: '<path d="M12 4.5 21 20H3L12 4.5Z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
  truck: '<path d="M3 7h10v8H3z"/><path d="M13 10h4l3 3v2h-7z"/><circle cx="7" cy="18" r="1.5"/><circle cx="17" cy="18" r="1.5"/>',
  shirt: '<path d="M9 4 5 6l-1.5 5L6 12v8h12v-8l2.5-1L19 6l-4-2a3 3 0 0 1-6 0Z"/>',
  shoe: '<path d="M3 16h11l6-3.5c1.2-.7 1.6-1.6 1-2.4-.5-.7-1.6-.7-2.6-.3l-3.2 1.3-2.4-3.1H8l1 3.5-6 1.5V16Z"/>',
  bag: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M9 8V7a3 3 0 0 1 6 0v1"/>',
  watch: '<circle cx="12" cy="12" r="4.5"/><path d="M12 10v2.5l1.8 1"/><path d="M9.5 7 10 4h4l.5 3"/><path d="M9.5 17 10 20h4l.5-3"/>',
  bottle: '<path d="M10 3h4v3l2 3v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-3V3Z"/><path d="M8 13h8"/>',
  glasses: '<circle cx="7" cy="14" r="3"/><circle cx="17" cy="14" r="3"/><path d="M10 14h4"/><path d="m4.5 11 1.5-3h3"/><path d="m19.5 11-1.5-3h-3"/>',
  chevron: '<path d="m14 6-6 6 6 6"/>',
  cake: '<path d="M4 20h16"/><path d="M5 20v-6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6"/><path d="M12 8V5"/><path d="M12 3.5v.01"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M4 13h16"/><path d="M12 9v11"/>',
  candy: '<circle cx="12" cy="12" r="5"/><path d="m7 9-3-2v10l3-2"/><path d="m17 9 3-2v10l-3-2"/>',
  icecream: '<path d="M8 10a4 4 0 0 1 8 0Z"/><path d="M9 10h6l-3 8-3-8Z"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
  trash: '<path d="M5 7h14"/><path d="M9 7V5h6v2"/><path d="M7 7l1 13h8l1-13"/><path d="M10 11v5"/><path d="M14 11v5"/>',
  shield: '<path d="M12 3.5 19 6v6c0 4-3 7-7 8.5C8 19 5 16 5 12V6l7-2.5Z"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/>',
};

export function icon(name, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || PATHS.box}</svg>`;
}

// نفس صورة Drive بمقاس أصغر: الكروت مش محتاجة 900 بكسل، والصور الكبيرة بتخلي الصفحة تتقل.
export function imageAt(url, width) {
  const value = String(url || '');
  if (!value) return '';
  if (!width) return value;
  return value.replace(/([?&]sz=)w\d+/i, `$1w${width}`).replace(/([?&]sz=)s\d+/i, `$1w${width}`);
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

// لينك آمن للعرض: http/https بس. أي حاجة تانية (javascript: أو data:) بترجع ''.
export function safeHttpUrl(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!/^https?:\/\//i.test(raw)) return '';
  return raw;
}

// روابط الصور من الكتالوج: نطاقات معروفة بس (قائمة DATA.imageHosts) أو نفس الموقع،
// أو صورة data:image مضمنة. أي نطاق أو مخطط تاني بيترفض ومش بيتحمل.
export function imageHostAllowed(host, allowed = DATA.imageHosts || []) {
  const clean = String(host || '').toLowerCase();
  if (!clean) return false;
  return allowed.some((entry) => {
    const rule = String(entry || '').toLowerCase().trim();
    if (!rule) return false;
    return clean === rule || clean.endsWith(`.${rule}`);
  });
}

export function safeImageUrl(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return '';
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(raw)) return raw;
  // مسار نسبي جوه الموقع (من غير مخطط): مقبول زي ما هو.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) return raw;
  const url = safeHttpUrl(raw);
  if (!url) return '';
  let host = '';
  try { host = new URL(url).hostname; } catch (error) { return ''; }
  const selfHost = globalThis.location && globalThis.location.hostname ? globalThis.location.hostname : '';
  if (selfHost && host === selfHost) return url;
  return imageHostAllowed(host) ? url : '';
}

// أرقام عربية هندية في الواجهة (٠١٢٣٤٥٦٧٨٩) — دالة تنسيق واحدة بيستخدمها كل مكان
// بيعرض رقم للعميل: السعر، الكمية، العدّادات. الأرقام اللاتينية بتفضل في
// الأماكن التقنية (كود الطلب، الروابط، الحقول اللي بتتبعت للسيرفر).
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(value) {
  return String(value == null ? '' : value).replace(/[0-9]/g, (digit) => ARABIC_DIGITS[Number(digit)]);
}

export function price(value) {
  if (value === null || value === undefined || value === '') return 'السعر عند الطلب';
  const number = Number(value);
  if (!Number.isFinite(number)) return 'السعر عند الطلب';
  // صيغة واحدة في التطبيق كله: 100 ج.م · 12.50 ج.م (من غير أصفار زيادة).
  const text = Number.isInteger(number) ? String(number) : number.toFixed(2);
  return `${toArabicDigits(text)} ج.م`;
}

// تأخير الرسم الصناعي: صفر في المتصفح عشان التنقل يبقى فوري (الاختبارات بتحدد قيمتها بنفسها).
export function loadDelay(ms = 0) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function setActiveNav(doc, pageId) {
  doc.querySelectorAll('[data-nav]').forEach((link) => {
    link.classList.toggle('is-active', link.dataset.page === pageId);
  });
}

// متابعة الطلبات اللي اتخزنت من غير نت: مراجعة الحالة بس وتنبيه العميل،
// ومفيش إرسال تلقائي — الطلب بيتبعت بدوسة العميل على «إرسال الطلب».
export function startOutbox(env = {}) {
  const storage = env.storage ?? globalThis.localStorage;
  const doc = env.document ?? globalThis.document;
  const view = env.view ?? globalThis;
  const online = () => {
    if (typeof env.online === 'boolean') return env.online;
    const nav = (view && view.navigator) || globalThis.navigator;
    return !(nav && nav.onLine === false);
  };
  // الطلبات المتخزنة بتتبعت لوحدها أول ما النت يرجع، من غير ما العميل يدوس حاجة.
  const flush = () => {
    if (!storage || !pendingCount(storage)) return Promise.resolve(null);
    if (!online()) return Promise.resolve(null);
    return autoFlush(storage, { fetch: env.fetch, fetchImpl: env.fetchImpl, online: env.online })
      .then((summary) => {
        if (summary && summary.sent) {
          try {
            toast(doc, summary.sent === 1 ? 'طلبك اتبعت للمحل ✅' : `${summary.sent} طلبات اتبعتت للمحل ✅`);
          } catch (error) { /* التنبيه اختياري */ }
        }
        return summary;
      })
      .catch(() => null);
  };
  const run = () => {
    refreshOutboxView(doc, storage, { fetch: env.fetch, fetchImpl: env.fetchImpl })
      .then(() => {
        try { renderBadges(doc, storage); } catch (error) { /* الشارات اختيارية */ }
      })
      .catch(() => {});
  };
  run();
  // لو فيه طلبات مستنية والنت شغال: بنحاول نبعتها فورًا.
  flush().then((summary) => { if (summary) run(); });
  try {
    if (view && typeof view.addEventListener === 'function' && !view.__outboxWired) {
      view.__outboxWired = true;
      view.addEventListener('online', () => { flush().then((summary) => { if (summary) run(); }); });
    }
  } catch (error) { /* بيئة من غير أحداث */ }
  return true;
}

export function renderBadges(doc, storage) {
  const cart = doc.querySelector('[data-cart-badge]');
  const count = cartCount(storage);
  if (cart) {
    cart.textContent = toArabicDigits(count);
    cart.hidden = count === 0;
  }
  const fav = doc.querySelector('[data-fav-badge]');
  const favs = favoriteCount(storage);
  if (fav) {
    fav.textContent = toArabicDigits(favs);
    fav.hidden = favs === 0;
  }
  const bell = doc.querySelector('[data-notif-badge]');
  if (bell) {
    const unread = unreadNotifications(storage, doc.__notifications || []);
    bell.hidden = unread === 0;
  }
  return count;
}

export function applyTheme(doc, storage) {
  const settings = readSettings(storage);
  doc.documentElement.dataset.theme = settings.theme;
  return settings;
}

export function applyLang(doc, storage) {
  const { lang } = readSettings(storage);
  const root = doc.documentElement;
  root.lang = lang;
  root.dir = lang === 'en' ? 'ltr' : 'rtl';
  doc.querySelectorAll('[data-i18n]').forEach((element) => {
    element.textContent = t(element.dataset.i18n, lang);
  });
  doc.querySelectorAll('[data-i18n-ph]').forEach((element) => {
    element.setAttribute('placeholder', t(element.dataset.i18nPh, lang));
  });
  doc.querySelectorAll('[data-i18n-aria]').forEach((element) => {
    element.setAttribute('aria-label', t(element.dataset.i18nAria, lang));
  });
  return lang;
}

export function toast(doc, message) {
  const box = doc.querySelector('#toast');
  if (!box) return false;
  box.textContent = message;
  box.classList.add('show');
  if (box._hideTimer) clearTimeout(box._hideTimer);
  box._hideTimer = setTimeout(() => box.classList.remove('show'), 1800);
  return true;
}

export function showSkeleton(doc, container, { cards = 2, lines = 2 } = {}) {
  if (!container) return false;
  container.hidden = false;
  container.innerHTML = [
    ...Array.from({ length: cards }, () => '<div class="sk sk-card"></div>'),
    ...Array.from({ length: lines }, () => '<div class="sk sk-line"></div>'),
  ].join('');
  return true;
}

export function hideSkeleton(container) {
  if (!container) return false;
  container.hidden = true;
  container.innerHTML = '';
  return true;
}

// أول صورة منتج في التصنيف: بتتحط مكان الأيقونة في القوائم الجانبية.
export function categoryPhoto(categoryId) {
  const first = itemsByCategory(categoryId).find((item) => item && item.photo);
  return first ? first.photo : '';
}

// شكل دايرة التصنيف: صورة أول منتج، ولو مفيش صورة تفضل الأيقونة زي ما هي.
export function railIconHtml(category) {
  const photo = categoryPhoto(category.id);
  const fallback = icon(category.icon);
  if (!photo) return `<span class="rail-ico" style="${escapeHtml(thumbStyle(category))}">${fallback}</span>`;
  // الأيقونة تحت الصورة: لو الصورة اتأخرت أو فشلت تتحمّل، الدايرة ما تبقاش فاضية بيضاء.
  return `<span class="rail-ico has-photo" style="${escapeHtml(thumbStyle(category))}">${fallback}<img src="${escapeHtml(photo)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>`;
}

// ألوان التصنيف بتيجي من الشيت: بنقصرها على قيم لون آمنة قبل ما تتحط في style.
export function safeColor(value, fallback = 'transparent') {
  const text = String(value == null ? '' : value).trim();
  if (/^#[0-9a-f]{3,8}$/i.test(text)) return text;
  if (/^rgba?\([0-9.,\s%]+\)$/i.test(text)) return text;
  if (/^[a-z]{3,20}$/i.test(text)) return text;
  return fallback;
}

export function thumbStyle(category) {
  return `--a:${safeColor(category && category.a)};--b:${safeColor(category && category.b)}`;
}


// كمية السلة بصيغة مفهومة: نص كيلو / كيلو / كيلو ونص للأصناف بالكيلو، والعدد للقطع.
// عدد الأصناف بالعربي: ١ عنصر، ٢ عنصرين، ٣-١٠ عناصر، وأكتر من كده عنصرًا.
export function itemsCountLabel(count) {
  const value = Number(count) || 0;
  if (value === 1) return 'عنصر واحد';
  if (value === 2) return 'عنصرين';
  if (value >= 3 && value <= 10) return `${toArabicDigits(value)} عناصر`;
  return `${toArabicDigits(value)} عنصرًا`;
}

export function qtyLabel(qty, unit) {
  const value = Number(qty);
  if (unit !== 'كيلو') return toArabicDigits(value);
  if (value === 0.5) return 'نص كيلو';
  if (value === 1) return 'كيلو';
  if (value === 1.5) return 'كيلو ونص';
  return `${toArabicDigits(value)} كيلو`;
}


// سعر البطاقة الضيقة: نص مختصر «عند الطلب» بدل الجملة الطويلة اللي بتتقص جوه الكارت.
export function cardPrice(item) {
  if (!item || item.price === null || item.price === undefined || item.price === '') {
    return '<span class="price on-request">عند الطلب</span>';
  }
  return price(item.price);
}

// شارة الخصم: نسبة محسوبة من السعر القديم.
export function discountBadge(item) {
  if (!item || !item.oldPrice || !item.price || Number(item.oldPrice) <= Number(item.price)) return '';
  const percent = Math.round((1 - Number(item.price) / Number(item.oldPrice)) * 100);
  if (!Number.isFinite(percent) || percent <= 0) return '';
  return `<span class="badge-off">خصم ${toArabicDigits(percent)}%</span>`;
}

export function stars(rating) {
  const value = Number(rating);
  // بلا تقييم: لا نجمة ولا صفر — البطاقة تفضل نضيفة.
  if (rating === null || rating === undefined || rating === '' || !Number.isFinite(value) || value <= 0) return '';
  return `<span class="rating"><span class="star">★</span>${toArabicDigits(value.toFixed(1))}</span>`;
}

export function emptyState(doc, { ico = 'box', title, text, actionLabel, actionHref, actionPage }) {
  const box = doc.createElement('div');
  box.className = 'empty';
  box.innerHTML = [
    `<div class="ico">${icon(ico)}</div>`,
    `<h2>${escapeHtml(title)}</h2>`,
    text ? `<p>${escapeHtml(text)}</p>` : '',
    actionHref ? `<a class="btn btn-primary" href="${escapeHtml(actionHref)}" data-nav data-page="${escapeHtml(actionPage || '')}">${escapeHtml(actionLabel)}</a>` : '',
  ].join('');
  return box;
}

export function itemCard(doc, item, category, storage) {
  const template = doc.querySelector('#item-card-template');
  const card = template.content.firstElementChild.cloneNode(true);
  card.dataset.itemId = item.id;
  const link = card.querySelector('[data-field="link"]');
  link.setAttribute('href', `item.html?id=${item.id}`);
  const art = card.querySelector('[data-field="art"]');
  art.setAttribute('style', thumbStyle(category));
  art.innerHTML = item.photo
    ? `<img class="thumb-img" src="${escapeHtml(safeImageUrl(imageAt(item.photo, 400)))}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : icon(category.icon);
  card.querySelector('[data-field="name"]').textContent = item.name;
  card.querySelector('[data-field="category"]').textContent = item.unit === 'كيلو' ? `${category.name} · كيلو` : category.name;
  card.querySelector('[data-field="price"]').innerHTML = `${cardPrice(item)}${item.oldPrice ? `<span class="price old">${price(item.oldPrice)}</span>` : ''}${discountBadge(item)}`;
  card.querySelector('[data-field="rating"]').innerHTML = stars(item.rating);
  const add = card.querySelector('[data-action="addToCartFromCard"]');
  if (add) add.dataset.id = item.id;
  // الصنف غير المتوفر: مفيش زرار إضافة خالص، وبيبان عليه إنه موقوف.
  if (item.unavailable) {
    if (add) add.remove();
    card.classList.add('is-unavailable');
    const foot = card.querySelector('.card-foot');
    if (foot) foot.insertAdjacentHTML('afterbegin', '<span class="pill upd">غير متوفر</span>');
  }
  const fav = card.querySelector('[data-action="toggleFavoriteFromCard"]');
  fav.dataset.id = item.id;
  const on = isFavorite(storage, item.id);
  fav.classList.toggle('on', on);
  fav.setAttribute('aria-pressed', String(on));
  fav.textContent = on ? '♥' : '♡';
  return card;
}

export function renderItemGrid(doc, container, items, categories, storage) {
  container.innerHTML = '';
  // حماية: في وضع الكتالوج الحقيقي أي منتج بكود من بيانات القالب الوهمية ما بيتعرضش أبدًا.
  const live = dataSourceState().status !== 'demo';
  const safeItems = (items || []).filter((item) => item && !(live && isDemoItem(item.id)));
  safeItems.forEach((item) => {
    const category = categories.find((entry) => entry.id === item.category) || categories[0];
    container.appendChild(itemCard(doc, item, category, storage));
  });
  return container.children.length;
}


const CUSTOMER_PAGES = new Set([
  'home', 'categories', 'category', 'items', 'item', 'search', 'favorites', 'cart', 'checkout',
  'place-order', 'order-whatsapp', 'empty-cart',
  'order-confirmation', 'orders', 'order', 'account', 'login', 'settings', 'save-settings', 'reset-settings',
  'notifications', 'unavailable', 'help', 'about',
  'edit-profile', 'change-password', 'delete-data', 'delete-data-confirm', 'clear-cache', 'clear-cache-confirm', 'privacy',
]);

// عمود التصنيفات الجانبي: تنقّل دائم في صفحات العميل، ولكل تصنيف صورته الدائرية.
export function renderRail(doc, pageId, activeCategoryId = '') {
  if (!CUSTOMER_PAGES.has(pageId)) return false;
  if (doc.querySelector('.rail')) return true;
  const rail = doc.createElement('nav');
  rail.className = 'rail';
  rail.setAttribute('aria-label', 'التصنيفات');
  const tile = (href, page, label, art, active, count = 0) => `
    <a href="${escapeHtml(href)}" data-nav data-page="${escapeHtml(page)}"${active ? ' class="is-active" aria-current="page"' : ''}>
      ${art.photo !== false && art.id ? railIconHtml(art) : `<span class="rail-ico" style="${escapeHtml(thumbStyle(art))}">${icon(art.icon)}</span>`}
      <span>${escapeHtml(label)}</span>${count > 0 ? `<i class="rail-count">${toArabicDigits(count)}</i>` : ''}
    </a>`;
  const homeArt = { a: '#ffe9c2', b: '#ffd18a', icon: 'home' };
  const favArt = { a: '#ffd9e6', b: '#ffb7d0', icon: 'heart' };
  const unavailableArt = { a: '#ffe3e3', b: '#ffc2c2', icon: 'alert', photo: false };
  rail.innerHTML = [
    tile('index.html', 'home', 'الرئيسية', homeArt, pageId === 'home'),
    ...CATEGORIES.map((category) => tile(
      `category.html?id=${category.id}`,
      'category',
      category.name,
      category,
      pageId === 'category' && activeCategoryId === category.id,
    )),
    tile('favorites.html', 'favorites', 'المفضلة', favArt, pageId === 'favorites'),
    tile('unavailable.html', 'unavailable', 'غير متوفر حاليًا', unavailableArt, pageId === 'unavailable', unavailableItems(ITEMS).length),
  ].join('');
  doc.body.classList.add('has-rail');
  doc.body.insertBefore(rail, doc.body.firstChild);
  return true;
}

// تسجيل الـservice worker: أي نسخة جديدة بتظهر أول ما الصفحة تفتح.
export function registerServiceWorker(view) {
  try {
    const nav = view && view.navigator;
    if (!nav || !('serviceWorker' in nav)) return false;
    nav.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((registration) => {
      if (registration && typeof registration.update === 'function') registration.update().catch(() => {});
    }).catch(() => {});
    return true;
  } catch (error) {
    return false;
  }
}

// زرار «تحديث» صغير في الهيدر: طريقة مضمونة للتحديث لو السحب مش شغال.
export function renderRefreshButton(doc) {
  const actions = doc.querySelector('.topbar-actions');
  if (!actions || actions.querySelector('[data-action="refreshPage"]')) return false;
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'icon-btn';
  button.dataset.action = 'refreshPage';
  button.setAttribute('aria-label', 'تحديث');
  button.setAttribute('title', 'تحديث');
  button.innerHTML = icon('refresh');
  actions.insertBefore(button, actions.firstChild);
  return true;
}

// شعار دائري في بداية شريط الغلاف، بلا أي اسم أو علامة.
const BRAND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="2.2"/><rect x="13" y="4" width="7" height="7" rx="2.2"/><rect x="4" y="13" width="7" height="7" rx="2.2"/><rect x="13" y="13" width="7" height="7" rx="2.2"/></svg>';

// الهيدر: لوجو المتجر واسمه والجملة تحته من تبويب «الإعدادات».
// أي حاجة مش متظبطة بتفضل زي ما هي (أيقونة افتراضية بدون اسم).
export function renderBrand(doc) {
  const bar = doc.querySelector('.topbar');
  if (!bar) return false;
  const info = storeInfo();
  let brand = bar.querySelector('.brand');
  if (!brand) {
    brand = doc.createElement('span');
    brand.className = 'brand';
    bar.insertBefore(brand, bar.firstChild);
  }
  brand.innerHTML = info.logo
    ? `<img class="brand-logo" src="${escapeHtml(info.logo)}" alt="" referrerpolicy="no-referrer">`
    : BRAND_ICON;
  brand.setAttribute('aria-hidden', 'true');
  return true;
}

// اسم المتجر والجملة تحته تحت الهيدر في الرئيسية (الهيدر بيفضل للوجو عشان الزراير متتزحمش).
export function renderStoreHeader(doc, storage = lastStorage) {
  if (doc) lastRenderedDoc = doc;
  const main = doc.querySelector('main');
  if (!main) return false;
  const info = storeInfo();
  const existing = doc.querySelector('#store-line');
  // إعدادات الهيدر من تبويب «الإعدادات»: لو فيها نص، الهيدر بيترسم بيها.
  // لو فاضية أو بايظة، بنكمل بنفس التصميم اللي كان شغال من غير أي تغيير.
  const header = headerConfig(storage);
  if (header.enabled) {
    // نفس الإعدادات = نفس الكارت: مفيش إعادة رسم، عشان حركة الكتابة ما تبدأش من الأول
    // كل ما إعدادات المتجر توصل أو الصفحة تتحدّث.
    const stamp = JSON.stringify(header);
    if (existing && existing.classList.contains('hdr') && existing.dataset.hdr === stamp) {
      ensureHeaderFont(doc, header);
      return true;
    }
    const card = renderHeaderCard(doc, header);
    card.dataset.hdr = stamp;
    ensureHeaderFont(doc, header);
    if (existing) existing.replaceWith(card);
    else main.insertBefore(card, main.firstChild);
    return true;
  }
  // مفيش إعدادات: بنشيل لينك الخط لو كان محمّل من قبل، عشان مفيش تحميل زيادة.
  ensureHeaderFont(doc, header);
  // سطر الاسم بيظهر بس لما يكون فيه اسم متسجل فعلًا في الإعدادات.
  // ممنوع نعرض الاسم الاحتياطي («روز سويتس») للعميل قبل ما البيانات توصل.
  if (!info.nameFromSettings || !info.name) {
    if (existing) existing.remove();
    return false;
  }
  const box = existing || doc.createElement('div');
  box.id = 'store-line';
  // الاسم بيتاخد من إعدادات المتجر (الشيت) — مفيش اسم ثابت في الكود.
  box.className = info.name ? 'store-line store-line--festive' : 'store-line';
  const season = String(APP.seasonGreeting || '').trim();
  // آخر كلمة في التحية (٢٠٢٧) بتتعرض أكبر ومتحركة لوحدها.
  const seasonParts = season ? season.split(/\s+/) : [];
  const seasonYear = seasonParts.length > 1 ? seasonParts[seasonParts.length - 1] : '';
  const seasonText = seasonParts.length > 1 ? seasonParts.slice(0, -1).join(' ') : season;
  const sparks = info.name
    ? [[12, 22], [78, 16], [88, 68], [22, 74], [52, 8]]
      .map(([left, top], index) => `<span class="brand-spark" style="left:${left}%;top:${top}%;animation-delay:${index * 0.6}s"></span>`)
      .join('')
    : '';
  // الاسم بيتقسّم لكلمات (مش حروف: الحروف العربية بتتوصل فما ينفعش تتقسّم).
  // كل كلمة بتتكشف حرف حرف بـclip-path + steps، وبعدها تبدأ موجة البحر.
  const words = info.name
    ? String(info.name).trim().split(/\s+/).map((word, index) => {
      const letters = Math.max(1, [...word].length);
      return `<span class="w" style="--i:${index};--n:${letters}">${escapeHtml(word)}</span>`;
    }).join(' ')
    : '';
  box.innerHTML = `${sparks}${info.name ? `<span class="store-title"><span class="orn" aria-hidden="true">•</span><span class="store-name">${words}</span><span class="orn" aria-hidden="true">•</span></span>` : ''}`
    + `${season && info.name ? `<span class="season-line">${escapeHtml(seasonText)}${seasonYear ? ` <span class="yr">${escapeHtml(seasonYear)}</span>` : ''}</span>` : ''}`
    + `${info.desc ? `<span class="store-desc">${escapeHtml(info.desc)}</span>` : ''}`;
  if (!existing) main.insertBefore(box, main.firstChild);
  return true;
}

// روابط التواصل: بتتظبط من الإعدادات، ولو مفتاح فاضي العنصر بيختفي.
// الإعدادات وصلت بعد الرسم الأول: بنعيد رسم اللوجو والاسم فورًا من غير تنقّل.
let lastRenderedDoc = null;
let lastStorage = null;
onSettingsApplied(() => {
  const doc = lastRenderedDoc || globalThis.document;
  if (!doc || !doc.querySelector) return;
  try {
    renderBrand(doc);
    renderStoreHeader(doc, lastStorage);
  } catch (error) { /* الرسم الأولي كفاية */ }
});

// تحديث إعدادات الهيدر في الخلفية: الرسم بيحصل فورًا من آخر نسخة محفوظة على الجهاز،
// والطلب بيروح للسيرفر بعد كده وبيعيد الرسم بس لو الإعدادات اتغيّرت فعلًا.
export function refreshStoreHeader(doc = lastRenderedDoc, storage = lastStorage) {
  const view = doc && doc.defaultView;
  if (!view || typeof view.fetch !== 'function') return null;
  const before = JSON.stringify(headerConfig(storage));
  const run = refreshHeader({ storage, fetchImpl: view.fetch.bind(view) })
    .then((result) => {
      if (!result || !result.ok || result.cached) return result;
      if (JSON.stringify(result.config) === before) return result;
      try { renderStoreHeader(doc, storage); } catch (error) { /* الرسم القديم كفاية */ }
      return result;
    })
    .catch(() => null);
  return run;
}

export function wireSocial(doc) {
  const block = doc.querySelector('.social-block');
  if (!block) return false;
  const info = storeInfo();
  const wa = block.querySelector('.social-btn.wa');
  if (wa) {
    const href = whatsappLink(info);
    wa.setAttribute('href', href);
    if (info.whatsapp) wa.hidden = false;
    else wa.hidden = true;
  }
  const pairs = [['facebook', info.facebook], ['instagram', info.instagram], ['tiktok', info.tiktok]];
  pairs.forEach(([key, href]) => {
    const link = block.querySelector(`.social-ico[data-social="${key}"]`);
    if (!link) return;
    if (href) {
      link.setAttribute('href', href);
      link.hidden = false;
    } else {
      link.hidden = true;
    }
  });
  let address = block.querySelector('.social-address');
  if (info.address) {
    if (!address) {
      address = doc.createElement('p');
      address.className = 'social-address';
      block.appendChild(address);
    }
    address.textContent = info.address;
  } else if (address) {
    address.remove();
  }
  return true;
}

// عنوان الهيدر: لو مش داخل في السطر بنصغّره لحد ما يدخل، بدل ما يتقص.
export function fitTopbarTitle(doc) {
  const title = doc && doc.querySelector('.topbar-title');
  if (!title || typeof doc.defaultView?.getComputedStyle !== 'function') return 0;
  const max = 17;
  const min = 10;
  title.classList.remove('is-tight');
  let size = Number.parseFloat(doc.defaultView.getComputedStyle(title).fontSize) || max;
  if (size > max) size = max;
  title.style.fontSize = `${size}px`;
  let guard = 0;
  while (size > min && title.scrollWidth > title.clientWidth + 1 && guard < 20) {
    size -= 0.5;
    title.style.fontSize = `${size}px`;
    guard += 1;
  }
  // لسه مش داخل بأصغر حجم؟ العنوان بيتقسم سطرين بحجم مقروء بدل ما يتقص على الزراير.
  if (title.scrollWidth > title.clientWidth + 1) {
    title.classList.add('is-tight');
    const view = doc.defaultView;
    const fitsTwoLines = () => {
      const line = parseFloat(view.getComputedStyle(title).lineHeight) || 16;
      return title.scrollHeight <= line * 2 + 1;
    };
    for (const candidate of [13, 12, 11]) {
      size = candidate;
      title.style.fontSize = `${candidate}px`;
      if (fitsTwoLines()) break;
    }
  }
  return size;
}

// عين كلمة السر: زرار جوه كل خانة كلمة سر يظهر/يخفي اللي مكتوب.
export function wirePasswordToggles(doc) {
  if (!doc || typeof doc.querySelectorAll !== 'function') return 0;
  const fields = [...doc.querySelectorAll('input[type="password"], input[data-pw-toggle="on"]')];
  let count = 0;
  fields.forEach((input) => {
    const field = input.closest('.field') || input.parentElement;
    if (!field || field.querySelector('[data-action="togglePassword"]')) return;
    input.dataset.pwToggle = 'on';
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'pw-eye';
    button.dataset.action = 'togglePassword';
    button.setAttribute('aria-label', 'إظهار كلمة السر');
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/></svg>';
    button.addEventListener('click', (event) => {
      event.preventDefault();
      togglePassword(doc, button);
    });
    field.classList.add('has-eye');
    field.appendChild(button);
    count += 1;
  });
  return count;
}

export function togglePassword(doc, button) {
  if (!button) return false;
  const field = button.closest('.field') || button.parentElement;
  const input = field && field.querySelector('input');
  if (!input) return false;
  const showing = input.type === 'text';
  input.type = showing ? 'password' : 'text';
  button.setAttribute('aria-pressed', showing ? 'false' : 'true');
  button.setAttribute('aria-label', showing ? 'إظهار كلمة السر' : 'إخفاء كلمة السر');
  return true;
}

// الكيبورد بيغطي الخانة: بنمرّر الخانة اللي عليها التركيز فوق الكيبورد، وبنعيد التمرير
// لما الكيبورد يفتح/يقفل (visualViewport) عشان الخانة وزرار الحفظ يفضلوا ظاهرين.
export function wireKeyboardScroll(doc) {
  const view = doc && doc.defaultView;
  if (!doc || !view || typeof doc.addEventListener !== 'function') return false;
  // boot() بينده الدالة أكتر من مرة في نفس الصفحة: نسجّلها مرة واحدة بس.
  if (doc.__keyboardWired) return true;
  doc.__keyboardWired = true;
  const bring = (el) => {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (error) { el.scrollIntoView(); }
  };
  const active = () => doc.activeElement;
  doc.addEventListener('focusin', (event) => {
    const el = event.target;
    if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '')) return;
    view.setTimeout(() => bring(el), 120);
    view.setTimeout(() => bring(el), 420);
  });
  const vv = view.visualViewport;
  if (vv && typeof vv.addEventListener === 'function') {
    vv.addEventListener('resize', () => {
      const el = active();
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '')) view.setTimeout(() => bring(el), 60);
    });
  }
  return true;
}

// الكيبورد بيفتح؟ بنخفي الشريط السفلي عشان ما يغطيش الخانة المكتوب فيها.
export function watchKeyboard(doc) {
  if (!doc || !doc.body) return false;
  const view = doc.defaultView;
  if (!view || !view.visualViewport) return false;
  const base = view.visualViewport.height;
  const apply = () => {
    const shrunk = base - view.visualViewport.height > 140;
    doc.body.classList.toggle('kb-open', shrunk);
  };
  view.visualViewport.addEventListener('resize', apply);
  return true;
}

// شريط «النت واقف»: بيظهر أعلى الصفحة أول ما الشبكة تقطع، وبيختفي أول ما ترجع.
// مش بيمنع أي حاجة على الشاشة: اللي اتحمّل قبل كده بيفضل ظاهر.
export function watchNetwork(doc) {
  const view = doc && doc.defaultView;
  if (!view || typeof view.addEventListener !== 'function') return false;
  const paint = () => {
    const main = doc.querySelector('main');
    if (!main) return false;
    const offline = view.navigator && view.navigator.onLine === false;
    let bar = doc.querySelector('#net-banner');
    if (!offline) {
      if (bar) bar.remove();
      return true;
    }
    if (!bar) {
      bar = doc.createElement('div');
      bar.id = 'net-banner';
      bar.className = 'banner warn';
      bar.setAttribute('role', 'status');
      main.insertBefore(bar, main.firstChild);
    }
    bar.innerHTML = '<span class="grow"><strong>بدون نت</strong><br><span class="small muted">بتتصفح النسخة المحفوظة على جهازك. الطلبات بتتحفظ وبتتنفذ لوحدها أول ما النت يرجع.</span></span>';
    return true;
  };
  view.addEventListener('offline', paint);
  view.addEventListener('online', paint);
  paint();
  return true;
}

export function boot(doc, storage, pageId, options = {}) {
  if (doc) lastRenderedDoc = doc;
  if (storage) lastStorage = storage;
  if (doc && doc.documentElement) doc.documentElement.dataset.ready = '1';
  // أول ما التطبيق يشتغل، أي هيكل تحميل اتزرع في الصفحة بيتشال فورًا:
  // ما ينفعش يفضل غطاء رمادي فوق محتوى جاهز بسبب توقيت تحميل الملفات.
  const skeleton = doc && doc.getElementById ? doc.getElementById('boot-skeleton') : null;
  if (skeleton && typeof skeleton.remove === 'function') skeleton.remove();
  watchKeyboard(doc);
  watchNetwork(doc);
  restoreScroll(doc);
  fitTopbarTitle(doc);
  // الخط العربي بيوصل بعد الرسم، فبنعيد الضبط لما يجهز وكمان بعد تحميل الصفحة.
  if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === 'function') {
    doc.fonts.ready.then(() => fitTopbarTitle(doc)).catch(() => {});
  }
  if (doc.defaultView && typeof doc.defaultView.addEventListener === 'function') {
    doc.defaultView.addEventListener('load', () => fitTopbarTitle(doc));
    doc.defaultView.addEventListener('resize', () => fitTopbarTitle(doc));
  }
  // الشريط الجانبي والأيقونات بتترسم بعد أول لحظة، فبنعيد الضبط بعد الرسم.
  if (typeof doc.defaultView?.requestAnimationFrame === 'function') {
    doc.defaultView.requestAnimationFrame(() => fitTopbarTitle(doc));
    doc.defaultView.setTimeout(() => fitTopbarTitle(doc), 350);
  }
  setActiveNav(doc, pageId);
  renderBrand(doc);
  // صفحات المالك (زي محرر الهيدر) مش محتاجة هيدر المتجر ولا عمود التصنيفات فوق الشغل نفسه.
  if (options.storeHeader !== false) {
    renderStoreHeader(doc, storage);
    refreshStoreHeader(doc, storage);
  }
  wireSocial(doc);
  if (options.rail !== false) renderRail(doc, pageId, options.categoryId || '');
  // الصفحات اللي مش بتقرا الكتالوج بنفسها (الإعدادات، حذف البيانات، مسح الكاش) كانت بترسم
  // أقسام القالب في الريل. بنحمّل الكتالوج هنا ونعيد رسم الريل لو الأقسام اتغيّرت.
  // الصفحات اللي بتحمّل الكتالوج بنفسها (الرئيسية والأقسام...) مش محتاجة ده خالص.
  if (RAIL_REFRESH_PAGES.has(pageId) && options.catalog !== false) {
    Promise.resolve(prepareData({})).then(() => {
      const rail = doc.querySelector('.rail');
      if (!rail) return;
      const want = CATEGORIES.map((c) => `category.html?id=${c.id}`).join(',');
      const have = [...rail.querySelectorAll('a[data-page="category"]')].map((a) => a.getAttribute('href')).join(',');
      if (want === have) return;
      rail.remove();
      renderRail(doc, pageId, options.categoryId || '');
    }).catch(() => {});
  }
  renderRefreshButton(doc);
  wirePasswordToggles(doc);
  wireKeyboardScroll(doc);
  registerServiceWorker(doc.defaultView);
  if (pageId === 'home') celebrate(doc);
  wirePullToRefresh(doc, { checkUpdate: () => checkAppUpdate(doc.defaultView) });
  // صورة منتج أو قسم فشلت تتحمّل: بنعلّمها عشان تختفي وتظهر الأيقونة اللي تحتها.
  doc.addEventListener('error', (event) => {
    const target = event.target;
    if (target && target.tagName === 'IMG' && !target.dataset.broken) target.dataset.broken = '1';
  }, true);
  doc.addEventListener('click', (event) => {
    const share = event.target.closest('[data-action="shareStore"]');
    if (share) {
      event.preventDefault();
      shareStore(doc);
      return;
    }
    const button = event.target.closest('[data-action="refreshPage"]');
    if (!button) return;
    refreshNow(doc, { checkUpdate: () => checkAppUpdate(doc.defaultView) });
  });
  applyTheme(doc, storage);
  applyLang(doc, storage);
  renderDataSourceBanner(doc, options.retryHref || '');
  startOutbox({ storage, document: doc, fetch: options.fetch, fetchImpl: options.fetchImpl });
  renderBadges(doc, storage);
  return readSettings(storage);
}

// مشاركة الصفحة: مشاركة النظام على الموبايل، ولو مش مدعومة ننسخ اللينك.
export async function shareStore(doc, env = {}) {
  const view = doc.defaultView || globalThis;
  const nav = env.navigator || view.navigator || globalThis.navigator || {};
  const url = (view.location && view.location.href) || env.url || '';
  const data = { title: doc.title || '', text: 'شوف المتجر', url };
  if (typeof nav.share === 'function') {
    try {
      await nav.share(data);
      return 'shared';
    } catch (error) {
      if (error && error.name === 'AbortError') return 'cancelled';
    }
  }
  if (nav.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(url);
      toast(doc, 'اتنسخ لينك المتجر');
      return 'copied';
    } catch (error) {
      /* نكمل بالنسخ القديم */
    }
  }
  // نسخ احتياطي بلا صلاحيات: حقل مخفي واختيار + أمر النسخ.
  try {
    const field = doc.createElement('textarea');
    field.value = url;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.top = '-1000px';
    doc.body.appendChild(field);
    field.select();
    const done = typeof doc.execCommand === 'function' && doc.execCommand('copy');
    field.remove();
    if (done) {
      toast(doc, 'اتنسخ لينك المتجر');
      return 'copied';
    }
  } catch (error) {
    /* آخر حل: نقول له ينسخ بنفسه */
  }
  toast(doc, 'انسخ اللينك من شريط العنوان');
  return 'manual';
}

export function toggleFavoriteFromCard(env, button) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const on = toggleFavorite(storage, button.dataset.id).includes(button.dataset.id);
  button.classList.toggle('on', on);
  button.setAttribute('aria-pressed', String(on));
  button.textContent = on ? '♥' : '♡';
  renderBadges(doc, storage);
  toast(doc, on ? 'أُضيف إلى المفضلة' : 'أُزيل من المفضلة');
  return on;
}

export function addToCartFromCard(env, button) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage ?? globalThis.localStorage;
  const item = findItem(button.dataset.id);
  const result = addToCart(storage, button.dataset.id, item && item.unit === 'كيلو' ? 0.5 : 1);
  renderBadges(doc, storage);
  toast(doc, result && result.ok === false ? result.error : 'تمت الإضافة إلى السلة');
  return button.dataset.id;
}

export function wireCardActions(doc, container, storage) {
  if (!container) return false;
  const env = { document: doc, storage };
  container.addEventListener('click', (event) => {
    const fav = event.target.closest('[data-action="toggleFavoriteFromCard"]');
    if (fav) return toggleFavoriteFromCard(env, fav);
    const add = event.target.closest('[data-action="addToCartFromCard"]');
    if (add) return addToCartFromCard(env, add);
    return false;
  });
  return true;
}

// يمنع فتح صفحة دور غير مصرّح به: يخفي المحتوى ويعرض رسالة وطريقاً لتسجيل الدخول.
export function guardRole(doc, storage, role, roleLabel) {
  const session = readSession(storage);
  const allowed = Boolean(session && session.role === role);
  const content = doc.querySelector('[data-role-content]');
  const denied = doc.querySelector('[data-role-denied]');
  if (content) content.hidden = !allowed;
  if (denied) {
    denied.hidden = allowed;
    denied.innerHTML = '';
    if (!allowed) {
      denied.appendChild(emptyState(doc, {
        ico: 'lock',
        title: 'هذه الصفحة لـ' + roleLabel,
        text: session ? 'الحساب الحالي بدور آخر، ولا يمكنه فتح هذه الصفحة.' : 'سجّل الدخول بدور ' + roleLabel + ' لعرض هذه الصفحة.',
        actionLabel: 'تسجيل الدخول',
        actionHref: 'login.html',
        actionPage: 'login',
      }));
    }
  }
  return { session, allowed };
}

// عين كلمة السر والتمرير مع الكيبورد بيتظبطوا فوراً مع أول رسم، مش بعد تحميل بيانات المتجر.
if (typeof window !== 'undefined' && window.document && !globalThis.__APP_TEST__) {
  const wireFormUx = () => {
    wirePasswordToggles(window.document);
    wireKeyboardScroll(window.document);
  };
  if (window.document.readyState === 'loading') window.document.addEventListener('DOMContentLoaded', wireFormUx);
  else wireFormUx();
}
