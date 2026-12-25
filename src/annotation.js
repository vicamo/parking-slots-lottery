import {
  attributeDefinitions,
  normalizeSlots,
  accessibleSuggestions,
  validateSlotIds,
} from './annotation-slots.js';
import { drawLineMasks } from './annotation-masks.js';
import { bounds, overlaps } from './annotation-search.js';
import { fillRegion } from './annotation-fill.js';
import {
  interpolate,
  splitRow,
  validPoints,
  validateProject,
} from './annotation-geometry.js';
const $ = (id) => document.getElementById(id),
  ns = 'http://www.w3.org/2000/svg';
let project = {
    schemaVersion: 1,
    areaId: 'B1',
    prefix: 'B1-',
    viewBox: [0, 0, 1200, 800],
    drawingName: '',
    rows: [],
  },
  selected = null,
  mode = 'pan',
  pending = [],
  history = [],
  future = [],
  zoom = 1,
  drawingUrl = null,
  drag = null;
let drawingImage = null;
let fillPreviews = [];
const selection = new Set();
let attributesDirty = false,
  preferenceDirty = false;
let accessibleIds = [];
function editorSelection() {
  const rows = project.rows.filter((r) => selection.has(r.id));
  attributesDirty = false;
  preferenceDirty = false;
  $('selectionInfo').textContent = rows.length
    ? `已選取 ${rows.length} 個車格`
    : '尚未選取車格';
  $('slotId').disabled = rows.length !== 1;
  $('slotId').value = rows.length === 1 ? rows[0].slotId || '' : '';
  const same =
    rows.length && rows.every((r) => r.preference === rows[0].preference);
  $('preference').value = same ? rows[0].preference : 0;
  if (rows.length && !same) {
    $('preference').value = '';
    $('preference').placeholder = '多種值（未修改）';
  } else $('preference').placeholder = '';
  $('attributeChoices').replaceChildren();
  const names = new Map(attributeDefinitions.map((a) => [a.name, a.emoji]));
  for (const r of project.rows)
    for (const name of r.attributes) if (!names.has(name)) names.set(name, '');
  for (const [name, emoji] of names) {
    const label = document.createElement('label'),
      input = document.createElement('input');
    input.type = 'checkbox';
    input.value = name;
    input.checked =
      rows.length > 0 && rows.every((r) => r.attributes.includes(name));
    input.indeterminate =
      !input.checked && rows.some((r) => r.attributes.includes(name));
    input.onchange = () => {
      attributesDirty = true;
      for (const c of $('attributeChoices').querySelectorAll('input'))
        c.indeterminate = false;
      attributeSummary();
    };
    label.append(input, document.createTextNode(` ${emoji} ${name}`));
    $('attributeChoices').append(label);
  }
  attributeSummary();
}
function attributeSummary() {
  const inputs = [...$('attributeChoices').querySelectorAll('input')];
  $('attributeSummary').textContent = `車位屬性：${
    inputs.some((i) => i.indeterminate)
      ? '多種值（未修改）'
      : inputs
          .filter((i) => i.checked)
          .map((i) => i.value)
          .join('、') || '無'
  }`;
}
$('clearAttributes').onclick = () => {
  for (const c of $('attributeChoices').querySelectorAll('input')) {
    c.checked = false;
    c.indeterminate = false;
  }
  attributesDirty = true;
  attributeSummary();
};
$('preference').oninput = () => {
  preferenceDirty = true;
};
$('showIds').onchange = () => render();
$('clearSelection').onclick = () => {
  selection.clear();
  selected = null;
  editorSelection();
  render();
};

const message = (t) => {
  $('message').textContent = t;
};
const guard =
  (fn) =>
  async (...a) => {
    try {
      await fn(...a);
    } catch (e) {
      message(e.message);
    }
  };
const remember = () => {
  fillPreviews = [];
  history.push(JSON.stringify(project));
  if (history.length > 100) history.shift();
  future.length = 0;
};
function node(tag, attrs, text) {
  const e = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}
