// Animated scenes for the start page. Each one runs the real engine on every frame.
import { h, fmt, fill } from './dom.js';
import { View3D } from './view3d.js';
import { Mesh, V, pushPull, hex, isLight, heat, hasGL } from './gl.js';
import { frameMesh } from './solids.js';
import { Stock } from './stock.js';
import { loop, calm, ring } from './anim.js';
import { drawModel } from './draw2d.js';
import { solveTruss2D } from '../engine/truss2d.js';
import { analyse } from '../engine/analyse.js';
import { parseGCode, simulate } from '../engine/gcode.js';
import { optimise } from '../engine/toolpath.js';
import { preset } from '../content/models.js';

/** A truck crossing a Pratt bridge, solved about 60 times a second. */
export function bridge() {
  const n = 8, p = 5, hgt = 5.4, wid = 6, A = 6e-3, E = 200e9;
  const nodes = [], els = [], B = k => k, T = k => n + k;                              // bottom 0..n, top 1..n-1
  for (let k = 0; k <= n; k++) nodes.push({ x: k * p, y: 0, fx: k === 0, fy: k === 0 || k === n });
  for (let k = 1; k < n; k++) nodes.push({ x: k * p, y: hgt });
  const add = (i, j) => els.push({ i, j, A, E });
  for (let k = 0; k < n; k++) add(B(k), B(k + 1));
  for (let k = 1; k < n - 1; k++) add(T(k), T(k + 1));
  add(B(0), T(1)); add(B(n), T(n - 1));
  for (let k = 1; k < n; k++) add(B(k), T(k));
  for (let k = 1; k < n / 2; k++) { add(T(k), B(k + 1)); add(T(n - k), B(n - k - 1)); }
  const L = n * p, view = new View3D({ height: 560, az: -1.14, el: 0.3, label: 'A truck crossing a truss bridge. Members turn blue in tension and red in compression.' });
  view.noAxes = true; view.noGrid = true; view.noZoom = true; view.fx = 0.5; view.fy = 0.62; view.z0 = -5.2;
  let W = 40, x = L * 0.42, dir = 1, held = false, speed = 5.5;
  const hud = h('div', { class: 'hud' }), cells = {};
  for (const [k, l, u] of [['t', 'Largest tension', 'kN'], ['c', 'Largest compression', 'kN'], ['d', 'Midspan sag', 'mm']]) { cells[k] = h('b'); hud.append(h('div', {}, h('span', {}, l), cells[k], h('small', {}, u))); }
  const pos = h('input', { id: 'hero-pos', type: 'range', min: 0, max: 1, step: 0.001, value: 0.42, 'aria-label': 'Truck position', oninput: e => { held = true; x = +e.target.value * L; frame(0, 0); } });
  const wt = h('output', {}, '40 t'), wIn = h('input', { id: 'hero-weight', type: 'range', min: 5, max: 90, step: 1, value: 40, 'aria-label': 'Truck weight in tonnes', oninput: e => { W = +e.target.value; wt.textContent = `${W} t`; if (calm()) frame(0, 0); } });
  pos.addEventListener('change', () => { setTimeout(() => { held = false; }, 2500); });
  const ctl = h('div', { class: 'heroctl' }, h('label', {}, h('span', {}, 'Drive the truck'), pos), h('label', {}, h('span', {}, 'Weight'), wIn, wt));
  let wheel = 0, az = 0, mesh;
  function frame(t, dt) {
    if (!held && dt) { x += dir * speed * dt; if (x > L + 5) { x = L + 5; dir = -1; } if (x < -5) { x = -5; dir = 1; } pos.value = Math.max(0, Math.min(1, x / L)); }
    wheel += dir * speed * dt;
    // two axles, each shared by the two bottom joints either side of it, and by two trusses
    const F = new Array(nodes.length).fill(-9e3);
    for (const [o, s] of [[-2.2, 0.62], [2.4, 0.38]]) { const q = x + o * dir; if (q >= 0 && q <= L) { const k = Math.min(n - 1, Math.floor(q / p)), g = q / p - k, w = W * 9810 * s / 2; F[k] -= w * (1 - g); F[k + 1] -= w * g; } }
    const r = solveTruss2D(nodes.map((q, i) => ({ ...q, Fy: i <= n ? F[i] : 0 })), els);
    const K = 55, P = nodes.map((q, i) => [q.x + r.u[2 * i] * K, q.y + r.u[2 * i + 1] * K]), fm = 900e3, M = new Mesh(), Lt = isLight();
    const steel = [...hex(Lt ? '#a9b5c4' : '#5b6f8e'), 0], deck = [...hex(Lt ? '#8b98a8' : '#33466a'), 0];
    for (const y of [-wid / 2, wid / 2]) {
      const at = i => [P[i][0] - L / 2, y, P[i][1]];
      els.forEach((e, a) => M.tube(at(e.i), at(e.j), a < n || (a >= n && a < 2 * n) ? 0.2 : 0.14, pushPull(r.forces[a] / fm)));
      nodes.forEach((_, i) => M.ball(at(i), 0.27, steel, 6));
    }
    for (let k = 1; k < n; k++) M.tube([P[T(k)][0] - L / 2, -wid / 2, P[T(k)][1]], [P[T(k)][0] - L / 2, wid / 2, P[T(k)][1]], 0.1, steel, steel, 6);
    for (let k = 0; k < n; k++) { const a = P[k], b = P[k + 1], c = [(a[0] + b[0]) / 2 - L / 2, 0, (a[1] + b[1]) / 2 - 0.06], ax = V.unit([b[0] - a[0], 0, b[1] - a[1]]); M.box(c, p / 2 + 0.02, wid / 2 - 0.15, 0.09, deck, [ax, [0, 1, 0], V.cross(ax, [0, 1, 0])]); }
    for (const q of [0, n]) { M.box([P[q][0] - L / 2, 0, -2.7], 0.9, wid / 2 + 0.7, 2.5, [...hex(Lt ? '#c3ccd6' : '#24385a'), 0]); }
    for (const s of [-1, 1]) M.box([s * (L / 2 + 5.4), 0, -0.2], 4.6, wid / 2 - 0.15, 0.2, deck);
    // truck follows the sagging deck
    const sag = q => { const k = Math.max(0, Math.min(n - 1, Math.floor(q / p))), g = q / p - k; return q < 0 || q > L ? 0 : P[k][1] * (1 - g) + P[k + 1][1] * g; };
    const z1 = sag(x - 2.2), z2 = sag(x + 2.4), tx = V.unit([4.6, 0, z2 - z1]), tz = V.cross(tx, [0, 1, 0]), ax = [tx, [0, 1, 0], tz], o = [x - L / 2, 0, (z1 + z2) / 2], lp = (a, b, c) => V.add(V.add(V.add(o, tx, a), [0, 1, 0], b), tz, c), am = [...hex('#ffb627'), 0.12];
    const big = 0.75 + 0.5 * W / 90;
    M.box(lp(-1.0 * dir, 0, 0.95 + 0.95 * big), 2.5, 1.15, 0.95 * big, am, ax); M.box(lp(2.55 * dir, 0, 1.45), 0.85, 1.1, 0.85, [...hex(Lt ? '#33445f' : '#dfe8f5'), 0], ax); M.box(lp(2.75 * dir, 0, 1.75), 0.68, 1.12, 0.33, [...hex('#16263f'), 0], ax); M.box(lp(0.2 * dir, 0, 0.72), 3.3, 0.8, 0.13, [...hex('#22324d'), 0], ax);
    for (const a of [-2.6, -1.6, 2.4]) for (const b of [-1.05, 1.05]) { const c = lp(a * dir, b, 0.45); M.tube([c[0], c[1] - 0.2, c[2]], [c[0], c[1] + 0.2, c[2]], 0.45, [...hex('#0d1522'), 0], undefined, 14); const s = Math.sign(b); M.disc([c[0], c[1] + s * 0.21, c[2]], [0, s, 0], 0.45, [...hex('#1b2740'), 0]); for (let q = 0; q < 5; q++) { const w = -wheel / 0.45 + q * 1.2566; M.ball([c[0] + 0.24 * Math.cos(w), c[1] + s * 0.22, c[2] + 0.24 * Math.sin(w)], 0.06, [...hex('#9fb2cc'), 0], 4); } }
    if (!view.touched) { az = -1.14 + 0.12 * Math.sin(t * 0.22); view.az = az; }
    const wide = view.canvas.clientWidth > 900; view.fx = wide ? 0.325 : 0.45; view.ox = wide ? 0.13 : 0; view.oy = wide ? 0.1 : 0.06; view.fy = wide ? 0.42 : 0.7;
    const gl = hasGL(), flat = gl ? [] : [-wid / 2, wid / 2].flatMap(y => els.map((e, a) => ({ t: 'line', pts: [e.i, e.j].map(i => [P[i][0] - L / 2, y, P[i][1]]), color: r.forces[a] > 0 ? 'ten' : 'com', w: 1 + 4 * Math.min(1, Math.abs(r.forces[a]) / fm) }))).concat([{ t: 'line', pts: [lp(-3.4, 0, 1.6), lp(3.2, 0, 1.6)], color: 'accent', w: 22, layer: 1 }]);
    view.set(flat, [[-L / 2, -wid / 2, -3], [L / 2, wid / 2, hgt]], gl ? [mesh = M.done(mesh)] : []);
    cells.t.textContent = fmt(Math.max(...r.forces) / 1e3, 3); cells.c.textContent = fmt(-Math.min(...r.forces) / 1e3, 3); cells.d.textContent = fmt(Math.abs(r.u[2 * (n / 2) + 1]) * 1e3, 3);
  }
  const el = h('div', { class: 'herostage' }, view.canvas, hud, ctl);
  loop(el, frame, 0);
  return el;
}

