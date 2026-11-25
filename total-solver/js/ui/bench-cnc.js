// The machining workbench: program, simulation, reordering, comparison, working.
import { h, s, fmt, fill, table, store, copyText, secs, nextId } from './dom.js';
import { rich, eqn } from './math.js';
import { optimise, compare, ALGORITHMS, precedence, linkCost, extractFeatures } from '../engine/toolpath.js';
import { parseGCode, simulate, MACHINE, moveTime, toolOf } from '../engine/gcode.js';
import { View3D } from './view3d.js';
import { Stock } from './stock.js';
import { hasGL } from './gl.js';
import { loop, roll, calm } from './anim.js';
import { PRESETS } from '../content/models.js';

// Typical carbide cutting speeds, m/min, and chip load per tooth as a fraction of tool diameter.
export const STOCK = {
  al: { name: 'Aluminium 6061', v: [150, 400], fz: [0.005, 0.02] }, ms: { name: 'Mild steel', v: [80, 180], fz: [0.004, 0.012] },
  ss: { name: 'Stainless 304', v: [50, 120], fz: [0.003, 0.009] }, pl: { name: 'Acetal / plastics', v: [150, 500], fz: [0.008, 0.03] },
};

export function cncBench({ mode, model, storageKey, onResult, compact }) {
  const P = PRESETS[mode === '2d' ? 'cnc2d' : 'cnc3d'];
  const start = () => ({ kind: 'cnc' + mode, algorithm: 'hybrid', keepOrder: true, stock: 'al', batch: 500, rate: 900, machine: { ...MACHINE }, ...JSON.parse(JSON.stringify(model || P[0].model)) });
  let M = { ...start(), ...((storageKey && store.get('m.' + storageKey)) || {}) }, R = null, err = null, tab = 'results', which = 'after', prog = 1, player = null, solid = hasGL(), stock = null, spin = 0, shown = {}, auto = true;
  const root = h('div', { class: 'bench cnc' + (compact ? ' compact' : '') }), id = nextId('cnc');
  const bar = h('div', { class: 'benchbar' }), edit = h('section', { class: 'panel editor', 'aria-label': 'Program' }), sheet = h('section', { class: 'panel sheetwrap', 'aria-label': 'Toolpath' }), out = h('section', { class: 'panel output', 'aria-label': 'Results' });
  root.append(bar, edit, h('div', { class: 'benchmain' }, sheet, out));
  const view = new View3D({ height: 420, az: -0.95, el: mode === '2d' ? 0.75 : 0.55, label: 'Toolpath and stock. Drag to turn, scroll to zoom.' });
  let timer;
  function run() {
    try { R = optimise(M.gcode, { algorithm: M.algorithm, mode, keepOrder: M.keepOrder, machine: M.machine }); err = R.empty ? 'No cutting moves found. Use G1, G2 or G3 moves, or a G81 drilling cycle.' : null; } catch (e) { R = null; err = e.message; }
    if (storageKey) store.set('m.' + storageKey, { gcode: M.gcode, algorithm: M.algorithm, keepOrder: M.keepOrder, stock: M.stock, batch: M.batch, rate: M.rate, machine: M.machine, title: M.title });
    prog = 1; stock = null; drawWarn(); drawSheet(); drawOut(); onResult?.(R && !R.empty ? R : null, M, err);
  }
  const changed = () => { clearTimeout(timer); timer = setTimeout(run, 180); };
  function load(m) { M = { ...M, ...JSON.parse(JSON.stringify(m)) }; drawBar(); drawEdit(); run(); }

  function drawBar() {
    fill(bar, compact ? null : h('label', { class: 'inline' }, 'Start from ', h('select', { id: id + '-p', onchange: e => { const p = P[+e.target.value]; if (p) load(p.model); } }, h('option', { value: '' }, 'an example…'), P.map((p, i) => h('option', { value: i }, p.model.title)))),
      model ? h('button', { type: 'button', class: 'btn', onclick: () => { M = start(); drawBar(); drawEdit(); run(); } }, 'Reset to the original') : null,
      h('label', { class: 'inline' }, 'Method ', h('select', { id: id + '-a', onchange: e => { M.algorithm = e.target.value; run(); } }, Object.entries(ALGORITHMS).filter(([k]) => mode === '3d' || k !== 'layer').map(([k, a]) => h('option', { value: k, selected: M.algorithm === k }, a.name)))),
      h('label', { class: 'inline check' }, h('input', { type: 'checkbox', id: id + '-k', checked: M.keepOrder, onchange: e => { M.keepOrder = e.target.checked; run(); } }), 'Keep order where cuts overlap'));
  }
  const ta = h('textarea', { class: 'gcode', id: id + '-g', spellcheck: 'false', wrap: 'off', 'aria-label': 'G-code program', oninput: () => { M.gcode = ta.value; changed(); } }), nums = h('pre', { class: 'nums', 'aria-hidden': 'true' }), warn = h('div');
  ta.addEventListener('scroll', () => { nums.scrollTop = ta.scrollTop; });
  function drawEdit() {
    ta.value = M.gcode;
    const num = (label, get, set, unit) => h('label', {}, `${label} (${unit})`, h('input', { class: 'num', type: 'text', inputmode: 'decimal', value: get(), oninput: e => { const v = Number(e.target.value); if (v > 0) { set(v); changed(); } } }));
    const mc = (k, l, u) => num(l, () => M.machine[k], v => { M.machine[k] = v; }, u);
    fill(edit, h('div', { class: 'edithead' }, h('b', {}, 'Program'), h('span', { class: 'small' }, 'Edit it; everything updates.')), h('div', { class: 'gwrap' }, nums, ta), warn,
      h('details', { class: 'fold' }, h('summary', {}, 'Machine, stock and cost'), h('div', { class: 'dims' }, mc('rapidXY', 'Rapid XY', 'mm/min'), mc('rapidZ', 'Rapid Z', 'mm/min'), mc('accXY', 'Accel. XY', 'mm/s²'), mc('accZ', 'Accel. Z', 'mm/s²'), mc('toolChange', 'Tool change', 's'), mc('maxFeed', 'Max feed', 'mm/min'),
        num('Batch', () => M.batch, v => { M.batch = v; }, 'parts'), num('Machine rate', () => M.rate, v => { M.rate = v; }, '₹/h'),
        h('label', {}, 'Stock', h('select', { onchange: e => { M.stock = e.target.value; changed(); } }, Object.entries(STOCK).map(([k, v]) => h('option', { value: k, selected: k === M.stock }, v.name)))))));
  }
  function drawWarn() {
    nums.textContent = M.gcode.split('\n').map((_, i) => i + 1).join('\n');
    const w = R ? R.prog.warnings : [];
    fill(warn, err ? h('div', { class: 'error', role: 'alert' }, err) : null, w.length ? h('ul', { class: 'warns' }, w.slice(0, 6).map(q => h('li', {}, q.line ? `Line ${q.line}: ${q.text}` : q.text))) : null,
      R?.check?.lowRapidsBefore ? h('div', { class: 'error' }, `${R.check.lowRapidsBefore} sideways rapid move(s) in this program run below Z0, inside the stock. The reordered version retracts first.`) : null);
  }
  const cur = () => which === 'after' && R?.optProg ? R.optProg : R?.prog;
  function drawSheet() {
    const stop = () => { player?.stop(); player = null; play.textContent = 'Play'; };
    const slider = h('input', { type: 'range', min: 0, max: 1, step: 0.001, value: prog, 'aria-label': 'Position in the program', oninput: e => { stop(); prog = +e.target.value; scene(); } });
    const play = h('button', { type: 'button', class: 'btn sm', onclick: () => {
      if (player) { stop(); return; }
      start();
    } }, 'Play');
    function start() {
      if (prog >= 1) prog = 0; play.textContent = 'Pause'; const total = Math.min(16, Math.max(6, (cur()?.moves.length || 10) * 0.28));
      if (calm()) { prog = 1; scene(); play.textContent = 'Play'; return; }
      player = loop(sheet, (t, dt) => { prog = Math.min(1, prog + dt / total); spin += dt * 30; slider.value = prog; scene(); if (prog >= 1) stop(); });
    }
    player?.stop(); player = null;
    if (auto && R && !R.empty && !calm()) { auto = false; requestAnimationFrame(() => { if (!player) { prog = 0; start(); } }); }
    fill(sheet, h('div', { class: 'sheettools' }, h('div', { class: 'seg', role: 'group', 'aria-label': 'Which program' }, [['before', 'As written'], ['after', 'Reordered']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(which === k), onclick: () => { which = k; drawSheet(); } }, l))), play, slider,
      hasGL() ? h('label', { class: 'inline check' }, h('input', { type: 'checkbox', checked: solid, onchange: e => { solid = e.target.checked; scene(); } }), 'Solid stock') : null,
      h('span', { class: 'row tight' }, [['Iso', -0.95, 0.6], ['Front', -Math.PI / 2, 0], ['Top', -Math.PI / 2, 1.5707]].map(([l, a, e]) => h('button', { type: 'button', class: 'btn sm', onclick: () => view.view(a, e) }, l)))),
      h('div', { class: 'drawing' }, view.canvas), h('div', { class: 'sheetfoot' }, h('div', { class: 'legend' }, h('span', { class: 'key' }, h('i', { class: 'k-cut' }), 'Cutting'), h('span', { class: 'key' }, h('i', { class: 'k-rapid' }), 'Rapid (air)'), h('output', { class: 'mono small lineout' }))));
    scene();
  }
  function scene() {
    const p = cur(); if (!p) return;
    if (solid) { if (!stock || stock.prog !== p) stock = new Stock(p, R.prog); stock.carveTo(prog); }
    const it = [], total = p.moves.reduce((q, m) => q + m.time, 0), stopT = prog * total; let t = 0, at = null, active = null;
    p.moves.forEach(m => {
      const pts = (m.arc ? m.arc.pts : [m.from, m.to]).map(q => [q.x, q.y, q.z]), c = m.kind === 'cut';
      const f = Math.max(0, Math.min(1, (stopT - t) / (m.time || 1e-9))); t += m.time;
      if (f <= 0) { if (c && !(solid && Math.hypot(m.to.x - m.from.x, m.to.y - m.from.y) < 1e-6)) it.push({ t: 'line', pts, color: 'faint', w: 1.2, layer: -1 }); return; }
      if (solid && c) { at = pts[pts.length - 1]; active = m; return; }
      const N = pts.length - 1, done = pts.slice(0, Math.floor(f * N) + 1); if (f < 1) { const k = Math.floor(f * N), g = f * N - k; done.push(pts[k].map((v, i) => v + (pts[k + 1][i] - v) * g)); }
      it.push({ t: 'line', pts: done, color: c ? 'cut' : 'rapid', w: c ? 3 : 1.4, dash: c ? null : [5, 4], layer: c ? 0 : 1 });
      at = done[done.length - 1]; active = m;
    });
    const spots = new Map();       // features stacked at one place share one label
    extractFeatures(p).forEach((f, i) => { const q = f.moves[0].to, k = `${q.x.toFixed(1)},${q.y.toFixed(1)}`; if (!solid) it.push({ t: 'dot', p: [q.x, q.y, q.z], r: 4, color: 'cut' }); if (!spots.has(k)) spots.set(k, { q: f.start, n: [] }); spots.get(k).n.push(i + 1); });
    if (R.feats.length <= 60) spots.forEach(({ q, n }) => it.push({ t: 'text', p: [q.x, q.y, q.z], text: n.join(','), dx: 8 + n.join(',').length * 4, dy: -7, color: 'ink' }));
    if (at && prog < 1 && !solid) it.push({ t: 'dot', p: at, r: 6, color: 'load' });
    const all = [...R.prog.moves, ...(R.optProg?.moves || [])].flatMap(m => (m.arc ? m.arc.pts : [m.from, m.to]).map(q => [q.x, q.y, q.z]));
    view.noGrid = solid; view.z0 = solid ? stock.bot - 0.01 : undefined; 
    view.after = solid && player && stock.cutting ? g => chips(g) : null;
    view.set(it, solid ? [...stock.bounds(), [stock.x0, stock.y0, R.safeZ]] : all, solid ? [stock.mesh, prog < 1 ? stock.tool(spin) : null] : []);
    const o = sheet.querySelector('.lineout'); if (o) { const src = p.text.split('\n')[active?.line - 1]; o.textContent = active ? `Line ${active.line}: ${src?.trim() || ''}` : ''; }
  }
  function chips(g) {
    const q = view.project(stock.pos); g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = Math.random() * 6.283, l = 5 + Math.random() * 22, r = 4 + Math.random() * 10; g.strokeStyle = Math.random() < 0.5 ? '#ffc24b' : '#fff3cf'; g.globalAlpha = 0.35 + Math.random() * 0.6; g.lineWidth = 1.4; g.beginPath(); g.moveTo(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r * 0.6 - 2); g.lineTo(q[0] + Math.cos(a) * (r + l), q[1] + Math.sin(a) * (r + l) * 0.6 - l * 0.45); g.stroke(); }
    g.globalAlpha = 1;
  }
  function drawOut() {
    const T = [['results', 'Results'], ['compare', 'Compare methods'], ['code', 'Reordered program'], ['working', 'Show working'], ['speeds', 'Speeds and feeds']];
    const body = h('div', { class: 'tabbody' });
    if (!R || R.empty) body.append(h('p', {}, err || ''));
    else ({ results, compare: cmp, code, working: work, speeds })[tab](body);
    fill(out, h('div', { class: 'tabs', role: 'tablist' }, T.map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; drawOut(); } }, l))), body);
  }
  function results(body) {
    const a = R.before, b = R.after, save = a.total - b.total, pct = (x, y) => x ? `${fmt((y - x) / x * 100, 3)} %` : '–';
    body.append(h('div', { class: 'stats' }, [['Air travel', `${fmt(b.rapidDist)}`, 'mm', `was ${fmt(a.rapidDist)} mm`], ['Cycle time', secs(b.total), '', `was ${secs(a.total)}`], ['Saved on the batch', `₹ ${fmt(Math.max(0, save) * M.batch / 3600 * M.rate, 3)}`, '', `${fmt(M.batch)} parts at ₹${fmt(M.rate)}/h`], ['Time spent cutting', `${fmt(b.efficiency * 100, 3)} %`, '', `was ${fmt(a.efficiency * 100, 3)} %`]].map(([l, v, u, n]) => h('div', { class: 'stat' }, h('span', {}, l), h('b', {}, v, u ? h('small', {}, ' ' + u) : null), h('em', {}, n)))),
      h('ul', { class: 'checks' }, [[R.check.same, `${R.check.matched} of ${R.check.cuts} cutting moves are identical, so the part is unchanged`], [R.check.lowRapidsAfter === 0, 'Every sideways rapid is at or above Z0'], [b.toolChanges <= a.toolChanges, `${b.toolChanges} tool change(s), was ${a.toolChanges}`], [M.keepOrder, M.keepOrder ? 'Overlapping cuts keep their original order' : 'Overlap order is off: a deep cut may be moved ahead of the roughing pass']].map(([ok, t]) => h('li', { class: ok ? 'ok' : 'no' }, h('span', { 'aria-hidden': 'true' }, ok ? '✓' : '✗'), ' ', t))),
      table(['', 'As written', 'Reordered', 'Change'], [['Cutting distance (mm)', a.cutDist, b.cutDist, pct(a.cutDist, b.cutDist)], ['Rapid distance (mm)', a.rapidDist, b.rapidDist, pct(a.rapidDist, b.rapidDist)], ['Cutting time (s)', a.cutTime, b.cutTime, pct(a.cutTime, b.cutTime)], ['Rapid time (s)', a.rapidTime, b.rapidTime, pct(a.rapidTime, b.rapidTime)], ['Tool changes and spindle (s)', a.toolTime + a.spindleTime, b.toolTime + b.spindleTime, ''], ['Cycle time (s)', a.total, b.total, pct(a.total, b.total)]], { caption: 'Before and after' }),
      a.advice.length ? h('div', { class: 'note' }, h('b', {}, 'About the program as written'), h('ul', {}, a.advice.map(t => h('li', {}, t)))) : '');
  }
  function cmp(body) {
    const rows = compare(M.gcode, { mode, keepOrder: M.keepOrder, machine: M.machine }), mx = Math.max(...rows.map(r => r.base), 1e-9), best = Math.min(...rows.map(r => r.link));
    const bars = [{ name: 'As written', v: rows[0].base, base: true }, ...rows.map(r => ({ name: ALGORITHMS[r.algorithm].name, v: r.link, best: r.link <= best + 1e-6 }))];
    const W = 620, rh = 30, svg = s('svg', { viewBox: `0 0 ${W} ${bars.length * rh + 6}`, class: 'plot', role: 'img', 'aria-label': 'Link distance by method' }, bars.map((q, i) => s('g', {}, s('title', {}, `${q.name}: ${fmt(q.v)} mm`), s('text', { x: 150, y: i * rh + 20, 'text-anchor': 'end', class: 'lbl' }, q.name), s('rect', { x: 158, y: i * rh + 6, width: Math.max(2, (W - 250) * q.v / mx), height: 18, rx: 3, class: q.base ? 'bbase' : q.best ? 'bbest' : 'bbar' }), s('text', { x: 164 + (W - 250) * q.v / mx, y: i * rh + 20, class: 'lbl strong' }, `${fmt(q.v)} mm`))));
    body.append(h('p', {}, mode === '2d' ? 'Distance between features in XY, which is what the 2D solver minimises.' : 'Distance between features including retracts and approaches, which is what the 3D solver minimises.'), svg,
      table(['Method', 'Link distance (mm)', 'Saved', 'Cycle (s)', 'Work', 'Took', 'Actually ran'], rows.map(r => [ALGORITHMS[r.algorithm].name, r.link, r.base ? `${fmt((1 - r.link / r.base) * 100, 3)} %` : '–', r.time, ALGORITHMS[r.algorithm].big, `${fmt(r.ms, 2)} ms`, r.used.map(u => ALGORITHMS[u].name).join(', ')]), { caption: 'Comparison' }),
      h('p', { class: 'small' }, 'Exact methods hand over to 2-opt when there are too many features. The last column shows what really ran. No method may return a route longer than the original.'));
  }
  function code(body) {
    const t = h('textarea', { class: 'gcode out', readonly: true, spellcheck: 'false', rows: 18, 'aria-label': 'Reordered program' }); t.value = R.text;
    const url = URL.createObjectURL(new Blob([R.text], { type: 'text/plain' }));
    body.append(h('p', {}, 'Dry-run any generated program above the work, with a hand on feed hold, before cutting.'), t, h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: e => { t.select(); copyText(R.text, e.target); } }, 'Copy program'), h('a', { class: 'btn', href: url, download: 'reordered.nc' }, 'Download .nc')));
  }
  function work(body) {
    const pre = precedence(R.feats.filter(f => f.block === R.feats[0].block), M.keepOrder), list = R.feats, cost = linkCost(mode, R.safeZ), same = list.filter(f => f.block === list[0].block), g0 = { x: 0, y: 0, z: R.safeZ };
    const st = (n, t, o, ...b) => h('details', { class: 'step', open: o }, h('summary', {}, h('span', { class: 'stepno' }, n), t), h('div', { class: 'stepbody' }, b));
    const seq = R.order.map(i => list[i]), small = same.length <= 14;
    body.append(h('div', { class: 'working' },
      st(1, 'Cut the program into features', true, h('p', {}, rich(`A feature is one unbroken run of cutting between retracts. This program has **${list.length}**.`)), table(['Feature', 'Tool', 'Starts at', 'Ends at', 'Deepest Z', 'Cut length (mm)', 'Must come after'], list.map((f, i) => [i + 1, `T${f.tool}`, pt(f.start), pt(f.end), f.zMin, f.length, (f.block === list[0].block ? pre[i] : precedence(list.filter(q => q.block === f.block), M.keepOrder)[list.filter(q => q.block === f.block).indexOf(f)].map(k => list.filter(q => q.block === f.block)[k].id)).map(k => k + 1).join(', ') || 'none']), { cls: 'short', caption: 'Features' })),
      st(2, 'Work out every link distance', false, eqn(mode === '2d' ? 'd_{ij} = \\sqrt{(x_j - x_i)^2 + (y_j - y_i)^2}' : 'd_{ij} = \\sqrt{\\Delta x^2 + \\Delta y^2} + (z_s - z_i) + (z_s - z_j)'), h('p', {}, rich(`From the end of feature $i$ to the start of feature $j$.` + (mode === '3d' ? ` Clearance plane $z_s$ = ${fmt(R.safeZ)} mm.` : ''))),
        small ? table(['from \\ to', ...same.map((_, i) => String(i + 1))], [['Home', ...same.map(f => cost(g0, f.start))], ...same.map((f, i) => [`${i + 1}`, ...same.map((q, j) => i === j ? null : cost(f.end, q.start))])], { caption: 'Link distances (mm)', cls: 'tight' }) : h('p', {}, `${same.length} × ${same.length} table, too large to print.`)),
      st(3, 'Choose the order', true, h('p', {}, rich(`Method that ran: **${R.used.map(u => ALGORITHMS[u].name).join(', ')}**. ${ALGORITHMS[R.used[0]].note} Took ${fmt(R.ms, 2)} ms.`)), table(['Step', 'Feature', 'Link (mm)', 'Running total'], (() => { let q = g0, tot = 0; return seq.map((f, i) => { const d = cost(q, f.start); tot += d; q = f.end; return [i + 1, f.id + 1, d, tot]; }); })(), { cls: 'short', caption: 'Chosen order' }), h('p', {}, rich(`Total link distance **${fmt(R.newLink)} mm**, was **${fmt(R.baseLink)} mm**.`))),
      st(4, 'Turn distance into time', false, h('p', {}, 'Cutting moves run at the programmed feed. Rapids speed up, cruise and slow down, so a short rapid never reaches full speed.'), eqn('t_{cut} = \\frac{L}{F/60}'), eqn('t_{rapid} = \\frac{L}{v} + \\frac{v}{a} \\quad \\text{if } L \\ge v^2/a'), eqn('t_{rapid} = 2\\sqrt{L/a} \\quad \\text{otherwise}'),
        (() => { const m = R.optProg.moves.find(q => q.kind === 'rapid' && Math.hypot(q.to.x - q.from.x, q.to.y - q.from.y) > 1); if (!m) return null; const L = Math.hypot(m.to.x - m.from.x, m.to.y - m.from.y), v = M.machine.rapidXY / 60; return h('p', {}, rich(`Example, line ${m.line}: $L$ = ${fmt(L)} mm, $v$ = ${fmt(v)} mm/s, $a$ = ${fmt(M.machine.accXY)} mm/s². Distance needed to reach speed and stop: $v^2/a$ = ${fmt(v * v / M.machine.accXY)} mm. Time **${fmt(moveTime(m, M.machine), 3)} s**.`)); })()),
      st(5, 'Check the part is unchanged', true, h('p', {}, `Every cutting move is compared by start, end, arc, feed and tool. ${R.check.matched} of ${R.check.cuts} match.`))));
  }
  const pt = p => `${fmt(p.x)}, ${fmt(p.y)}, ${fmt(p.z)}`;
  function speeds(body) {
    const S = STOCK[M.stock], by = new Map(); R.prog.moves.filter(m => m.kind === 'cut').forEach(m => { const plunge = Math.hypot(m.to.x - m.from.x, m.to.y - m.from.y) < 1e-6, tl = toolOf(m.tool); if (plunge && tl.type !== 'Drill') return; const k = `${m.tool}|${m.speed}|${m.feed}`; if (!by.has(k)) by.set(k, m); });
    const word = (v, [a, b]) => v < a ? '↓ low' : v > b ? '↑ high' : '✓ in range';
    body.append(eqn('v_c = \\frac{\\pi D N}{1000} \\quad\\quad f_z = \\frac{F}{N z}'), h('p', {}, rich(`$D$ tool diameter (mm), $N$ spindle speed (rev/min), $z$ teeth, $F$ feed (mm/min). For carbide in ${S.name.toLowerCase()} the usual cutting speed is ${S.v[0]} to ${S.v[1]} m/min.`)),
      table(['Tool', 'D (mm)', 'N (rpm)', 'F (mm/min)', 'v_c (m/min)', '', 'f_z (mm)', ''], [...by.values()].map(m => { const t = toolOf(m.tool), v = Math.PI * t.d * m.speed / 1000, fz = m.speed ? m.feed / m.speed / t.flutes : 0; return [`T${m.tool} ${t.type}`, t.d, m.speed, m.feed, v, word(v, S.v), fz, word(fz, S.fz.map(q => q * t.d))]; }), { caption: 'Cutting conditions' }),
      h('p', { class: 'small' }, 'Ranges are typical textbook values for solid carbide. Use the tool maker’s data for real work. Tool diameters come from the Reference page tool table.'));
  }
  drawBar(); drawEdit(); run();
  return { el: root, load, get model() { return M; }, get analysis() { return R; } };
}
