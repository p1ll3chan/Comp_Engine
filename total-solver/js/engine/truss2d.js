// Solver 1 (from FEAscript): pin-jointed plane truss. Two DOFs per node.
// FEAscript cached L and θ on the element after the first solve, so moving a node afterwards gave
// stale answers. Geometry is recomputed on every solve here.
import { zeros, assemble, solvePartitioned, SolverError } from './linalg.js';

/** nodes: {x, y, Fx, Fy, fx, fy}; members: {i, j, A, E, I?}. SI units. */
export function solveTruss2D(nodes, members) {
  if (!members.length) throw new SolverError('Add at least one member.');
  const n = nodes.length * 2;
  const K = zeros(n, n), F = new Array(n).fill(0), fixed = new Map();
  const labels = nodes.flatMap((_, i) => [`u${i + 1}`, `v${i + 1}`]);
  nodes.forEach((nd, a) => {
    F[2 * a] = nd.Fx || 0; F[2 * a + 1] = nd.Fy || 0;
    if (nd.fx) fixed.set(2 * a, 0);
    if (nd.fy) fixed.set(2 * a + 1, 0);
  });
  const elements = members.map((m, id) => {
    const p = nodes[m.i], q = nodes[m.j];
    if (!p || !q) throw new SolverError(`Member ${id + 1} refers to a node that does not exist.`);
    const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy);
    if (!(L > 0)) throw new SolverError(`Member ${id + 1} has zero length.`);
    if (!(m.A > 0 && m.E > 0)) throw new SolverError(`Member ${id + 1} needs an area and a modulus greater than zero.`);
    const c = dx / L, s = dy / L, k = m.A * m.E / L;
    const B = [-c, -s, c, s];
    const kGlobal = B.map(a => B.map(b => k * a * b));
    const dofs = [2 * m.i, 2 * m.i + 1, 2 * m.j, 2 * m.j + 1];
    assemble(K, kGlobal, dofs);
    return { id, i: m.i, j: m.j, L, c, s, k, B, kLocal: [[k, -k], [-k, k]], kGlobal, dofs };
  });
  const sys = solvePartitioned(K, F, fixed, labels);
  const forces = elements.map(e => e.k * e.B.reduce((t, b, a) => t + b * sys.u[e.dofs[a]], 0));
  const stress = forces.map((f, m) => f / members[m].A);
  // Euler load, pinned ends: the check that decides most real compression members.
  const Pcr = members.map((m, a) => m.I ? Math.PI ** 2 * m.E * m.I / elements[a].L ** 2 : null);
  return { ...sys, elements, forces, stress, Pcr };
}
