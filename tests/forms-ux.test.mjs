import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { loadPage, noLoad } from './helpers/dom.mjs';
import { ROOT } from './helpers/dom.mjs';
import { init as initLogin } from '../assets/js/pages/login.js';
import { wirePasswordToggles, togglePassword } from '../assets/js/ui.js';

const pages = readdirSync(ROOT).filter((name) => name.endsWith('.html'));

test('كل خانة كلمة سر في الموقع ليها عين تظهر/تخفي', async () => {
  const { document, storage } = loadPage('login.html');
  await initLogin({ document, storage, load: noLoad, fetchImpl: null });
  const input = document.querySelector('#f-password');
  const eye = input.closest('.field').querySelector('[data-action="togglePassword"]');
  assert.ok(eye, 'عين كلمة السر موجودة في صفحة الدخول');
  assert.equal(input.type, 'password');
  togglePassword(document, eye);
  assert.equal(input.type, 'text', 'العين بتظهر الكلمة');
  assert.equal(eye.getAttribute('aria-pressed'), 'true');
  togglePassword(document, eye);
  assert.equal(input.type, 'password', 'والعين ب تخفيها تاني');
});

test('كل صفحة فيها كلمة سر بتاخد العين من غير تعديل يدوي', () => {
  ['login.html', 'signup.html', 'change-password.html'].forEach((name) => {
    const { document } = loadPage(name);
    const count = wirePasswordToggles(document);
    assert.ok(count >= 1, `${name}: فيه عين واحدة على الأقل`);
    const pws = [...document.querySelectorAll('input[type="password"]')];
    pws.forEach((input) => {
      assert.ok(input.closest('.field').querySelector('[data-action="togglePassword"]'), `${name}: عين لكل خانة`);
    });
  });
});

test('كل لينكات الموقع سليمة: مفيش ;end ولا مسافات ولا سكيم غريب', () => {
  const bad = [];
  pages.forEach((name) => {
    const html = readFileSync(path.join(ROOT, name), 'utf8');
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    hrefs.forEach((href) => {
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      if (href.includes(';end') || /\s/.test(href) || href.includes('intent://')) bad.push(`${name}: ${href}`);
      if (/^[a-z]+:\/\//i.test(href) && !/^https?:\/\//i.test(href) && !/^whatsapp:\/\//i.test(href)) bad.push(`${name}: ${href}`);
    });
  });
  assert.deepEqual(bad, [], 'لينكات مبنية غلط');
});

test('لينك تطبيق المالك رابط https كامل مش intent://', async () => {
  const { ownerAppHref } = await import('../assets/js/owner-app.js');
  const href = ownerAppHref({ scheme: 'roseowner', deepLink: 'roseowner://open', packageName: 'com.rose.owner', apkUrl: 'https://example.test/owner.apk' });
  assert.equal(href, 'https://example.test/owner.apk');
  assert.doesNotMatch(href, /;end|intent:\/\//);
});

test('مفيش أي سكيم مخصص يتفتح من الموقع (سبب ERR_UNKNOWN_URL_SCHEME)', () => {
  const source = readFileSync(path.join(ROOT, 'assets/js/owner-app.js'), 'utf8');
  const body = source.slice(source.indexOf('export function openOwnerApp'));
  assert.doesNotMatch(body, /location\.href\s*=\s*(ownerDeepLink|`intent)/, 'مايفتحش intent:// في المتصفح');
  assert.doesNotMatch(body, /openWith\(ownerDeepLink/, 'مايفتحش اللينك العميق');
  const html = readFileSync(path.join(ROOT, 'account.html'), 'utf8');
  assert.doesNotMatch(html, /intent:\/\/|\.apk/, 'صفحة الحساب مافيهاش لينكات تحميل');
});
