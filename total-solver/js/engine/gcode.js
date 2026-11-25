// Solvers 4 and 5 (from cnc-optimizer-2d / -3d): G-code interpreter and machining simulator.
// Fixed relative to the originals:
//   · "T1 M06" and "G90 G94 G17" kept only the first word, so tool changes were never counted
//   · lines without a G word ("X50" after G01) were dropped; motion is now modal, as on a real control
//   · arcs longer than 180° were measured the short way round, and direction was ignored
//   · acceleration was listed as a machine parameter but never used in the time estimate

export const MACHINE = {
  rapidXY: 6000, rapidZ: 3000,        // mm/min
  accXY: 1000, accZ: 500,             // mm/s²
  maxFeed: 3000,                      // mm/min
  toolChange: 8, spindleStart: 3,     // s
};

export const TOOLS = {
  1: { d: 6.35, flutes: 4, type: 'End mill' }, 2: { d: 3.175, flutes: 2, type: 'End mill' },
  3: { d: 5, flutes: 2, type: 'Drill' }, 4: { d: 12.7, flutes: 6, type: 'Face mill' },
  5: { d: 2, flutes: 2, type: 'Ball mill' }, 6: { d: 10, flutes: 4, type: 'End mill' },
};
export const toolOf = t => TOOLS[t] || { d: 6, flutes: 2, type: 'Tool' };

const IGNORED = new Set([17, 18, 19, 20, 21, 28, 40, 43, 49, 54, 80, 90, 91, 94, 98, 99, 0, 1, 2, 3, 4, 81, 83]);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function stripComments(line) { return line.replace(/\([^)]*\)/g, '').split(';')[0].trim().toUpperCase(); }

