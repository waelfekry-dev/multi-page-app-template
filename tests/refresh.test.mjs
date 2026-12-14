import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, noLoad, flush } from './helpers/dom.mjs';
import { createIndicator, refreshNow, wirePullToRefresh } from '../assets/js/refresh.js';

const gesture = (document) => {
  const win = document.defaultView;
  return (type, y, target) => {
    const event = new win.Event(type, { bubbles: true, cancelable: true });
    const points = type === 'touchend' ? [] : [{ clientY: y, clientX: 100 }];
    Object.defineProperty(event, 'touches', { value: points });
    (target || document).dispatchEvent(event);
    return event;
  };
};

test('التحديث: بيمسح النسخة المحفوظة ويعيد التحميل ويوري ✓ اتحدّث دلوقتي', async () => {
  const { document } = loadPage('index.html');
  let cleared = 0;
  let reloaded = 0;
  const result = refreshNow(document, {
    clearCache: () => { cleared += 1; },
    reload: () => { reloaded += 1; },
    delay: 0,
  });
  assert.equal(result.ok, true);
  assert.equal(cleared, 1, 'ذاكرة التخزين المؤقت اتمسحت');
  const bar = document.querySelector('.ptr');
  assert.ok(bar, 'المؤشر موجود');
  assert.match(bar.textContent, /اتحدّث دلوقتي/);
  assert.equal(bar.dataset.state, 'done');
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(reloaded, 1, 'الصفحة اتعادت');
});

test('التحديث: المؤشر بيتعمل مرة واحدة ومش بيتكرر', () => {
  const { document } = loadPage('index.html');
  const first = createIndicator(document);
  const second = createIndicator(document);
  assert.equal(first, second);
  assert.equal(document.querySelectorAll('.ptr').length, 1);
});

test('التحديث: السحب لتحت من أول الصفحة بيشغّل التحديث بعد الحد', async () => {
  const { document } = loadPage('index.html');
  let reloaded = 0;
  assert.equal(wirePullToRefresh(document, { scrollY: () => 0, clearCache: () => {}, reload: () => { reloaded += 1; }, delay: 0 }), true);

  const fire = gesture(document);

  fire('touchstart', 10);
  fire('touchmove', 60);
  const bar = document.querySelector('.ptr');
  assert.equal(bar.classList.contains('is-on'), true, 'المؤشر ظهر أثناء السحب');
  assert.match(bar.textContent, /اسحب لتحت للتحديث/);
  fire('touchmove', 220);
  assert.match(bar.textContent, /سيب عشان يحدّث/);
  fire('touchend', 220);
  await flush();
  assert.equal(reloaded, 1, 'التحديث اتنفذ');
  assert.match(bar.textContent, /اتحدّث دلوقتي/);
});

test('التحديث: السحب القليل مبيحدّثش', async () => {
  const { document } = loadPage('index.html');
  let reloaded = 0;
  wirePullToRefresh(document, { scrollY: () => 0, clearCache: () => {}, reload: () => { reloaded += 1; }, delay: 0 });
  const fire = gesture(document);
  fire('touchstart', 10);
  fire('touchmove', 40);
  fire('touchend', 40);
  await flush();
  assert.equal(reloaded, 0, 'لسه محصلش تحديث');
});

test('التحديث: السحب جوّه البانر أو القايمة مش بيشغّل تحديث الصفحة', async () => {
  const { document } = loadPage('index.html');
  let reloaded = 0;
  wirePullToRefresh(document, { scrollY: () => 0, clearCache: () => {}, reload: () => { reloaded += 1; }, delay: 0 });
  const slider = document.querySelector('#home-slider');
  const fire = gesture(document);
  fire('touchstart', 10, slider);
  fire('touchmove', 220, slider);
  fire('touchend', 220, slider);
  await flush();
  assert.equal(reloaded, 0, 'سحب البانر مش بيتحسب تحديث صفحة');
});

test('التحديث: زرار «تحديث» في الهيدر موجود في الصفحات', async () => {
  const { document, storage } = loadPage('index.html');
  const { init } = await import('../assets/js/pages/home.js');
  await init({ document, storage, load: noLoad });
  const button = document.querySelector('.topbar-actions [data-action="refreshPage"]');
  assert.ok(button, 'زرار التحديث في الهيدر');
  assert.equal(button.getAttribute('aria-label'), 'تحديث');
  assert.equal(document.querySelectorAll('.topbar-actions [data-action="refreshPage"]').length, 1, 'مش مكرر');
});
