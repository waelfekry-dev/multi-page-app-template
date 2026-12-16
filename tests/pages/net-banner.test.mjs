import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from '../helpers/dom.mjs';
import { watchNetwork } from '../../assets/js/ui.js';

function setOnline(dom, value) {
  Object.defineProperty(dom.window.navigator, 'onLine', { value, configurable: true });
}

test('النت واقف: شريط واضح بيظهر أول ما الشبكة تقطع وبيختفي لما ترجع', () => {
  const { dom, document } = loadPage('cod.html');
  setOnline(dom, true);
  watchNetwork(document);
  assert.equal(document.querySelector('#net-banner'), null, 'شريط مخفي والنت شغال');

  setOnline(dom, false);
  dom.window.dispatchEvent(new dom.window.Event('offline'));
  const bar = document.querySelector('#net-banner');
  assert.ok(bar, 'الشريط ظهر');
  assert.match(bar.textContent, /النت واقف/);
  assert.equal(bar.parentElement.tagName, 'MAIN', 'الشريط جوه المحتوى مش فوق الهيدر');

  setOnline(dom, true);
  dom.window.dispatchEvent(new dom.window.Event('online'));
  assert.equal(document.querySelector('#net-banner'), null, 'الشريط اتشال بعد رجوع النت');
});

test('النت واقف: الصفحة اللي بتفتح من غير نت بتطلع الشريط من أول لحظة', () => {
  const { dom, document } = loadPage('items.html');
  setOnline(dom, false);
  watchNetwork(document);
  assert.match(document.querySelector('#net-banner').textContent, /النسخة المحفوظة على جهازك/);
});
