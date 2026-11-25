// Solver 2 (from PyFEA-2D): Euler–Bernoulli beams and plane frames. Three DOFs per node: u, v, θ.
// PyFEA-2D carried only v and θ and rotated the pair with a 2×2 matrix, mixing metres with radians;
// any inclined member came out wrong. The bending terms below are its terms. The axial DOF and the
// proper 6×6 transformation are what make frames work.
import { zeros, assemble, congruent, matVec, transpose, solvePartitioned, SolverError } from './linalg.js';

export function beamStiffness2D(E, A, I, L, pinned = false) {
  const a = E * A / L, k = zeros(6, 6);
  k[0][0] = k[3][3] = a; k[0][3] = k[3][0] = -a;
  if (pinned) return k;
  const c1 = 12 * E * I / L ** 3, c2 = 6 * E * I / L ** 2, c3 = 4 * E * I / L, c4 = 2 * E * I / L;
  const d = [1, 2, 4, 5], b = [[c1, c2, -c1, c2], [c2, c3, -c2, c4], [-c1, -c2, c1, -c2], [c2, c4, -c2, c3]];
  for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) k[d[r]][d[q]] = b[r][q];
  return k;
}

/**
 * nodes: {x, y, Fx, Fy, M, fx, fy, fr}
 * members: {i, j, E, A, I, c?, pinned?, wx?, wy?} with wx, wy a uniform load per metre in global axes.
 */
export function solveFrame2D(nodes, members) {
  if (!members.length) throw new SolverError('Add at least one member.');
  const n = nodes.length * 3;
  const K = zeros(n, n), F = new Array(n).fill(0), fixed = new Map();
  const labels = nodes.flatMap((_, i) => [`u${i + 1}`, `v${i + 1}`, `θ${i + 1}`]);
  nodes.forEach((nd, a) => {
    [nd.Fx, nd.Fy, nd.M].forEach((f, k) => { F[3 * a + k] = f || 0; });
    [nd.fx, nd.fy, nd.fr].forEach((f, k) => { if (f) fixed.set(3 * a + k, 0); });
  });
  const applied = [...F];
  const elements = members.map((m, id) => {
    const p = nodes[m.i], q = nodes[m.j];
    if (!p || !q) throw new SolverError(`Member ${id + 1} refers to a node that does not exist.`);
    const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy);
    if (!(L > 0)) throw new SolverError(`Member ${id + 1} has zero length.`);
    const c = dx / L, s = dy / L;
    const T = zeros(6, 6);
    for (const o of [0, 3]) { T[o][o] = c; T[o][o + 1] = s; T[o + 1][o] = -s; T[o + 1][o + 1] = c; T[o + 2][o + 2] = 1; }
    const kLocal = beamStiffness2D(m.E, m.A, m.I, L, m.pinned), kGlobal = congruent(T, kLocal);
    const dofs = [0, 1, 2].map(k => 3 * m.i + k).concat([0, 1, 2].map(k => 3 * m.j + k));
    const wx = m.wx || 0, wy = m.wy || 0, px = wx * c + wy * s, qy = -wx * s + wy * c;
    const mo = m.pinned ? 0 : qy * L * L / 12;
    const feq = [px * L / 2, qy * L / 2, mo, px * L / 2, qy * L / 2, -mo];      // work-equivalent nodal loads
    matVec(transpose(T), feq).forEach((f, a) => { F[dofs[a]] += f; });
    assemble(K, kGlobal, dofs);
    return { id, i: m.i, j: m.j, L, c, s, T, kLocal, kGlobal, dofs, feq, px, qy };
  });
  const sys = solvePartitioned(K, F, fixed, labels);
  const results = elements.map((e, a) => memberResult(e, members[a], sys.u));
  return { ...sys, elements, members: results, applied };
}

function memberResult(e, m, u) {
  const d = matVec(e.T, e.dofs.map(g => u[g]));
  const f = matVec(e.kLocal, d).map((v, a) => v - e.feq[a]);
  const { L, px, qy } = e, EI = m.E * m.I;
  // Section forces at distance x from end i. N tension +, M sagging + (local y up).
  const N = x => -f[0] - px * x;
  const V = x => f[1] + qy * x;
  const M = x => -f[2] + f[1] * x + qy * x * x / 2;
  const th = m.pinned ? [(d[4] - d[1]) / L, (d[4] - d[1]) / L] : [d[2], d[5]];
  /** Local displacement [along, across] at x: Hermite cubic plus the exact UDL bubble. */
  const disp = x => {
    const r = x / L;
    const v = (1 - 3 * r * r + 2 * r ** 3) * d[1] + x * (1 - r) ** 2 * th[0] + (3 * r * r - 2 * r ** 3) * d[4] + x * (r * r - r) * th[1]
      + (m.pinned ? qy * x * (L ** 3 - 2 * L * x * x + x ** 3) / (24 * EI) : qy * x * x * (L - x) ** 2 / (24 * EI));
    return [d[0] * (1 - r) + d[3] * r + px * x * (L - x) / (2 * m.E * m.A), v];
  };
  const dispGlobal = x => { const [a, b] = disp(x); return [a * e.c - b * e.s, a * e.s + b * e.c]; };
  // The moment is extreme at an end or where the shear crosses zero.
  const xs = [0, L]; const x0 = qy ? -f[1] / qy : -1; if (x0 > 0 && x0 < L) xs.push(x0);
  let Mmax = 0, xM = 0;
  for (const x of xs) if (Math.abs(M(x)) > Math.abs(Mmax)) { Mmax = M(x); xM = x; }
  const Nmax = Math.abs(N(0)) > Math.abs(N(L)) ? N(0) : N(L);
  const Vmax = Math.abs(V(0)) > Math.abs(V(L)) ? V(0) : V(L);
  const sBend = m.c ? Math.abs(Mmax) * m.c / m.I : 0;
  const sigma = Math.max(...xs.map(x => Math.abs(N(x)) / m.A + (m.c ? Math.abs(M(x)) * m.c / m.I : 0)));
  return { f, d, N, V, M, disp, dispGlobal, Mmax, xM, Nmax, Vmax, sBend, sigma, L, ends: { N: [N(0), N(L)], V: [V(0), V(L)], M: [M(0), M(L)] } };
}
