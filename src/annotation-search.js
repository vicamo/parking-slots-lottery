export function bounds(points) {
  return [
    Math.min(...points.map((p) => p[0])),
    Math.min(...points.map((p) => p[1])),
    Math.max(...points.map((p) => p[0])),
    Math.max(...points.map((p) => p[1])),
  ];
}
export function overlaps(a, b) {
  const intersection =
    Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
    Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return (
    intersection /
      Math.max(
        1e-9,
        Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])),
      ) >
    0.7
  );
}
// Mutates the binary mask (0=barrier, 1=unvisited white, 2=visited).
export function searchRegions(
  mask,
  width,
  height,
  templates,
  progress = () => {},
) {
  const queue = new Uint32Array(mask.length),
    found = [];
  for (let start = 0; start < mask.length; start++) {
    if (start % width === 0 && Math.floor(start / width) % 100 === 0)
      progress(start / mask.length);
    if (mask[start] !== 1) continue;
    let read = 0,
      write = 1,
      minX = width,
      minY = height,
      maxX = 0,
      maxY = 0,
      touches = false;
    queue[0] = start;
    mask[start] = 2;
    while (read < write) {
      const i = queue[read++],
        x = i % width,
        y = Math.floor(i / width);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1)
        touches = true;
      for (const n of [
        x > 0 ? i - 1 : -1,
        x + 1 < width ? i + 1 : -1,
        y > 0 ? i - width : -1,
        y + 1 < height ? i + width : -1,
      ])
        if (n >= 0 && mask[n] === 1) {
          mask[n] = 2;
          queue[write++] = n;
        }
    }
    if (touches) continue;
    const w = maxX - minX + 1,
      h = maxY - minY + 1;
    if (write / (w * h) < 0.55) continue;
    const template = templates.find(
      (t) => Math.abs(w / t[0] - 1) <= 0.18 && Math.abs(h / t[1] - 1) <= 0.18,
    );
    if (template) found.push([minX, minY, maxX + 1, maxY + 1]);
  }
  progress(1);
  return found;
}
