import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { loadPage, noLoad, EMBED_PAGES } from './helpers/dom.mjs';
import { ROOT } from './helpers/dom.mjs';
import { init as initLogin } from '../assets/js/pages/login.js';
import { wirePasswordToggles, togglePassword } from '../assets/js/ui.js';

const pages = readdirSync(ROOT).filter((name) => name.endsWith('.html') && !EMBED_PAGES.has(name));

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


test('مفيش زرار تطبيق مالك ولا أي لينك APK أو سكيم مخصص في الموقع', () => {
  const files = [...pages];
  const bad = [];
  files.forEach((name) => {
    const html = readFileSync(path.join(ROOT, name), 'utf8');
    if (/\.apk|intent:\/\/|roseowner:\/\//.test(html)) bad.push(name);
  });
  assert.deepEqual(bad, [], 'صفحات فيها لينك APK أو سكيم مخصص');
  const account = readFileSync(path.join(ROOT, 'assets/js/pages/account.js'), 'utf8');
  assert.doesNotMatch(account, /owner-app-btn|openOwnerApp|ownerAppHref/, 'زرار تطبيق المالك اتشال من صفحة الحساب');
});
