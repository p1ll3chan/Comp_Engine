// Solver 3 (from PyFEA-3D): space frames and space trusses. Six DOFs per node.
// The 12×12 matrix and the local-axis rule are PyFEA-3D's: for members that are not vertical, local y
// lies in the vertical plane through the member, so Iz resists sagging. Added here: uniform loads,
// pinned (truss) members, section forces along the member and von Mises stress.
import { zeros, assemble, congruent, matVec, transpose, solvePartitioned, SolverError } from './linalg.js';

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
export const DOF3 = ['ux', 'uy', 'uz', 'θx', 'θy', 'θz'];

export function localAxes(p, q) {
  const x = unit([q.x - p.x, q.y - p.y, q.z - p.z]);
  const z = unit(cross(x, Math.abs(x[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]));
  return [x, cross(z, x), z];
}

export function beamStiffness3D({ E, G, A, Iy, Iz, J, pinned }, L) {
  const k = zeros(12, 12);
  const axial = E * A / L;
  k[0][0] = k[6][6] = axial; k[0][6] = k[6][0] = -axial;
  if (pinned) return k;
  const t = G * J / L;
  k[3][3] = k[9][9] = t; k[3][9] = k[9][3] = -t;
  const bend = (EI, d, s) => {
    const a = 12 * EI / L ** 3, b = s * 6 * EI / L ** 2, c = 4 * EI / L, e = 2 * EI / L;
    const m = [[a, b, -a, b], [b, c, -b, e], [-a, -b, a, -b], [b, e, -b, c]];
    for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) k[d[r]][d[q]] = m[r][q];
  };
  bend(E * Iz, [1, 5, 7, 11], 1);
  bend(E * Iy, [2, 4, 8, 10], -1);          // θy = −dw/dx flips the coupling sign
  return k;
}

/**
 * nodes: {x,y,z, F:[6], fix:[6 booleans]}
 * members: {i,j,E,G,A,Iy,Iz,J,Wt?,cy?,cz?,round?,pinned?,w?:[wx,wy,wz]} with w in global axes, N/m.
 */
export function solveFrame3D(nodes, members) {
  if (!members.length) throw new SolverError('Add at least one member.');
  const n = nodes.length * 6;
  const K = zeros(n, n), F = new Array(n).fill(0), fixed = new Map();
  const labels = nodes.flatMap((_, i) => DOF3.map(d => `${d}${i + 1}`));
  nodes.forEach((nd, a) => {
    (nd.F || []).forEach((f, k) => { F[6 * a + k] = f || 0; });
    (nd.fix || []).forEach((f, k) => { if (f) fixed.set(6 * a + k, 0); });
  });
  const applied = [...F];
  const elements = members.map((m, id) => {
    const p = nodes[m.i], q = nodes[m.j];
    if (!p || !q) throw new SolverError(`Member ${id + 1} refers to a node that does not exist.`);
    const L = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    if (!(L > 1e-12)) throw new SolverError(`Member ${id + 1} has zero length.`);
    const R = localAxes(p, q), T = zeros(12, 12);
    for (let b = 0; b < 4; b++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) T[3 * b + r][3 * b + c] = R[r][c];
    const kLocal = beamStiffness3D(m, L), kGlobal = congruent(T, kLocal);
    const dofs = [...Array(6).keys()].map(k => 6 * m.i + k).concat([...Array(6).keys()].map(k => 6 * m.j + k));
    const q3 = m.w ? matVec(R, m.w) : [0, 0, 0], [px, qy, qz] = q3;
    const my = m.pinned ? 0 : qz * L * L / 12, mz = m.pinned ? 0 : qy * L * L / 12;
    const feq = [px * L / 2, qy * L / 2, qz * L / 2, 0, -my, mz, px * L / 2, qy * L / 2, qz * L / 2, 0, my, -mz];
    matVec(transpose(T), feq).forEach((f, a) => { F[dofs[a]] += f; });
    assemble(K, kGlobal, dofs);
    return { id, i: m.i, j: m.j, L, R, T, kLocal, kGlobal, dofs, feq, px, qy, qz };
  });
  const sys = solvePartitioned(K, F, fixed, labels);
  return { ...sys, elements, applied, members: elements.map((e, a) => memberResult(e, members[a], sys.u)) };
}

function memberResult(e, m, u) {
  const d = matVec(e.T, e.dofs.map(g => u[g]));
  const f = matVec(e.kLocal, d).map((v, a) => v - e.feq[a]);
  const { L, px, qy, qz } = e;
  const at = x => ({
    N: -f[0] - px * x, Vy: f[1] + qy * x, Vz: f[2] + qz * x, T: -f[3],
    My: -f[4] - f[2] * x - qz * x * x / 2, Mz: -f[5] + f[1] * x + qy * x * x / 2,
  });
  const vm = x => {
    const s = at(x), sb = m.cy ? (m.round
      ? Math.hypot(s.My, s.Mz) * m.cy / m.Iz
      : Math.abs(s.Mz) * m.cy / m.Iz + Math.abs(s.My) * m.cz / m.Iy) : 0;
    const sigma = Math.abs(s.N) / m.A + sb, tau = m.Wt && !m.pinned ? Math.abs(s.T) / m.Wt : 0;
    return { sigma, tau, vm: Math.sqrt(sigma * sigma + 3 * tau * tau) };
  };
  let peak = { vm: -1 };
  for (let k = 0; k <= 20; k++) { const x = L * k / 20, s = vm(x); if (s.vm > peak.vm) peak = { ...s, x }; }
  const disp = x => {
    const r = x / L, h = [1 - 3 * r * r + 2 * r ** 3, x * (1 - r) ** 2, 3 * r * r - 2 * r ** 3, x * (r * r - r)];
    const slope = (a, b) => [(b - a) / L, (b - a) / L];
    const tz = m.pinned ? slope(d[1], d[7]) : [d[5], d[11]], ty = m.pinned ? slope(d[2], d[8]) : [-d[4], -d[10]];
    const bub = x * x * (L - x) ** 2 / (24 * m.E);
    const loc = [d[0] * (1 - r) + d[6] * r,
      h[0] * d[1] + h[1] * tz[0] + h[2] * d[7] + h[3] * tz[1] + (m.pinned ? 0 : qy * bub / m.Iz),
      h[0] * d[2] + h[1] * ty[0] + h[2] * d[8] + h[3] * ty[1] + (m.pinned ? 0 : qz * bub / m.Iy)];
    return [0, 1, 2].map(k => e.R[0][k] * loc[0] + e.R[1][k] * loc[1] + e.R[2][k] * loc[2]);
  };
  return { f, d, at, disp, vmAt: vm, peak, L, i: at(0), j: at(L) };
}
