import test from 'node:test';
import assert from 'node:assert/strict';
import { draw, validate } from '../src/lottery.js';
const config = {
  vehicleTypes: { 普通: [], 充電: [{ name: '充電', emoji: '⚡' }] },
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
  c.vehicleTypes.特殊 = [{ name: '不存在' }];
  const r = draw(c, d, { pick: () => 0 });
  assert.deepEqual(
    r.map((x) => x.slot),
    [null, 'a'],
  );
});
test('屬性必須完全涵蓋，空需求屬性允許特殊位', () => {
  const c = structuredClone(config);
  c.vehicleTypes.雙重 = [{ name: '充電' }, { name: '無障礙' }];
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

test('省略車種等同普通，結果包含預設車種且不修改輸入', () => {
  const demand = {
    floors: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: [{ plate: 'x' }, { plate: 'y' }, { plate: 'z' }],
          },
        ],
      },
    ],
  };
  const original = structuredClone(demand);
  const explicit = structuredClone(demand);
  for (const request of explicit.floors[0].users[0].requests)
    request.type = '普通';
  const result = draw(config, demand, { pick: () => 0 });
  assert.deepEqual(result, draw(config, explicit, { pick: () => 0 }));
  assert.deepEqual(
    result.map((r) => r.slot),
    ['a', 'b', null],
  );
  assert.ok(result.every((r) => r.type === '普通'));
  assert.deepEqual(demand, original);
});

test('預設車種仍須設定，明確的無效車種不會套用預設', () => {
  const demand = {
    floors: [{ id: 'B1', users: [{ id: 'u', requests: [{ plate: 'x' }] }] }],
  };
  const missing = structuredClone(config);
  delete missing.vehicleTypes.普通;
  assert.throws(() => validate(missing, demand), /普通車種/);
  const nonempty = structuredClone(config);
  nonempty.vehicleTypes.普通 = ['充電'];
  assert.throws(() => validate(nonempty, demand), /普通車種/);
  for (const type of ['', null, '不存在']) {
    demand.floors[0].users[0].requests[0].type = type;
    assert.throws(() => validate(config, demand), /車牌或車種無效/);
  }
});

test('屬性依名稱匹配，emoji 可省略且不影響資格', () => {
  const c = structuredClone(config);
  const d = {
    floors: [
      {
        id: 'B1',
        users: [{ id: 'u', requests: [{ plate: 'x', type: '充電' }] }],
      },
    ],
  };
  for (const attribute of [{ name: '充電' }, { name: '充電', emoji: '🔋' }]) {
    c.vehicleTypes.充電 = [attribute];
    assert.equal(draw(c, d, { pick: () => 0 })[0].slot, 'b');
  }
});

test('拒絕車種屬性的重複名稱、無效名稱與 emoji', () => {
  for (const attributes of [
    ['充電'],
    [{ name: '' }],
    [{ name: '充電', emoji: 1 }],
    [{ name: '充電' }, { name: '充電', emoji: '⚡' }],
    [null],
  ]) {
    const c = structuredClone(config);
    c.vehicleTypes.充電 = attributes;
    assert.throws(() => validate(c, { floors: [] }), /屬性/);
  }
});

test('普通先分配無屬性車位，即使特殊車位喜好順序更佳', () => {
  const c = structuredClone(config);
  c.floors[0].slots[0].preference = 10;
  c.floors[0].slots[1].preference = 0;
  const d = {
    floors: [
      {
        id: 'B1',
        users: [
          { id: 'u', requests: [{ plate: 'ABC-001' }, { plate: 'ABC-002' }] },
        ],
      },
    ],
  };
  assert.deepEqual(
    draw(c, d, { pick: () => 0 }).map((r) => r.slot),
    ['a', 'b'],
  );
});

test('特殊需求先最少屬性、再喜好順序，並列才按抽籤規則選擇', () => {
  const c = structuredClone(config);
  c.floors[0].slots = [
    { id: 'combo', attributes: ['充電', '無障礙'], preference: 0 },
    { id: 'far', attributes: ['充電'], preference: 9 },
    { id: 'near-a', attributes: ['充電'], preference: 3 },
    { id: 'near-b', attributes: ['充電'], preference: 3 },
    { id: 'wrong', attributes: [], preference: 0 },
  ];
  const d = {
    floors: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: Array.from({ length: 5 }, (_, i) => ({
              plate: `ABC-00${i}`,
              type: '充電',
            })),
          },
        ],
      },
    ],
  };
  assert.deepEqual(
    draw(c, d, { tieBreak: 'id' }).map((r) => r.slot),
    ['near-a', 'near-b', 'far', 'combo', null],
  );
  assert.equal(draw(c, d, { pick: (n) => n - 1 })[0].slot, 'near-b');
});
