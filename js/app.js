/* ============================================================
   app.js — UI, graph editor, params, main loop
   ============================================================ */
import { Graph } from './graph.js';
import { NODE_DEFS, CATEGORY_ORDER } from './nodes.js';
import { Viewport } from './renderer.js';

const $ = (id) => document.getElementById(id);

/* ============ state ============ */
const graph = new Graph();
const viewport = new Viewport($('viewport'));

let playing = true;
let simTime = 0;
let lastFrame = performance.now();
let fpsAccum = 0, fpsFrames = 0;
let selectedNode = null;

/* ============ graph canvas ============ */
const graphCanvas = $('graphCanvas');
const gctx = graphCanvas.getContext('2d');
let gW = 0, gH = 0;

let panX = 60, panY = 40, zoom = 1;

function resizeGraphCanvas() {
  const parent = graphCanvas.parentElement;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  gW = parent.clientWidth;
  gH = parent.clientHeight;
  graphCanvas.width = gW * dpr;
  graphCanvas.height = gH * dpr;
  graphCanvas.style.width = gW + 'px';
  graphCanvas.style.height = gH + 'px';
  gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeGraphCanvas);
const graphResizeObserver = typeof ResizeObserver !== 'undefined'
  ? new ResizeObserver(resizeGraphCanvas) : null;
if (graphResizeObserver) graphResizeObserver.observe(graphCanvas.parentElement);

const toScreen = (x, y) => ({ x: x * zoom + panX, y: y * zoom + panY });
const toWorld = (x, y) => ({ x: (x - panX) / zoom, y: (y - panY) / zoom });

const NODE_W = 170;
function nodeHeight(node) {
  const def = NODE_DEFS[node.type];
  return 34 + Math.max(1, def.inputs.length) * 18 + 8;
}
function socketPosition(node, index) {
  return { x: node.x, y: node.y + 34 + 18 + index * 18 };
}
function outputSocketPosition(node) {
  return { x: node.x + NODE_W, y: node.y + nodeHeight(node) / 2 };
}

/* ============ graph drawing ============ */
function drawGraph() {
  gctx.save();
  gctx.clearRect(0, 0, gW, gH);
  gctx.fillStyle = '#1b1e24';
  gctx.fillRect(0, 0, gW, gH);

  const gridStep = 40 * zoom;
  if (gridStep > 6) {
    gctx.strokeStyle = '#232730';
    gctx.lineWidth = 1;
    const ox = panX % gridStep, oy = panY % gridStep;
    for (let x = ox; x < gW; x += gridStep) {
      gctx.beginPath(); gctx.moveTo(x, 0); gctx.lineTo(x, gH); gctx.stroke();
    }
    for (let y = oy; y < gH; y += gridStep) {
      gctx.beginPath(); gctx.moveTo(0, y); gctx.lineTo(gW, y); gctx.stroke();
    }
  }

  gctx.lineWidth = 2;
  for (const node of graph.nodes) {
    for (let i = 0; i < node.inputs.length; i++) {
      const conn = node.inputs[i];
      if (!conn) continue;
      const src = graph.get(conn.from);
      if (!src) continue;
      drawWire(toScreen(outputSocketPosition(src).x, outputSocketPosition(src).y),
               toScreen(socketPosition(node, i).x, socketPosition(node, i).y), '#7f8ba3');
    }
  }

  for (const node of graph.nodes) drawNode(node);

  // Live preview while dragging a connection.
  if (dragState && dragState.type === 'connect') {
    const start = toScreen(outputSocketPosition(dragState.fromNode).x,
                           outputSocketPosition(dragState.fromNode).y);
    const end = dragState.pointer || start;
    drawWire(start, end, '#ff9f43');
  }
  gctx.restore();
}

