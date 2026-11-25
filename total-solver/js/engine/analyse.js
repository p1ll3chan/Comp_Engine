// Turns a model in workshop units (m, mm, kN, GPa) into an engine run in SI, and packages
// the results. No DOM here, so the UI, the graded case studies and the tests all share it.
import { solveSprings, solveBars } from './fem1d.js';
import { solveTruss2D } from './truss2d.js';
import { solveFrame2D } from './frame2d.js';
import { solveFrame3D } from './frame3d.js';
import { sectionProps, MATERIALS } from './sections.js';

export const G0 = 9.81;
const num = v => Number.isFinite(+v) ? +v : 0;
const mat = k => MATERIALS[k] || MATERIALS.steel;
const maxAbs = a => a.reduce((m, v) => Math.abs(v) > Math.abs(m) ? v : m, 0);

export function sectionOf(model, id) {
  const s = (model.sections || []).find(q => q.id === id) || (model.sections || [])[0];
  if (!s) throw new Error('Add at least one cross-section.');
  return sectionProps(s);
}

const KIND = {
  spring(m) {
    const nodes = m.nodes.map(n => ({ x: num(n.x), F: num(n.F), fixed: !!n.fixed, u0: num(n.u0) }));
    const els = m.els.map(e => ({ i: e.i, j: e.j, k: num(e.k) }));
    const res = solveSprings(nodes, els);
    return {
      res, units: { disp: 'mm', force: 'N', k: 'N/mm' }, uScale: 1, fScale: 1,
      metrics: { maxDisp: maxAbs(res.u), maxForce: maxAbs(res.forces) },
      headline: [['Largest displacement', maxAbs(res.u), 'mm'], ['Largest spring force', maxAbs(res.forces), 'N']],
      tables: [
        { title: 'Nodes', head: ['Node', 'u (mm)', 'Reaction (N)'], rows: nodes.map((n, i) => [i + 1, res.u[i], n.fixed ? res.R[i] : null]) },
        { title: 'Springs', head: ['Spring', 'k (N/mm)', 'Stretch (mm)', 'Force (N)', ''], rows: els.map((e, a) => [a + 1, e.k, res.u[e.j] - res.u[e.i], res.forces[a], sense(res.forces[a])]) },
      ],
      balance: [['ΣF', sum(res.applied) + sum(res.R), 'N']],
    };
  },
  bar(m) {
    const nodes = m.nodes.map(n => ({ x: num(n.x) * 1e-3, F: num(n.F) * 1e3, fixed: !!n.fixed, u0: num(n.u0) * 1e-3 }));
    const els = m.els.map(e => ({ i: e.i, j: e.j, A: num(e.A) * 1e-6, E: mat(e.mat).E * 1e9, alpha: mat(e.mat).alpha * 1e-6, dT: num(e.dT) }));
    const res = solveBars(nodes, els);
    const fos = els.map((_, a) => res.stress[a] ? mat(m.els[a].mat).fy * 1e6 / Math.abs(res.stress[a]) : Infinity);
    const mass = els.reduce((s, e, a) => s + e.A * res.lengths[a] * mat(m.els[a].mat).rho, 0);
    return {
      res, uScale: 1e3, fScale: 1e-3, units: { disp: 'mm', force: 'kN', k: 'N/m' },
      metrics: { maxDisp: maxAbs(res.u) * 1e3, maxStress: maxAbs(res.stress) / 1e6, fos: Math.min(...fos), mass },
      headline: [['Largest displacement', maxAbs(res.u) * 1e3, 'mm'], ['Largest stress', maxAbs(res.stress) / 1e6, 'MPa'], ['Lowest yield factor of safety', Math.min(...fos), '']],
      tables: [
        { title: 'Nodes', head: ['Node', 'u (mm)', 'Reaction (kN)'], rows: nodes.map((n, i) => [i + 1, res.u[i] * 1e3, n.fixed ? res.R[i] / 1e3 : null]) },
        { title: 'Bars', head: ['Bar', 'L (mm)', 'Force (kN)', 'Stress (MPa)', 'FoS', ''], rows: els.map((e, a) => [a + 1, res.lengths[a] * 1e3, res.forces[a] / 1e3, res.stress[a] / 1e6, fos[a], sense(res.forces[a])]) },
      ],
      balance: [['ΣF', (sum(res.applied) + sum(res.R)) / 1e3, 'kN']],
    };
  },
  truss(m) {
    const nodes = m.nodes.map(n => ({ x: num(n.x), y: num(n.y), Fx: num(n.Fx) * 1e3, Fy: num(n.Fy) * 1e3, fx: n.fx, fy: n.fy }));
    const els = m.els.map(e => { const s = sectionOf(m, e.sec); return { i: e.i, j: e.j, A: s.A, I: Math.min(s.Iy, s.Iz), E: mat(e.mat).E * 1e9 }; });
    const res = solveTruss2D(nodes, els);
    const yieldF = els.map((_, a) => res.stress[a] ? mat(m.els[a].mat).fy * 1e6 / Math.abs(res.stress[a]) : Infinity);
    const buckF = els.map((_, a) => res.forces[a] < -1e-6 ? res.Pcr[a] / -res.forces[a] : Infinity);
    const fos = yieldF.map((y, a) => Math.min(y, buckF[a]));
    const crit = fos.indexOf(Math.min(...fos));
    const mass = els.reduce((s, e, a) => s + e.A * res.elements[a].L * mat(m.els[a].mat).rho, 0);
    const disp = nodes.map((_, i) => Math.hypot(res.u[2 * i], res.u[2 * i + 1]) * 1e3);
    const RF = (o) => nodes.reduce((s, _, i) => s + res.F[2 * i + o] + res.R[2 * i + o], 0) / 1e3;
    return {
      res, uScale: 1e3, fScale: 1e-3, units: { disp: 'mm', force: 'kN', k: 'N/m' },
      metrics: { maxDisp: Math.max(...disp), maxTension: Math.max(0, ...res.forces) / 1e3, maxCompression: -Math.min(0, ...res.forces) / 1e3, maxStress: maxAbs(res.stress) / 1e6, fos: Math.min(...fos), yieldFos: Math.min(...yieldF), bucklingFos: Math.min(...buckF), mass, critical: crit },
      headline: [['Largest joint movement', Math.max(...disp), 'mm'], ['Lowest factor of safety', Math.min(...fos), buckF[crit] <= yieldF[crit] ? 'buckling' : 'yield'], ['Steel mass', mass, 'kg']],
      tables: [
        { title: 'Joints', head: ['Joint', 'u (mm)', 'v (mm)', 'Rx (kN)', 'Ry (kN)'], rows: nodes.map((n, i) => [i + 1, res.u[2 * i] * 1e3, res.u[2 * i + 1] * 1e3, n.fx ? res.R[2 * i] / 1e3 : null, n.fy ? res.R[2 * i + 1] / 1e3 : null]) },
        { title: 'Members', head: ['Member', 'L (m)', 'Force (kN)', 'Stress (MPa)', 'FoS yield', 'FoS buckling', ''], rows: els.map((e, a) => [a + 1, res.elements[a].L, res.forces[a] / 1e3, res.stress[a] / 1e6, yieldF[a], buckF[a], sense(res.forces[a])]) },
      ],
      balance: [['ΣFx', RF(0), 'kN'], ['ΣFy', RF(1), 'kN']],
    };
  },
  frame2d(m) {
    const nodes = m.nodes.map(n => ({ x: num(n.x), y: num(n.y), Fx: num(n.Fx) * 1e3, Fy: num(n.Fy) * 1e3, M: num(n.M) * 1e3, fx: n.fx, fy: n.fy, fr: n.fr }));
    const els = m.els.map(e => {
      const s = sectionOf(m, e.sec), M = mat(e.mat);
      return { i: e.i, j: e.j, E: M.E * 1e9, A: s.A, I: s.Iz, c: s.cy, pinned: !!e.pinned, wx: num(e.wx) * 1e3, wy: num(e.wy) * 1e3 - (m.selfWeight ? M.rho * s.A * G0 : 0) };
    });
    const res = solveFrame2D(nodes, els);
    const fos = res.members.map((r, a) => r.sigma ? mat(m.els[a].mat).fy * 1e6 / r.sigma : Infinity);
    let dmax = 0, at = '';
    res.members.forEach((r, a) => { for (let k = 0; k <= 20; k++) { const d = Math.hypot(...r.dispGlobal(r.L * k / 20)); if (d > dmax) { dmax = d; at = `member ${a + 1}`; } } });
    const vmax = Math.max(...res.members.flatMap(r => Array.from({ length: 41 }, (_, k) => Math.abs(r.dispGlobal(r.L * k / 40)[1])))) * 1e3;
    const umax = Math.max(...nodes.map((_, i) => Math.abs(res.u[3 * i]))) * 1e3;
    const mass = els.reduce((s, e, a) => s + e.A * res.elements[a].L * mat(m.els[a].mat).rho, 0);
    const tot = k => nodes.reduce((s, _, i) => s + res.F[3 * i + k] + res.R[3 * i + k], 0) / 1e3;
    const mom = nodes.reduce((s, n, i) => s + (res.F[3 * i + 2] + res.R[3 * i + 2]) + n.x * (res.F[3 * i + 1] + res.R[3 * i + 1]) - n.y * (res.F[3 * i] + res.R[3 * i]), 0) / 1e3;
    const Mmax = maxAbs(res.members.map(r => r.Mmax)) / 1e3, sig = Math.max(...res.members.map(r => r.sigma)) / 1e6;
    return {
      res, uScale: 1e3, fScale: 1e-3, units: { disp: 'mm', force: 'kN', k: 'N/m' }, els,
      metrics: { maxDisp: dmax * 1e3, maxVert: vmax, maxSway: umax, maxMoment: Math.abs(Mmax), maxStress: sig, fos: Math.min(...fos), mass },
      headline: [['Largest deflection', dmax * 1e3, 'mm'], ['Largest bending moment', Mmax, 'kN·m'], ['Largest stress', sig, 'MPa'], ['Lowest yield factor of safety', Math.min(...fos), '']],
      tables: [
        { title: 'Nodes', head: ['Node', 'u (mm)', 'v (mm)', 'θ (mrad)', 'Rx (kN)', 'Ry (kN)', 'M (kN·m)'], rows: nodes.map((n, i) => [i + 1, res.u[3 * i] * 1e3, res.u[3 * i + 1] * 1e3, res.u[3 * i + 2] * 1e3, n.fx ? res.R[3 * i] / 1e3 : null, n.fy ? res.R[3 * i + 1] / 1e3 : null, n.fr ? res.R[3 * i + 2] / 1e3 : null]) },
        { title: 'Members', head: ['Member', 'L (m)', 'N (kN)', 'V max (kN)', 'M at i', 'M at j', 'M max (kN·m)', 'σ max (MPa)', 'FoS'], rows: res.members.map((r, a) => [a + 1, r.L, r.Nmax / 1e3, r.Vmax / 1e3, r.ends.M[0] / 1e3, r.ends.M[1] / 1e3, r.Mmax / 1e3, r.sigma / 1e6, fos[a]]) },
      ],
      balance: [['ΣFx', tot(0), 'kN'], ['ΣFy', tot(1), 'kN'], ['ΣM about origin', mom, 'kN·m']],
    };
  },
  frame3d(m) {
    const nodes = m.nodes.map(n => ({ x: num(n.x), y: num(n.y), z: num(n.z),
      F: [num(n.Fx), num(n.Fy), num(n.Fz), num(n.Mx), num(n.My), num(n.Mz)].map(v => v * 1e3),
      fix: n.sup === 'fixed' ? [1, 1, 1, 1, 1, 1] : n.sup === 'pinned' ? [1, 1, 1, 0, 0, 0] : n.sup === 'roller' ? [0, 0, 1, 0, 0, 0] : [] }));
    const els = m.els.map(e => {
      const s = sectionOf(m, e.sec), M = mat(e.mat);
      return { i: e.i, j: e.j, E: M.E * 1e9, G: M.G * 1e9, ...s, pinned: !!e.pinned, w: [num(e.wx) * 1e3, num(e.wy) * 1e3, num(e.wz) * 1e3 - (m.selfWeight ? M.rho * s.A * G0 : 0)] };
    });
    const res = solveFrame3D(nodes, els);
    const fos = res.members.map((r, a) => r.peak.vm ? mat(m.els[a].mat).fy * 1e6 / r.peak.vm : Infinity);
    const mag = nodes.map((_, i) => Math.hypot(res.u[6 * i], res.u[6 * i + 1], res.u[6 * i + 2]) * 1e3);
    let dmax = 0;
    res.members.forEach(r => { for (let k = 0; k <= 20; k++) dmax = Math.max(dmax, Math.hypot(...r.disp(r.L * k / 20)) * 1e3); });
    const buck = els.map((e, a) => { const N = Math.min(res.members[a].i.N, res.members[a].j.N); return e.pinned && N < -1e-6 ? Math.PI ** 2 * e.E * Math.min(e.Iy, e.Iz) / res.members[a].L ** 2 / -N : Infinity; });
    const mass = els.reduce((s, e, a) => s + e.A * res.members[a].L * mat(m.els[a].mat).rho, 0);
    const tot = k => nodes.reduce((s, _, i) => s + res.F[6 * i + k] + res.R[6 * i + k], 0) / 1e3;
    const vm = Math.max(...res.members.map(r => r.peak.vm)) / 1e6;
    const T = maxAbs(res.members.flatMap(r => [r.i.T, r.j.T])) / 1e3;
    return {
      res, uScale: 1e3, fScale: 1e-3, units: { disp: 'mm', force: 'kN', k: 'N/m' }, els,
      metrics: { maxDisp: dmax, maxStress: vm, fos: Math.min(...fos), bucklingFos: Math.min(...buck), mass, maxTorsion: Math.abs(T), maxSway: Math.max(...nodes.map((_, i) => Math.hypot(res.u[6 * i], res.u[6 * i + 1]))) * 1e3, maxVert: Math.max(...nodes.map((_, i) => Math.abs(res.u[6 * i + 2]))) * 1e3 },
      headline: [['Largest deflection', dmax, 'mm'], ['Largest von Mises stress', vm, 'MPa'], ['Lowest yield factor of safety', Math.min(...fos), ''], ['Mass', mass, 'kg']],
      tables: [
        { title: 'Nodes', head: ['Node', 'ux (mm)', 'uy (mm)', 'uz (mm)', '|u| (mm)', 'Rx (kN)', 'Ry (kN)', 'Rz (kN)'], rows: nodes.map((n, i) => [i + 1, ...[0, 1, 2].map(k => res.u[6 * i + k] * 1e3), mag[i], ...[0, 1, 2].map(k => n.fix[k] ? res.R[6 * i + k] / 1e3 : null)]) },
        { title: 'Members', head: ['Member', 'L (m)', 'N (kN)', 'T (kN·m)', 'M strong', 'M weak (kN·m)', 'σ (MPa)', 'τ (MPa)', 'σ von Mises', 'FoS', 'FoS buckling'], rows: res.members.map((r, a) => [a + 1, r.L, maxAbs([r.i.N, r.j.N]) / 1e3, r.i.T / 1e3, maxAbs([r.i.Mz, r.j.Mz]) / 1e3, maxAbs([r.i.My, r.j.My]) / 1e3, r.peak.sigma / 1e6, r.peak.tau / 1e6, r.peak.vm / 1e6, fos[a], els[a].pinned ? buck[a] : null]) },
      ],
      balance: [['ΣFx', tot(0), 'kN'], ['ΣFy', tot(1), 'kN'], ['ΣFz', tot(2), 'kN']],
    };
  },
};
const sum = a => a.reduce((s, v) => s + v, 0);
const sense = f => Math.abs(f) < 1e-9 ? 'no load' : f > 0 ? 'tension' : 'compression';

export function analyse(model) {
  const fn = KIND[model.kind];
  if (!fn) throw new Error(`Unknown model type "${model.kind}".`);
  if (!model.nodes.length) throw new Error('Add at least one node.');
  return { kind: model.kind, ...fn(model) };
}