function position(e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
    $('canvas').getScreenCTM().inverse(),
  );
  return [p.x, p.y];
}
function fields() {
  const preference = Number($('preference').value);
  if (!Number.isInteger(preference) || preference < 0)
    throw Error('喜好順序需為非負整數');
  return {
    preference,
    attributes: [
      ...$('attributeChoices').querySelectorAll('input:checked'),
    ].map((i) => i.value),
  };
}
function select(row, additive = false) {
  if (additive) {
    if (selection.has(row.id)) selection.delete(row.id);
    else selection.add(row.id);
  } else {
    selection.clear();
    selection.add(row.id);
  }
  selected = selection.size === 1 ? [...selection][0] : null;
  editorSelection();
  render();
}
function render() {
  const overlay = $('overlay');
  overlay.replaceChildren();
  for (const stroke of project.lineMasks || [])
    overlay.append(
      node('polyline', {
        points: stroke.points.map((p) => p.join(',')).join(' '),
        fill: 'none',
        stroke: 'white',
        'stroke-width': stroke.width,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'pointer-events': 'none',
      }),
    );
  $('canvas').setAttribute('viewBox', project.viewBox.join(' '));
  $('canvas').style.width = `${zoom * 100}%`;
  $('background').setAttribute('x', project.viewBox[0]);
  $('background').setAttribute('y', project.viewBox[1]);
  $('background').setAttribute('width', project.viewBox[2]);
  $('background').setAttribute('height', project.viewBox[3]);
  let index = 1;
  const radius =
    (project.viewBox[2] /
      Math.max(1, $('canvas').getBoundingClientRect().width)) *
    5;
  for (const row of project.rows) {
    for (const points of splitRow(row)) {
      const polygon = node('polygon', {
        points: points.map((p) => p.join(',')).join(' '),
        class: selection.has(row.id) ? 'selected' : '',
      });
      polygon.onclick = (e) => {
        if (mode === 'erase') return;
        e.stopPropagation();
        select(row, e.ctrlKey || e.metaKey);
      };
      polygon.onpointerdown = (e) => {
        if (mode !== 'erase') e.stopPropagation();
      };
      polygon.dataset.slotKey = row.id;
      polygon.append(node('title', {}, row.slotId || '編號未設定'));
      overlay.append(polygon);
      const center = interpolate(points[0], points[2], 0.5);
      index++;
      if ($('showIds').checked) {
        const box = bounds(points),
          id = row.slotId || '?';
        overlay.append(
          node(
            'text',
            {
              x: center[0],
              y: center[1],
              'text-anchor': 'middle',
              'dominant-baseline': 'middle',
              'font-size': Math.min(
                radius * 1.8,
                (box[2] - box[0]) / (id.length * 0.65),
              ),
            },
            id,
          ),
        );
      }
    }
    if (selection.size === 1 && row.id === selected) {
      row.points.forEach((p, i) => {
        const h = node('circle', { cx: p[0], cy: p[1], r: radius });
        h.onpointerdown = (e) =>
          startDrag(e, { row, index: i, kind: 'corner' });
        overlay.append(h);
      });
      row.breaks.slice(1, -1).forEach((t, i) => {
        const p = interpolate(row.points[0], row.points[1], t);
        const h = node('circle', { cx: p[0], cy: p[1], r: radius * 0.7 });
        h.onpointerdown = (e) =>
          startDrag(e, { row, index: i + 1, kind: 'divider' });
        overlay.append(h);
      });
    }
  }
  for (const p of pending)
    overlay.append(
      node('circle', { cx: p[0], cy: p[1], r: radius, fill: '#e19729' }),
    );
  $('total').textContent =
    `已確認 ${index - 1} 位 · 待確認 ${fillPreviews.length} 位 · 合計 ${index - 1 + fillPreviews.length} 位`;
  for (const fillPreview of fillPreviews) {
    if (fillPreview.mask)
      overlay.append(
        node('image', {
          href: fillPreview.mask,
          x: fillPreview.x,
          y: fillPreview.y,
          width: fillPreview.size,
          height: fillPreview.size,
          'pointer-events': 'none',
        }),
      );
    const candidate = node('polygon', {
      points: fillPreview.points.map((p) => p.join(',')).join(' '),
      class: 'fill-preview',
    });
    candidate.onpointerdown = (e) => {
      if (mode !== 'erase') e.stopPropagation();
    };
    candidate.onclick = (e) => {
      if (mode === 'erase') return;
      e.stopPropagation();
      fillPreviews = fillPreviews.filter((c) => c !== fillPreview);
      render();
    };
    overlay.append(candidate);
  }
  $('fillAccept').disabled = !fillPreviews.length;
  $('fillCancel').disabled = !fillPreviews.length;
  $('undo').disabled = !history.length;
  $('redo').disabled = !future.length;
  $('pan').classList.toggle('active', mode === 'pan');
  $('rowMode').classList.toggle('active', mode === 'row');
  $('eraseLines').classList.toggle('active', mode === 'erase');
  for (const [id, panel, tool] of [
    ['pan', 'panOptions', 'pan'],
    ['rowMode', 'markOptions', 'row'],
    ['eraseLines', 'cutOptions', 'erase'],
  ]) {
    const active = mode === tool;
    $(id).setAttribute('aria-selected', String(active));
    $(id).tabIndex = active ? 0 : -1;
    $(panel).hidden = !active;
    $(panel).setAttribute('aria-labelledby', id);
  }
}
function startDrag(e, data) {
  e.stopPropagation();
  e.preventDefault();
  remember();
  drag = { ...data, pointer: e.pointerId, before: structuredClone(data.row) };
  $('canvas').setPointerCapture(e.pointerId);
}
function paintAt(seed) {
  const contains = (points) =>
    seed[0] >= Math.min(...points.map((p) => p[0])) &&
    seed[0] <= Math.max(...points.map((p) => p[0])) &&
    seed[1] >= Math.min(...points.map((p) => p[1])) &&
    seed[1] <= Math.max(...points.map((p) => p[1]));
  if (
    fillPreviews.some((c) => contains(c.points)) ||
    project.rows.some((r) => splitRow(r).some(contains))
  )
    return;
  if (!drawingImage) throw Error('請先載入圖面');
  const radius = Number($('fillRadius').value);
  if (!(radius >= 5 && radius <= 200))
    throw Error('搜尋距離需為 5–200 圖面單位');
  const scale = Math.min(24, 1536 / (radius * 2));
  const raster = document.createElement('canvas');
  raster.width = raster.height = Math.ceil(radius * 2 * scale);
  const ctx = raster.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, raster.width, raster.height);
  const [vx, vy, vw, vh] = project.viewBox;
  const ox = seed[0] - radius,
    oy = seed[1] - radius;
  ctx.drawImage(
    drawingImage,
    -(ox - vx) * scale,
    -(oy - vy) * scale,
    vw * scale,
    vh * scale,
  );
  drawLineMasks(ctx, project.lineMasks, ox, oy, scale);
  const pixels = ctx.getImageData(0, 0, raster.width, raster.height);
  const region = fillRegion(
    pixels.data,
    raster.width,
    raster.height,
    radius * scale,
    radius * scale,
    Number($('fillThreshold').value),
  );
  const mask = document.createElement('canvas');
  mask.width = raster.width;
  mask.height = raster.height;
  const maskCtx = mask.getContext('2d'),
    tint = maskCtx.createImageData(mask.width, mask.height);
  for (let i = 0; i < region.mask.length; i++)
    if (region.mask[i]) {
      tint.data[i * 4] = 255;
      tint.data[i * 4 + 1] = 160;
      tint.data[i * 4 + 3] = 100;
    }
  maskCtx.putImageData(tint, 0, 0);
  const candidate = {
    points: region.points.map(([x, y]) => [ox + x / scale, oy + y / scale]),
    mask: mask.toDataURL(),
    x: ox,
    y: oy,
    size: raster.width / scale,
  };
  fillPreviews.push(candidate);
  return;
}
$('canvas').onpointerdown = (e) => {
  if (e.button !== 0) return;
  if (mode === 'erase') {
    if (!drawingImage) {
      message('請先載入圖面');
      return;
    }
    const width = Number($('eraseWidth').value);
    if (!(width > 0 && width <= 50)) {
      message('剪線筆寬需大於 0 且不超過 50');
      return;
    }
    drag = {
      kind: 'erase',
      pointer: e.pointerId,
      points: [position(e)],
      width,
    };
    $('canvas').setPointerCapture(e.pointerId);
    const preview = node('polyline', {
      id: 'erasePreview',
      points: drag.points[0].join(','),
      stroke: 'white',
      'stroke-width': width,
      fill: 'none',
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    });
    $('overlay').append(preview);
    return;
  }
  if (mode === 'row') {
    if (!drawingImage) {
      message('請先載入圖面');
      return;
    }
    drag = { kind: 'paint', pointer: e.pointerId, points: [position(e)] };
    $('canvas').setPointerCapture(e.pointerId);
  } else {
    drag = {
      kind: 'pan',
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: $('viewport').scrollLeft,
      top: $('viewport').scrollTop,
    };
    $('canvas').setPointerCapture(e.pointerId);
  }
};
$('canvas').onpointermove = (e) => {
  if (!drag || drag.pointer !== e.pointerId) return;
  if (drag.kind === 'erase') {
    drag.points.push(position(e));
    $('erasePreview')?.setAttribute(
      'points',
      drag.points.map((p) => p.join(',')).join(' '),
    );
    return;
  }
  if (drag.kind === 'paint') {
    drag.points.push(position(e));
    return;
  }
  if (drag.kind === 'pan') {
    $('viewport').scrollLeft = drag.left - e.clientX + drag.x;
    $('viewport').scrollTop = drag.top - e.clientY + drag.y;
    return;
  }
  const p = position(e);
  if (drag.kind === 'corner') {
    const next = structuredClone(drag.row.points);
    next[drag.index] = p;
    if (validPoints(next)) drag.row.points = next;
  } else {
    const [a, b] = drag.row.points,
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
    drag.row.breaks[drag.index] = Math.max(
      drag.row.breaks[drag.index - 1] + 0.001,
      Math.min(drag.row.breaks[drag.index + 1] - 0.001, t),
    );
  }
  render();
};
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
  $('canvas').addEventListener(event, (e) => {
    if (!drag) return;
    if (drag.kind === 'erase') {
      const stroke = { points: drag.points, width: drag.width };
      drag = null;
      if (event !== 'pointercancel') {
        remember();
        (project.lineMasks ??= []).push(stroke);
        message('已暫時剪開線條，原圖不變。可復原，或清除全部遮罩。');
      }
      render();
      return;
    }
    if (drag.kind === 'paint') {
      const stroke = drag.points;
      drag = null;
      if (event === 'pointercancel') {
        render();
        return;
      }
      let skipped = 0;
      const before = fillPreviews.length;
      for (let i = 0; i < stroke.length; i++) {
        const a = stroke[Math.max(0, i - 1)],
          b = stroke[i];
        const steps = Math.max(
          1,
          Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])),
        );
        for (let j = 1; j <= steps; j++) {
          try {
            paintAt(interpolate(a, b, j / steps));
          } catch {
            skipped++;
          }
        }
      }
      render();
      message(
        `本筆新增 ${fillPreviews.length - before} 格，累積 ${fillPreviews.length} 格待確認。已略過 ${skipped} 個無法封閉或落在線條／文字的位置。`,
      );
      return;
    }

    if (event === 'pointercancel' && drag.row)
      Object.assign(drag.row, drag.before);
    drag = null;
    if ($('canvas').hasPointerCapture(e.pointerId))
      $('canvas').releasePointerCapture(e.pointerId);
    render();
  });
