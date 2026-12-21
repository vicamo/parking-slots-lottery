import test from 'node:test';
import assert from 'node:assert/strict';
import { attributeSetKey, slotColors } from '../src/slot-colors.js';
const floors = [
  {
    slots: [
      { attributes: [] },
      { attributes: ['充電'] },
      { attributes: ['充電', '無障礙'] },
    ],
  },
  { slots: [{ attributes: ['無障礙', '充電'] }, { attributes: ['重機'] }] },
];
test('所有樓層依 distinct attribute set 分色，忽略順序與重複', () => {
  const colors = slotColors(floors);
  assert.equal(colors.size, 4);
  assert.equal(new Set(colors.values()).size, 4);
  assert.equal(
    attributeSetKey(['充電', '無障礙']),
    attributeSetKey(['無障礙', '充電', '充電']),
  );
  assert.ok(colors.has(attributeSetKey([])));
  assert.deepEqual(slotColors([...floors].reverse()), colors);
});
test('編輯屬性後重新計算組合，原始資料不變', () => {
  const original = structuredClone(floors);
  const changed = structuredClone(floors);
  changed[0].slots[0].attributes = ['新屬性'];
  const colors = slotColors(changed);
  assert.ok(colors.has(attributeSetKey(['新屬性'])));
  assert.ok(!colors.has(attributeSetKey([])));
  assert.deepEqual(floors, original);
  assert.equal(slotColors([]).size, 0);
});
