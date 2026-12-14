import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export function loadPage(file, options = {}) {
  const html = readFileSync(path.join(ROOT, file), 'utf8');
  const dom = new JSDOM(html, { url: options.url || `https://example.test/${file}` });
  return { dom, document: dom.window.document, storage: dom.window.localStorage };
}

export function click(dom, element) {
  element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  return element;
}

export function submit(dom, form) {
  form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  return form;
}
