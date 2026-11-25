// Ready-made models. Structural models use workshop units (see README); CNC models carry G-code.
const N = (x, y, o = {}) => ({ x, y, ...o });
const pin = { fx: true, fy: true }, rol = { fy: true }, fix = { fx: true, fy: true, fr: true };
const E = (i, j, o = {}) => ({ i, j, sec: 's1', mat: 'steel', ...o });
const tube = (d, t, id = 's1', name = 'Tube') => ({ id, name, shape: 'tube', d, t });
const ib = (h, b, t, tf, id = 's1', name = `I ${h}`) => ({ id, name, shape: 'ibeam', h, b, t, tf });

const footbridge = (() => {
  const nodes = [], els = [], n = 6, p = 2, h = 1.5;
  for (let k = 0; k <= n; k++) nodes.push(N(k * p, 0, k === 0 ? pin : k === n ? rol : { Fy: -10 }));
  for (let k = 1; k < n; k++) nodes.push(N(k * p, h));
  for (let k = 0; k < n; k++) els.push(E(k, k + 1, { sec: 's2' }));                     // bottom chord
  for (let k = 1; k < n - 1; k++) els.push(E(n + k, n + k + 1));                        // top chord
  els.push(E(0, n + 1), E(n, 2 * n - 1));                                               // end posts
  for (let k = 1; k < n; k++) els.push(E(k, n + k, { sec: 's2' }));                     // verticals
  els.push(E(n + 1, 2, { sec: 's2' }), E(n + 2, 3, { sec: 's2' }), E(3, n + 4, { sec: 's2' }), E(4, n + 5, { sec: 's2' }));
  return { kind: 'truss', title: 'Pratt footbridge, 12 m', nodes, els, sections: [tube(60.3, 3, 's1', 'Top chord tube'), tube(48.3, 3, 's2', 'Bottom chord and web')] };
})();

const contBeam = { kind: 'frame2d', title: 'Two-span conveyor beam', nodes: [N(0, 0, pin), N(4, 0, rol), N(9, 0, rol)], els: [E(0, 1, { wy: -8 }), E(1, 2, { wy: -8 })], sections: [ib(200, 100, 5.7, 10)] };

const stand = (() => {
  const [a, b, hgt] = [0.8, 0.6, 0.9], xy = [[0, 0], [a, 0], [a, b], [0, b]];
  const nodes = xy.map(([x, y]) => ({ x, y, z: 0, sup: 'pinned' })).concat(xy.map(([x, y], i) => ({ x, y, z: hgt, Fz: -0.5, ...(i === 0 || i === 3 ? { Fx: 0.4 } : {}) })));
  const els = [[0, 4], [1, 5], [2, 6], [3, 7], [4, 5], [5, 6], [6, 7], [7, 4]].map(([i, j]) => E(i, j));
  return { kind: 'frame3d', title: 'Milling machine stand', nodes, els, sections: [{ id: 's1', name: 'Frame box', shape: 'box', b: 25, h: 25, t: 2 }, { id: 's2', name: 'Brace strip', shape: 'rect', b: 4, h: 25 }] };
})();

