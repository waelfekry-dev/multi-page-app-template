import { escapeHtml, imageAt } from './ui.js';

// عارض صور ملء الشاشة: دوسة على صورة الصنف تفتحها كبيرة، بسحب يمين/شمال بين الصور،
// وبإصبعين تكبير. بيقفل بزر X أو بسحب لتحت أو بزر الرجوع في أندرويد.
const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function arNumber(value) {
  return String(value).replace(/\d/g, (digit) => AR_DIGITS[Number(digit)]);
}

export function viewerCounter(index, total) {
  return `${arNumber(index + 1)}/${arNumber(total)}`;
}

// الصورة في العارض بجودة أعلى من الكارت (w1000 بدل w400).
export function viewerPhoto(url) {
  return imageAt(url, 1000);
}

export function viewerMarkup(photos, index, title) {
  const safeTitle = escapeHtml(title || '');
  const slides = photos.map((url, i) => (
    `<figure class="viewer-slide" data-index="${i}">`
    + `<img src="${escapeHtml(viewerPhoto(url))}" alt="${safeTitle}" referrerpolicy="no-referrer"`
    + ` loading="${i === index ? 'eager' : 'lazy'}" decoding="async" draggable="false"></figure>`
  )).join('');
  const single = photos.length < 2;
  // صورة واحدة: مفيش عداد ومفيش سحب — العارض بيعرض الصورة وخلاص.
  return `<div class="viewer" role="dialog" aria-modal="true" data-index="${index}" data-single="${single ? '1' : '0'}" aria-label="صور ${safeTitle}">`
    + '<button class="viewer-close" type="button" data-action="closeViewer" aria-label="إغلاق">✕</button>'
    + (single ? '' : `<div class="viewer-count" data-field="viewer-count">${viewerCounter(index, photos.length)}</div>`)
    + `<div class="viewer-track" data-field="viewer-track" style="--viewer-index:${index}">${slides}</div>`
    + '</div>';
}

function setIndex(doc, viewer, next, total) {
  const index = Math.min(total - 1, Math.max(0, next));
  viewer.dataset.index = String(index);
  const track = viewer.querySelector('[data-field="viewer-track"]');
  if (track) track.style.setProperty('--viewer-index', String(index));
  const counter = viewer.querySelector('[data-field="viewer-count"]');
  if (counter) counter.textContent = viewerCounter(index, total);
  return index;
}

export function currentIndex(viewer) {
  return Number(viewer.dataset.index || 0);
}

export function closeViewer(env = {}) {
  const doc = env.document ?? globalThis.document;
  const win = env.window ?? globalThis.window;
  const viewer = doc.querySelector('.viewer');
  if (!viewer) return false;
  viewer.remove();
  doc.documentElement.classList.remove('viewer-open');
  if (win && win.document) win.document.documentElement.classList.remove('viewer-open');
  const state = viewer.dataset;
  if (state && state.pushed === '1' && win && win.history && typeof win.history.back === 'function') {
    // بنشيل حالة العارض من الهيستوري عشان زرار الرجوع ما يقفلش الصفحة نفسها.
    win.history.back();
  }
  return true;
}