$('drawing').onchange = guard(async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let view = [0, 0, img.naturalWidth, img.naturalHeight];
    if (file.name.toLowerCase().endsWith('.svg')) {
      const doc = new DOMParser().parseFromString(
        await file.text(),
        'image/svg+xml',
      );
      if (doc.querySelector('parsererror')) throw Error('無效 SVG');
      const raw = doc.documentElement.getAttribute('viewBox');
      if (raw) view = raw.trim().split(/[ ,]+/).map(Number);
    }
    if (
      view.length !== 4 ||
      view.some((v) => !Number.isFinite(v)) ||
      view[2] <= 0 ||
      view[3] <= 0
    )
      throw Error('圖面尺寸無效');
    if (
      project.rows.length &&
      JSON.stringify(view) !== JSON.stringify(project.viewBox)
    )
      throw Error('圖面座標與標註不一致，請重新整理後載入新圖');
    if (drawingUrl) URL.revokeObjectURL(drawingUrl);
    drawingUrl = url;
    drawingImage = img;
    fillPreviews = [];
    project.viewBox = view;
    project.drawingName = file.name;
    $('background').setAttribute('href', url);
    render();
    message(`已載入 ${file.name}`);
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
});
$('fillAccept').onclick = guard(() => {
  if (!fillPreviews.length) throw Error('請先劃過車格');
  const f = fields();
  const candidates = fillPreviews;
  remember();
  for (const candidate of candidates)
    project.rows.push({
      id: `row-${crypto.randomUUID().slice(0, 8)}`,
      points: candidate.points,
      breaks: [0, 1],
      attributes: [...f.attributes],
      preference: f.preference,
    });
  render();
  message(`已確認 ${candidates.length} 個車格，可復原`);
});
$('fillCancel').onclick = () => {
  fillPreviews = [];
  render();
};
let searchWorker = null;
function stopSearch() {
  if (searchWorker) searchWorker.terminate();
  searchWorker = null;
  $('searchAll').disabled = false;
  $('searchCancel').disabled = true;
}
$('searchCancel').onclick = () => {
  stopSearch();
  message('已取消全圖搜尋，原標註不變');
};
$('searchAll').onclick = guard(async () => {
  if (!drawingImage || !project.rows.length)
    throw Error('請載入原圖與至少一個已確認車格作範本');
  stopSearch();
  $('searchAll').disabled = true;
  $('searchCancel').disabled = false;
  const snapshot = JSON.stringify(project),
    url = drawingUrl;
  try {
    message('正在渲染全圖，搜尋結果將列為待確認…');
    await new Promise((resolve) => setTimeout(resolve, 30));
    // Cancellation can occur during the rendering preparation.
    if (!$('searchAll').disabled) return;
    const [vx, vy, vw, vh] = project.viewBox;
    const scale = Math.min(8, Math.sqrt(24000000 / (vw * vh)));
    const raster = document.createElement('canvas');
    raster.width = Math.ceil(vw * scale);
    raster.height = Math.ceil(vh * scale);
    const context = raster.getContext('2d', { willReadFrequently: true });
    context.fillStyle = 'white';
    context.fillRect(0, 0, raster.width, raster.height);
    context.drawImage(drawingImage, 0, 0, raster.width, raster.height);
    drawLineMasks(
      context,
      project.lineMasks,
      vx,
      vy,
      raster.width / vw,
      raster.height / vh,
    );
    const pixels = context.getImageData(0, 0, raster.width, raster.height).data;
    const mask = new Uint8Array(raster.width * raster.height),
      threshold = Number($('fillThreshold').value);
    for (let i = 0; i < mask.length; i++)
      mask[i] =
        (pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2]) / 3 >= threshold
          ? 1
          : 0;
    const templates = [];
    for (const row of project.rows)
      for (const points of splitRow(row)) {
        const b = bounds(points),
          w = (b[2] - b[0]) * scale,
          h = (b[3] - b[1]) * scale;
        for (const t of [
          [w, h],
          [h, w],
        ])
          if (
            !templates.some(
              (a) =>
                Math.abs(a[0] / t[0] - 1) < 0.05 &&
                Math.abs(a[1] / t[1] - 1) < 0.05,
            )
          )
            templates.push(t);
      }
    const worker = new Worker(
      new URL('./annotation-search-worker.js', import.meta.url),
      { type: 'module' },
    );
    searchWorker = worker;
    worker.onerror = () => {
      stopSearch();
      message('全圖搜尋失敗，請縮小圖面或重新載入');
    };
    worker.onmessage = ({ data }) => {
      if (data.error) {
        stopSearch();
        message(data.error);
        return;
      }
      if (!data.boxes) {
        message(`全圖搜尋 ${Math.round(data.progress * 100)}%…`);
        return;
      }
      stopSearch();
      if (snapshot !== JSON.stringify(project) || url !== drawingUrl) {
        message('搜尋期間標註或圖面已變更，請重新搜尋');
        return;
      }
      const existing = [
        ...project.rows.flatMap((r) => splitRow(r).map(bounds)),
        ...fillPreviews.map((c) => bounds(c.points)),
      ];
      let added = 0;
      for (const b of data.boxes) {
        const box = [
          vx + b[0] / scale,
          vy + b[1] / scale,
          vx + b[2] / scale,
          vy + b[3] / scale,
        ];
        if (existing.some((a) => overlaps(a, box))) continue;
        fillPreviews.push({
          points: [
            [box[0], box[1]],
            [box[2], box[1]],
            [box[2], box[3]],
            [box[0], box[3]],
          ],
        });
        existing.push(box);
        added++;
      }
      render();
      message(
        `搜尋完成：新增 ${added} 個待確認候選，保留 ${project.rows.reduce((n, r) => n + r.breaks.length - 1, 0)} 個原車格。尺寸相近仍可能誤判；點候選框可移除，確認後再匯出。`,
      );
    };
    worker.postMessage(
      {
        mask: mask.buffer,
        width: raster.width,
        height: raster.height,
        templates,
      },
      [mask.buffer],
    );
  } catch (error) {
    stopSearch();
    throw error;
  }
});
document.querySelector('.tool-tabs').onkeydown = (event) => {
  const ids = ['pan', 'rowMode', 'eraseLines'],
    index = ids.indexOf(event.target.id);
  if (
    index < 0 ||
    !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
  )
    return;
  event.preventDefault();
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? 2
        : (index + (event.key === 'ArrowRight' ? 1 : 2)) % 3;
  $(ids[next]).click();
  $(ids[next]).focus();
};
$('eraseLines').onclick = () => {
  mode = 'erase';
  selected = null;
  selection.clear();
  editorSelection();
  pending = [];
  render();
  message(
    '只劃過要剪開的干擾線；不要遮掉真正車格邊界。修改遮罩會清除待確認候選。',
  );
};
$('clearMasks').onclick = () => {
  if (!project.lineMasks?.length) return;
  remember();
  project.lineMasks = [];
  render();
  message('已恢復原始線條，可復原');
};
$('pan').onclick = () => {
  mode = 'pan';
  pending = [];
  render();
};
$('rowMode').onclick = () => {
  mode = 'row';
  pending = [];
  render();
};
$('update').onclick = guard(() => {
  const rows = project.rows.filter((r) => selection.has(r.id));
  if (!rows.length) throw Error('請先選取車格');
  let preference;
  if (rows.length === 1 || preferenceDirty) {
    if (!$('preference').value.trim()) throw Error('請輸入喜好順序');
    preference = fields().preference;
  }
  const attributes = [
    ...$('attributeChoices').querySelectorAll('input:checked'),
  ].map((i) => i.value);
  const slotId = $('slotId').value.trim();
  if (
    rows.length === 1 &&
    slotId &&
    project.rows.some((r) => r.id !== rows[0].id && r.slotId === slotId)
  )
    throw Error('車格 ID 已存在');
  remember();
  for (const r of rows) {
    if (rows.length === 1 || attributesDirty) r.attributes = [...attributes];
    if (preference !== undefined) r.preference = preference;
    if (rows.length === 1) {
      if (slotId) r.slotId = slotId;
      else delete r.slotId;
    }
  }
  editorSelection();
  render();
  message(`已更新 ${rows.length} 個車格`);
});
$('delete').onclick = () => {
  if (!selection.size) return;
  const count = selection.size;
  remember();
  project.rows = project.rows.filter((r) => !selection.has(r.id));
  selection.clear();
  selected = null;
  editorSelection();
  render();
  message(`已刪除 ${count} 個車格，可復原`);
};
$('suggestAccessible').onclick = () => {
  accessibleIds = accessibleSuggestions(project.rows);
  selection.clear();
  accessibleIds.forEach((id) => selection.add(id));
  selected = selection.size === 1 ? [...selection][0] : null;
  editorSelection();
  $('applyAccessible').disabled = !accessibleIds.length;
  render();
  message(
    `找到 ${accessibleIds.length} 個面積較大、接近正方形的無障礙候選；請檢查後確認，或 Ctrl／⌘ 點擊排除。`,
  );
};
$('applyAccessible').onclick = () => {
  const rows = project.rows.filter(
    (r) => selection.has(r.id) && accessibleIds.includes(r.id),
  );
  if (!rows.length) return;
  remember();
  for (const r of rows)
    if (!r.attributes.includes('無障礙')) r.attributes.push('無障礙');
  accessibleIds = [];
  $('applyAccessible').disabled = true;
  editorSelection();
  render();
  message(`已將 ${rows.length} 格加上無障礙屬性`);
};
for (const [id, source, target] of [
  ['undo', history, future],
  ['redo', future, history],
])
  $(id).onclick = () => {
    if (!source.length) return;
    target.push(JSON.stringify(project));
    project = normalizeSlots(JSON.parse(source.pop()));
    selection.clear();
    editorSelection();
    selected = null;
    pending = [];
    render();
  };