export const PRESETS = {
  spring: [
    { id: 'buffer', model: { kind: 'spring', title: 'Conveyor end buffer', nodes: [{ x: 0, fixed: true }, { x: 150 }, { x: 300, F: -900 }], els: [{ i: 0, j: 1, k: 40 }, { i: 0, j: 1, k: 40 }, { i: 1, j: 2, k: 120 }] } },
    { id: 'chain', model: { kind: 'spring', title: 'Three springs between two walls', nodes: [{ x: 0, fixed: true }, { x: 120 }, { x: 240, F: 500 }, { x: 360, fixed: true }], els: [{ i: 0, j: 1, k: 120 }, { i: 1, j: 2, k: 80 }, { i: 2, j: 3, k: 200 }] } },
  ],
  bar: [
    { id: 'tierod', model: { kind: 'bar', title: 'Press tie rod', nodes: [{ x: 0, fixed: true }, { x: 80 }, { x: 520 }, { x: 600, F: 85 }], els: [{ i: 0, j: 1, A: 490.9, mat: 'steel' }, { i: 1, j: 2, A: 1256.6, mat: 'steel' }, { i: 2, j: 3, A: 490.9, mat: 'steel' }] } },
    { id: 'pipe', model: { kind: 'bar', title: 'Heated pipe between anchors', nodes: [{ x: 0, fixed: true }, { x: 4000 }, { x: 6000, fixed: true }], els: [{ i: 0, j: 1, A: 1500, mat: 'steel', dT: 60 }, { i: 1, j: 2, A: 900, mat: 'steel', dT: 60 }] } },
    { id: 'sleeve', model: { kind: 'bar', title: 'Steel bolt in aluminium sleeve', nodes: [{ x: 0, fixed: true }, { x: 200, F: 30 }], els: [{ i: 0, j: 1, A: 314, mat: 'steel' }, { i: 0, j: 1, A: 600, mat: 'al6061' }] } },
  ],
  truss: [
    { id: 'footbridge', model: footbridge },
    { id: 'hanger', model: { kind: 'truss', title: 'Two-bar hanger', nodes: [N(0, 0, pin), N(2, 0, pin), N(1, -0.8, { Fy: -20 })], els: [E(0, 2), E(1, 2)], sections: [{ id: 's1', name: 'Rod 20', shape: 'round', d: 20 }] } },
    { id: 'roof', model: { kind: 'truss', title: 'King-post roof truss', nodes: [N(0, 0, pin), N(3, 0), N(6, 0, rol), N(3, 1.8, { Fy: -12 }), N(1.5, 0.9, { Fy: -12 }), N(4.5, 0.9, { Fy: -12 })], els: [E(0, 1), E(1, 2), E(0, 4), E(4, 3), E(3, 5), E(5, 2), E(1, 3), E(4, 1), E(1, 5)], sections: [tube(48.3, 3)] } },
  ],
  frame2d: [
    { id: 'hoist', model: { kind: 'frame2d', title: 'Workshop hoist beam, 6 m', selfWeight: true, nodes: [N(0, 0, pin), N(3, 0, { Fy: -25 }), N(6, 0, rol)], els: [E(0, 1), E(1, 2)], sections: [ib(250, 125, 6.9, 12.5, 's1', 'I 250 (ISMB)')] } },
    { id: 'portal', model: { kind: 'frame2d', title: 'Portal frame in wind', nodes: [N(0, 0, pin), N(0, 4, { Fx: 12 }), N(8, 4), N(8, 0, pin)], els: [E(0, 1), E(1, 2, { wy: -6 }), E(2, 3)], sections: [ib(250, 125, 6.9, 12.5, 's1', 'I 250 (ISMB)')] } },
    { id: 'cantilever', model: { kind: 'frame2d', title: 'Cantilever wall bracket', nodes: [N(0, 0, fix), N(1.5, 0, { Fy: -6 })], els: [E(0, 1)], sections: [{ id: 's1', name: 'Box 100 × 50', shape: 'box', b: 50, h: 100, t: 5 }] } },
    { id: 'continuous', model: contBeam },
    { id: 'jib', model: { kind: 'frame2d', title: 'Jib with tie rod', nodes: [N(0, 0, pin), N(0, 1.6, pin), N(2.4, 0), N(3, 0, { Fy: -8 })], els: [E(0, 2), E(2, 3), E(1, 2, { sec: 's2', pinned: true })], sections: [{ id: 's1', name: 'Box 100 × 50', shape: 'box', b: 50, h: 100, t: 5 }, { id: 's2', name: 'Rod 20', shape: 'round', d: 20 }] } },
  ],
  frame3d: [
    { id: 'crank', model: { kind: 'frame3d', title: 'Cranked pipe support', nodes: [{ x: 0, y: 0, z: 0, sup: 'fixed' }, { x: 0.6, y: 0, z: 0 }, { x: 0.6, y: 0.4, z: 0, Fz: -0.4 }], els: [E(0, 1), E(1, 2)], sections: [ib(80, 46, 3.8, 5.2, 's1', 'I 80')] } },
    { id: 'stand', model: stand },
    { id: 'tripod', model: { kind: 'frame3d', title: 'Tripod hoist', nodes: [0, 1, 2].map(k => ({ x: +(1.2 * Math.cos(2 * Math.PI * k / 3)).toFixed(4), y: +(1.2 * Math.sin(2 * Math.PI * k / 3)).toFixed(4), z: 0, sup: 'pinned' })).concat([{ x: 0, y: 0, z: 2.4, Fz: -15 }]), els: [0, 1, 2].map(i => E(i, 3, { pinned: true })), sections: [tube(48.3, 3.2)] } },
    { id: 'grid', model: { kind: 'frame3d', title: 'Two-storey rig', nodes: [0, 2.5, 5].flatMap(z => [[0, 0], [3, 0], [3, 2], [0, 2]].map(([x, y]) => ({ x, y, z, ...(z === 0 ? { sup: 'fixed' } : { Fz: -8 }), ...(z && y === 0 && x === 0 ? { Fy: 4 } : {}) }))), els: [0, 4].flatMap(o => [0, 1, 2, 3].flatMap(k => [E(o + k, o + k + 4), E(o + 4 + k, o + 4 + (k + 1) % 4)])), sections: [{ id: 's1', name: 'Box 100', shape: 'box', b: 100, h: 100, t: 5 }] } },
  ],
};

// ---- G-code ----
const drill = (pts, z, f, clear) => pts.map(([x, y]) => `G0 X${+x.toFixed(2)} Y${+y.toFixed(2)}\nG0 Z2\nG1 Z${z} F${f}\nG0 Z${clear}`).join('\n');
const ring = (n, r, cx, cy) => Array.from({ length: n }, (_, k) => [cx + r * Math.cos(2 * Math.PI * k / n), cy + r * Math.sin(2 * Math.PI * k / n)]);
const star = a => { const h = a.length / 2, o = []; for (let k = 0; k < h; k++) o.push(a[k], a[k + h]); return o; };   // opposite pairs, as bolts are tightened
const flange = `(FLANGE, 12 HOLES, DRILLED IN OPPOSITE PAIRS)\nG21 G90 G94 G17\nT3 M6\nM3 S6000\nG0 X0 Y0 Z10\n${drill(star(ring(12, 45, 60, 60)), -8, 300, 10)}\nG0 X0 Y0\nM5\nM30`;