function drawWire(a, b, color) {
  const dx = Math.max(40 * zoom, Math.abs(b.x - a.x) * 0.5);
  gctx.strokeStyle = color;
  gctx.beginPath();
  gctx.moveTo(a.x, a.y);
  gctx.bezierCurveTo(a.x + dx, a.y, b.x - dx, b.y, b.x, b.y);
  gctx.stroke();
}

function drawNode(node) {
  const def = NODE_DEFS[node.type];
  const h = nodeHeight(node);
  const p = toScreen(node.x, node.y);
  const w = NODE_W * zoom;
  const hh = h * zoom;

  gctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(gctx, p.x + 3, p.y + 3, w, hh, 6 * zoom); gctx.fill();

  gctx.fillStyle = '#252a33';
  roundRect(gctx, p.x, p.y, w, hh, 6 * zoom); gctx.fill();

  gctx.fillStyle = def.color;
  roundRectTop(gctx, p.x, p.y, w, 22 * zoom, 6 * zoom); gctx.fill();

  gctx.fillStyle = '#fff';
  gctx.font = `${Math.round(12 * zoom)}px system-ui, sans-serif`;
  gctx.textBaseline = 'middle';
  gctx.textAlign = 'left';
  gctx.fillText(def.label, p.x + 9 * zoom, p.y + 11 * zoom);

  if (selectedNode === node) {
    gctx.strokeStyle = '#ff9f43';
    gctx.lineWidth = 2;
    roundRect(gctx, p.x, p.y, w, hh, 6 * zoom); gctx.stroke();
  }

  if (node.error) {
    gctx.fillStyle = '#e5484d';
    gctx.beginPath();
    gctx.arc(p.x + w - 10 * zoom, p.y + 11 * zoom, 4 * zoom, 0, Math.PI * 2);
    gctx.fill();
  }

  gctx.font = `${Math.round(10 * zoom)}px system-ui, sans-serif`;
  for (let i = 0; i < def.inputs.length; i++) {
    const sp = socketPosition(node, i);
    const s = toScreen(sp.x, sp.y);
    gctx.fillStyle = '#3a4150';
    gctx.beginPath(); gctx.arc(s.x, s.y, 5 * zoom, 0, Math.PI * 2); gctx.fill();
    if (node.inputs[i]) {
      gctx.fillStyle = '#4ecdc4';
      gctx.beginPath(); gctx.arc(s.x, s.y, 3 * zoom, 0, Math.PI * 2); gctx.fill();
    }
    gctx.fillStyle = '#8f9bb0';
    gctx.fillText(def.inputs[i], s.x + 10 * zoom, s.y);
  }

  const os = toScreen(outputSocketPosition(node).x, outputSocketPosition(node).y);
  gctx.fillStyle = '#ff9f43';
  gctx.beginPath(); gctx.arc(os.x, os.y, 5 * zoom, 0, Math.PI * 2); gctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function roundRectTop(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/* ============ graph interaction ============ */
let dragState = null;
let activePointerId = null;

function eventToCanvas(event) {
  const rect = graphCanvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}
function hitInputSocket(world) {
  for (let ni = graph.nodes.length - 1; ni >= 0; ni--) {
    const node = graph.nodes[ni];
    const def = NODE_DEFS[node.type];
    for (let i = 0; i < def.inputs.length; i++) {
      const p = socketPosition(node, i);
      if (Math.hypot(world.x - p.x, world.y - p.y) <= Math.max(9, 11 / zoom))
        return { node, index: i };
    }
  }
  return null;
}
function hitOutputSocket(world) {
  for (let i = graph.nodes.length - 1; i >= 0; i--) {
    const node = graph.nodes[i];
    const p = outputSocketPosition(node);
    if (Math.hypot(world.x - p.x, world.y - p.y) <= Math.max(9, 11 / zoom)) return node;
  }
  return null;
}
function disconnectInput(target) {
  if (!target) return false;
  graph.disconnect(target.node.id, target.index);
  selectedNode = target.node;
  renderParams();
  return true;
}
function finishPointer(event) {
  if (!dragState || (activePointerId !== null && event.pointerId !== activePointerId)) return;
  const pos = eventToCanvas(event);
  const world = toWorld(pos.x, pos.y);

  if (dragState.type === 'connect') {
    const target = hitInputSocket(world);
    if (target && target.node !== dragState.fromNode) {
      const ok = graph.connect(dragState.fromNode.id, target.node.id, target.index);
      if (!ok) console.warn('Connection rejected (cycle or invalid socket).');
      selectedNode = target.node;
      renderParams();
    }
  }
  dragState = null;
  activePointerId = null;
  drawGraph();
}

graphCanvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button === 2) {
    e.preventDefault();
    const pos = eventToCanvas(e);
    const world = toWorld(pos.x, pos.y);
    const input = hitInputSocket(world);
    if (input && input.node.inputs[input.index]) {
      disconnectInput(input);
      return;
    }
    showContextMenu(e.clientX, e.clientY, world.x, world.y);
    return;
  }
  if (e.button !== 0 && e.button !== 1) return;
  const pos = eventToCanvas(e);
  const world = toWorld(pos.x, pos.y);

  if (e.button === 1 || (e.button === 0 && e.altKey)) {
    dragState = { type: 'pan', startX: pos.x, startY: pos.y, panX0: panX, panY0: panY };
    activePointerId = e.pointerId;
    graphCanvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    return;
  }

  // Starting a wire from an output socket takes priority over selecting the node.
  const outputNode = hitOutputSocket(world);
  if (outputNode) {
    dragState = { type: 'connect', fromNode: outputNode, pointer: pos };
    activePointerId = e.pointerId;
    graphCanvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    drawGraph();
    return;
  }

  // Shift-click or right-click on a connected input disconnects it.
  const input = hitInputSocket(world);
  if (input && e.shiftKey) {
    disconnectInput(input);
    return;
  }

  for (let i = graph.nodes.length - 1; i >= 0; i--) {
    const node = graph.nodes[i];
    if (world.x >= node.x && world.x <= node.x + NODE_W &&
        world.y >= node.y && world.y <= node.y + nodeHeight(node)) {
      selectedNode = node;
      renderParams();
      dragState = { type: 'node', node, offX: world.x - node.x, offY: world.y - node.y };
      activePointerId = e.pointerId;
      graph.nodes.splice(i, 1);
      graph.nodes.push(node);
      graphCanvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
  }

  selectedNode = null;
  renderParams();
  drawGraph();
});

