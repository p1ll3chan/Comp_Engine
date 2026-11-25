// Live verification: every row is computed when it is shown. Nothing here is typed in.
import { solveSprings, solveBars } from './fem1d.js';
import { solveTruss2D } from './truss2d.js';
import { solveFrame2D } from './frame2d.js';
import { solveFrame3D } from './frame3d.js';
import { optimise } from './toolpath.js';
import { parseGCode, trapezoid } from './gcode.js';
import { sectionProps } from './sections.js';

const beam = (L, n, over, member = {}) => {
  const nodes = Array.from({ length: n + 1 }, (_, i) => ({ x: L * i / n, y: 0 }));
  over(nodes);
  return solveFrame2D(nodes, Array.from({ length: n }, (_, i) => ({ i, j: i + 1, E: 200e9, A: 0.01, I: 1e-4, c: 0.1, ...member })));
};
const E = 200e9, I = 1e-4, A = 0.01;

export function verification() {
  const rows = [];
  const add = (solver, name, unit, scale, computed, exact, formula) =>
    rows.push({ solver, name, unit, computed: computed * scale, exact: exact * scale, error: exact === 0 ? Math.abs(computed) : Math.abs((computed - exact) / exact), formula });

  { const r = solveSprings([{ x: 0, fixed: true }, { x: 1 }, { x: 2, F: 100 }], [{ i: 0, j: 1, k: 50 }, { i: 1, j: 2, k: 200 }]);
    add('lines', 'Two springs in series, end displacement', 'mm', 1, r.u[2], 100 * (1 / 50 + 1 / 200), 'F(1/k₁ + 1/k₂)'); }
  { const r = solveBars([{ x: 0, fixed: true }, { x: 0.3 }, { x: 0.5, F: 60e3 }], [{ i: 0, j: 1, A: 1256.6e-6, E: 200e9 }, { i: 1, j: 2, A: 490.9e-6, E: 200e9 }]);
    add('lines', 'Stepped bar in tension, elongation', 'mm', 1e3, r.u[2], 60e3 * (0.3 / 1256.6e-6 + 0.2 / 490.9e-6) / 200e9, 'ΣFLᵢ/(AᵢE)'); }
  { const r = solveBars([{ x: 0, fixed: true }, { x: 2, fixed: true }], [{ i: 0, j: 1, A: 1e-3, E: 200e9, alpha: 12e-6, dT: 40 }]);
    add('lines', 'Restrained bar heated 40 °C, stress', 'MPa', 1e-6, r.stress[0], -200e9 * 12e-6 * 40, '−EαΔT'); }
  { const a = Math.PI / 6, h = Math.tan(a), P = 20e3;
    const r = solveTruss2D([{ x: -1, y: 0, fx: 1, fy: 1 }, { x: 1, y: 0, fx: 1, fy: 1 }, { x: 0, y: -h, Fy: -P }], [{ i: 0, j: 2, A: 4e-4, E }, { i: 1, j: 2, A: 4e-4, E }]);
    add('lines', 'Two-bar hanger at 30°, member force', 'kN', 1e-3, r.forces[0], P / (2 * Math.sin(a)), 'P/(2 sin α)');
    add('lines', 'Two-bar hanger at 30°, joint drop', 'mm', 1e3, r.u[5], -P * (1 / Math.cos(a)) / (2 * A * 0.04 * E * Math.sin(a) ** 2), '−PL/(2AE sin²α)'); }
  { const r = beam(4, 20, n => { n[0].fx = n[0].fy = 1; n[20].fy = 1; n[10].Fy = -1e4; });
    add('frame2d', 'Simply supported beam, centre load, deflection', 'mm', 1e3, r.u[31], -1e4 * 64 / (48 * E * I), '−PL³/48EI'); }
  { const r = beam(3, 1, n => { n[0].fx = n[0].fy = n[0].fr = 1; n[1].Fy = -5e3; });
    add('frame2d', 'Cantilever, end load, one element', 'mm', 1e3, r.u[4], -5e3 * 27 / (3 * E * I), '−PL³/3EI'); }
  { const r = beam(6, 2, n => { n[0].fx = n[0].fy = 1; n[2].fy = 1; }, { wy: -2e3 });
    add('frame2d', 'Simply supported beam, uniform load, midspan moment', 'kN·m', 1e-3, r.members[0].M(3), 2e3 * 36 / 8, 'wL²/8');
    add('frame2d', 'Simply supported beam, uniform load, deflection', 'mm', 1e3, r.u[4], -5 * 2e3 * 6 ** 4 / (384 * E * I), '−5wL⁴/384EI'); }
  { const r = beam(5, 1, n => { n[0].fx = n[0].fy = n[0].fr = 1; n[1].fx = n[1].fy = n[1].fr = 1; }, { wy: -3e3 });
    add('frame2d', 'Fixed-fixed beam, uniform load, end moment', 'kN·m', 1e-3, r.members[0].M(0), -3e3 * 25 / 12, '−wL²/12'); }
  { const r = solveFrame2D([{ x: 0, y: 0, fx: 1, fy: 1, fr: 1 }, { x: 0, y: 3, Fy: -1e4 }], [{ i: 0, j: 1, E, A, I }]);
    add('frame2d', 'Vertical column, axial shortening', 'mm', 1e3, r.u[4], -1e4 * 3 / (E * A), '−PL/AE'); }
  { const th = 0.6, r = solveFrame2D([{ x: 0, y: 0, fx: 1, fy: 1, fr: 1 }, { x: 2 * Math.cos(th), y: 2 * Math.sin(th), Fx: 3e3 * Math.sin(th), Fy: -3e3 * Math.cos(th) }], [{ i: 0, j: 1, E, A, I }]);
    add('frame2d', 'Cantilever inclined 34°, load across its axis', 'mm', 1e3, Math.hypot(r.u[3], r.u[4]), 3e3 * 8 / (3 * E * I), 'PL³/3EI'); }
  const S = sectionProps({ shape: 'rect', b: 60, h: 100 }), mem = { i: 0, j: 1, E, G: 80e9, ...S }, fixAll = [1, 1, 1, 1, 1, 1];
  const cant = F => solveFrame3D([{ x: 0, y: 0, z: 0, fix: fixAll }, { x: 2, y: 0, z: 0, F }], [mem]);
  add('frame3d', 'Space cantilever, vertical load (strong axis)', 'mm', 1e3, cant([0, 0, -5e3]).u[8], -5e3 * 8 / (3 * E * S.Iz), '−PL³/3EI_z');
  add('frame3d', 'Space cantilever, sideways load (weak axis)', 'mm', 1e3, cant([0, -5e3]).u[7], -5e3 * 8 / (3 * E * S.Iy), '−PL³/3EI_y');
  add('frame3d', 'Shaft in torsion, twist', 'mrad', 1e3, cant([0, 0, 0, 800]).u[9], 800 * 2 / (80e9 * S.J), 'TL/GJ');
  { const a = 0.4, b = 0.25, P = 1500, R = sectionProps({ shape: 'round', d: 40 }), m = { E, G: 80e9, ...R };
    const r = solveFrame3D([{ x: 0, y: 0, z: 0, fix: fixAll }, { x: a, y: 0, z: 0 }, { x: a, y: b, z: 0, F: [0, 0, -P] }], [{ i: 0, j: 1, ...m }, { i: 1, j: 2, ...m }]);
    add('frame3d', 'Cranked arm, bending plus torsion, tip drop', 'mm', 1e3, r.u[14], -(P * a ** 3 / (3 * E * R.Iz) + P * b ** 3 / (3 * E * R.Iz) + P * b * b * a / (80e9 * R.J)), 'Pa³/3EI + Pb³/3EI + Pb²a/GJ');
    add('frame3d', 'Cranked arm, von Mises stress at the wall', 'MPa', 1e-6, r.members[0].peak.vm, Math.sqrt((P * a * 0.02 / R.Iz) ** 2 + 3 * (P * b / R.Wt) ** 2), '√(σ² + 3τ²)'); }
  { const th = 0.9, P = 12e3, base = [0, 1, 2].map(k => ({ x: Math.cos(2 * Math.PI * k / 3), y: Math.sin(2 * Math.PI * k / 3), z: 0, fix: [1, 1, 1] }));
    const z = Math.tan(th), r = solveFrame3D([...base, { x: 0, y: 0, z, F: [0, 0, -P] }], [0, 1, 2].map(i => ({ i, j: 3, pinned: true, E, G: 80e9, ...S })));
    add('frame3d', 'Tripod, pinned legs, leg force', 'kN', 1e-3, r.members[0].i.N, -P / (3 * Math.sin(th)), '−P/(3 sin θ)'); }
  { const p = parseGCode('M3 S1000\nG0 X10 Y0 Z0\nG3 X0 Y-10 I-10 J0 F100');
    add('cnc2d', 'Arc of 270°, length', 'mm', 1, p.moves.find(m => m.arc).length, 1.5 * Math.PI * 10, 'rθ'); }
  add('cnc2d', 'Rapid of 60 mm at 6000 mm/min, 1000 mm/s²', 's', 1, trapezoid(60, 100, 1000), 60 / 100 + 100 / 1000, 'L/v + v/a');
  add('cnc2d', 'Rapid of 2 mm (never reaches full speed)', 's', 1, trapezoid(2, 100, 1000), 2 * Math.sqrt(2 / 1000), '2√(L/a)');
  { const pts = [[0, 0], [30, 0], [30, 20], [0, 20], [60, 5], [55, 25]], text = 'M3 S1000\n' + [0, 4, 3, 1, 5, 2].map(k => `G0 Z5\nG0 X${pts[k][0]} Y${pts[k][1]}\nG1 Z-3 F80`).join('\n') + '\nG0 Z5';
    let best = Infinity; const perm = (a, k = 0) => { if (k === a.length) { let l = 0, q = [0, 0]; for (const i of a) { l += Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]); q = pts[i]; } best = Math.min(best, l); } for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; perm(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; } };
    perm([0, 1, 2, 3, 4, 5]);
    add('cnc2d', 'Six holes, Held–Karp against full enumeration', 'mm', 1, optimise(text, { algorithm: 'dp' }).newLink, best, 'min over 6! orders');
    const r = optimise(text, { algorithm: 'hybrid', mode: '3d' });
    add('cnc3d', 'Cutting length before and after reordering', 'mm', 1, r.after.cutDist, r.before.cutDist, 'unchanged');
    add('cnc3d', 'Cutting moves preserved', 'moves', 1, r.check.matched, r.check.cuts, 'all of them'); }
  return rows;
}