/** Interpret a program. Returns moves, events and warnings; positions in mm, absolute. */
export function parseGCode(text) {
  const S = { x: 0, y: 0, z: 0, f: 100, s: 0, t: 1, motion: null, plane: 17, abs: true, unit: 1, spindle: false, R: 0, canned: null };
  const moves = [], events = [], warnings = [], words = [];
  let started = false;
  const push = (kind, to, line, extra = {}) => {
    const from = { x: S.x, y: S.y, z: S.z };
    const m = { kind, from, to: { ...to }, feed: S.f, tool: S.t, speed: S.s, line, spindle: S.spindle, ...extra };
    m.length = extra.arc ? extra.arc.length : dist(from, to);
    S.x = to.x; S.y = to.y; S.z = to.z;
    if (m.length < 1e-9) return;
    if (kind === 'cut' && !S.spindle && !push.warned) { warnings.push({ line, text: 'Cutting move with the spindle stopped.' }); push.warned = true; }
    m.n = moves.length; moves.push(m);
  };
  text.split(/\r?\n/).forEach((raw, idx) => {
    const line = idx + 1, src = stripComments(raw);
    if (!src || src[0] === '%') return;
    const w = [...src.matchAll(/([A-Z])\s*([-+]?(?:\d+\.?\d*|\.\d+))/g)].map(m => [m[1], parseFloat(m[2])]);
    if (!w.length) { warnings.push({ line, text: `Could not read "${raw.trim()}".` }); return; }
    const gs = w.filter(a => a[0] === 'G').map(a => a[1]), ms = w.filter(a => a[0] === 'M').map(a => a[1]);
    const val = k => { const a = w.find(b => b[0] === k); return a ? a[1] : undefined; };
    words.push({ line, w });
    for (const g of gs) {
      if (!IGNORED.has(g)) warnings.push({ line, text: `G${g} is not supported and was skipped.` });
      if ([0, 1, 2, 3].includes(g)) { S.motion = g; S.canned = null; }
      if (g === 81 || g === 83) { S.motion = null; S.canned = g; S.z0 = S.z; }
      if (g === 80) { S.canned = null; S.motion = null; }
      if (g === 17 || g === 18 || g === 19) S.plane = g;
      if (g === 20) S.unit = 25.4; if (g === 21) S.unit = 1;
      if (g === 90) S.abs = true; if (g === 91) S.abs = false;
    }
    if (val('F') !== undefined) S.f = val('F') * S.unit;
    if (val('S') !== undefined) S.s = val('S');
    const pendingT = val('T');
    if (pendingT !== undefined) S.nextT = Math.trunc(pendingT);
    if (ms.includes(6)) { const t = S.nextT ?? S.t; events.push({ type: 'tool', tool: t, line, at: moves.length }); S.t = t; }
    if (ms.includes(3) || ms.includes(4)) { if (!S.spindle) events.push({ type: 'spindle', line, at: moves.length, s: S.s }); S.spindle = true; }
    if (ms.includes(5) || ms.includes(30) || ms.includes(2)) S.spindle = false;
    if (gs.includes(4)) return;                                    // dwell: P/X are times, not positions

    const has = ['X', 'Y', 'Z'].some(k => val(k) !== undefined);
    const tgt = {};
    for (const k of ['X', 'Y', 'Z']) {
      const v = val(k), l = k.toLowerCase();
      tgt[l] = v === undefined ? S[l] : S.abs ? v * S.unit : S[l] + v * S.unit;
    }
    if (gs.includes(28)) { push('rapid', { x: S.x, y: S.y, z: Math.max(S.z, 50) }, line); return; }
    if (S.canned) {
      if (val('R') !== undefined) S.R = val('R') * S.unit;
      if (val('Z') !== undefined) S.depth = val('Z') * S.unit;
      if (!has) return;
      const back = Math.max(S.z0, S.R);
      push('rapid', { x: tgt.x, y: tgt.y, z: S.z }, line);
      push('rapid', { x: tgt.x, y: tgt.y, z: S.R }, line);
      push('cut', { x: tgt.x, y: tgt.y, z: S.depth }, line, { canned: true });
      push('rapid', { x: tgt.x, y: tgt.y, z: back }, line);
      return;
    }
    if (!has && !(S.motion >= 2 && (val('I') !== undefined || val('J') !== undefined))) return;
    if (S.motion === null) { warnings.push({ line, text: 'Coordinates before any G0/G1 motion mode; move ignored.' }); return; }
    started = true;
    if (S.motion === 0) push('rapid', tgt, line);
    else if (S.motion === 1) push('cut', tgt, line);
    else {
      const arc = makeArc(S, tgt, { i: val('I'), j: val('J'), k: val('K'), r: val('R') }, warnings, line);
      if (arc) push('cut', tgt, line, { arc }); else push('cut', tgt, line);
    }
  });
  if (!started && !moves.length) warnings.push({ line: 0, text: 'No motion found. Programs need G0/G1 moves with X, Y or Z.' });
  return { moves, events, warnings, text };
}