graphCanvas.addEventListener('pointermove', (e) => {
  if (!dragState || (activePointerId !== null && e.pointerId !== activePointerId)) return;
  const pos = eventToCanvas(e);
  if (dragState.type === 'pan') {
    panX = dragState.panX0 + (pos.x - dragState.startX);
    panY = dragState.panY0 + (pos.y - dragState.startY);
  } else if (dragState.type === 'node') {
    const world = toWorld(pos.x, pos.y);
    dragState.node.x = world.x - dragState.offX;
    dragState.node.y = world.y - dragState.offY;
  } else if (dragState.type === 'connect') {
    dragState.pointer = pos;
  }
  drawGraph();
});

graphCanvas.addEventListener('pointerup', finishPointer);
graphCanvas.addEventListener('pointercancel', (e) => {
  if (activePointerId === e.pointerId) {
    dragState = null;
    activePointerId = null;
    drawGraph();
  }
});
// Defensive fallback for browsers that lose pointer capture.
window.addEventListener('pointerup', (e) => {
  if (dragState && activePointerId === e.pointerId) finishPointer(e);
});

graphCanvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const rect = graphCanvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const worldBefore = toWorld(mx, my);
  const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
  zoom = Math.max(0.25, Math.min(3, zoom * factor));
  panX = mx - worldBefore.x * zoom;
  panY = my - worldBefore.y * zoom;
}, { passive: false });

graphCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.key === 'Delete' || e.key === 'Backspace') {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (selectedNode) {
      graph.removeNode(selectedNode.id);
      selectedNode = null;
      renderParams();
    }
  }
  if (e.key === ' ') {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
    e.preventDefault();
    togglePlay();
  }
});

/* ---- context menu ---- */
let ctxMenuEl = null;
function showContextMenu(sx, sy, wx, wy) {
  hideContextMenu();
  const menu = document.createElement('div');
  menu.className = 'ctxmenu';
  menu.style.left = sx + 'px';
  menu.style.top = sy + 'px';

  for (const cat of CATEGORY_ORDER) {
    const types = Object.keys(NODE_DEFS).filter(t => NODE_DEFS[t].category === cat);
    if (!types.length) continue;
    const catEl = document.createElement('div');
    catEl.className = 'ctx-cat';
    catEl.textContent = cat;
    menu.appendChild(catEl);
    for (const type of types) {
      const item = document.createElement('div');
      item.className = 'ctx-item';
      item.textContent = NODE_DEFS[type].label;
      item.addEventListener('click', () => {
        const node = graph.addNode(type, wx, wy);
        selectedNode = node;
        renderParams();
        hideContextMenu();
      });
      menu.appendChild(item);
    }
  }

  document.body.appendChild(menu);
  ctxMenuEl = menu;
  const menuRect = menu.getBoundingClientRect();
  menu.style.left = Math.max(4, Math.min(sx, window.innerWidth - menuRect.width - 4)) + 'px';
  menu.style.top = Math.max(4, Math.min(sy, window.innerHeight - menuRect.height - 4)) + 'px';

  setTimeout(() => {
    const close = (ev) => {
      if (!menu.contains(ev.target)) {
        hideContextMenu();
        document.removeEventListener('mousedown', close);
      }
    };
    document.addEventListener('mousedown', close);
  }, 0);
}
function hideContextMenu() {
  if (ctxMenuEl) { ctxMenuEl.remove(); ctxMenuEl = null; }
}

/* ============ palette ============ */
function buildPalette() {
  const list = $('paletteList');
  list.innerHTML = '';
  for (const cat of CATEGORY_ORDER) {
    const types = Object.keys(NODE_DEFS).filter(t => NODE_DEFS[t].category === cat);
    if (!types.length) continue;
    const catEl = document.createElement('div');
    catEl.className = 'pal-cat';
    catEl.textContent = cat;
    list.appendChild(catEl);
    for (const type of types) {
      const def = NODE_DEFS[type];
      const item = document.createElement('div');
      item.className = 'pal-item';
      item.innerHTML = `<span class="dot" style="color:${def.color};background:${def.color}"></span>${def.label}`;
      item.addEventListener('click', () => {
        const cx = (gW / 2 - panX) / zoom;
        const cy = (gH / 2 - panY) / zoom;
        const node = graph.addNode(type, cx - NODE_W / 2 + (Math.random() - 0.5) * 40, cy + (Math.random() - 0.5) * 40);
        selectedNode = node;
        renderParams();
      });
      list.appendChild(item);
    }
  }
}

