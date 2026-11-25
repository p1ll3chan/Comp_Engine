// "Show working": the direct stiffness method laid out with the student's own numbers.
import { h, fmt, table } from './dom.js';
import { eqn, rich } from './math.js';
import { calm } from './anim.js';

const DOC = {
  spring: { k: 'k^{(e)} = k \\mat{1 & -1 \\\\ -1 & 1}', f: 'f = k (u_j - u_i)' },
  bar: { k: 'k^{(e)} = \\frac{AE}{L} \\mat{1 & -1 \\\\ -1 & 1}', f: 'f = \\frac{AE}{L}(u_j - u_i) - EA\\alpha\\Delta T' },
  truss: { k: 'k^{(e)} = \\frac{AE}{L} \\mat{c^2 & cs & -c^2 & -cs \\\\ cs & s^2 & -cs & -s^2 \\\\ -c^2 & -cs & c^2 & cs \\\\ -cs & -s^2 & cs & s^2}', f: 'f = \\frac{AE}{L} \\mat{-c & -s & c & s} \\mat{u_i \\\\ v_i \\\\ u_j \\\\ v_j}' },
  frame2d: { k: 'k = \\mat{\\frac{EA}{L} & 0 & 0 & -\\frac{EA}{L} & 0 & 0 \\\\ 0 & \\frac{12EI}{L^3} & \\frac{6EI}{L^2} & 0 & -\\frac{12EI}{L^3} & \\frac{6EI}{L^2} \\\\ 0 & \\frac{6EI}{L^2} & \\frac{4EI}{L} & 0 & -\\frac{6EI}{L^2} & \\frac{2EI}{L} \\\\ -\\frac{EA}{L} & 0 & 0 & \\frac{EA}{L} & 0 & 0 \\\\ 0 & -\\frac{12EI}{L^3} & -\\frac{6EI}{L^2} & 0 & \\frac{12EI}{L^3} & -\\frac{6EI}{L^2} \\\\ 0 & \\frac{6EI}{L^2} & \\frac{2EI}{L} & 0 & -\\frac{6EI}{L^2} & \\frac{4EI}{L}}', f: 'f = k\\,T u^{(e)} - f_{eq}' },
  frame3d: { k: null, f: 'f = k\\,T u^{(e)} - f_{eq}' },
};

export function matrixView(K, rl, cl = rl, { hot, note, cls = '' } = {}) {
  const mx = Math.max(...K.flat().map(Math.abs)) || 1, e = Math.floor(Math.log10(mx)), p = Math.abs(e) >= 4 ? e : 0, f = 10 ** p, eps = mx * 1e-13;
  const val = v => Math.abs(v) < eps ? '0' : fmt(v / f, 4);
  return h('figure', { class: 'matrix ' + cls }, h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': note || 'Matrix' }, h('table', {},
    h('thead', {}, h('tr', {}, h('th', {}), cl.map(l => h('th', { scope: 'col' }, l)))),
    h('tbody', {}, K.map((r, i) => h('tr', {}, h('th', { scope: 'row' }, rl[i]), r.map((v, j) => h('td', { class: (Math.abs(v) < eps ? 'z ' : '') + (hot && hot(i, j) ? 'hot' : '') }, val(v)))))))),
    h('figcaption', {}, p ? rich(`Every entry × $10^{${p}}$. `) : '', note || ''));
}
function sparsity(K, fixed) {
  const n = K.length, c = h('canvas', { width: n, height: n, class: 'spy', role: 'img', 'aria-label': 'Pattern of non-zero stiffness terms' }), g = c.getContext('2d');
  const fx = new Set(fixed);
  requestAnimationFrame(() => { const cs = getComputedStyle(c); K.forEach((r, i) => r.forEach((v, j) => { if (v) { g.fillStyle = cs.getPropertyValue(fx.has(i) || fx.has(j) ? '--faint' : '--accent'); g.fillRect(j, i, 1, 1); } })); });
  return h('figure', { class: 'matrix' }, c, h('figcaption', {}, `${n} × ${n} matrix: each mark is a non-zero term. Grey rows and columns belong to supports and are removed before solving.`));
}
const step = (n, title, open, ...body) => h('details', { class: 'step', open }, h('summary', {}, h('span', { class: 'stepno' }, n), title), h('div', { class: 'stepbody' }, body));

