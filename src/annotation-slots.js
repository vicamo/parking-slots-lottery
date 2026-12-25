import { splitRow } from './annotation-geometry.js';
export const attributeDefinitions = [
  { name: '無障礙', emoji: '♿' },
  { name: '充電', emoji: '⚡' },
  { name: '重機', emoji: '🏍️' },
];
export function normalizeSlots(project) {
  const copy = structuredClone(project);
  copy.rows = copy.rows.flatMap((row) =>
    splitRow(row).map((points, i) => {
      const result = {
        ...row,
        points,
        breaks: [0, 1],
        id: row.breaks.length === 2 ? row.id : `${row.id}:${i + 1}`,
      };
      delete result.facing;
      if (row.breaks.length !== 2) delete result.slotId;
      return result;
    }),
  );
  return copy;
}
export function slotArea(row) {
  const p = row.points;
  return (
    Math.abs(
      p.reduce((sum, a, i) => {
        const b = p[(i + 1) % p.length];
        return sum + a[0] * b[1] - a[1] * b[0];
      }, 0),
    ) / 2
  );
}
export function accessibleSuggestions(rows) {
  const areas = rows
    .map(slotArea)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  if (areas.length < 3) return [];
  const normal = areas[Math.floor(areas.length * 0.4)];
  return rows
    .filter((row) => {
      const p = row.points,
        w = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]),
        h = Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]);
      const ratio = w / h,
        area = slotArea(row) / normal;
      return (
        ratio > 0.75 &&
        ratio < 1.35 &&
        area > 2.2 &&
        area < 4.5 &&
        !row.attributes.includes('無障礙')
      );
    })
    .map((r) => r.id);
}
export function validateSlotIds(rows) {
  const ids = new Set();
  for (const row of rows) {
    if (row.slotId === undefined || row.slotId === '') continue;
    if (
      typeof row.slotId !== 'string' ||
      !row.slotId.trim() ||
      ids.has(row.slotId)
    )
      throw Error('車位 ID 不可空白或重複');
    ids.add(row.slotId);
  }
  return ids;
}
