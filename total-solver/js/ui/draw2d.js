// The 2D drawing sheet: supports, loads, deflected shape and N/V/M diagrams as SVG.
import { s, h, fmt } from './dom.js';

let W = 860;
export function drawModel(model, an, opt) {
  // Draw at the real width so that text keeps its size on small screens.
  // Busy models keep a minimum width and scroll sideways instead.
  const least = model.els.length > 6 ? 660 : 340;
  W = Math.max(least, Math.min(900, Math.round(opt.W || 860)));
  return model.kind === 'spring' || model.kind === 'bar' ? drawLine(model, an, opt) : drawPlane(model, an, opt);
}
const arrow = (x1, y1, x2, y2, cls) => {
  const a = Math.atan2(y2 - y1, x2 - x1), q = 9;
  return s('g', { class: cls }, s('line', { x1, y1, x2: x2 - 6 * Math.cos(a), y2: y2 - 6 * Math.sin(a) }),
    s('polygon', { points: [[x2, y2], [x2 - q * Math.cos(a - 0.4), y2 - q * Math.sin(a - 0.4)], [x2 - q * Math.cos(a + 0.4), y2 - q * Math.sin(a + 0.4)]].map(p => p.join()).join(' ') }));
};
const text = (x, y, t, cls = 'lbl', anchor = 'middle') => s('text', { x, y, class: cls, 'text-anchor': anchor }, t);
const senseCls = f => Math.abs(f) < 1e-9 ? 'zero' : f > 0 ? 'ten' : 'com';

