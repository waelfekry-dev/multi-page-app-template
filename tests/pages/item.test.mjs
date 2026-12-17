import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, click, noLoad } from '../helpers/dom.mjs';
import { readCart, readFavorites } from '../../assets/js/store.js';
import { findItem } from '../../assets/js/data/catalog.js';
import { init } from '../../assets/js/pages/item.js';
import { applySheetData } from '../../assets/js/data/live.js';
import { chooseArea } from '../../assets/js/data/areas.js';

test('تفاصيل العنصر: تفتح العنصر من الرابط مباشرة', async () => {
  const { document, storage } = loadPage('item.html');
  const result = await init({ document, storage, load: noLoad, search: '?id=p-05' });

  assert.equal(result.item, 'p-05');
  assert.equal(document.querySelector('#item').dataset.state, 'found');
  assert.match(document.querySelector('#item').textContent, new RegExp(findItem('p-05').name));
});

test('تفاصيل العنصر: عداد الكمية يضبط ما يُضاف للسلة', async () => {
  const { dom, document, storage } = loadPage('item.html');
  await init({ document, storage, load: noLoad, search: '?id=p-05' });

  click(dom, document.querySelector('[data-action="incQty"]'));
  click(dom, document.querySelector('[data-action="incQty"]'));
  assert.equal(document.querySelector('#qty-value').textContent, '٣');

  click(dom, document.querySelector('[data-action="addToCartFromDetail"]'));
  assert.deepEqual(readCart(storage), [{ id: 'p-05', qty: 3 }]);
});

test('تفاصيل العنصر: زر المفضلة يضيف ويحذف', async () => {
  const { dom, document, storage } = loadPage('item.html');
  await init({ document, storage, load: noLoad, search: '?id=p-02' });

  click(dom, document.querySelector('[data-action="toggleFavoriteFromDetail"]'));
  assert.deepEqual(readFavorites(storage), ['p-02']);
  click(dom, document.querySelector('[data-action="toggleFavoriteFromDetail"]'));
  assert.deepEqual(readFavorites(storage), []);
});

test('تفاصيل العنصر: رقم غير موجود يعطي رسالة', async () => {
  const { document, storage } = loadPage('item.html');
  const result = await init({ document, storage, load: noLoad, search: '?id=nope' });
  assert.equal(result.item, null);
  assert.equal(document.querySelector('#item').dataset.state, 'missing');
  assert.match(document.querySelector('#item').textContent, /العنصر غير موجود/);
});

test('تفاصيل العنصر: ٣ صور تظهر كلها ودوسة على أي صورة بتفتح العارض الكبير', async () => {
  const { dom, document, storage } = loadPage('item.html');
  const photos = ['https://drive.google.com/thumbnail?id=a&sz=w400', 'https://drive.google.com/thumbnail?id=b&sz=w400', 'https://drive.google.com/thumbnail?id=c&sz=w400'];
  applySheetData({
    categories: [{ id: 'c-1', name: 'حلويات', photo: '' }],
    items: [{ id: 'p-05', name: 'تورتة', category: 'c-1', price: 100, photo: photos[0], photos, unit: 'قطعة', rating: 0, desc: '' }],
  });
  await init({ document, storage, load: noLoad, search: '?id=p-05' });
  const main = document.querySelector('#item-photo');
  assert.ok(main, 'الصورة الكبيرة موجودة');
  assert.equal(main.getAttribute('src'), photos[0]);
  const thumbs = [...document.querySelectorAll('.photo-thumb')];
  assert.equal(thumbs.length, 3, 'كل الصور ظاهرة تحت الصورة الكبيرة');
  assert.deepEqual(thumbs.map((t) => t.querySelector('img').getAttribute('src')), photos);
  assert.equal(thumbs[0].getAttribute('aria-pressed'), 'true');
  click(dom, thumbs[2]);
  const viewer = document.querySelector('.viewer');
  assert.ok(viewer, 'العارض الكبير اتفتح');
  assert.equal(viewer.dataset.index, '2', 'بيبدأ من الصورة اللي اتضغطت');
  assert.equal(document.querySelector('[data-field="viewer-count"]').textContent, '٣/٣');
  assert.equal(document.querySelectorAll('.viewer-slide').length, 3, 'كل صور الصنف جوه العارض');
  document.querySelector('[data-action="closeViewer"]').click();
  assert.equal(document.querySelector('.viewer'), null, 'العارض اتقفل');
});

test('تفاصيل العنصر: صنف بصورة واحدة مايعملش صف صور', async () => {
  const { document, storage } = loadPage('item.html');
  applySheetData({
    categories: [{ id: 'c-1', name: 'حلويات', photo: '' }],
    items: [{ id: 'p-05', name: 'تورتة', category: 'c-1', price: 100, photo: 'https://drive.google.com/thumbnail?id=one&sz=w400', unit: 'قطعة', rating: 0, desc: '' }],
  });
  await init({ document, storage, load: noLoad, search: '?id=p-05' });
  assert.equal(document.querySelectorAll('.photo-thumb').length, 0);
  assert.equal(document.querySelector('#item-photo').getAttribute('src'), 'https://drive.google.com/thumbnail?id=one&sz=w400');
});

test('كروت الأصناف: بتعرض الصورة الأساسية بس حتى لو الصنف له ٣ صور', async () => {
  const { document, storage } = loadPage('items.html');
  applySheetData({
    categories: [{ id: 'c-1', name: 'حلويات', photo: '' }],
    items: [{
      id: 'p-05', name: 'تورتة', category: 'c-1', price: 100,
      photo: 'https://drive.google.com/thumbnail?id=a&sz=w400',
      photos: ['https://drive.google.com/thumbnail?id=a&sz=w400', 'https://drive.google.com/thumbnail?id=b&sz=w400', 'https://drive.google.com/thumbnail?id=c&sz=w400'],
      unit: 'قطعة', rating: 0, desc: '',
    }],
  });
  const { init: initItems } = await import('../../assets/js/pages/items.js');
  await initItems({ document, storage, load: noLoad });
  const cards = [...document.querySelectorAll('#items .item-card, .item-card')];
  assert.ok(cards.length >= 1, 'فيه كارت للصنف');
  const images = cards.flatMap((card) => [...card.querySelectorAll('img')]);
  assert.equal(images.length, 1, 'الكارت فيه صورة واحدة بس');
  assert.equal(images[0].getAttribute('src'), 'https://drive.google.com/thumbnail?id=a&sz=w400');
});
