import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSlot } from '../src/result-format.js';
const types = {
  普通: [],
  充電: [{ name: '充電', emoji: '⚡' }],
  無障礙: [{ name: '無障礙', emoji: '♿' }],
};
test('結果車位顯示編號、零起始喜好順序及逗號分隔屬性', () => {
  assert.equal(
    formatSlot(
      { id: 'B1-A01', preference: 0, attributes: ['充電', '無障礙'] },
      types,
    ),
    'B1-A01 (0) ⚡, ♿',
  );
  assert.equal(
    formatSlot({ id: 'B1-A02', preference: 3, attributes: [] }, types),
    'B1-A02 (3)',
  );
});
test('無 emoji 顯示名稱，未分配不加屬性', () => {
  assert.equal(
    formatSlot({ id: 'B1-A03', preference: 1, attributes: ['重機'] }, types),
    'B1-A03 (1) 重機',
  );
  assert.equal(formatSlot(undefined, types), '未分配');
});
