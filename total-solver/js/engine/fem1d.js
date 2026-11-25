// Solver 1 (from FEAscript): springs and axial bars. One DOF per node, u along x.
import { zeros, assemble, solvePartitioned, SolverError } from './linalg.js';

function line(nodes, elems, stiffness, preload) {
  const n = nodes.length;
  if (!elems.length) throw new SolverError('Add at least one element.');
  const K = zeros(n, n), F = new Array(n).fill(0), fixed = new Map();
  const labels = nodes.map((_, i) => `u${i + 1}`);
  nodes.forEach((nd, i) => { F[i] += nd.F || 0; if (nd.fixed) fixed.set(i, nd.u0 || 0); });
  const applied = [...F];
  const elements = elems.map((e, id) => {
    if (!nodes[e.i] || !nodes[e.j]) throw new SolverError(`Element ${id + 1} refers to a node that does not exist.`);
    if (e.i === e.j) throw new SolverError(`Element ${id + 1} starts and ends on the same node.`);
    const k = stiffness(e, id);
    if (!(k > 0)) throw new SolverError(`Element ${id + 1} needs a stiffness greater than zero.`);
    const f0 = preload(e);                        // free thermal expansion expressed as a force
    F[e.i] -= f0; F[e.j] += f0;
    const ke = [[k, -k], [-k, k]];
    assemble(K, ke, [e.i, e.j]);
    return { id, i: e.i, j: e.j, k, f0, kLocal: ke, kGlobal: ke, dofs: [e.i, e.j] };
  });
  const sys = solvePartitioned(K, F, fixed, labels);
  // f = k (u_j − u_i) − thermal preload. Positive is tension.
  const forces = elements.map(el => el.k * (sys.u[el.j] - sys.u[el.i]) - el.f0);
  return { ...sys, elements, forces, applied };
}

/** nodes: {x, F, fixed, u0}; springs: {i, j, k}. Any consistent units (e.g. N, mm). */
export const solveSprings = (nodes, springs) => line(nodes, springs, e => e.k, () => 0);

/** nodes: {x, F, fixed, u0}; bars: {i, j, A, E, alpha?, dT?}. SI units. */
export function solveBars(nodes, bars) {
  const L = e => Math.abs(nodes[e.j].x - nodes[e.i].x);
  const res = line(nodes, bars,
    (e, id) => {
      if (!(L(e) > 0)) throw new SolverError(`Bar ${id + 1} has zero length.`);
      return e.A * e.E / L(e);
    },
    e => e.E * e.A * (e.alpha || 0) * (e.dT || 0));
  return { ...res, lengths: bars.map(L), stress: res.forces.map((f, m) => f / bars[m].A) };
}