/** Circular interpolation in the active plane, with helical motion on the third axis. */
function makeArc(S, to, o, warnings, line) {
  const [a, b, c, oa, ob] = S.plane === 17 ? ['x', 'y', 'z', o.i, o.j] : S.plane === 18 ? ['z', 'x', 'y', o.k, o.i] : ['y', 'z', 'x', o.j, o.k];
  const cw = S.motion === 2, u = S.unit;
  let ca, cb;
  if (o.r !== undefined) {
    const R = Math.abs(o.r * u), dx = to[a] - S[a], dy = to[b] - S[b], q = Math.hypot(dx, dy);
    if (q < 1e-9 || q > 2 * R + 1e-6) { warnings.push({ line, text: 'Arc radius is too small to reach the end point.' }); return null; }
    const h = Math.sqrt(Math.max(0, R * R - q * q / 4)), side = (cw ? 1 : -1) * (o.r < 0 ? -1 : 1);
    ca = S[a] + dx / 2 + side * h * dy / q; cb = S[b] + dy / 2 - side * h * dx / q;
  } else if (oa !== undefined || ob !== undefined) {
    ca = S[a] + (oa || 0) * u; cb = S[b] + (ob || 0) * u;
  } else { warnings.push({ line, text: 'Arc without I/J/K or R; treated as a straight line.' }); return null; }
  const r0 = Math.hypot(S[a] - ca, S[b] - cb), r1 = Math.hypot(to[a] - ca, to[b] - cb);
  if (Math.abs(r0 - r1) > 0.02 * Math.max(r0, 1)) warnings.push({ line, text: `Arc end point is ${Math.abs(r0 - r1).toFixed(2)} mm off the circle.` });
  const t0 = Math.atan2(S[b] - cb, S[a] - ca);
  let sweep = Math.atan2(to[b] - cb, to[a] - ca) - t0;
  if (cw) { while (sweep >= -1e-9) sweep -= 2 * Math.PI; } else { while (sweep <= 1e-9) sweep += 2 * Math.PI; }
  const rise = to[c] - S[c], n = Math.max(8, Math.ceil(Math.abs(sweep) / 0.12)), pts = [];
  for (let k = 0; k <= n; k++) {
    const f = k / n, t = t0 + sweep * f, p = {};
    p[a] = ca + r0 * Math.cos(t); p[b] = cb + r0 * Math.sin(t); p[c] = S[c] + rise * f;
    pts.push(p);
  }
  pts[n] = { x: to.x, y: to.y, z: to.z };
  const ctr = {}; ctr[a] = ca; ctr[b] = cb; ctr[c] = S[c];
  return { pts, sweep, r: r0, length: Math.hypot(r0 * sweep, rise), cw, plane: S.plane, center: ctr };
}

/** Time to cover L mm at v mm/s starting and ending at rest with acceleration a (trapezoidal profile). */
export const trapezoid = (L, v, a) => L <= 0 ? 0 : L >= v * v / a ? L / v + v / a : 2 * Math.sqrt(L / a);

export function moveTime(m, M = MACHINE) {
  if (m.kind === 'rapid') {
    const xy = Math.hypot(m.to.x - m.from.x, m.to.y - m.from.y), z = Math.abs(m.to.z - m.from.z);
    return Math.max(trapezoid(xy, M.rapidXY / 60, M.accXY), trapezoid(z, M.rapidZ / 60, M.accZ));
  }
  return m.length / (Math.min(m.feed || 100, M.maxFeed) / 60);
}

export function simulate(prog, M = MACHINE) {
  const r = { cutDist: 0, rapidDist: 0, cutTime: 0, rapidTime: 0, toolChanges: 0, toolTime: 0, spindleTime: 0,
    cuts: 0, rapids: 0, zMin: Infinity, layers: new Set(), tools: new Set() };
  // Both the original and the reordered program are timed from X0 Y0 Z0.
  prog.moves.forEach(m => {
    const t = moveTime(m, M); m.time = t;
    if (m.kind === 'cut') {
      r.cutDist += m.length; r.cutTime += t; r.cuts++; r.tools.add(m.tool);
      if (m.to.z < m.from.z - 1e-9 || !r.layers.size) r.layers.add(+m.to.z.toFixed(3));
      r.zMin = Math.min(r.zMin, m.to.z);
    } else { r.rapidDist += m.length; r.rapidTime += t; r.rapids++; }
  });
  prog.events.forEach(e => {
    if (e.type === 'tool') { r.toolChanges++; r.toolTime += M.toolChange; } else r.spindleTime += M.spindleStart;
  });
  r.total = r.cutTime + r.rapidTime + r.toolTime + r.spindleTime;
  r.efficiency = r.total ? r.cutTime / r.total : 0;
  r.layers = r.layers.size;
  r.advice = [];
  if (r.efficiency < 0.5) r.advice.push(`Only ${(r.efficiency * 100).toFixed(0)} % of the cycle is cutting. Look at travel order and clearance height.`);
  if (r.toolTime > 0.2 * r.total) r.advice.push('Tool changes take more than 20 % of the cycle. Group operations by tool.');
  if (r.rapidTime > r.cutTime) r.advice.push('The machine spends longer travelling than cutting. Reordering features will pay off.');
  return r;
}
