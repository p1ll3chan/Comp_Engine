// The structural workbench: model tables, live drawing, results, working.
import { h, s, fmt, fill, table, store, copyText, nextId } from './dom.js';
import { analyse, sectionOf } from '../engine/analyse.js';
import { SHAPES, MATERIALS } from '../engine/sections.js';
import { drawModel, titleBlock } from './draw2d.js';
import { View3D } from './view3d.js';
import { frameMesh } from './solids.js';
import { hasGL } from './gl.js';
import { loop, tween, ring, roll, calm } from './anim.js';
import { working, checks } from './working.js';
import { PRESETS } from '../content/models.js';

const n = (k, label, unit, hint) => ({ k, label, unit, t: 'num', hint }), c = (k, label, hint) => ({ k, label, t: 'check', hint });
const node2 = [{ k: 'i', label: 'From', t: 'node' }, { k: 'j', label: 'To', t: 'node' }];
const secmat = [{ k: 'sec', label: 'Section', t: 'sec' }, { k: 'mat', label: 'Material', t: 'mat' }];
export const COLS = {
  spring: { nodes: [n('x', 'x', 'mm'), n('F', 'F', 'N', 'Force, positive to the right'), c('fixed', 'Fixed')], els: [...node2, n('k', 'k', 'N/mm')] },
  bar: { nodes: [n('x', 'x', 'mm'), n('F', 'F', 'kN', 'Force, positive to the right'), c('fixed', 'Fixed')], els: [...node2, n('A', 'A', 'mm²'), { k: 'mat', label: 'Material', t: 'mat' }, n('dT', 'ΔT', '°C', 'Temperature rise')] },
  truss: { nodes: [n('x', 'x', 'm'), n('y', 'y', 'm'), c('fx', 'Fix x'), c('fy', 'Fix y'), n('Fx', 'Fx', 'kN'), n('Fy', 'Fy', 'kN', 'Positive upward')], els: [...node2, ...secmat] },
  frame2d: { nodes: [n('x', 'x', 'm'), n('y', 'y', 'm'), c('fx', 'Fix x'), c('fy', 'Fix y'), c('fr', 'Fix θ'), n('Fx', 'Fx', 'kN'), n('Fy', 'Fy', 'kN', 'Positive upward'), n('M', 'M', 'kN·m', 'Positive anticlockwise')], els: [...node2, ...secmat, n('wy', 'wy', 'kN/m', 'Uniform load, positive upward'), n('wx', 'wx', 'kN/m', 'Uniform load, positive right'), c('pinned', 'Pinned', 'Both ends hinged: carries axial force only')] },
  frame3d: { nodes: [n('x', 'x', 'm'), n('y', 'y', 'm'), n('z', 'z', 'm', 'Up'), { k: 'sup', label: 'Support', t: 'sup' }, n('Fz', 'Fz', 'kN', 'Positive upward'), n('Fx', 'Fx', 'kN'), n('Fy', 'Fy', 'kN'), n('Mx', 'Mx', 'kN·m'), n('My', 'My', 'kN·m'), n('Mz', 'Mz', 'kN·m')], els: [...node2, ...secmat, n('wz', 'wz', 'kN/m', 'Uniform load, positive upward'), n('wx', 'wx', 'kN/m'), n('wy', 'wy', 'kN/m'), c('pinned', 'Pinned')] },
};
export const KIND_NAMES = { spring: 'Springs', bar: 'Axial bars', truss: 'Plane truss', frame2d: 'Beam / frame', frame3d: 'Space frame' };
const WORD = { spring: ['Nodes', 'Springs'], bar: ['Nodes', 'Bars'], truss: ['Joints', 'Members'], frame2d: ['Nodes', 'Members'], frame3d: ['Nodes', 'Members'] };
const SUP = { '': 'Free', fixed: 'Fixed', pinned: 'Pinned', roller: 'On floor (z)' };
const clone = o => JSON.parse(JSON.stringify(o));