/* ============ params panel ============ */
function renderParams() {
  const body = $('paramBody');
  body.innerHTML = '';

  if (!selectedNode) {
    body.innerHTML = '<div class="hint">Select a node to edit its parameters.<br><br>Right-click the graph to add nodes. Drag from an output ● to an input ● to connect.</div>';
    return;
  }

  const def = NODE_DEFS[selectedNode.type];
  const header = document.createElement('div');
  header.className = 'param-header';
  header.innerHTML = `<span class="dot" style="background:${def.color}"></span>${def.label}`;
  body.appendChild(header);

  if (selectedNode.error) {
    const err = document.createElement('div');
    err.style.cssText = 'color:#ff8b8f;font-size:11px;margin-bottom:10px;padding:6px;background:#2a1618;border-radius:4px;border:1px solid #4a2628';
    err.textContent = '⚠ ' + selectedNode.error;
    body.appendChild(err);
  }

  for (const p of def.params) {
    const row = document.createElement('div');
    row.className = 'prow';
    const label = document.createElement('label');
    label.textContent = p.label || p.name;
    row.appendChild(label);
    const cur = selectedNode.params[p.name];

    if (p.type === 'number') {
      const input = document.createElement('input');
      input.type = 'number';
      input.value = cur;
      input.step = p.step || 0.01;
      if (p.min !== undefined) input.min = p.min;
      if (p.max !== undefined) input.max = p.max;
      input.addEventListener('input', () => {
        const v = parseFloat(input.value);
        if (!isNaN(v)) selectedNode.params[p.name] = v;
      });
      row.appendChild(input);
    } else if (p.type === 'vec3') {
      const wrap = document.createElement('div');
      wrap.className = 'vec3';
      for (let i = 0; i < 3; i++) {
        const input = document.createElement('input');
        input.type = 'number';
        input.step = p.step || 0.01;
        input.value = cur[i];
        input.addEventListener('input', () => {
          const v = parseFloat(input.value);
          if (!isNaN(v)) selectedNode.params[p.name][i] = v;
        });
        wrap.appendChild(input);
      }
      row.appendChild(wrap);
    } else if (p.type === 'bool') {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!cur;
      input.addEventListener('change', () => {
        selectedNode.params[p.name] = input.checked;
      });
      row.appendChild(input);
    } else if (p.type === 'select') {
      const sel = document.createElement('select');
      for (const opt of p.options) {
        const o = document.createElement('option');
        o.value = opt;
        o.textContent = opt;
        if (opt === cur) o.selected = true;
        sel.appendChild(o);
      }
      sel.addEventListener('change', () => {
        selectedNode.params[p.name] = sel.value;
      });
      row.appendChild(sel);
    } else if (p.type === 'color') {
      const input = document.createElement('input');
      input.type = 'color';
      input.value = rgbToHex(cur);
      input.addEventListener('input', () => {
        selectedNode.params[p.name] = hexToRgb(input.value);
      });
      row.appendChild(input);
    } else if (p.type === 'string') {
      const input = document.createElement('input');
      input.type = 'text';
      input.value = cur;
      input.addEventListener('input', () => {
        selectedNode.params[p.name] = input.value;
      });
      row.appendChild(input);
    } else if (p.type === 'code') {
      const ta = document.createElement('textarea');
      ta.value = cur;
      ta.addEventListener('input', () => {
        selectedNode.params[p.name] = ta.value;
      });
      row.appendChild(ta);
    }

    body.appendChild(row);
  }
}

function rgbToHex(rgb) {
  const c = (x) => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, '0');
  return '#' + c(rgb[0]) + c(rgb[1]) + c(rgb[2]);
}
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255
  ];
}

/* ============ playback & controls ============ */
function togglePlay() {
  playing = !playing;
  $('btnPlay').textContent = playing ? '⏸ Pause' : '▶ Play';
  $('btnPlay').classList.toggle('primary', playing);
}
$('btnPlay').addEventListener('click', togglePlay);

$('btnReset').addEventListener('click', () => {
  simTime = 0;
  for (const n of graph.nodes) n.state = null;
});

$('btnFit').addEventListener('click', () => viewport.frame());

$('btnWire').addEventListener('click', (e) => {
  e.currentTarget.classList.toggle('on');
  viewport.setWireframe(e.currentTarget.classList.contains('on'));
});
$('btnPoints').addEventListener('click', (e) => {
  e.currentTarget.classList.toggle('on');
  viewport.setShowPoints(e.currentTarget.classList.contains('on'));
});
$('btnGrid').addEventListener('click', (e) => {
  e.currentTarget.classList.toggle('on');
  viewport.toggleGrid();
});