/** Small live scene for a solver tile. */
export function tile(id) {
  const box = h('div', { class: 'scene', 'aria-hidden': 'true' });
  const svg = make => { const inner = h('div', { class: 'scenesvg' }); box.append(inner); loop(box, t => { const m = make(t); fill(inner, drawModel(m, analyse(m), { W: Math.max(360, box.clientWidth), deformed: true, labels: false, diagram: m.diagram || 'none', scale: 1, fixedK: m.fixedK, bare: true })); }, 0.9); };
  if (id === 'lines') svg(t => ({ kind: 'spring', title: '', fixedK: 1.5, nodes: [{ x: 0, fixed: true }, { x: 90, F: 260 * Math.sin(t * 2.1) }, { x: 180 }, { x: 270, F: 320 * Math.sin(t * 2.1 + 1) }, { x: 360, fixed: true }], els: [{ i: 0, j: 1, k: 22 }, { i: 1, j: 2, k: 16 }, { i: 2, j: 3, k: 16 }, { i: 3, j: 4, k: 22 }] }));
  if (id === 'frame2d') svg(t => ({ kind: 'frame2d', title: '', diagram: 'M', fixedK: 45, nodes: [{ x: 0, y: 0, fx: true, fy: true }, { x: 3 + 2.5 * Math.sin(t * 0.9), y: 0, Fy: -25 }, { x: 6, y: 0, fy: true }], els: [{ i: 0, j: 1, sec: 's1', mat: 'steel' }, { i: 1, j: 2, sec: 's1', mat: 'steel' }], sections: [{ id: 's1', name: '', shape: 'ibeam', h: 250, b: 125, t: 6.9, tf: 12.5 }] }));
  if (id === 'frame3d') {
    const view = new View3D({ height: 220, az: -1.1, el: 0.36 }); Object.assign(view, { noAxes: true, noZoom: true, noGrid: true, fx: 0.4, fy: 0.42, z0: -0.34 }); box.append(view.canvas);
    const m = { kind: 'frame3d', title: '', nodes: [{ x: 0, y: 0, z: 0, sup: 'fixed' }, { x: 0.8, y: 0, z: 0 }, { x: 0.8, y: 0.55, z: 0, Fz: -0.4 }], els: [{ i: 0, j: 1, sec: 's1', mat: 'steel' }, { i: 1, j: 2, sec: 's1', mat: 'steel' }], sections: [{ id: 's1', name: '', shape: 'ibeam', b: 60, h: 100, t: 6, tf: 8 }] }, an = analyse(m);
    const k = 0.2 / (an.metrics.maxDisp / 1e3); let mesh;
    loop(box, t => { if (!view.touched) view.az = -1.1 + 0.35 * Math.sin(t * 0.3); if (!hasGL()) return view.set(m.els.map(e => ({ t: 'line', pts: [e.i, e.j].map(i => [m.nodes[i].x, m.nodes[i].y, m.nodes[i].z]), color: 'accent', w: 5 })), [[0, 0, -0.2], [0.8, 0.55, 0.1]]); view.set([], [[0, 0, -0.2], [0.8, 0.55, 0.1]], [mesh = frameMesh(m, an, k * Math.sin(t * 1.7), 1, mesh)]); }, 0.92);
  }
  if (id === 'cnc2d' || id === 'cnc3d') {
    const view = new View3D({ height: 220, az: id === 'cnc2d' ? -1.3 : -0.8, el: id === 'cnc2d' ? 0.9 : 0.6 }); Object.assign(view, { noAxes: true, noZoom: true, noGrid: true, fx: 0.4, fy: 0.42 }); box.append(view.canvas);
    const r = optimise(preset(id === 'cnc2d' ? 'nest' : 'mould').gcode, { mode: id.slice(3) }); simulate(r.optProg);
    const st = new Stock(r.optProg, r.prog, 120); let f = calm() ? 1 : 0, rest = 0;
    loop(box, (t, dt) => { if (f < 1) f = Math.min(1, f + dt / 14); else if ((rest += dt) > 2.5) { f = 0; rest = 0; } st.carveTo(f); if (!view.touched) view.az += dt * 0.06; view.set(hasGL() ? [] : r.optProg.moves.map(m => ({ t: 'line', pts: (m.arc ? m.arc.pts : [m.from, m.to]).map(q => [q.x, q.y, q.z]), color: m.kind === 'cut' ? 'cut' : 'rapid', w: m.kind === 'cut' ? 3 : 1, dash: m.kind === 'cut' ? null : [4, 4] })), st.bounds(), hasGL() ? [st.mesh, f < 1 ? st.tool(t * 26) : null] : []); });
  }
  return box;
}
