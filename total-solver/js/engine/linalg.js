// Dense linear algebra for the direct stiffness method.
//
// Every finite-element solver on the platform ends here: partition K u = F into free and
// fixed DOFs, factor K_ff, recover the reactions. FEAscript used a 1e20 penalty plus an explicit
// inverse and PyFEA used elimination. Elimination is kept for all of them because it
// introduces no artificial stiffness and lets us say *which* DOF is unconstrained.

export class SolverError extends Error {
  constructor(message, details = {}) { super(message); this.name = 'SolverError'; Object.assign(this, details); }
}

export const zeros = (r, c) => Array.from({ length: r }, () => new Array(c).fill(0));
export const matVec = (A, x) => A.map(row => row.reduce((s, a, j) => s + a * x[j], 0));
export const transpose = A => A[0].map((_, j) => A.map(row => row[j]));
export function matMul(A, B) {
  const C = zeros(A.length, B[0].length);
  for (let i = 0; i < A.length; i++)
    for (let k = 0; k < B.length; k++) {
      const a = A[i][k];
      if (a !== 0) for (let j = 0; j < B[0].length; j++) C[i][j] += a * B[k][j];
    }
  return C;
}
/** k_global = Tᵀ k_local T */
export const congruent = (T, k) => matMul(transpose(T), matMul(k, T));

/** LDLᵀ factor-and-solve for a symmetric positive-definite system. */
export function solveSPD(A, b, onPivot) {
  const n = A.length;
  const L = A.map((row, i) => Float64Array.from(row.slice(0, i + 1)));
  const d = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const Lj = L[j];
    let dj = Lj[j];
    for (let k = 0; k < j; k++) dj -= Lj[k] * Lj[k] * d[k];
    // Losing 11+ digits relative to the original diagonal means the pivot is only round-off:
    // nothing resists this DOF. Finer beam meshes lose digits too, but only like 1/n³.
    if (!(dj > 1e-11 * Math.abs(A[j][j]))) onPivot(j, dj);
    d[j] = dj;
    for (let i = j + 1; i < n; i++) {
      const Li = L[i];
      let s = Li[j];
      for (let k = 0; k < j; k++) s -= Li[k] * Lj[k] * d[k];
      Li[j] = s / dj;
    }
  }
  const y = Float64Array.from(b);
  for (let i = 0; i < n; i++) for (let k = 0; k < i; k++) y[i] -= L[i][k] * y[k];
  for (let i = 0; i < n; i++) y[i] /= d[i];
  for (let i = n - 1; i >= 0; i--) for (let k = i + 1; k < n; k++) y[i] -= L[k][i] * y[k];
  return Array.from(y);
}

/** Add element matrix k into K at the given global DOF numbers. */
export function assemble(K, k, dofs) {
  for (let a = 0; a < dofs.length; a++)
    for (let b = 0; b < dofs.length; b++) K[dofs[a]][dofs[b]] += k[a][b];
}

/**
 * Solve K u = F with prescribed DOFs.
 * @param fixed  Map<dof, prescribed value>
 * @param labels human name of each DOF, used in error messages and in the working
 */
export function solvePartitioned(K, F, fixed, labels) {
  const n = K.length;
  const inactive = [];
  const free = [];
  for (let i = 0; i < n; i++) {
    if (fixed.has(i)) continue;
    // A DOF no element touches (e.g. the rotation of a pin-jointed truss node) carries no equation.
    if (K[i].every(v => v === 0)) {
      if (F[i] !== 0) throw new SolverError(`A load is applied to ${labels[i]}, but nothing in the model can resist it.`, { dof: i });
      inactive.push(i);
    } else free.push(i);
  }
  if (!fixed.size) throw new SolverError('The model has no supports, so it can float away as a rigid body. Fix at least one node.');

  const u = new Array(n).fill(0);
  fixed.forEach((v, d) => { u[d] = v; });
  const Kff = free.map(i => free.map(j => K[i][j]));
  const Ff = free.map(i => { let s = F[i]; fixed.forEach((v, d) => { s -= K[i][d] * v; }); return s; });

  if (free.length) {
    const uf = solveSPD(Kff, Ff, p => {
      throw new SolverError(
        `The structure is a mechanism: it can move at ${labels[free[p]]} without being resisted. Add a support or a member there.`,
        { dof: free[p] });
    });
    free.forEach((d, i) => { u[d] = uf[i]; });
  }
  const Ku = matVec(K, u);
  const R = new Array(n).fill(0);
  fixed.forEach((_, d) => { R[d] = Ku[d] - F[d]; });

  const scale = Math.max(...Ff.map(Math.abs), ...[...fixed.keys()].map(d => Math.abs(R[d])), 1e-300);
  const residual = free.length ? Math.max(...free.map(d => Math.abs(Ku[d] - F[d]))) / scale : 0;
  return { u, R, K, F, Kff, Ff, free, fixed: [...fixed.keys()], inactive, labels, residual };
}
