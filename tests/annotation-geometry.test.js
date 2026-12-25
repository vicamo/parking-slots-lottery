import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitRow,
  validPoints,
  validateProject,
} from '../src/annotation-geometry.js';
test('row division supports nonuniform boundaries and rejects crossed corners', () => {
  const points = [
    [0, 0],
    [10, 0],
    [10, 8],
    [0, 8],
  ];
  assert.ok(validPoints(points));
  assert.ok(!validPoints([points[0], points[2], points[1], points[3]]));
  const cells = splitRow({ points, breaks: [0, 0.3, 1] });
  assert.deepEqual(cells[0], [
    [0, 0],
    [3, 0],
    [3, 8],
    [0, 8],
  ]);
  assert.deepEqual(cells[1][1], [10, 0]);
});
test('annotation validation checks geometry and ordered divider positions', () => {
  const p = {
    schemaVersion: 1,
    prefix: 'B1-',
    areaId: 'B1',
    viewBox: [0, 0, 100, 100],
    rows: [
      {
        id: 'row',
        points: [
          [0, 0],
          [10, 0],
          [10, 8],
          [0, 8],
        ],
        breaks: [0, 0.5, 1],
        attributes: [],
        preference: 0,
        facing: 'bottom',
      },
    ],
  };
  assert.equal(validateProject(p), p);
  const bad = structuredClone(p);
  bad.rows[0].breaks = [0, 0.8, 0.2, 1];
  assert.throws(() => validateProject(bad));
});
