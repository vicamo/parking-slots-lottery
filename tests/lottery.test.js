import test from 'node:test';
import assert from 'node:assert/strict';
import { draw, validate } from '../src/lottery.js';
const config = {
  vehicleTypes: { 普通: [], 充電: ['充電'] },
  floors: [
    {
      id: 'B1',
      slots: [
        { id: 'a', attributes: [], preference: 0 },
        { id: 'b', attributes: ['充電'], preference: 1 },
      ],
    },
  ],
};
test('依喜好配置、不重複車位、每輪重新排序', () => {
  const d = {
    floors: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: [
              { plate: 'x', type: '普通' },
              { plate: 'y', type: '普通' },
            ],
          },
          { id: 'v', requests: [{ plate: 'z', type: '充電' }] },
        ],
      },
    ],
  };
  const r = draw(config, d, { pick: (n) => n - 1 });
  assert.deepEqual(
    r.map((x) => x.slot),
    ['a', 'b', null],
  );
  assert.deepEqual(
    r.map((x) => x.round),
    [1, 1, 2],
  );
});
test('前輪落選仍參與後輪', () => {
  const d = {
    floors: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: [
              { plate: 'x', type: '特殊' },
              { plate: 'y', type: '普通' },
            ],
          },
        ],
      },
    ],
  };
  const c = structuredClone(config);
  c.vehicleTypes.特殊 = ['不存在'];
  const r = draw(c, d, { pick: () => 0 });
  assert.deepEqual(
    r.map((x) => x.slot),
    [null, 'a'],
  );
});
test('屬性必須完全涵蓋，空需求屬性允許特殊位', () => {
  const c = structuredClone(config);
  c.vehicleTypes.雙重 = ['充電', '無障礙'];
  const d = {
    floors: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: [
              { plate: 'x', type: '雙重' },
              { plate: 'y', type: '普通' },
              { plate: 'z', type: '普通' },
            ],
          },
        ],
      },
    ],
  };
  assert.deepEqual(
    draw(c, d, { pick: () => 0 }).map((x) => x.slot),
    [null, 'a', 'b'],
  );
});
test('拒絕重複 ID 與無效相鄰', () => {
  const c = structuredClone(config);
  c.floors[0].slots[0].leftRight = ['bad'];
  assert.throws(() => validate(c, { floors: [] }));
  c.floors[0].slots[0].leftRight = [];
  c.floors[0].slots[1].id = 'a';
  assert.throws(() => validate(c, { floors: [] }));
});