/* ---- save / load / export ---- */
$('btnSave').addEventListener('click', () => {
  const data = JSON.stringify(graph.serialize(), null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'scene.nodini.json';
  a.click();
  URL.revokeObjectURL(url);
});

$('btnLoad').addEventListener('click', () => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,.nodini';
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        graph.deserialize(JSON.parse(reader.result));
        selectedNode = null;
        renderParams();
      } catch (e) {
        alert('Could not load file: ' + e.message);
      }
    };
    reader.readAsText(file);
  });
  input.click();
});

$('btnExport').addEventListener('click', () => {
  const geom = graph.cook({ time: simTime, dt: 0 });
  if (!geom || !geom.points.length) {
    alert('Nothing to export — connect geometry to an Output node.');
    return;
  }
  let obj = '# Nodini OBJ export\n';
  for (const p of geom.points) obj += `v ${p[0]} ${p[1]} ${p[2]}\n`;
  for (const f of geom.faces) obj += 'f ' + f.map(i => i + 1).join(' ') + '\n';
  const blob = new Blob([obj], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'geometry.obj';
  a.click();
  URL.revokeObjectURL(url);
});

$('btnClear').addEventListener('click', () => {
  if (!confirm('Clear all nodes?')) return;
  graph.nodes = [];
  graph.nextId = 1;
  selectedNode = null;
  renderParams();
  viewport.setGeometry(null);
});

/* ============ main loop ============ */
function loop(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (playing) simTime += dt;

  const ctx = { time: simTime, dt: playing ? dt : 0 };
  let geom = null;
  try { geom = graph.cook(ctx); } catch (e) { console.error(e); }
  viewport.setGeometry(geom);

  $('timecode').textContent = simTime.toFixed(2) + 's';
  fpsAccum += dt; fpsFrames++;
  if (fpsAccum >= 0.5) {
    $('fps').textContent = Math.round(fpsFrames / fpsAccum) + ' fps';
    fpsAccum = 0; fpsFrames = 0;
  }

  const statusEl = $('statusText');
  if (geom) {
    const errs = graph.nodes.filter(n => n.error).length;
    statusEl.className = errs ? 'err' : 'ok';
    statusEl.textContent = `${geom.points.length} points · ${geom.faces.length} faces` +
      (errs ? ` · ${errs} error(s)` : '');
  } else {
    statusEl.className = '';
    statusEl.textContent = 'No output — connect geometry to an Output node';
  }

  drawGraph();
  viewport.render();
  requestAnimationFrame(loop);
}

/* ============ boot ============ */
function buildDemoScene() {
  const grid  = graph.addNode('grid',  40, 120);
  const wave  = graph.addNode('wave',  260, 120);
  const noise = graph.addNode('noise', 480, 120);
  const color = graph.addNode('color', 700, 120);
  const out   = graph.addNode('output', 920, 120);

  grid.params.sizeX = 3;  grid.params.sizeZ = 3;
  grid.params.divX = 12;  grid.params.divZ = 12;

  wave.params.amplitude = 0.25;
  wave.params.frequency = 2.5;
  wave.params.speed = 1.8;

  noise.params.amplitude = 0.15;
  noise.params.frequency = 1.5;

  color.params.mode = 'height';
  color.params.colorA = [0.15, 0.35, 0.85];
  color.params.colorB = [1.0, 0.55, 0.15];

  graph.connect(grid.id, wave.id, 0);
  graph.connect(wave.id, noise.id, 0);
  graph.connect(noise.id, color.id, 0);
  graph.connect(color.id, out.id, 0);
}

resizeGraphCanvas();
buildPalette();
buildDemoScene();
renderParams();
viewport.frame();
requestAnimationFrame((t) => { lastFrame = t; loop(t); });

window.addEventListener('beforeunload', () => {
  graphResizeObserver?.disconnect();
  viewport.dispose();
}, { once: true });