export function openViewer(env = {}) {
  const doc = env.document ?? globalThis.document;
  const win = env.window ?? globalThis.window;
  const photos = (env.photos || []).filter(Boolean);
  if (!photos.length) return null;
  const start = Math.min(photos.length - 1, Math.max(0, Number(env.index || 0)));
  closeViewer({ document: doc, window: win });

  const holder = doc.createElement('div');
  holder.innerHTML = viewerMarkup(photos, start, env.title || '');
  const viewer = holder.firstElementChild;
  viewer.dataset.total = String(photos.length);
  doc.body.appendChild(viewer);
  doc.documentElement.classList.add('viewer-open');

  const total = photos.length;
  let pushed = false;
  if (win && win.history && typeof win.history.pushState === 'function') {
    try {
      win.history.pushState({ viewer: 1 }, '');
      pushed = true;
      viewer.dataset.pushed = '1';
    } catch (err) { /* الهيستوري مش متاح */ }
  }
  const onPop = () => {
    if (!doc.querySelector('.viewer')) return;
    viewer.dataset.pushed = '0';
    closeViewer({ document: doc, window: win });
  };
  if (win && typeof win.addEventListener === 'function') win.addEventListener('popstate', onPop);
  viewer._cleanup = () => {
    if (win && typeof win.removeEventListener === 'function') win.removeEventListener('popstate', onPop);
  };
  if (!pushed) viewer.dataset.pushed = '0';

  viewer.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="closeViewer"]')) {
      closeViewer({ document: doc, window: win });
      return;
    }
    // دوسة على الخلفية بره الصورة تقفل
    if (event.target === viewer) closeViewer({ document: doc, window: win });
  });

  // سحب: يمين/شمال بين الصور، لتحت يقفل، وبإصبعين تكبير + تحريك الصورة بعد التكبير.
  const single = photos.length < 2;
  let startX = 0;
  let startY = 0;
  let pinchStart = 0;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let lastX = 0;
  let lastY = 0;
  const slideImg = () => {
    const slide = viewer.querySelector(`.viewer-slide[data-index="${currentIndex(viewer)}"] img`);
    return slide || null;
  };
  const applyTransform = () => {
    const img = slideImg();
    if (!img) return;
    img.style.transform = zoom === 1 && !panX && !panY
      ? ''
      : `translate(${panX}px, ${panY}px) scale(${zoom})`;
  };
  // حدود التحريك: الصورة ما تخرجش بره حدود الشاشة وهي مكبّرة.
  const clampPan = () => {
    const img = slideImg();
    if (!img) return;
    const box = viewer.getBoundingClientRect();
    const rect = img.getBoundingClientRect();
    const baseW = rect.width / zoom;
    const baseH = rect.height / zoom;
    const maxX = Math.max(0, (baseW * zoom - box.width) / 2);
    const maxY = Math.max(0, (baseH * zoom - box.height) / 2);
    panX = Math.min(maxX, Math.max(-maxX, panX));
    panY = Math.min(maxY, Math.max(-maxY, panY));
  };
  const resetZoom = () => {
    zoom = 1;
    panX = 0;
    panY = 0;
    const img = slideImg();
    if (img) img.style.transform = '';
  };
  viewer.addEventListener('touchstart', (event) => {
    if (event.touches.length === 2) {
      pinchStart = Math.hypot(
        event.touches[0].clientX - event.touches[1].clientX,
        event.touches[0].clientY - event.touches[1].clientY,
      );
      return;
    }
    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
    lastX = startX;
    lastY = startY;
  }, { passive: true });
  viewer.addEventListener('touchmove', (event) => {
    if (event.touches.length === 2 && pinchStart > 0) {
      const dist = Math.hypot(
        event.touches[0].clientX - event.touches[1].clientX,
        event.touches[0].clientY - event.touches[1].clientY,
      );
      zoom = Math.min(3, Math.max(1, dist / pinchStart));
      clampPan();
      applyTransform();
      return;
    }
    // إصبع واحد والصورة مكبّرة: بنحرّك الصورة بدل ما نقلبها.
    if (event.touches.length === 1 && zoom > 1) {
      const touch = event.touches[0];
      panX += touch.clientX - lastX;
      panY += touch.clientY - lastY;
      lastX = touch.clientX;
      lastY = touch.clientY;
      clampPan();
      applyTransform();
    }
  }, { passive: true });
  viewer.addEventListener('touchend', (event) => {
    const touch = (event.changedTouches && event.changedTouches[0]) || null;
    if (!touch) return;
    const remaining = event.touches ? event.touches.length : 0;
    if (remaining >= 2) return;
    if (pinchStart > 0) {
      pinchStart = 0;
      if (remaining === 0) resetZoom();
      return;
    }
    if (zoom > 1) { if (remaining === 0) resetZoom(); return; }
    if (single) return;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (Math.abs(dy) > 120 && Math.abs(dy) > Math.abs(dx)) {
      closeViewer({ document: doc, window: win });
      return;
    }
    if (Math.abs(dx) > 50) setIndex(doc, viewer, currentIndex(viewer) + (dx < 0 ? 1 : -1), total);
  });

  return viewer;
}

export function initViewer(env = {}) {
  const doc = env.document ?? globalThis.document;
  const storage = env.storage;
  return (photos, index, title) => openViewer({ document: doc, window: env.window, photos, index, title, storage });
}
