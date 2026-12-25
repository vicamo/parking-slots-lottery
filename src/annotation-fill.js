// Extract a connected white region. Internal symbols become holes and do not
// affect its outer bounds. Touching the crop boundary is treated as a leak.
export function fillRegion(data, width, height, seedX, seedY, threshold = 190) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 3 ||
    height < 3 ||
    data.length !== width * height * 4
  )
    throw Error('無效圖像');
  if (!Number.isFinite(threshold) || threshold < 1 || threshold > 254)
    throw Error('亮度門檻需為 1–254');
  const x = Math.floor(seedX),
    y = Math.floor(seedY);
  if (x < 0 || y < 0 || x >= width || y >= height)
    throw Error('點選位置不在圖內');
  const open = (i) =>
    (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3 >= threshold;
  const start = y * width + x;
  if (!open(start)) throw Error('點到線條或文字，請點車格內的空白處');
  const visited = new Uint8Array(width * height),
    queue = new Uint32Array(width * height);
  let read = 0,
    write = 1,
    minX = x,
    maxX = x,
    minY = y,
    maxY = y;
  queue[0] = start;
  visited[start] = 1;
  while (read < write) {
    const i = queue[read++],
      px = i % width,
      py = Math.floor(i / width);
    if (px === 0 || py === 0 || px === width - 1 || py === height - 1)
      throw Error(
        '填色超出搜尋範圍，可能有斷線或點到車道；請換位置或調整搜尋距離',
      );
    minX = Math.min(minX, px);
    maxX = Math.max(maxX, px);
    minY = Math.min(minY, py);
    maxY = Math.max(maxY, py);
    for (const n of [i - 1, i + 1, i - width, i + width])
      if (!visited[n] && open(n)) {
        visited[n] = 1;
        queue[write++] = n;
      }
  }
  if (write < 16 || maxX - minX < 3 || maxY - minY < 3)
    throw Error('範圍太小，可能點到文字內部');
  // Do not claim irregular walkways or L-shaped spaces as rectangular slots.
  const occupancy = write / ((maxX - minX + 1) * (maxY - minY + 1));
  if (occupancy < 0.55)
    throw Error('填色範圍不似完整矩形車格，請換一處空白位置');
  return {
    points: [
      [minX, minY],
      [maxX + 1, minY],
      [maxX + 1, maxY + 1],
      [minX, maxY + 1],
    ],
    mask: visited,
    count: write,
  };
}
