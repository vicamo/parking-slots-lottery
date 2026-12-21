import { validate, draw } from './lottery.js';
import { updateSlots } from './slot-edit.js';
import { sortResults } from './result-sort.js';
import { formatSlot } from './result-format.js';
import { attributeSetKey, slotColors } from './slot-colors.js';
const resultSort = new Map();
const selectedSlots = new Set();
const $ = (id) => document.getElementById(id),
  ns = 'http://www.w3.org/2000/svg';
let config,
  demand,
  results = [],
  active = null,
  snapshots = null;
const maps = new Map();
const floorZoom = new Map();
const status = (message) => {
  $('status').textContent = message;
};
const guard =
  (fn) =>
  async (...args) => {
    try {
      await fn(...args);
    } catch (e) {
      status(e.message);
    }
  };
function download(name, data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function sync() {
  $('config').value = JSON.stringify(config, null, 2);
  $('demand').value = JSON.stringify(demand, null, 2);
}
function invalidate() {
  selectedSlots.clear();
  results = [];
  snapshots = null;
  $('editor').textContent = '選擇車位以編輯';
}
function apply() {
  const c = JSON.parse($('config').value),
    d = JSON.parse($('demand').value);
  validate(c, d);
  config = c;
  demand = d;
  invalidate();
  tabs();
  status('設定已套用；舊抽籤結果已清除。');
}
function tabs() {
  $('tabs').replaceChildren();
  for (const [id, label] of [
    [null, '設定'],
    ...config.floors.map((f) => [f.id, f.name || f.id]),
  ]) {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = id === active ? 'active' : '';
    b.onclick = () => {
      selectedSlots.clear();
      $('editor').textContent = '選擇車位以編輯';
      active = id;
      tabs();
    };
    $('tabs').append(b);
  }
  $('settings').hidden = active !== null;
  $('floor').hidden = active === null;
  if (active !== null) render();
}
function svgNode(tag, attrs = {}, text) {
  const el = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
}
function sanitize(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (
    doc.querySelector('parsererror') ||
    doc.documentElement.localName !== 'svg'
  )
    throw Error('無效的 SVG');
  const allowed = new Set([
    'svg',
    'g',
    'rect',
    'path',
    'circle',
    'ellipse',
    'line',
    'polyline',
    'polygon',
    'text',
    'tspan',
    'title',
    'desc',
  ]);
  function clean(el) {
    if (!allowed.has(el.localName)) {
      el.remove();
      return;
    }
    for (const a of [...el.attributes])
      if (
        ![
          'id',
          'data-slot-id',
          'viewBox',
          'x',
          'y',
          'x1',
          'y1',
          'x2',
          'y2',
          'width',
          'height',
          'd',
          'points',
          'cx',
          'cy',
          'r',
          'rx',
          'ry',
          'transform',
          'fill',
          'stroke',
          'stroke-width',
          'opacity',
          'font-size',
          'font-weight',
          'text-anchor',
          'xmlns',
        ].includes(a.name) ||
        /url\s*\(|javascript:|data:/i.test(a.value)
      )
        el.removeAttribute(a.name);
    for (const child of [...el.children]) clean(child);
  }
  clean(doc.documentElement);
  return document.importNode(doc.documentElement, true);
}
function updateZoom(value, preserveCenter = true) {
  const viewport = $('map');
  const svg = viewport.querySelector('svg');
  if (!svg || active === null) return;
  const oldWidth = svg.getBoundingClientRect().width;
  const centerX = viewport.scrollLeft + viewport.clientWidth / 2;
  const centerY = viewport.scrollTop + viewport.clientHeight / 2;
  const zoom = Math.min(8, Math.max(0.5, value));
  floorZoom.set(active, zoom);
  svg.style.width = `${zoom * 100}%`;
  svg.style.height = 'auto';
  $('zoomLevel').textContent = `${Math.round(zoom * 100)}%`;
  $('zoomOut').disabled = zoom <= 0.5;
  $('zoomIn').disabled = zoom >= 8;
  if (preserveCenter && oldWidth) {
    const ratio = svg.getBoundingClientRect().width / oldWidth;
    viewport.scrollLeft = centerX * ratio - viewport.clientWidth / 2;
    viewport.scrollTop = centerY * ratio - viewport.clientHeight / 2;
  }
}
function render() {
  const floor = config.floors.find((f) => f.id === active);
  if (!floor) return;
  let svg;
  if (maps.has(active)) svg = maps.get(active).cloneNode(true);
  else {
    svg = svgNode('svg', {
      viewBox: `0 0 800 ${Math.max(220, Math.ceil(floor.slots.length / 8) * 110 + 30)}`,
    });
    floor.slots.forEach((s, i) => {
      const g = svgNode('g', { 'data-slot-id': s.id });
      g.append(
        svgNode('rect', {
          x: 15 + (i % 8) * 98,
          y: 20 + Math.floor(i / 8) * 110,
          width: 88,
          height: 95,
          rx: 6,
          fill: '#e6eee7',
          stroke: '#6c8a76',
        }),
        svgNode(
          'text',
          {
            x: 22 + (i % 8) * 98,
            y: 43 + Math.floor(i / 8) * 110,
            'font-size': 16,
            'font-weight': 700,
          },
          s.id,
        ),
      );
      svg.append(g);
    });
  }
  const scrollLeft = $('map').scrollLeft;
  const scrollTop = $('map').scrollTop;
  $('map').replaceChildren(svg);
  updateZoom(floorZoom.get(active) ?? 1, false);
  const centers = new Map();
  const geometry = new Map();
  const colors = slotColors(config.floors);
  const matches = [...svg.querySelectorAll('[data-slot-id], [id]')];
  for (const slot of floor.slots) {
    const el = matches.find(
      (e) => (e.getAttribute('data-slot-id') || e.id) === slot.id,
    );
    if (!el) continue;
    el.setAttribute('data-slot-id', slot.id);
    const color = colors.get(attributeSetKey(slot.attributes));
    const shapes = 'rect, path, circle, ellipse, polygon, polyline';
    if (el.matches(shapes)) el.setAttribute('fill', color);
    for (const shape of el.querySelectorAll(shapes))
      shape.setAttribute('fill', color);
    el.classList.toggle('selected-slot', selectedSlots.has(slot.id));
    el.onclick = (event) => {
      event.stopPropagation();
      if (event.ctrlKey || event.metaKey) {
        if (selectedSlots.has(slot.id)) selectedSlots.delete(slot.id);
        else selectedSlots.add(slot.id);
      } else {
        selectedSlots.clear();
        selectedSlots.add(slot.id);
      }
      render();
      const selection = floor.slots.filter((s) => selectedSlots.has(s.id));
      if (selection.length) edit(selection);
      else $('editor').textContent = '選擇車位以編輯';
    };
    const idLabel = el.matches('text') ? el : el.querySelector('text');
    if (idLabel) {
      idLabel.setAttribute('font-size', '16');
      idLabel.setAttribute('font-weight', '700');
    }
    const box = el.getBBox(),
      m = el.getCTM(),
      root = svg.getCTM();
    if (!m || !root) continue;
    const p = new DOMPoint(
      box.x + box.width / 2,
      box.y + box.height / 2,
    ).matrixTransform(root.inverse().multiply(m));
    centers.set(slot.id, p);
    geometry.set(slot.id, { box, matrix: root.inverse().multiply(m) });
  }
  const layer = svgNode('g', { 'pointer-events': 'none' });
  svg.append(layer);
  for (const s of floor.slots) {
    const p = centers.get(s.id);
    if (!p) continue;
    if ($('showLinks').checked)
      for (const [key, color] of [
        ['leftRight', '#ce9740'],
        ['frontBack', '#5b8ac0'],
      ])
        for (const id of s[key] || []) {
          const q = centers.get(id);
          if (q)
            layer.append(
              svgNode('line', {
                x1: p.x,
                y1: p.y,
                x2: q.x,
                y2: q.y,
                stroke: color,
                'stroke-width': 2,
                opacity: 0.6,
              }),
            );
        }
    layer.append(
      svgNode(
        'text',
        {
          x: geometry.get(s.id).box.x + geometry.get(s.id).box.width / 2,
          y: geometry.get(s.id).box.y + 30,
          transform: geometry.get(s.id).matrix.toString(),
          'text-anchor': 'middle',
          'font-size': 10,
          fill: '#365f48',
        },
        `喜好 ${s.preference}`,
      ),
    );
    const r = results.find((r) => r.floor === active && r.slot === s.id);
    const showResult = r && $('showResults').checked;
    if (s.attributes.length) {
      const { box, matrix } = geometry.get(s.id);
      const attributes = svgNode('g', { transform: matrix.toString() });
      const rows = Math.ceil(s.attributes.length / 2);
      const rowHeight = Math.min(
        22,
        Math.max(3, (box.height - (showResult ? 62 : 34)) / rows),
      );
      s.attributes.forEach((name, index) => {
        const attribute = Object.values(config.vehicleTypes)
          .flat()
          .find((a) => a.name === name) || { name };
        const row = Math.floor(index / 2);
        const columns = Math.min(2, s.attributes.length - row * 2);
        const columnWidth = box.width / columns;
        const text = svgNode(
          'text',
          {
            x: box.x + columnWidth * ((index % 2) + 0.5),
            y: box.y + box.height - 6 - row * rowHeight,
            'text-anchor': 'middle',
            'font-size': Math.min(attribute.emoji ? 18 : 10, rowHeight - 2),
            fill: '#365f48',
          },
          attribute.emoji || attribute.name,
        );
        attributes.append(text);
      });
      layer.append(attributes);
    }
    if (showResult) {
      const { box, matrix } = geometry.get(s.id);
      const resultLayer = svgNode('g', { transform: matrix.toString() });
      resultLayer.append(
        svgNode('rect', {
          x: box.x + 2,
          y: box.y + 34,
          width: Math.max(1, box.width - 4),
          height: 22,
          fill: '#163e36',
          rx: 3,
        }),
        svgNode(
          'text',
          {
            x: box.x + box.width / 2,
            y: box.y + 43,
            'text-anchor': 'middle',
            'font-size': 8,
            fill: 'white',
          },
          r.user,
        ),
        svgNode(
          'text',
          {
            x: box.x + box.width / 2,
            y: box.y + 53,
            'text-anchor': 'middle',
            'font-size': 8,
            fill: 'white',
          },
          r.plate,
        ),
      );
      layer.append(resultLayer);
    }
  }

  $('map').scrollLeft = scrollLeft;
  $('map').scrollTop = scrollTop;
  renderResults();
}
function renderResults() {
  const sorting = resultSort.get(active);
  let rows = results.filter((r) => r.floor === active);
  if (sorting) rows = sortResults(rows, sorting.field, sorting.direction);
  $('results').replaceChildren();
  if (!rows.length) {
    $('results').textContent = '尚未抽籤';
    return;
  }
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headings = document.createElement('tr');
  for (const [field, label] of [
    ['round', '輪次'],
    ['rank', '順位'],
    ['user', '使用人'],
    ['plate', '車牌'],
    ['type', '車種'],
    ['slot', '車位'],
  ]) {
    const th = document.createElement('th');
    th.scope = 'col';
    const current = sorting?.field === field;
    th.setAttribute(
      'aria-sort',
      current
        ? sorting.direction === 'asc'
          ? 'ascending'
          : 'descending'
        : 'none',
    );
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.sortField = field;
    button.textContent = `${label} ${current ? (sorting.direction === 'asc' ? '▲' : '▼') : '↕'}`;
    button.onclick = () => {
      resultSort.set(active, {
        field,
        direction: current && sorting.direction === 'asc' ? 'desc' : 'asc',
      });
      renderResults();
      $('results').querySelector(`[data-sort-field="${field}"]`).focus();
    };
    th.append(button);
    headings.append(th);
  }
  thead.append(headings);
  const tbody = document.createElement('tbody');
  const slots = new Map(
    config.floors
      .find((f) => f.id === active)
      .slots.map((slot) => [slot.id, slot]),
  );
  for (const r of rows) {
    const tr = document.createElement('tr');
    for (const value of [
      r.round,
      r.rank ?? '—',
      r.user,
      r.plate,
      r.type,
      formatSlot(slots.get(r.slot), config.vehicleTypes),
    ]) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
  $('results').append(table);
}
function edit(selection) {
  const slot = selection[0];
  const multiple = selection.length > 1;
  let attributesChanged = false;
  let preferenceChanged = false;
  const panel = $('editor');
  panel.replaceChildren();
  const heading = document.createElement('h2');
  heading.textContent = multiple
    ? `已選取 ${selection.length} 個車位`
    : slot.id;
  panel.append(heading);
  if (multiple) {
    const hint = document.createElement('p');
    hint.textContent = `${selection.map((s) => s.id).join('、')}。僅套用修改過的欄位；屬性修改後將統一取代所有選取車位的屬性。`;
    panel.append(hint);
  }
  const attributes = new Map();
  for (const attrs of Object.values(config.vehicleTypes))
    for (const attr of attrs) attributes.set(attr.name, attr);
  for (const floor of config.floors)
    for (const space of floor.slots)
      for (const name of space.attributes)
        if (!attributes.has(name)) attributes.set(name, { name });
  const dropdown = document.createElement('details');
  dropdown.className = 'attribute-select';
  const summary = document.createElement('summary');
  const choices = [];
  const updateSummary = () => {
    const selected = choices.filter(({ input }) => input.checked);
    if (
      multiple &&
      !attributesChanged &&
      selection.some(
        (s) =>
          JSON.stringify([...s.attributes].sort()) !==
          JSON.stringify([...slot.attributes].sort()),
      )
    ) {
      summary.textContent = '車位屬性：多種值（未修改）';
      return;
    }
    summary.textContent = `車位屬性：${selected.map(({ attr }) => (attr.emoji ? `${attr.emoji} ${attr.name}` : attr.name)).join('、') || '無'}`;
  };
  dropdown.append(summary);
  for (const attr of attributes.values()) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = selection.every((s) => s.attributes.includes(attr.name));
    input.indeterminate =
      !input.checked && selection.some((s) => s.attributes.includes(attr.name));
    input.onchange = () => {
      attributesChanged = true;
      for (const choice of choices) choice.input.indeterminate = false;
      updateSummary();
    };
    label.append(
      input,
      document.createTextNode(
        attr.emoji ? ` ${attr.emoji} ${attr.name}` : ` ${attr.name}`,
      ),
    );
    dropdown.append(label);
    choices.push({ input, attr });
  }
  updateSummary();
  const clearAttributes = document.createElement('button');
  clearAttributes.type = 'button';
  clearAttributes.textContent = '清空屬性';
  clearAttributes.onclick = () => {
    attributesChanged = true;
    for (const { input } of choices) {
      input.checked = false;
      input.indeterminate = false;
    }
    updateSummary();
  };
  dropdown.append(clearAttributes);
  panel.append(dropdown);
  const inputs = {};
  for (const [key, label] of [
    ['preference', '喜好順序'],
    ['leftRight', '左右相鄰 ID（逗號分隔）'],
    ['frontBack', '前後相鄰 ID（逗號分隔）'],
  ]) {
    if (multiple && key !== 'preference') continue;
    const l = document.createElement('label');
    l.textContent = label;
    const input = document.createElement('input');
    input.type = key === 'preference' ? 'number' : 'text';
    input.value = Array.isArray(slot[key])
      ? slot[key].join(', ')
      : (slot[key] ?? '');
    if (key === 'preference') {
      input.min = '0';
      input.step = '1';
      if (multiple && selection.some((s) => s.preference !== slot.preference)) {
        input.value = '';
        input.placeholder = '多種值（未修改）';
      }
      input.oninput = () => {
        preferenceChanged = true;
      };
    }
    l.append(input);
    panel.append(l);
    inputs[key] = input;
  }
  const save = document.createElement('button');
  save.textContent = '儲存車位';
  save.onclick = guard(() => {
    const changes = {};
    if (!multiple || attributesChanged)
      changes.attributes = choices
        .filter(({ input }) => input.checked)
        .map(({ attr }) => attr.name);
    if (!multiple || preferenceChanged) {
      if (!inputs.preference.value.trim()) throw Error('請輸入喜好順序');
      changes.preference = Number(inputs.preference.value);
    }
    if (multiple && !Object.keys(changes).length) {
      status('尚未修改任何欄位。');
      return;
    }
    const ids = selection.map((s) => s.id);
    const draft = updateSlots(config, active, ids, changes);
    if (!multiple) {
      const target = draft.floors
        .find((f) => f.id === active)
        .slots.find((s) => s.id === slot.id);
      for (const key of ['leftRight', 'frontBack'])
        target[key] = inputs[key].value
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean);
    }
    validate(draft, demand);
    config = draft;
    invalidate();
    sync();
    render();
    status('已儲存車位，抽籤結果已清除。');
  });
  panel.append(save);
}
$('apply').onclick = guard(apply);
for (const [id, target] of [
  ['configFile', 'config'],
  ['demandFile', 'demand'],
])
  $(id).onchange = guard(async (e) => {
    const f = e.target.files[0];
    if (f) $(target).value = await f.text();
    status('檔案已讀取，請按套用設定。');
  });
$('svgFile').onchange = guard(async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const svg = sanitize(await f.text());
  const ids = [...svg.querySelectorAll('[data-slot-id], [id]')].map(
    (e) => e.getAttribute('data-slot-id') || e.id,
  );
  const missing = config.floors
    .find((f) => f.id === active)
    .slots.filter((s) => !ids.includes(s.id));
  if (missing.length)
    throw Error(`SVG 缺少車位: ${missing.map((s) => s.id).join(', ')}`);
  maps.set(active, svg);
  render();
  status('已載入安全清理後的 SVG。');
});
$('showLinks').onchange = render;
$('zoomIn').onclick = () => updateZoom((floorZoom.get(active) ?? 1) * 1.25);
$('zoomOut').onclick = () => updateZoom((floorZoom.get(active) ?? 1) / 1.25);
$('zoomReset').onclick = () => {
  updateZoom(1, false);
  $('map').scrollLeft = 0;
  $('map').scrollTop = 0;
};
$('showResults').onchange = render;
$('draw').onclick = guard(() => {
  apply();
  results = draw(config, demand, { tieBreak: $('tie').value });
  snapshots = {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    config: structuredClone(config),
    demand: structuredClone(demand),
    rules: { tieBreak: $('tie').value },
    results,
  };
  if (active !== null) render();
  status(
    `抽籤完成：${results.filter((r) => r.slot !== null).length} 筆分配，${results.filter((r) => r.slot === null).length} 筆未分配。`,
  );
});
$('exportConfig').onclick = guard(() => {
  apply();
  download('parking.json', config);
});
$('exportDemand').onclick = guard(() => {
  apply();
  download('demand.json', demand);
});
$('exportResult').onclick = guard(() => {
  if (!snapshots) throw Error('請先執行抽籤');
  download('lottery-result.json', snapshots);
});
async function demo() {
  const [c, d] = await Promise.all([
    fetch('./examples/parking.json').then((r) => r.json()),
    fetch('./examples/demand.json').then((r) => r.json()),
  ]);
  const floorMaps = await Promise.all(
    c.floors.map(async (floor) => {
      const response = await fetch(`./examples/${floor.id}.svg`);
      if (!response.ok) throw Error(`無法載入範例平面圖：${floor.id}`);
      return [floor.id, sanitize(await response.text())];
    }),
  );
  config = c;
  demand = d;
  active = null;
  maps.clear();
  for (const [id, svg] of floorMaps) maps.set(id, svg);
  sync();
  apply();
}
const mapViewport = $('map');
let pan = null;
let suppressPanClick = false;
mapViewport.addEventListener('pointerdown', (event) => {
  suppressPanClick = false;
  if (
    !event.isPrimary ||
    event.button !== 0 ||
    event.target.closest('[data-slot-id]')
  )
    return;
  const bounds = mapViewport.getBoundingClientRect();
  if (
    event.clientX >=
      bounds.left + mapViewport.clientLeft + mapViewport.clientWidth ||
    event.clientY >=
      bounds.top + mapViewport.clientTop + mapViewport.clientHeight
  )
    return;
  pan = {
    pointerId: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    left: mapViewport.scrollLeft,
    top: mapViewport.scrollTop,
  };
  mapViewport.setPointerCapture(event.pointerId);
});
mapViewport.addEventListener('pointermove', (event) => {
  if (!pan || event.pointerId !== pan.pointerId) return;
  const dx = event.clientX - pan.x;
  const dy = event.clientY - pan.y;
  if (!suppressPanClick && Math.hypot(dx, dy) < 4) return;
  suppressPanClick = true;
  mapViewport.classList.add('panning');
  mapViewport.scrollLeft = pan.left - dx;
  mapViewport.scrollTop = pan.top - dy;
  event.preventDefault();
});
function endPan(event) {
  if (!pan || event.pointerId !== pan.pointerId) return;
  pan = null;
  mapViewport.classList.remove('panning');
  if (mapViewport.hasPointerCapture(event.pointerId))
    mapViewport.releasePointerCapture(event.pointerId);
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  mapViewport.addEventListener(type, endPan);
mapViewport.addEventListener(
  'click',
  (event) => {
    if (!suppressPanClick) return;
    suppressPanClick = false;
    event.preventDefault();
    event.stopPropagation();
  },
  true,
);
$('demo').onclick = guard(demo);
guard(demo)();