export function working(model, an) {
  const { res } = an, k = model.kind, n = res.K.length, small = n <= 18;
  const dofn = { spring: 1, bar: 1, truss: 2, frame2d: 3, frame3d: 6 }[k], L = res.labels, isRot = i => L[i][0] === 'θ';
  const uUnit = i => isRot(i) ? 'mrad' : 'mm', uVal = i => k === 'spring' ? res.u[i] : res.u[i] * 1e3;
  const fUnit = i => k === 'spring' ? 'N' : isRot(i) ? 'N·m' : 'N';
  const elBody = h('div');
  const sel = h('select', { 'aria-label': 'Element to show', onchange: () => showEl(+sel.value) }, res.elements.map((e, i) => h('option', { value: i }, `Element ${i + 1}  (N${e.i + 1} to N${e.j + 1})`)));
  function showEl(i) {
    const e = res.elements[i], dl = e.dofs.map(d => L[d]);
    const bits = [];
    if (e.L) bits.push(`L = ${fmt(e.L)} m`);
    if (k === 'truss') bits.push(`c = cos θ = ${fmt(e.c)}`, `s = sin θ = ${fmt(e.s)}`, `AE/L = ${fmt(e.k)} N/m`);
    if (k === 'bar') bits.push(`AE/L = ${fmt(e.k)} N/m`);
    if (k === 'frame2d') bits.push(`angle = ${fmt(Math.atan2(e.s, e.c) * 180 / Math.PI)}°`, `EA/L = ${fmt(an.els[i].E * an.els[i].A / e.L)}`, `EI = ${fmt(an.els[i].E * an.els[i].I)} N·m²`);
    if (k === 'frame3d') { const m = an.els[i]; bits.push(`EA/L = ${fmt(m.E * m.A / e.L)} N/m`, `GJ/L = ${fmt(m.G * m.J / e.L)} N·m/rad`, `EIz = ${fmt(m.E * m.Iz)} N·m²`, `EIy = ${fmt(m.E * m.Iy)} N·m²`); }
    elBody.replaceChildren(...[h('p', { class: 'mono' }, bits.join('   ')),
      k === 'frame2d' || k === 'frame3d' ? matrixView(e.kLocal, dl, dl, { note: 'Local stiffness k: first axis along the member.' }) : null,
      k === 'frame3d' ? matrixView(e.R, ['x local', 'y local', 'z local'], ['X', 'Y', 'Z'], { note: 'Direction cosines. T repeats this block four times.' }) : null,
      k === 'frame2d' && Math.abs(e.s) > 1e-9 ? matrixView(e.T, dl, dl, { note: 'Transformation T from global to local.' }) : null,
      matrixView(e.kGlobal, dl, dl, { note: 'Stiffness in global axes, ready to add into K.' }),
      e.feq && e.feq.some(v => v) ? matrixView([e.feq], ['f_eq'], dl, { note: 'Uniform load replaced by equivalent end loads (local axes): qL/2 forces and qL²/12 moments.' }) : null].filter(Boolean));
  }
  showEl(0);
  const fx = new Set(res.fixed), freeL = res.free.map(i => L[i]);
  return h('div', { class: 'working' },
    step(1, 'Number the degrees of freedom', true,
      h('p', {}, rich(`${model.nodes.length} nodes × ${dofn} = **${n} DOFs**. ${res.fixed.length} are held by supports${res.inactive.length ? `, ${res.inactive.length} have no stiffness (pinned rotations) and drop out` : ''}, leaving **${res.free.length} unknowns**.`)),
      h('p', { class: 'chips' }, L.map((l, i) => h('span', { class: 'chip ' + (fx.has(i) ? 'fixed' : res.inactive.includes(i) ? 'off' : 'free') }, l)))),
    step(2, 'Write each element’s stiffness', false, DOC[k].k ? eqn(DOC[k].k) : h('p', {}, rich('A 12×12 matrix holding four independent actions: axial $EA/L$, torsion $GJ/L$, bending about local z with $EI_z$ and about local y with $EI_y$. Rotated into global axes by $T^T k T$.')), h('label', { class: 'inline' }, 'Show ', sel), elBody),
    step(3, 'Assemble the global matrix K', false, h('p', {}, rich('Each element adds its terms at its own DOF numbers. Nodes shared by elements collect a sum, which is how the parts become one structure.')),
      small ? assembly(res, L, fx) : sparsity(res.K, res.fixed)),
    step(4, 'Apply loads and supports', false, h('p', {}, rich('Supported DOFs have known displacement, so their rows are set aside. What remains is $K_{ff} u_f = F_f$.')),
      res.free.length <= 14 ? [matrixView(res.Kff, freeL, freeL, { note: 'K_ff, the free part of K.' }), matrixView([res.Ff], ['F'], freeL, { note: 'Load vector F_f, written as a row. Uniform loads are included as end loads.' })] : table(['DOF', 'Load'], res.free.filter((d, i) => res.Ff[i]).map(d => [L[d], `${fmt(res.Ff[res.free.indexOf(d)])} ${fUnit(d)}`]), { caption: 'Non-zero loads' })),
    step(5, 'Solve for displacements', false, eqn('u_f = K_{ff}^{-1} F_f'), h('p', {}, rich('Solved by $LDL^T$ factorisation. The inverse is never formed: it costs more and loses accuracy.')),
      table(['DOF', 'Displacement'], res.free.map(d => [L[d], `${fmt(uVal(d))} ${uUnit(d)}`]), { cls: 'short', caption: 'Displacements' })),
    step(6, 'Recover reactions and member forces', false, eqn('R = K u - F'), table(['Support DOF', 'Reaction'], res.fixed.map(d => [L[d], `${fmt(Math.abs(res.R[d]) < 1e-7 * Math.max(...res.R.map(Math.abs)) ? 0 : res.R[d])} ${fUnit(d)}`]), { cls: 'short', caption: 'Reactions' }), eqn(DOC[k].f), h('p', {}, 'The member forces are in the Results tab.')),
    step(7, 'Check the answer', true, checks(an)));
}
/** Build K one element at a time, flashing the cells each element touches. */
function assembly(res, L, fx) {
  const full = () => matrixView(res.K, L, L, { hot: (i, j) => fx.has(i) || fx.has(j), note: 'Shaded rows and columns belong to supports.' });
  const box = h('div', {}, full()), say = h('span', { class: 'small', role: 'status' }); let timer = 0;
  const btn = h('button', { type: 'button', class: 'btn sm', onclick: () => {
    clearTimeout(timer); const n = res.K.length, K = res.K.map(r => r.map(() => 0)); let e = -1;
    const next = () => {
      if (!box.isConnected) return;
      if (++e >= res.elements.length) { box.replaceChildren(full()); say.textContent = 'Complete.'; return; }
      const el = res.elements[e], on = new Set(el.dofs); el.dofs.forEach((a, i) => el.dofs.forEach((b, j) => { K[a][b] += el.kGlobal[i][j]; }));
      box.replaceChildren(matrixView(K, L, L, { hot: (i, j) => on.has(i) && on.has(j), cls: 'flash', note: `Element ${e + 1} adds its terms.` })); say.textContent = `Element ${e + 1} of ${res.elements.length}: rows and columns ${el.dofs.map(d => L[d]).join(', ')}`;
      timer = setTimeout(next, calm() ? 1400 : Math.max(420, 1100 - 40 * n));
    };
    box.replaceChildren(matrixView(K, L, L, { note: 'Start from zeros.' })); timer = setTimeout(next, 500);
  } }, 'Play the assembly');
  return h('div', { class: 'assembly' }, h('div', { class: 'row' }, btn, say), box);
}
export function checks(an) {
  const big = Math.max(...an.res.R.map(Math.abs), ...an.res.F.map(Math.abs), 1e-9) * (an.fScale || 1);
  const items = an.balance.map(([l, v, u]) => ({ ok: Math.abs(v) < 1e-6 * big, text: `${l} = ${fmt(Math.abs(v) < 1e-7 * big ? 0 : v)} ${u} including reactions` }));
  items.push({ ok: an.res.residual < 1e-6, text: `Equation residual ${fmt(an.res.residual, 2)} (should be near zero)` });
  return h('ul', { class: 'checks' }, items.map(i => h('li', { class: i.ok ? 'ok' : 'no' }, h('span', { 'aria-hidden': 'true' }, i.ok ? '✓' : '✗'), ' ', i.text)));
}
