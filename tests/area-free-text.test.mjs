import test from 'node:test';
import assert from 'node:assert/strict';
import { areaTextOk, chooseArea, deliveryFor, readChosenArea, normalizeAreas } from '../assets/js/data/areas.js';

function makeStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}

test('منطقة التوصيل: كتابة حرة بحد أدنى حرفين وأقصى ١٢٠', () => {
  assert.equal(areaTextOk(''), false);
  assert.equal(areaTextOk('م'), false);
  assert.equal(areaTextOk('ميت الديبه بجوار المدرسة، خلف الصيدلية'), true);
  assert.equal(areaTextOk('ا'.repeat(121)), false);
});

test('عنوان مكتوب بإيد العميل بيتحسب بالسعر الافتراضي', () => {
  const storage = makeStorage();
  const areas = normalizeAreas([{ area: 'الطويله', price: 30 }, { area: 'سخا', price: 20 }]);
  chooseArea(storage, 'ميت الديبه بجوار المدرسة');
  assert.equal(readChosenArea(storage).name, 'ميت الديبه بجوار المدرسة');
  const picked = deliveryFor(areas, storage, 15);
  assert.equal(picked.known, true);
  assert.equal(picked.price, 15);
  assert.equal(picked.custom, true);
  assert.equal(picked.area, 'ميت الديبه بجوار المدرسة');
});

test('اختيار منطقة محفوظة بياخد سعرها مش الافتراضي', () => {
  const storage = makeStorage();
  const areas = normalizeAreas([{ area: 'الطويله', price: 30 }]);
  chooseArea(storage, 'الطويله');
  const picked = deliveryFor(areas, storage, 15);
  assert.equal(picked.price, 30);
  assert.equal(picked.custom, false);
});