function svgRoot(H, label) { return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sheet', style: W > 600 ? 'min-width:640px' : null, role: 'img', 'aria-label': label }); }

/** Springs and bars: one horizontal line of action, parallel elements in lanes. */
function drawLine(model, an, opt) {
  const xs = model.nodes.map(n => +n.x || 0), x0 = Math.min(...xs), x1 = Math.max(...xs), span = x1 - x0 || 1;
  const lanes = [], laneOf = model.els.map(e => {
    const a = Math.min(xs[e.i] ?? 0, xs[e.j] ?? 0), b = Math.max(xs[e.i] ?? 0, xs[e.j] ?? 0);
    let l = 0; while ((lanes[l] || []).some(([p, q]) => a < q - 1e-9 && p < b - 1e-9)) l++;
    (lanes[l] ||= []).push([a, b]); return l;
  });
  const nl = Math.max(1, lanes.length), gap = 58, top = 66, H = top + gap * (nl - 1) + (opt.bare ? 66 : 120);
  const root = svgRoot(H, `${model.kind} model with ${model.nodes.length} nodes`);
  const u = an && opt.deformed ? an.res.u.map(v => v * (model.kind === 'bar' ? 1e3 : 1)) : xs.map(() => 0);
  const um = Math.max(...u.map(Math.abs)) || 1, k = um > 1e-12 && opt.deformed ? (opt.fixedK ?? Math.min(0.1 * span / um, 1e7) * (opt.scale ?? 1)) * (opt.phase ?? 1) : 0;
  const X = v => 80 + (v - x0) / span * (W - 160);
  const P = xs.map((x, i) => X(x + (u[i] || 0) * k));
  const yl = l => top + gap * l, yBot = yl(nl - 1);
  const Amax = model.kind === 'bar' ? Math.max(...model.els.map(e => +e.A || 0)) || 1 : 1;
  if (opt.deformed && an) xs.forEach(x => root.append(s('line', { x1: X(x), x2: X(x), y1: top - 24, y2: yBot + 24, class: 'ghost' })));
  model.els.forEach((e, a) => {
    if (P[e.i] === undefined || P[e.j] === undefined) return;
    const y = yl(laneOf[a]), A = P[e.i], B = P[e.j], f = an ? an.res.forces[a] : 0, cls = an ? senseCls(f) : 'plain';
    if (model.kind === 'spring') {
      const n = 11, pad = Math.min(16, Math.abs(B - A) * 0.18), dir = Math.sign(B - A) || 1, pts = [[A, y], [A + dir * pad, y]];
      const l = B - A - 2 * dir * pad;
      for (let q = 0; q < n; q++) pts.push([A + dir * pad + l * (q + 0.5) / n, y + (q % 2 ? 10 : -10)]);
      pts.push([B - dir * pad, y], [B, y]);
      root.append(s('polyline', { points: pts.map(p => p.join()).join(' '), class: 'spring ' + cls }));
    } else {
      const t = 8 + 26 * Math.sqrt((+e.A || 0) / Amax);
      root.append(s('rect', { x: Math.min(A, B), y: y - t / 2, width: Math.abs(B - A), height: t, class: 'barfill ' + cls }));
    }
    const v = model.kind === 'spring' ? `${fmt(+e.k)} N/mm` : `${fmt(+e.A)} mm²`;
    if (opt.bare) return;
    root.append(text((A + B) / 2, y - (model.kind === 'spring' ? 18 : 24), an ? `${fmt(Math.abs(f) * (model.kind === 'bar' ? 1e-3 : 1), 3)} ${model.kind === 'bar' ? 'kN' : 'N'}${Math.abs(f) < 1e-9 ? '' : f > 0 ? ' T' : ' C'}` : v, 'lbl strong'));
    root.append(text((A + B) / 2, y + (model.kind === 'spring' ? 26 : 30), `${a + 1}`, 'lbl el'));
  });
  model.nodes.forEach((n, i) => {
    const x = P[i];
    root.append(s('line', { x1: x, x2: x, y1: top - 22, y2: yBot + 22, class: 'plate' }));
    if (n.fixed) {
      const side = xs[i] <= (x0 + x1) / 2 ? -1 : 1, g = s('g', { class: 'ground' });
      for (let q = top - 22; q < yBot + 22; q += 9) g.append(s('line', { x1: x, y1: q, x2: x + side * 10, y2: q + 9 }));
      root.append(g);
    }
    if (opt.bare) { const F = +n.F || 0; if (Math.abs(F) > 1) root.append(arrow(x, top - 34, x + F * 0.14, top - 34, 'load')); return; }
    root.append(text(x, yBot + 42, `N${i + 1}`, 'lbl node'));
    if (an && !n.fixed) root.append(text(x, yBot + 58, `${fmt(an.res.u[i] * (model.kind === 'bar' ? 1e3 : 1), 3)} mm`, 'lbl'));
    const F = +n.F || 0;
    if (F) { const d = Math.sign(F); root.append(arrow(x, top - 34, x + d * 46, top - 34, 'load'), text(x + d * 24, top - 42, `${fmt(Math.abs(F))} ${model.kind === 'bar' ? 'kN' : 'N'}`, 'lbl load')); }
  });
  return root;
}

/** Trusses and frames. */
function drawPlane(model, an, opt) {
  const N = model.nodes.map(n => ({ ...n, x: +n.x || 0, y: +n.y || 0 }));
  const fz = opt.view;      // while a joint is being dragged the sheet keeps its scale
  const lim = fz || { x0: Math.min(...N.map(n => n.x)), x1: Math.max(...N.map(n => n.x)), y0: Math.min(...N.map(n => n.y)), y1: Math.max(...N.map(n => n.y)) }, { x0, x1, y0, y1 } = lim;
  const dx = x1 - x0, dy = y1 - y0, pad = W < 560 ? 62 : 88;
  const sc = Math.min((W - 2 * pad) / (dx || 1e-9), 360 / (dy || 1e-9), (W - 2 * pad) / Math.max(dx, dy, 1e-9));
  const ww = dx * sc, hh = dy * sc, H = opt.bare ? 200 : Math.max(240, hh + 2 * pad);
  const X = x => (W - ww) / 2 + (x - x0) * sc, Y = y => H - (H - hh) / 2 - (y - y0) * sc;
  const root = svgRoot(H, `${model.kind} model with ${N.length} nodes and ${model.els.length} members`);
  const frame = model.kind === 'frame2d', size = Math.max(dx, dy) || 1;
  const dmax = an ? an.metrics.maxDisp * 1e-3 : 0;
  const k = an && opt.deformed && dmax > 1e-12 ? (opt.fixedK ?? 0.07 * size / dmax * (opt.scale ?? 1)) * (opt.phase ?? 1) : 0;
  root.pick = { lim, nodes: N.map(n => [X(n.x), Y(n.y)]), inv: (px, py) => [x0 + (px - (W - ww) / 2) / sc, y0 + (H - (H - hh) / 2 - py) / sc], W, H };
  const diag = frame && an && opt.diagram && opt.diagram !== 'none' ? opt.diagram : null;

  if (diag) {
    const all = an.res.members.flatMap(r => Array.from({ length: 21 }, (_, q) => Math.abs(r[diag](r.L * q / 20))));
    const mx = Math.max(...all, 1e-12), amp = 62;
    an.res.members.forEach((r, a) => {
      const e = an.res.elements[a], p = N[e.i], nx = -e.s, ny = e.c, n = 40, up = [], lo = [];
      const sign = diag === 'M' ? -1 : 1;                  // moments are drawn on the tension face
      for (let q = 0; q <= n; q++) {
        const x = r.L * q / n, v = r[diag](x) / mx * amp * sign;
        const bx = X(p.x + e.c * x), by = Y(p.y + e.s * x);
        lo.push([bx, by]); up.push([bx + nx * v, by - ny * v]);
      }
      const poly = s('polygon', { points: [...up, ...lo.reverse()].map(q => q.map(v => v.toFixed(1)).join()).join(' '), class: 'diag' });
      poly.append(s('title', {}, `Member ${a + 1}: ${diag}(i) = ${fmt(r[diag](0) / 1e3)}, ${diag}(j) = ${fmt(r[diag](r.L) / 1e3)} ${diag === 'M' ? 'kN·m' : 'kN'}`));
      root.append(poly, s('polyline', { points: up.map(q => q.map(v => v.toFixed(1)).join()).join(' '), class: 'diagline' }));
      const pv = diag === 'M' ? r.Mmax : diag === 'V' ? r.Vmax : r.Nmax;
      if (Math.abs(pv) > 0.02 * mx) {
        const xq = diag === 'M' ? r.xM : Math.abs(r[diag](0)) >= Math.abs(r[diag](r.L)) ? r.L * 0.08 : r.L * 0.92, v = r[diag](xq) / mx * amp * sign, out = v >= 0 ? 12 : -12;
        root.append(text(X(p.x + e.c * xq) + nx * (v + out), Y(p.y + e.s * xq) - ny * (v + out) + 4, `${fmt(pv / 1e3, 3)}`, 'lbl strong halo'));
      }
    });
  }
  model.els.forEach((e, a) => {
    const p = N[e.i], q = N[e.j]; if (!p || !q) return;
    const f = an && !frame ? an.res.forces[a] : 0, cls = an && !frame && !opt.deformed ? senseCls(f) : an && opt.deformed ? 'ghost' : 'plain';
    const ln = s('line', { x1: X(p.x), y1: Y(p.y), x2: X(q.x), y2: Y(q.y), class: 'member ' + cls });
    root.append(ln);
    if (e.pinned) for (const [g, o] of [[p, q], [q, p]]) { const L = Math.hypot(X(o.x) - X(g.x), Y(o.y) - Y(g.y)); root.append(s('circle', { cx: X(g.x) + (X(o.x) - X(g.x)) / L * 12, cy: Y(g.y) + (Y(o.y) - Y(g.y)) / L * 12, r: 4, class: 'hinge' })); }
    const w = frame ? [+e.wx || 0, +e.wy || 0] : [0, 0];
    if (w[0] || w[1]) {
      const m = Math.hypot(...w), vx = w[0] / m, vy = -w[1] / m, n = Math.max(3, Math.round(Math.hypot(X(q.x) - X(p.x), Y(q.y) - Y(p.y)) / 34)), tail = [];
      for (let t = 0; t <= n; t++) { const ax = X(p.x) + (X(q.x) - X(p.x)) * t / n, ay = Y(p.y) + (Y(q.y) - Y(p.y)) * t / n; tail.push([ax - vx * 30, ay - vy * 30]); root.append(arrow(ax - vx * 30, ay - vy * 30, ax - vx * 3, ay - vy * 3, 'load udl')); }
      root.append(s('polyline', { points: tail.map(v => v.join()).join(' '), class: 'udlline' }));
      const mid = tail[Math.floor(tail.length / 2)]; root.append(text(mid[0] - vx * 10, mid[1] - vy * 10 + 2, `${fmt(m)} kN/m`, 'lbl load'));
    }
  });
  if (an && opt.deformed) {
    model.els.forEach((e, a) => {
      const pts = [], p = N[e.i], q = N[e.j], f = !frame ? an.res.forces[a] : 0;
      if (frame) { const r = an.res.members[a], el = an.res.elements[a]; for (let t = 0; t <= 24; t++) { const x = r.L * t / 24, d = r.dispGlobal(x); pts.push([X(p.x + el.c * x + d[0] * k), Y(p.y + el.s * x + d[1] * k)]); } }
      else for (const [n, i] of [[p, e.i], [q, e.j]]) pts.push([X(n.x + an.res.u[2 * i] * k), Y(n.y + an.res.u[2 * i + 1] * k)]);
      root.append(s('polyline', { points: pts.map(v => v.map(c => c.toFixed(1)).join()).join(' '), class: 'member moved ' + (frame ? 'shape' : senseCls(f)) }));
    });
  }
  model.els.forEach((e, a) => {
    const p = N[e.i], q = N[e.j]; if (!p || !q || (!opt.labels && frame)) return;
    const mx = (X(p.x) + X(q.x)) / 2, my = (Y(p.y) + Y(q.y)) / 2, L = Math.hypot(X(q.x) - X(p.x), Y(q.y) - Y(p.y)) || 1;
    let nx = -(Y(q.y) - Y(p.y)) / L, ny = (X(q.x) - X(p.x)) / L; if (ny > 0) { nx = -nx; ny = -ny; }
    if (frame) { if (opt.labels) root.append(text(mx - nx * 13, my - ny * 13 + 4, `${a + 1}`, 'lbl el halo')); }
    else { const f = an ? an.res.forces[a] / 1e3 : null; root.append(text(mx + nx * 11, my + ny * 11 + 4, an ? (Math.abs(f) < 1e-6 ? '0' : `${fmt(Math.abs(f), 3)} ${f > 0 ? 'T' : 'C'}`) : `${a + 1}`, 'lbl halo strong')); }
  });
  N.forEach((n, i) => {
    const x = X(n.x), y = Y(n.y);
    root.append(support(x, y, n, N, i, frame));
    root.append(s('circle', { cx: x, cy: y, r: frame ? 4 : 5, class: 'joint' + (opt.hot === i ? ' hot' : '') }));
    if (opt.labels) root.append(text(x - 11, y - 9, `N${i + 1}`, 'lbl node halo', 'end'));
    const fx = +n.Fx || 0, fy = +n.Fy || 0, M = +n.M || 0;
    if (fx) { const d = Math.sign(fx), inward = d > 0 ? x <= W / 2 : x > W / 2; const a = inward ? [x - d * 52, x - d * 7] : [x + d * 8, x + d * 52]; root.append(arrow(a[0], y, a[1], y, 'load'), text((a[0] + a[1]) / 2, y - 8, `${fmt(Math.abs(fx))} kN`, 'lbl load halo')); }
    if (fy) {
      // Hang a downward load below the joint when members already come in from above (bottom chord of a truss).
      const crowded = fy < 0 && !fx && !n.fy && model.els.some(e => (e.i === i && N[e.j]?.y > n.y + 1e-9) || (e.j === i && N[e.i]?.y > n.y + 1e-9));
      if (crowded) { root.append(arrow(x, y + 8, x, y + 48, 'load'), text(x, y + 62, `${fmt(-fy)} kN`, 'lbl load halo')); } else { const d = -Math.sign(fy), a = [y - d * 52, y - d * 7]; root.append(arrow(x, a[0], x, a[1], 'load'), text(x + 7, a[0] + d * 4, `${fmt(Math.abs(fy))} kN`, 'lbl load halo', 'start')); } }
    if (M) { const r = 18, w = M > 0 ? 0 : 1; root.append(s('path', { d: `M ${x + r} ${y} A ${r} ${r} 0 1 ${w} ${x} ${w ? y - r : y + r}`, class: 'mom' }), text(x + 24, y + 28, `${fmt(Math.abs(M))} kN·m ${M > 0 ? '↺' : '↻'}`, 'lbl load halo', 'start')); }
  });
  root.k = k;
  return root;
}

function support(x, y, n, N, i, frame) {
  const g = s('g', { class: 'ground' }), fx = n.fx, fy = n.fy, fr = frame && n.fr;
  const hatch = (px, py, len, ang) => { const c = Math.cos(ang), q = Math.sin(ang); g.append(s('line', { x1: px - c * len, y1: py - q * len, x2: px + c * len, y2: py + q * len, class: 'base' })); for (let t = -len; t < len; t += 8) g.append(s('line', { x1: px + c * t, y1: py + q * t, x2: px + c * t - q * 8 + c * -4, y2: py + q * t + c * 8 + q * -4 })); };
  if (fx && fy && fr) { hatch(x, y, 20, n.y <= Math.min(...N.map(m => m.y)) + 1e-9 && N.some(m => m.y > n.y + 1e-9) ? 0 : n.x <= Math.min(...N.map(m => m.x)) + 1e-9 ? Math.PI / 2 : n.x >= Math.max(...N.map(m => m.x)) - 1e-9 ? -Math.PI / 2 : 0); return g; }
  if (fx && fy) { g.append(s('polygon', { points: `${x},${y} ${x - 13},${y + 20} ${x + 13},${y + 20}`, class: 'tri' })); hatch(x, y + 20, 18, 0); }
  else if (fy) { g.append(s('polygon', { points: `${x},${y} ${x - 12},${y + 16} ${x + 12},${y + 16}`, class: 'tri' }), s('circle', { cx: x - 6, cy: y + 20, r: 4, class: 'tri' }), s('circle', { cx: x + 6, cy: y + 20, r: 4, class: 'tri' })); hatch(x, y + 24, 18, 0); }
  else if (fx) { g.append(s('polygon', { points: `${x},${y} ${x - 16},${y - 12} ${x - 16},${y + 12}`, class: 'tri' })); hatch(x - 20, y, 18, Math.PI / 2); }
  if (fr && !(fx && fy)) g.append(s('rect', { x: x - 8, y: y - 8, width: 16, height: 16, class: 'tri' }));
  return g;
}

/** Title block, as on a works drawing. */
export function titleBlock(rows) {
  return h('dl', { class: 'titleblock' }, rows.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
}