export function femBench({ kinds, model, storageKey, onResult, compact }) {
  let M = clone((storageKey && store.get('m.' + storageKey)) || model || PRESETS[kinds[0]][0].model);
  let an = null, err = null, tab = 'results', etab = 'nodes', base = model ? clone(model) : null;
  const opt = { deformed: true, labels: true, diagram: 'M', scale: 1, phase: 1, solid: true };
  let bounce = null, flexing = null, shown = {};
  const root = h('div', { class: 'bench' + (compact ? ' compact' : '') }), id = nextId('bench');
  const bar = h('div', { class: 'benchbar' }), edit = h('section', { class: 'panel editor', 'aria-label': 'Model' }), sheet = h('section', { class: 'panel sheetwrap', 'aria-label': 'Drawing' }), out = h('section', { class: 'panel output', 'aria-label': 'Results' });
  root.append(bar, edit, h('div', { class: 'benchmain' }, sheet, out));
  let view = null, timer;
  opt.deformed = M.kind !== 'truss';          // a truss reads best undeformed, with member forces on it

  function run() {
    try { an = analyse(M); err = null; } catch (e) { an = null; err = e.message; }
    if (storageKey) store.set('m.' + storageKey, M);
    drawSheet(); drawOut(); onResult?.(an, M, err); spring(0.16);
  }
  /** Let the structure settle onto its new shape the way a real one would. */
  function spring(amount) {
    if (!an || !opt.deformed || flexing) return;
    bounce?.(); bounce = tween(amount > 0.5 ? 1500 : 700, f => { opt.phase = 1 - amount * (1 - ring(f)); redraw(); });
  }
  function flex(on) {
    flexing?.stop(); flexing = null; bounce?.();
    if (on && !calm()) flexing = loop(sheet, t => { opt.phase = Math.sin(t * 2.6); redraw(); }); else { opt.phase = 1; redraw(); }
  }
  const changed = () => { clearTimeout(timer); timer = setTimeout(run, 120); };
  function load(m) { M = clone(m); etab = 'nodes'; view = null; shown = {}; flexing?.stop(); flexing = null; opt.scale = 1; opt.deformed = M.kind !== 'truss'; drawBar(); drawEdit(); run(); spring(1); }

  function drawBar() {
    const presets = kinds.flatMap(k => PRESETS[k].map((p, i) => ({ ...p, kind: k, i })));
    fill(bar,
      kinds.length > 1 ? h('div', { class: 'seg', role: 'group', 'aria-label': 'Model type' }, kinds.map(k => h('button', { type: 'button', 'aria-pressed': String(M.kind === k), onclick: () => load(PRESETS[k][0].model) }, KIND_NAMES[k]))) : null,
      compact ? null : h('label', { class: 'inline' }, 'Start from ', h('select', { id: id + '-preset', onchange: e => { const p = presets[+e.target.value]; if (p) load(p.model); } }, h('option', { value: '' }, 'an example…'), presets.map((p, i) => p.kind === M.kind ? h('option', { value: i }, p.model.title) : null))),
      base ? h('button', { type: 'button', class: 'btn', onclick: () => load(base) }, 'Reset to the original') : null,
      M.sections && M.kind !== 'truss' ? h('label', { class: 'inline check' }, h('input', { type: 'checkbox', id: id + '-sw', checked: !!M.selfWeight, onchange: e => { M.selfWeight = e.target.checked; changed(); } }), 'Self-weight') : null,
      h('span', { class: 'grow' }),
      compact ? null : shareMenu());
  }
  function shareMenu() {
    const ta = h('textarea', { id: id + '-json', rows: 6, spellcheck: 'false', 'aria-label': 'Model as JSON' }), msg = h('p', { class: 'small' });
    const d = h('details', { class: 'pop' }, h('summary', { class: 'btn' }, 'Save / share'), h('div', { class: 'popbody' },
      h('p', { class: 'small' }, 'Copy this text to keep or send the model. Paste a model here and load it to open it.'), ta, msg,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: e => { ta.value = JSON.stringify(M); ta.select(); copyText(ta.value, e.target); } }, 'Copy model'),
        h('button', { type: 'button', class: 'btn', onclick: () => { try { const m = JSON.parse(ta.value); if (!kinds.includes(m.kind) || !Array.isArray(m.nodes) || !Array.isArray(m.els)) throw new Error(`This bench opens ${kinds.map(k => KIND_NAMES[k]).join(', ')} models.`); load(m); } catch (e) { msg.textContent = 'Could not load that: ' + e.message; } } }, 'Load pasted model'))));
    d.addEventListener('toggle', () => { if (d.open) ta.value = JSON.stringify(M); });
    return d;
  }

  function input(row, col, label) {
    const common = { 'aria-label': label, title: col.hint };
    if (col.t === 'num') return h('input', { ...common, type: 'text', inputmode: 'decimal', value: row[col.k] ?? '', placeholder: '0', class: 'num', oninput: e => { const t = e.target.value.trim().replace(',', '.').replace('−', '-'), v = t === '' ? undefined : Number(t); e.target.classList.toggle('bad', v !== undefined && !Number.isFinite(v)); if (v === undefined || Number.isFinite(v)) { if (v === undefined) delete row[col.k]; else row[col.k] = v; changed(); } } });
    if (col.t === 'check') return h('input', { ...common, type: 'checkbox', checked: !!row[col.k], onchange: e => { row[col.k] = e.target.checked; changed(); } });
    const opts = col.t === 'node' ? M.nodes.map((_, i) => [i, `N${i + 1}`]) : col.t === 'sec' ? M.sections.map(q => [q.id, q.name]) : col.t === 'sup' ? Object.entries(SUP) : Object.entries(MATERIALS).map(([k, v]) => [k, v.name]);
    return h('select', { ...common, class: col.t, onchange: e => { row[col.k] = col.t === 'node' ? +e.target.value : e.target.value; changed(); if (col.t === 'shape') drawEdit(); } }, opts.map(([v, l]) => h('option', { value: v, selected: String(row[col.k] ?? '') === String(v) }, l)));
  }
  function grid(list, cols, name, addRow, delRow) {
    return [h('div', { class: 'scroll edit', tabindex: 0, role: 'region', 'aria-label': name }, h('table', { class: 'data' }, h('thead', {}, h('tr', {}, h('th', {}, '#'), cols.map(q => h('th', { scope: 'col', title: q.hint }, q.label, q.unit ? h('small', {}, ' ' + q.unit) : null)), h('th', {}))),
      h('tbody', {}, list.map((r, i) => h('tr', {}, h('th', { scope: 'row' }, i + 1), cols.map(q => h('td', {}, input(r, q, `${name} ${i + 1} ${q.label}`))), h('td', {}, h('button', { type: 'button', class: 'x', 'aria-label': `Delete ${name} ${i + 1}`, disabled: list.length < 2, onclick: () => { delRow(i); drawEdit(); run(); } }, '×'))))))),
      h('button', { type: 'button', class: 'btn add', onclick: () => { addRow(); drawEdit(); run(); } }, '+ Add row')];
  }
  function drawEdit() {
    const C = COLS[M.kind], w = WORD[M.kind], tabs = [['nodes', w[0]], ['els', w[1]], ...(M.sections ? [['secs', 'Sections']] : [])];
    const body = h('div', { class: 'tabbody' });
    if (etab === 'nodes') put(body, grid(M.nodes, C.nodes, w[0].slice(0, -1), () => { const l = M.nodes[M.nodes.length - 1]; M.nodes.push({ x: +((l.x || 0) + (M.kind === 'spring' || M.kind === 'bar' ? 100 : 1)).toFixed(3), y: l.y, z: l.z }); },
      i => { M.nodes.splice(i, 1); M.els = M.els.filter(e => e.i !== i && e.j !== i); M.els.forEach(e => { if (e.i > i) e.i--; if (e.j > i) e.j--; }); if (!M.els.length) M.els.push({ i: 0, j: Math.min(1, M.nodes.length - 1), k: 100, A: 100, mat: 'steel', sec: M.sections?.[0].id }); }));
    if (etab === 'els') put(body, grid(M.els, C.els, w[1].slice(0, -1), () => { const l = M.els[M.els.length - 1]; M.els.push({ ...l, i: l.j, j: Math.min(l.j + 1, M.nodes.length - 1) }); }, i => M.els.splice(i, 1)));
    if (etab === 'secs') put(body, sections());
    fill(edit, h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(etab === k), onclick: () => { etab = k; drawEdit(); } }, l))), body);
  }
  const put = (el, k) => { (Array.isArray(k) ? k : [k]).flat().forEach(q => q && el.append(q)); };
  function sections() {
    return [...M.sections.map((q, i) => {
      const dims = h('div', { class: 'dims' }), props = h('p', { class: 'small mono' });
      const show = () => { try { const p = sectionOf(M, q.id); props.textContent = `A ${fmt(p.A * 1e6)} mm²   Iz ${fmt(p.Iz * 1e12)} mm⁴   Iy ${fmt(p.Iy * 1e12)} mm⁴` + (M.kind === 'frame3d' ? `   J ${fmt(p.J * 1e12)} mm⁴` : ''); props.classList.remove('err'); } catch (e) { props.textContent = e.message; props.classList.add('err'); } };
      const drawDims = () => fill(dims, Object.entries(SHAPES[q.shape].dims).map(([k, l]) => h('label', {}, l + ' (mm)', h('input', { type: 'text', inputmode: 'decimal', class: 'num', value: q[k] ?? '', oninput: e => { q[k] = Number(e.target.value.replace(',', '.')); show(); changed(); } }))));
      const el = h('fieldset', { class: 'sec' }, h('legend', {}, h('input', { class: 'secname', 'aria-label': `Section ${i + 1} name`, value: q.name, onchange: e => { q.name = e.target.value || `Section ${i + 1}`; } }),
        h('select', { 'aria-label': 'Shape', onchange: e => { q.shape = e.target.value; const d = { d: 50, t: 4, b: 50, h: 80, tf: 6 }; Object.keys(SHAPES[q.shape].dims).forEach(k => { q[k] ??= d[k]; }); drawDims(); show(); changed(); } }, Object.entries(SHAPES).map(([k, v]) => h('option', { value: k, selected: q.shape === k }, v.name))),
        h('button', { type: 'button', class: 'x', 'aria-label': 'Delete section', disabled: M.sections.length < 2, onclick: () => { M.sections.splice(i, 1); M.els.forEach(e => { if (e.sec === q.id) e.sec = M.sections[0].id; }); drawEdit(); run(); } }, '×')), dims, props);
      drawDims(); show(); return el;
    }), h('button', { type: 'button', class: 'btn add', onclick: () => { let k = 1; while (M.sections.some(q => q.id === 's' + k)) k++; M.sections.push({ ...clone(M.sections[0]), id: 's' + k, name: `Section ${k}` }); drawEdit(); } }, '+ Add section')];
  }

  function drawSheet() {
    const three = M.kind === 'frame3d';
    const tools = h('div', { class: 'sheettools' },
      M.kind === 'frame2d' ? h('label', { class: 'inline' }, 'Diagram ', h('select', { onchange: e => { opt.diagram = e.target.value; drawSheet(); } }, [['none', 'None'], ['M', 'Bending moment M'], ['V', 'Shear force V'], ['N', 'Axial force N']].map(([v, l]) => h('option', { value: v, selected: opt.diagram === v }, l)))) : null,
      h('label', { class: 'inline check' }, h('input', { type: 'checkbox', checked: opt.deformed, onchange: e => { opt.deformed = e.target.checked; if (!opt.deformed) flex(false); drawSheet(); spring(1); } }), 'Deflected shape'),
      opt.deformed && an && !calm() ? h('button', { type: 'button', class: 'btn sm flexbtn', 'aria-pressed': String(!!flexing), onclick: e => { const on = !flexing; flex(on); e.target.setAttribute('aria-pressed', String(on)); e.target.textContent = on ? 'Stop' : 'Flex it'; } }, flexing ? 'Stop' : 'Flex it') : null,
      opt.deformed ? h('label', { class: 'inline' }, 'Exaggeration ', h('input', { type: 'range', min: 0, max: 2, step: 0.05, value: opt.scale, 'aria-label': 'Exaggeration', oninput: e => { opt.scale = +e.target.value; redraw(); } })) : null,
      h('label', { class: 'inline check' }, h('input', { type: 'checkbox', checked: opt.labels, onchange: e => { opt.labels = e.target.checked; drawSheet(); } }), 'Labels'),
      three && hasGL() ? h('label', { class: 'inline check' }, h('input', { type: 'checkbox', checked: opt.solid, onchange: e => { opt.solid = e.target.checked; scene(); } }), 'Solid') : null,
      three ? h('span', { class: 'row tight' }, [['Iso', -0.9, 0.42], ['Front', -Math.PI / 2, 0], ['Side', 0, 0], ['Top', -Math.PI / 2, 1.5707]].map(([l, a, e]) => h('button', { type: 'button', class: 'btn sm', onclick: () => view.view(a, e) }, l))) : null);
    const area = h('div', { class: 'drawing' });
    fill(sheet, tools, err ? h('div', { class: 'error', role: 'alert' }, h('strong', {}, 'Cannot solve this model. '), err) : null, area, h('div', { class: 'sheetfoot' }, legend(), an ? tblock() : null));
    if (three) { view ||= new View3D({ height: 400, label: 'Space frame. Drag to orbit, scroll to zoom.' }); area.append(view.canvas); scene(); }
    else { redraw(); if (M.kind === 'truss' || M.kind === 'frame2d') dragging(area); let w = 0; new ResizeObserver(() => { if (area.isConnected && area.clientWidth !== w) { w = area.clientWidth; redraw(); } }).observe(area); }
  }
  function redraw() {
    const area = sheet.querySelector('.drawing'); if (!area) return;
    if (M.kind === 'frame3d') scene(); else { try { fill(area, drawModel(M, an, { ...opt, W: area.clientWidth - 12 })); } catch { fill(area, h('p', { class: 'small' }, 'Give every node a coordinate to see the drawing.')); } }
    const dd = sheet.querySelector('[data-scale]'); if (dd) dd.textContent = scaleText();
  }
  /** Drag a joint on the drawing; the solver runs as it moves. */
  function dragging(area) {
    let grab = -1;
    const at = e => { const g = area.querySelector('svg'); if (!g?.pick) return null; const r = g.getBoundingClientRect(), s = Math.min(r.width / g.pick.W, r.height / g.pick.H), ox = (r.width - g.pick.W * s) / 2, oy = (r.height - g.pick.H * s) / 2; return { g, p: [(e.clientX - r.left - ox) / s, (e.clientY - r.top - oy) / s] }; };
    const near = e => { const a = at(e); if (!a) return -1; let b = -1, d = 18; a.g.pick.nodes.forEach((q, i) => { const t = Math.hypot(q[0] - a.p[0], q[1] - a.p[1]); if (t < d) { d = t; b = i; } }); return b; };
    area.addEventListener('pointermove', e => {
      if (grab < 0) { const n = near(e); area.style.cursor = n >= 0 ? 'grab' : ''; if (opt.hot !== n) { opt.hot = n; redraw(); } return; }
      const a = at(e), [x, y] = a.g.pick.inv(...a.p), q = v => Math.round(v * 10) / 10, nd = M.nodes[grab];
      if (nd.x === q(x) && nd.y === q(y)) return;
      nd.x = q(x); nd.y = q(y); try { an = analyse(M); err = null; } catch (er) { an = null; err = er.message; } redraw(); drawOut(); onResult?.(an, M, err);
    });
    area.addEventListener('pointerdown', e => { grab = near(e); if (grab < 0) return; e.preventDefault(); area.setPointerCapture(e.pointerId); area.style.cursor = 'grabbing'; bounce?.(); opt.phase = 1; opt.view = area.querySelector('svg').pick.lim; });
    const up = () => { if (grab < 0) return; grab = -1; opt.view = null; area.style.cursor = ''; drawEdit(); run(); };
    area.addEventListener('pointerup', up); area.addEventListener('pointercancel', up); area.addEventListener('pointerleave', () => { if (grab < 0 && opt.hot >= 0) { opt.hot = -1; redraw(); } });
  }
  function scaleK() { if (!an || !opt.deformed) return 0; const d = Math.abs(an.metrics.maxDisp) * 1e-3; if (!(d > 1e-12)) return 0; const P = M.nodes, r = k => { const v = P.map(p => +p[k] || 0); return Math.max(...v) - Math.min(...v); }; const size = M.kind === 'frame3d' ? Math.max(r('x'), r('y'), r('z')) : M.kind === 'truss' || M.kind === 'frame2d' ? Math.max(r('x'), r('y')) : r('x') * 1e-3; return (M.kind === 'frame3d' ? 0.1 : M.kind === 'spring' || M.kind === 'bar' ? 0.1 : 0.07) * (size || 1) / d * opt.scale; }
  const scaleText = () => { const k = scaleK(); return k ? `× ${fmt(k, 2)}` : 'not shown'; };
  function legend() {
    const L = (cls, t) => h('span', { class: 'key' }, h('i', { class: cls }), t);
    if (M.kind === 'frame2d') return h('div', { class: 'legend' }, opt.deformed ? L('k-shape', 'Deflected') : null, opt.diagram !== 'none' ? L('k-diag', opt.diagram === 'M' ? 'Moment (kN·m), on the tension side' : `${opt.diagram === 'V' ? 'Shear' : 'Axial'} (kN)`) : null, L('k-load', 'Load'), h('span', { class: 'small' }, 'Drag a node to move it'));
    if (M.kind === 'frame3d') return h('div', { class: 'legend' }, L('k-ramp', 'von Mises stress, low to high'), L('k-load', 'Load'), h('span', { class: 'small' }, 'Drag to turn, scroll to zoom'));
    return h('div', { class: 'legend' }, L('k-ten', 'T  tension'), L('k-com', 'C  compression'), L('k-load', 'Load'), M.kind === 'truss' ? h('span', { class: 'small' }, 'Drag a joint to move it') : null);
  }
  function tblock() { return titleBlock([['Model', M.title || 'Untitled'], ['Type', KIND_NAMES[M.kind]], ['Unknowns', String(an.res.free.length)], ['Deflection drawn', h('span', { 'data-scale': '' }, scaleText())]]); }
  function scene() {
    const it = [], P = M.nodes.map(q => [+q.x || 0, +q.y || 0, +q.z || 0]), k = scaleK() * opt.phase, solid = opt.solid && an && hasGL(), top = an ? Math.max(...an.res.members.map(r => r.peak.vm), 1e-9) : 1;
    M.els.forEach((e, a) => {
      const p = P[e.i], q = P[e.j]; if (!p || !q) return;
      if (!an) { it.push({ t: 'line', pts: [p, q], color: 'ink', w: 3 }); return; }
      if (solid) it.push({ t: 'line', pts: [p, q], color: 'faint', w: 1.2, dash: [5, 5], layer: -1 });
      const r = an.res.members[a], ramp = Math.min(4, Math.floor(r.peak.vm / top * 4.999));
      if (solid) { /* drawn as a mesh below */ }
      else if (opt.deformed && k) { it.push({ t: 'line', pts: [p, q], color: 'faint', w: 1.5, dash: [5, 5], layer: -1 }); const pts = []; for (let t = 0; t <= 16; t++) { const d = r.disp(r.L * t / 16); pts.push(p.map((v, c) => v + (q[c] - v) * t / 16 + d[c] * k)); } it.push({ t: 'line', pts, color: 'r' + ramp, w: e.pinned ? 3 : 4.5 }); }
      else it.push({ t: 'line', pts: [p, q], color: 'r' + ramp, w: e.pinned ? 3 : 4.5 });
      if (opt.labels && M.els.length < 30) it.push({ t: 'text', p: p.map((v, c) => (v + q[c]) / 2), text: String(a + 1), color: 'muted', dy: 4 });
      const w = [+e.wx || 0, +e.wy || 0, +e.wz || 0], m = Math.hypot(...w);
      if (m) [0.2, 0.5, 0.8].forEach(t => it.push({ t: 'arrow', p: p.map((v, c) => v + (q[c] - v) * t), dir: w.map(v => v / m), text: t === 0.5 ? `${fmt(m)} kN/m` : '' }));
    });
    M.nodes.forEach((q, i) => {
      if (q.sup && !solid) it.push({ t: 'sup', p: P[i], kind: q.sup });
      const d = an && opt.deformed && k ? [0, 1, 2].map(c => an.res.u[6 * i + c] * k) : [0, 0, 0], pd = P[i].map((v, c) => v + d[c]);
      it.push({ t: 'dot', p: pd, r: solid ? 2.5 : 4, color: 'ink', label: opt.labels ? `N${i + 1}` : '' });
      const F = [+q.Fx || 0, +q.Fy || 0, +q.Fz || 0], m = Math.hypot(...F); if (m) it.push({ t: 'arrow', p: pd, dir: F.map(v => v / m), text: `${fmt(m)} kN` });
      const T = [+q.Mx || 0, +q.My || 0, +q.Mz || 0]; if (Math.hypot(...T)) it.push({ t: 'text', p: pd, text: T.map((v, c) => v ? `M${'xyz'[c]} ${fmt(v)} kN·m` : '').filter(Boolean).join(' '), color: 'load', dy: 22 });
    });
    const span = Math.max(...[0, 1, 2].map(c => Math.max(...P.map(p => p[c])) - Math.min(...P.map(p => p[c])))) || 1;
    const low = Math.min(...P.map(p => p[2]));
    if (solid) { view.mesh = frameMesh(M, an, opt.deformed ? k : 0, span, view.mesh); const f = Math.min(low, view.mesh.minZ) - 0.015 * span; view.z0 = opt.phase === 1 && !flexing ? f : Math.min(view.z0 ?? f, f); } else view.z0 = low;
    view.set(it, P, solid ? [view.mesh] : []);
  }
  function drawOut() {
    const T = [['results', 'Results'], ['working', 'Show working'], ...(M.kind === 'frame2d' ? [['mesh', 'Along a member']] : [])];
    if (!T.some(t => t[0] === tab)) tab = 'results';
    const body = h('div', { class: 'tabbody' });
    if (!an) body.append(h('p', {}, err || ''));
    else if (tab === 'results') {
      body.append(h('div', { class: 'stats' }, an.headline.map(([l, v, u]) => h('div', { class: 'stat' + (/factor/.test(l) ? (v < 1 ? ' bad' : v < 1.5 ? ' warn' : '') : '') }, h('span', {}, l), h('b', {}, number(l, v), u && !/yield|buck/.test(u) ? h('small', {}, ' ' + u) : null), /factor/.test(l) ? h('em', {}, v < 1 ? '✗ fails' : v < 1.5 ? '! marginal' : u ? `governed by ${u}` : '✓ above 1.5') : null))),
        limits(), ...an.tables.map(t => table(t.head, t.rows, { cap: t.title })), checks(an));
    } else if (tab === 'working') body.append(working(M, an));
    else body.append(along());
    fill(out, h('div', { class: 'tabs', role: 'tablist' }, T.map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; drawOut(); } }, l))), body);
  }
  function number(l, v) { const el = h('span', { class: 'fig' }); roll(el, shown[l] ?? v, v); shown[l] = v; return el; }
  function limits() {
    const msg = [], span = () => { const r = k => { const v = M.nodes.map(p => +p[k] || 0); return Math.max(...v) - Math.min(...v); }; return Math.max(r('x'), r('y'), r('z')) * 1e3; };
    if (an.metrics.fos < 1) msg.push('The factor of safety is below 1, so some material would yield. Stresses above yield are not real values.');
    if ('truss frame2d frame3d'.includes(M.kind) && an.metrics.maxDisp > 0.1 * span()) msg.push('Movements exceed a tenth of the size of the structure. Small-displacement theory no longer applies; treat the numbers as “far too flexible”.');
    return msg.length ? h('ul', { class: 'warns' }, msg.map(t => h('li', {}, t))) : '';
  }
  function along() {
    const box = h('div'), sel = h('select', { 'aria-label': 'Member', onchange: () => show(+sel.value) }, M.els.map((_, i) => h('option', { value: i }, `Member ${i + 1}`)));
    const show = i => { const r = an.res.members[i]; fill(box, [['N', 'Axial force N (kN)', x => r.N(x) / 1e3], ['V', 'Shear force V (kN)', x => r.V(x) / 1e3], ['M', 'Bending moment M (kN·m)', x => r.M(x) / 1e3], ['v', 'Deflection across the member (mm)', x => r.disp(x)[1] * 1e3]].map(([k, t, f]) => plot(t, f, r.L))); };
    show(0); return h('div', {}, h('label', { class: 'inline' }, 'Show ', sel), box);
  }
  drawBar(); drawEdit(); run(); requestAnimationFrame(() => spring(1));
  return { el: root, load, get model() { return M; }, get analysis() { return an; } };
}

