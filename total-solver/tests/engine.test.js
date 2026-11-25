import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verification } from '../js/engine/verify.js';
import { solveFrame2D } from '../js/engine/frame2d.js';
import { solveFrame3D } from '../js/engine/frame3d.js';
import { solveTruss2D } from '../js/engine/truss2d.js';
import { solveSprings, solveBars } from '../js/engine/fem1d.js';
import { parseGCode, simulate } from '../js/engine/gcode.js';
import { optimise, ALGORITHMS } from '../js/engine/toolpath.js';
import { sectionProps } from '../js/engine/sections.js';

const py = JSON.parse(readFileSync(new URL('./fixtures/pyfea.json', import.meta.url)));
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1e-12, Math.abs(b)) + 1e-15, `${a} vs ${b}`);

for (const r of verification()) test(`verification: ${r.name}`, () => assert.ok(r.error < 1e-6, `${r.computed} vs ${r.exact}`));

test('FEAscript unit tests still hold', () => {
  const s = solveSprings([{ x: 0, fixed: true }, { x: 10, F: 100 }], [{ i: 0, j: 1, k: 50 }]);
  near(s.u[1], 2); near(s.R[0], -100); near(s.forces[0], 100);
  const b = solveBars([{ x: 0, fixed: true }, { x: 10, F: 500 }], [{ i: 0, j: 1, A: 2, E: 200000 }]);
  near(b.u[1], 0.0125); near(b.R[0], -500); near(b.forces[0], 500);
});

test('matches the original PyFEA-2D on a horizontal beam', () => {
  const nodes = Array.from({ length: 21 }, (_, i) => ({ x: i * 0.2, y: 0 }));
  nodes[0].fx = nodes[0].fy = nodes[20].fy = 1; nodes[7].Fy = -10000; nodes[7].M = 2500;
  const r = solveFrame2D(nodes, Array.from({ length: 20 }, (_, i) => ({ i, j: i + 1, E: 200e9, A: 0.01, I: 1e-4 })));
  py.beam2d.forEach(([v, t], i) => { near(r.u[3 * i + 1], v, 1e-8); near(r.u[3 * i + 2], t, 1e-8); });
});

test('matches the original PyFEA-3D on a space frame', () => {
  const nodes = py.frame3d_xyz.map(([x, y, z], i) => ({ x, y, z, fix: i < 4 ? [1, 1, 1, 1, 1, 1] : [], F: i === 5 ? [-2000, -8000, -1500, 0, 0, 900] : [] }));
  const r = solveFrame3D(nodes, py.frame3d_members.map(([i, j]) => ({ i, j, E: 200e9, G: 80e9, A: 0.02, Iy: 8e-5, Iz: 5e-5, J: 1.5e-4 })));
  py.frame3d.forEach((d, i) => d.forEach((v, k) => assert.ok(Math.abs(r.u[6 * i + k] - v) < 1e-13 + 1e-7 * Math.abs(v))));
  py.frame3d_forces.forEach((f, e) => f.forEach((v, k) => assert.ok(Math.abs(r.members[e].f[k] - v) < 1e-5 + 1e-6 * Math.abs(v))));
});

test('global equilibrium of an irregular loaded frame', () => {
  const nodes = [{ x: 0, y: 0, fx: 1, fy: 1, fr: 1 }, { x: 0.4, y: 3 }, { x: 4, y: 4.2, Fx: 900, M: 300 }, { x: 5, y: 0, fx: 1, fy: 1 }];
  const r = solveFrame2D(nodes, [[0, 1], [1, 2], [2, 3]].map(([i, j], k) => ({ i, j, E: 2e11, A: 3e-3, I: 2e-5, wx: 100 * k, wy: -800 })));
  let X = 0, Y = 0, M = 0;
  nodes.forEach((n, i) => { const fx = r.F[3 * i] + r.R[3 * i], fy = r.F[3 * i + 1] + r.R[3 * i + 1]; X += fx; Y += fy; M += r.F[3 * i + 2] + r.R[3 * i + 2] + n.x * fy - n.y * fx; });
  [X, Y, M].forEach(v => assert.ok(Math.abs(v) < 1e-5, String(v)));
});

test('3D frame results do not depend on which way a planar problem is turned', () => {
  const S = sectionProps({ shape: 'tube', d: 60, t: 4 }), m = { E: 2e11, G: 8e10, ...S };
  const run = map => { const P = [[0, 0, 0], [0, 0, 2], [1.5, 0, 2.4]].map(map); const F = map([300, 0, -700]);
    const r = solveFrame3D([{ ...P[0], fix: [1, 1, 1, 1, 1, 1] }, P[1], { ...P[2], F: [F.x, F.y, F.z] }], [{ i: 0, j: 1, ...m, w: [0, 0, 0] }, { i: 1, j: 2, ...m }]);
    return Math.hypot(r.u[12], r.u[13], r.u[14]); };
  const a = run(([x, y, z]) => ({ x, y, z })), b = run(([x, y, z]) => ({ x: y, y: x, z })), c = run(([x, y, z]) => ({ x: z, y: x, z: y }));
  near(a, b); near(a, c);
});

