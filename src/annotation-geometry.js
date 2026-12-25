import { validateMasks } from './annotation-masks.js';
export function interpolate(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
export function splitRow(row) {
  return row.breaks
    .slice(0, -1)
    .map((t, i) => [
      interpolate(row.points[0], row.points[1], t),
      interpolate(row.points[0], row.points[1], row.breaks[i + 1]),
      interpolate(row.points[3], row.points[2], row.breaks[i + 1]),
      interpolate(row.points[3], row.points[2], t),
    ]);
}
export function validPoints(points) {
  if (
    !Array.isArray(points) ||
    points.length !== 4 ||
    points.some(
      (p) =>
        !Array.isArray(p) ||
        p.length !== 2 ||
        p.some((v) => typeof v !== 'number' || !Number.isFinite(v)),
    )
  )
    return false;
  const cross = points.map((a, i) => {
    const b = points[(i + 1) % 4],
      c = points[(i + 2) % 4];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  });
  return cross.every((v) => v > 1e-6) || cross.every((v) => v < -1e-6);
}
export function validateProject(p) {
  validateMasks(p.lineMasks);
  if (
    p.schemaVersion !== 1 ||
    typeof p.prefix !== 'string' ||
    !Array.isArray(p.viewBox) ||
    p.viewBox.length !== 4 ||
    p.viewBox.some((v) => typeof v !== 'number' || !Number.isFinite(v)) ||
    p.viewBox[2] <= 0 ||
    p.viewBox[3] <= 0 ||
    typeof p.areaId !== 'string' ||
    !p.areaId.trim() ||
    !Array.isArray(p.rows)
  )
    throw Error('無效標註格式');
  const ids = new Set();
  for (const r of p.rows) {
    if (
      typeof r.id !== 'string' ||
      ids.has(r.id) ||
      !validPoints(r.points) ||
      !Array.isArray(r.breaks) ||
      r.breaks.length < 2 ||
      r.breaks.length > 301 ||
      r.breaks[0] !== 0 ||
      r.breaks.at(-1) !== 1 ||
      r.breaks.some(
        (v, i) =>
          typeof v !== 'number' ||
          !Number.isFinite(v) ||
          (i && v <= r.breaks[i - 1]),
      ) ||
      !Number.isInteger(r.preference) ||
      r.preference < 0 ||
      !Array.isArray(r.attributes) ||
      r.attributes.some((a) => typeof a !== 'string') ||
      (r.facing !== undefined && !['top', 'bottom'].includes(r.facing))
    )
      throw Error('無效整排資料');
    ids.add(r.id);
  }
  return p;
}