/** Single-series area plot with crosshair. */
export function plot(title, f, L, unitX = 'm') {
  const W = 620, H = 150, l = 58, r = 16, t = 14, b = 26, n = 80, ys = Array.from({ length: n + 1 }, (_, i) => f(L * i / n)), scale = Math.max(...ys.map(Math.abs));
  let lo = Math.min(0, ...ys), hi = Math.max(0, ...ys); if (scale < 1e-9) { lo = -1; hi = 1; } const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const X = i => l + (W - l - r) * i / n, Y = v => t + (H - t - b) * (hi - v) / (hi - lo);
  const pts = ys.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`), read = h('output', {}, `${fmt(ys[0])} at 0 ${unitX}`);
  const cross = s('line', { y1: t, y2: H - b, class: 'cross', x1: -9, x2: -9 }), dot = s('circle', { r: 4, class: 'cdot', cx: -9 });
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img', 'aria-label': title },
    s('line', { x1: l, x2: W - r, y1: Y(0), y2: Y(0), class: 'axis' }), s('polygon', { points: `${l},${Y(0)} ${pts.join(' ')} ${X(n)},${Y(0)}`, class: 'area', pathLength: 1 }), s('polyline', { points: pts.join(' '), class: 'curve', pathLength: 1 }),
    [Math.max(...ys), Math.min(...ys)].filter((v, i, a) => Math.abs(v) > 1e-9 && a.indexOf(v) === i).map(v => s('text', { x: l - 6, y: Y(v) + 4, 'text-anchor': 'end', class: 'lbl' }, fmt(v, 3))), s('text', { x: l - 6, y: Y(0) + 4, 'text-anchor': 'end', class: 'lbl' }, '0'),
    s('text', { x: l, y: H - 8, class: 'lbl', 'text-anchor': 'middle' }, '0'), s('text', { x: W - r, y: H - 8, class: 'lbl', 'text-anchor': 'end' }, `${fmt(L)} ${unitX}`), cross, dot,
    s('rect', { x: l, y: 0, width: W - l - r, height: H, fill: 'transparent', onpointermove: e => { const q = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n, Math.round(((e.clientX - q.left) / q.width * W - l) / (W - l - r) * n))); cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(ys[i])); read.textContent = `${fmt(ys[i])} at ${fmt(L * i / n, 3)} ${unitX}`; } }));
  return h('figure', { class: 'plotfig' }, h('figcaption', {}, h('b', {}, title), read), svg);
}
