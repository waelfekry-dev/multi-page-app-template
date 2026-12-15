import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { openViewer, closeViewer, viewerMarkup, viewerCounter, viewerPhoto, currentIndex } from '../assets/js/viewer.js';

function setup() {
  const dom = new JSDOM('<!doctype html><html dir="rtl"><body><div id="item"></div></body></html>', { url: 'https://example.test/item.html?id=1' });
  return { dom, doc: dom.window.document, win: dom.window };
}

const PHOTOS = [
  'https://drive.google.com/thumbnail?id=a&sz=w400',
  'https://drive.google.com/thumbnail?id=b&sz=w400',
  'https://drive.google.com/thumbnail?id=c&sz=w400',
  'https://drive.google.com/thumbnail?id=d&sz=w400',
];

test('العداد بيظهر بأرقام عربية', () => {
  assert.equal(viewerCounter(1, 4), '٢/٤');
});

test('صور العارض بجودة أعلى (w1000)', () => {
  assert.equal(viewerPhoto(PHOTOS[0]), 'https://drive.google.com/thumbnail?id=a&sz=w1000');
  const html = viewerMarkup(PHOTOS, 0, 'كنافة');
  assert.match(html, /sz=w1000/);
  assert.doesNotMatch(html, /sz=w400/);
});

test('العارض بيفتح بكل صور الصنف وبيمنع تمرير الصفحة', () => {
  const { doc, win } = setup();
  const viewer = openViewer({ document: doc, window: win, photos: PHOTOS, index: 1, title: 'كنافة' });
  assert.ok(viewer, 'العارض اتفتح');
  assert.equal(doc.querySelectorAll('.viewer-slide').length, 4, 'كل الصور موجودة');
  assert.equal(currentIndex(viewer), 1, 'بيبدأ من الصورة اللي اتضغطت');
  assert.equal(doc.querySelector('[data-field="viewer-count"]').textContent, '٢/٤');
  assert.ok(doc.documentElement.classList.contains('viewer-open'), 'الصفحة وراه مش بتتمرر');
});

test('زر X بيقفل العارض وبيرجع الصفحة زي ما كانت', () => {
  const { doc, win } = setup();
  const viewer = openViewer({ document: doc, window: win, photos: PHOTOS, index: 0, title: 'كنافة' });
  assert.equal(viewer.dataset.pushed, '1', 'حالة الهيستوري اتسجلت عشان زرار الرجوع');
  doc.querySelector('[data-action="closeViewer"]').click();
  assert.equal(doc.querySelector('.viewer'), null, 'العارض اتقفل');
  assert.equal(doc.documentElement.classList.contains('viewer-open'), false, 'التمرير رجع');
});

test('زرار الرجوع في أندرويد بيقفل العارض مش الصفحة', () => {
  const { doc, win } = setup();
  openViewer({ document: doc, window: win, photos: PHOTOS, index: 2, title: 'كنافة' });
  win.dispatchEvent(new win.PopStateEvent('popstate', { state: null }));
  assert.equal(doc.querySelector('.viewer'), null, 'الرجوع قفل العارض');
  assert.equal(doc.documentElement.classList.contains('viewer-open'), false);
});

test('السحب يمين وشمال بين الصور', () => {
  const { doc, win } = setup();
  const viewer = openViewer({ document: doc, window: win, photos: PHOTOS, index: 0, title: 'كنافة' });
  const swipe = (dx) => {
    const start = new win.Event('touchstart');
    start.touches = [{ clientX: 200, clientY: 300 }];
    viewer.dispatchEvent(start);
    const end = new win.Event('touchend');
    end.changedTouches = [{ clientX: 200 + dx, clientY: 300 }];
    end.touches = [];
    viewer.dispatchEvent(end);
  };
  swipe(-120);
  assert.equal(currentIndex(viewer), 1, 'سحب لشمال = الصورة اللي بعدها');
  assert.equal(doc.querySelector('[data-field="viewer-count"]').textContent, '٢/٤');
  swipe(120);
  assert.equal(currentIndex(viewer), 0, 'سحب ليمين = الصورة اللي قبلها');
  swipe(120);
  assert.equal(currentIndex(viewer), 0, 'مش بيخرج بره أول صورة');
});

test('السحب لتحت بيقفل العارض', () => {
  const { doc, win } = setup();
  const viewer = openViewer({ document: doc, window: win, photos: PHOTOS, index: 0, title: 'كنافة' });
  const start = new win.Event('touchstart');
  start.touches = [{ clientX: 100, clientY: 100 }];
  viewer.dispatchEvent(start);
  const end = new win.Event('touchend');
  end.changedTouches = [{ clientX: 105, clientY: 320 }];
  end.touches = [];
  viewer.dispatchEvent(end);
  assert.equal(doc.querySelector('.viewer'), null, 'السحب لتحت قفل العارض');
});