test('missing supports are reported as a mechanism that names the DOF', () => {
  assert.throws(() => solveTruss2D([{ x: 0, y: 0, fx: 1, fy: 1 }, { x: 2, y: 0, fy: 1 }, { x: 2, y: 2, Fx: 1 }, { x: 0, y: 2 }], [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => ({ i, j, A: 1e-3, E: 2e11 }))), /mechanism/);
  assert.throws(() => solveSprings([{ x: 0 }, { x: 1, F: 1 }], [{ i: 0, j: 1, k: 1 }]), /no supports/);
});

test('moving a node after solving changes the answer (FEAscript cached the old geometry)', () => {
  const nodes = [{ x: 0, y: 0, fx: 1, fy: 1 }, { x: 1, y: 0, fy: 1, Fx: 1e4 }], els = [{ i: 0, j: 1, A: 1e-4, E: 2e11 }];
  const a = solveTruss2D(nodes, els).u[2]; nodes[1].x = 2;
  near(solveTruss2D(nodes, els).u[2], 2 * a);
});

test('extreme fibre distance is the real half depth', () => near(sectionProps({ shape: 'rect', b: 100, h: 200 }).cy, 0.1));

const RECT = 'G90 G94 G17\nT1 M06\nM03 S1000\nG00 X0 Y0 Z5\nG01 Z-2 F100\nX50 F300\nY30\nX0\nY0\nG00 Z5\nM05\nM30';
test('parser: modal motion and combined T/M words', () => {
  const p = parseGCode(RECT), s = simulate(p);
  assert.equal(s.toolChanges, 1); assert.equal(s.cuts, 5); near(s.cutDist, 167);
});
test('parser: inches, incremental, comments, drilling cycle', () => {
  const p = parseGCode('(test) G20 G91\nM3\nG0 X1 Y1 ; go\nG21 G90\nG81 X10 Y10 Z-5 R2 F60\nX20\nG80');
  near(p.moves[0].to.x, 25.4); assert.equal(p.moves.filter(m => m.kind === 'cut').length, 2);
  near(p.moves.filter(m => m.kind === 'cut')[1].from.x, 20);
});
test('arc by radius and by centre agree', () => {
  const a = parseGCode('M3\nG0 X10 Y0\nG3 X0 Y10 I-10 J0 F100').moves[1].length, b = parseGCode('M3\nG0 X10 Y0\nG3 X0 Y10 R10 F100').moves[1].length;
  near(a, 5 * Math.PI); near(b, 5 * Math.PI);
});

// Deterministic pseudo-random programs
const rnd = s => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const randomProgram = (seed, n) => { const r = rnd(seed); let g = 'T1 M6\nM3 S2000\n';
  for (let k = 0; k < n; k++) { if (k === Math.floor(n / 2)) g += 'G0 Z10\nT3 M6\n'; const x = (r() * 90).toFixed(2), y = (r() * 60).toFixed(2);
    g += `G0 Z10\nG0 X${x} Y${y}\nG1 Z-${(1 + r() * 6).toFixed(1)} F80\n` + (r() > 0.5 ? `G1 X${(+x + 8).toFixed(2)} F200\nG3 X${x} I-4 J0\n` : ''); }
  return g + 'G0 Z10\nM5\nM30'; };
for (const n of [1, 4, 9, 24]) for (const algorithm of Object.keys(ALGORITHMS)) for (const mode of ['2d', '3d'])
  test(`reordering is safe: ${algorithm} ${mode} n=${n}`, () => {
    const r = optimise(randomProgram(n * 7 + 1, n), { algorithm, mode });
    assert.ok(r.check.same, JSON.stringify(r.check)); assert.equal(r.check.lowRapidsAfter, 0);
    assert.ok(r.newLink <= r.baseLink + 1e-9); near(r.after.cutDist, r.before.cutDist, 1e-6);
    assert.equal(new Set(r.order).size, r.feats.length); assert.ok(r.after.toolChanges <= r.before.toolChanges);   // a tool that cuts nothing is dropped
  });
test('exact methods agree and nothing beats them', () => {
  for (let s = 1; s < 6; s++) { const t = randomProgram(s, 8), L = a => optimise(t, { algorithm: a, mode: '3d' }).newLink;
    near(L('dp'), L('exact'), 1e-9); for (const a of ['greedy', 'twoopt', 'layer']) assert.ok(L(a) >= L('exact') - 1e-9); }
});
test('a deeper pass over the same area is never moved ahead of the shallow one', () => {
  const g = 'M3 S1\nG0 X30 Y0 Z5\nG1 Z-1 F100\nG1 X50\nG0 Z5\nG0 X0 Y0\nG1 Z-1\nG1 X20\nG0 Z5\nG0 X0 Y0\nG1 Z-2\nG1 X20\nG0 Z5';
  for (const a of Object.keys(ALGORITHMS)) { const o = optimise(g, { algorithm: a, mode: '3d' }).order; assert.ok(o.indexOf(1) < o.indexOf(2)); }
});