const gasket = (x, y, r = 7, w = 34) => `G0 X${x + r} Y${y}\nG0 Z2\nG1 Z-1.5 F200\nG3 X${x + r} Y${y} I-${r} J0 F500\nG0 Z8`;
const outer = (x, y, a = 17) => `G0 X${x - a} Y${y - a}\nG0 Z2\nG1 Z-1.5 F200\nG1 X${x + a} F600\nG1 Y${y + a}\nG1 X${x - a}\nG1 Y${y - a}\nG0 Z8`;
const seats = [[25, 25], [125, 70], [75, 25], [25, 70], [125, 25], [75, 70]];
const nest = `(SIX GASKETS, HOLE THEN OUTLINE)\nG21 G90 G94 G17\nT2 M6\nM3 S18000\nG0 X0 Y0 Z8\n${seats.map(p => gasket(...p)).join('\n')}\n${seats.slice().reverse().map(p => outer(...p)).join('\n')}\nM5\nM30`;

const grid = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) grid.push([15 + 22 * i, 15 + 22 * j]);
const scatter = grid.map((_, k) => grid[(k * 7) % 24]);
const plate = `(FIXTURE PLATE, 24 DOWEL HOLES)\nG21 G90 G94 G17\nT3 M6\nM3 S5000\nG0 X0 Y0 Z15\n${drill(scatter, -12, 250, 15)}\nM5\nM30`;

const pocketPass = (x, y, w, z) => `G0 X${x} Y${y}\nG0 Z${z + 2}\nG1 Z${z} F150\nG1 X${x + w} F600\nG1 Y${y + w}\nG1 X${x}\nG1 Y${y}\nG0 Z20`;
const pockets = [[10, 10], [80, 10], [10, 70], [80, 70]];
const mould = `(FOUR-CAVITY MOULD, THREE PASSES, ONE DEPTH AT A TIME)\nG21 G90 G94 G17\nT6 M6\nM3 S8000\nG0 X0 Y0 Z20\n${[-2, -4, -6].map(z => [0, 3, 1, 2].map(k => pocketPass(...pockets[k], 30, z)).join('\n')).join('\n')}\nM5\nM30`;

const man = [[20, 20, -5], [90, 60, -25], [60, 20, -5], [20, 60, -25], [90, 20, -5], [55, 40, -40], [20, 40, -10], [90, 40, -10], [55, 62, -25], [36, 30, -10]];
const manifold = `(HYDRAULIC MANIFOLD, PORTS AT DIFFERENT DEPTHS)\nG21 G90 G94 G17\nT3 M6\nM3 S4500\nG0 X0 Y0 Z60\n${man.map(([x, y, z]) => `G0 X${x} Y${y}\nG0 Z3\nG1 Z${z} F360\nG0 Z60`).join('\n')}\nM5\nM30`;

const surface = `(BALL-NOSE SURFACE, FROM CNC-OPTIMIZER-3D)\nG21 G90 G94 G17\nT5 M6\nM3 S12000\nG0 X0 Y0 Z10\n` + Array.from({ length: 6 }, (_, k) => { const y = [0, 15, 5, 20, 10, 25][k]; return `G0 X0 Y${y}\nG1 Z${(-1 - 0.4 * Math.sin(y / 6)).toFixed(2)} F200\n` + Array.from({ length: 10 }, (_, i) => `G1 X${6 * (i + 1)} Z${(-1 - 1.5 * Math.sin((i + 1) / 10 * Math.PI) - 0.4 * Math.sin(y / 6)).toFixed(2)} F500`).join('\n') + '\nG0 Z10'; }).join('\n') + '\nM5\nM30';

PRESETS.cnc2d = [
  { id: 'flange', model: { title: 'Flange, 12 bolt holes', gcode: flange } },
  { id: 'nest', model: { title: 'Six nested gaskets', gcode: nest } },
  { id: 'plate', model: { title: 'Fixture plate, 24 holes', gcode: plate } },
  { id: 'rect', model: { title: 'Two rectangles', gcode: 'G90 G94 G17\nT1 M06\nM03 S8000\nG00 X10 Y10 Z5\nG01 Z-1 F150\nG01 X40 F400\nY40\nX10\nY10\nG00 Z5\nG00 X60 Y15\nG01 Z-1 F150\nX80 F400\nY35\nX60\nY15\nG00 Z5\nM05\nM30' } },
];
PRESETS.cnc3d = [
  { id: 'mould', model: { title: 'Four-cavity mould', gcode: mould } },
  { id: 'manifold', model: { title: 'Hydraulic manifold', gcode: manifold } },
  { id: 'surface', model: { title: 'Ball-nose surface', gcode: surface } },
];
export const preset = id => { for (const k in PRESETS) { const p = PRESETS[k].find(q => q.id === id); if (p) return p.model; } throw new Error('No preset ' + id); };