test('التكبير بإصبعين بيشتغل وبيرجع لحجمه', () => {
  const { doc, win } = setup();
  const viewer = openViewer({ document: doc, window: win, photos: PHOTOS, index: 0, title: 'كنافة' });
  const img = viewer.querySelector('.viewer-slide img');
  const start = new win.Event('touchstart');
  start.touches = [{ clientX: 100, clientY: 200 }, { clientX: 200, clientY: 200 }];
  viewer.dispatchEvent(start);
  const move = new win.Event('touchmove');
  move.touches = [{ clientX: 50, clientY: 200 }, { clientX: 250, clientY: 200 }];
  viewer.dispatchEvent(move);
  assert.match(img.style.transform, /scale\(2\)/, 'الصورة اتكبرت مرتين');
  const end = new win.Event('touchend');
  end.changedTouches = [{ clientX: 250, clientY: 200 }];
  end.touches = [];
  viewer.dispatchEvent(end);
  assert.equal(img.style.transform, '', 'التكبير رجع لأصله');
});

test('صور الصنف في صفحة العنصر بتفتح العارض', async () => {
  const { itemPhotos, galleryMarkup } = await import('../assets/js/pages/item.js');
  const item = { id: '7', name: 'كنافة', photo: PHOTOS[0], photos: PHOTOS };
  const html = galleryMarkup(item, { icon: 'cake' });
  assert.match(html, /data-action="openViewer"/, 'الصورة الكبيرة بتفتح العارض');
  assert.equal((html.match(/data-action="openViewer"/g) || []).length, 5, 'الصورة الكبيرة + ٤ صور صغيرة');
  assert.match(html, /data-index="3"/, 'كل صورة بترقمها');
  assert.equal(itemPhotos(item).length, 4);
});

test('بعد التكبير: سحب الإصبع بيحرّك الصورة (pan)', () => {
  const { doc, win } = setup();
  const viewer = openViewer({ document: doc, window: win, photos: PHOTOS, index: 0, title: 'كنافة' });
  const img = viewer.querySelector('.viewer-slide img');
  // شاشة ٣٩٠ والصورة ٨٠٠ عشان يبقى فيه مجال للتحريك
  viewer.getBoundingClientRect = () => ({ width: 390, height: 844, top: 0, left: 0, right: 390, bottom: 844 });
  img.getBoundingClientRect = () => ({ width: 780, height: 1200, top: 0, left: 0, right: 780, bottom: 1200 });
  const pinchStart = new win.Event('touchstart');
  pinchStart.touches = [{ clientX: 100, clientY: 200 }, { clientX: 200, clientY: 200 }];
  viewer.dispatchEvent(pinchStart);
  const pinchMove = new win.Event('touchmove');
  pinchMove.touches = [{ clientX: 50, clientY: 200 }, { clientX: 250, clientY: 200 }];
  viewer.dispatchEvent(pinchMove);
  assert.match(img.style.transform, /scale\(2\)/);
  // دلوقتي إصبع واحد بيسحب
  const dragStart = new win.Event('touchstart');
  dragStart.touches = [{ clientX: 200, clientY: 400 }];
  viewer.dispatchEvent(dragStart);
  const dragMove = new win.Event('touchmove');
  dragMove.touches = [{ clientX: 160, clientY: 430 }];
  viewer.dispatchEvent(dragMove);
  assert.match(img.style.transform, /translate\(-40px, 30px\)/, 'الصورة اتحركت مع الإصبع');
  assert.match(img.style.transform, /scale\(2\)/, 'والتكبير زي ما هو');
  assert.equal(currentIndex(viewer), 0, 'التحريك مش بيقلب الصورة');
});

test('صنف بصورة واحدة: مفيش عداد ومفيش سحب', () => {
  const { doc, win } = setup();
  const viewer = openViewer({ document: doc, window: win, photos: [PHOTOS[0]], index: 0, title: 'كنافة' });
  assert.equal(viewer.dataset.single, '1');
  assert.equal(doc.querySelector('[data-field="viewer-count"]'), null, 'مفيش عداد');
  const start = new win.Event('touchstart');
  start.touches = [{ clientX: 300, clientY: 300 }];
  viewer.dispatchEvent(start);
  const end = new win.Event('touchend');
  end.changedTouches = [{ clientX: 100, clientY: 300 }];
  end.touches = [];
  viewer.dispatchEvent(end);
  assert.equal(currentIndex(viewer), 0, 'السحب مالوش تأثير');
  assert.ok(doc.querySelector('.viewer'), 'العارض لسه مفتوح');
});