$('plus').onclick = () => {
  zoom = Math.min(16, zoom * 1.25);
  render();
};
$('minus').onclick = () => {
  zoom = Math.max(0.25, zoom / 1.25);
  render();
};
$('fit').onclick = () => {
  zoom = 1;
  render();
};
function settings() {
  project.areaId = $('areaId').value.trim();
  project.prefix = $('prefix').value;
  validateProject(project);
  validateSlotIds(project.rows);
  return project;
}
function download(name, data, type = 'application/json') {
  if (
    !project.rows.length &&
    !window.confirm(
      `目前沒有已確認車格${fillPreviews.length ? `（有 ${fillPreviews.length} 格待確認）` : ''}。仍要匯出空資料嗎？`,
    )
  )
    return;
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('save').onclick = guard(() =>
  download('annotations.json', JSON.stringify(settings(), null, 2)),
);
$('import').onchange = guard(async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const next = normalizeSlots(validateProject(JSON.parse(await file.text())));
  validateSlotIds(next.rows);
  if (
    drawingUrl &&
    JSON.stringify(next.viewBox) !== JSON.stringify(project.viewBox)
  )
    throw Error('標註與已載入圖面座標不一致');
  remember();
  project = next;
  selection.clear();
  editorSelection();
  $('areaId').value = project.areaId;
  $('prefix').value = project.prefix || '';
  selected = null;
  pending = [];
  render();
  message('已載入標註，請確認圖面是同一檔案');
});
function slots() {
  settings();
  return project.rows.flatMap((row) =>
    splitRow(row).map((points) => ({
      id: row.slotId || `${project.prefix}${row.id.replace(/^row-/, '')}`,
      attributes: row.attributes,
      preference: row.preference,
      points,
    })),
  );
}
$('configExport').onclick = guard(() =>
  download(
    'parking.json',
    JSON.stringify(
      {
        schemaVersion: 1,
        vehicleTypes: {
          普通: [],
          無障礙: [{ name: '無障礙', emoji: '♿' }],
          充電: [{ name: '充電', emoji: '⚡' }],
          重機: [{ name: '重機', emoji: '🏍️' }],
        },
        areas: [
          {
            id: settings().areaId,
            slots: slots().map(({ id, attributes, preference }) => ({
              id,
              attributes,
              preference,
            })),
          },
        ],
      },
      null,
      2,
    ),
  ),
);
$('svgExport').onclick = guard(() => {
  const svg = node('svg', { xmlns: ns, viewBox: project.viewBox.join(' ') });
  for (const slot of slots()) {
    const g = node('g', { 'data-slot-id': slot.id });
    g.append(
      node('polygon', {
        points: slot.points.map((p) => p.join(',')).join(' '),
        fill: '#e3eddf',
        stroke: '#365f48',
        'stroke-width': 0.5,
      }),
    );
    const p = interpolate(slot.points[0], slot.points[2], 0.5);
    g.append(node('text', { x: p[0], y: p[1], 'font-size': 2 }, slot.id));
    svg.append(g);
  }
  download(
    'parking-slots.svg',
    new XMLSerializer().serializeToString(svg),
    'image/svg+xml',
  );
  message('已匯出車位圖層 SVG（不含原始建築圖），可搭配車位設定使用');
});
editorSelection();
render();
