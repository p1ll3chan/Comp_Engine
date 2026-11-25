// Solvers 4 and 5: toolpath sequencing.
// The originals reordered individual cutting *points* (which changes the part) and linked them with
// rapids at cutting depth (which crashes the tool). The same algorithms are used here on *features*:
// a feature is one unbroken run of cutting moves, from plunge to retract. Cuts are never altered; only
// the air moves between features change, and every link goes up to the clearance plane first.
import { parseGCode, simulate, toolOf, MACHINE } from './gcode.js';

const r3 = v => +v.toFixed(4);

/** Split a program into features. */
export function extractFeatures(prog) {
  const feats = [];
  let cur = null, lastTool = null;
  const ev = [...prog.events];
  let block = 0;
  prog.moves.forEach((m, idx) => {
    while (ev.length && ev[0].at <= idx) { const e = ev.shift(); if (e.type === 'tool') { block++; cur = null; } }
    if (m.kind !== 'cut') { cur = null; return; }
    if (!cur || m.tool !== lastTool) {
      cur = { id: feats.length, moves: [], tool: m.tool, block, speed: m.speed };
      feats.push(cur);
    }
    lastTool = m.tool;
    cur.moves.push(m);
  });
  for (const f of feats) {
    f.start = f.moves[0].from; f.end = f.moves[f.moves.length - 1].to;
    const pts = f.moves.flatMap(m => m.arc ? m.arc.pts : [m.from, m.to]);
    const rad = toolOf(f.tool).d / 2;
    f.box = { x0: Math.min(...pts.map(p => p.x)) - rad, x1: Math.max(...pts.map(p => p.x)) + rad, y0: Math.min(...pts.map(p => p.y)) - rad, y1: Math.max(...pts.map(p => p.y)) + rad };
    f.zMin = Math.min(...pts.map(p => p.z));
    f.length = f.moves.reduce((s, m) => s + m.length, 0);
  }
  return feats;
}

const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** before[j] = features that must precede j: those earlier in the program whose swept box overlaps j's. */
export function precedence(feats, keepOrder = true) {
  return feats.map((f, j) => keepOrder ? feats.slice(0, j).map((g, i) => overlap(f.box, g.box) ? i : -1).filter(i => i >= 0) : []);
}

/** Cost model. mode '2d': XY travel only. mode '3d': retract + traverse + approach. */
export function linkCost(mode, safeZ) {
  return (a, b) => {
    const xy = Math.hypot(b.x - a.x, b.y - a.y);
    return mode === '2d' ? xy : xy + (safeZ - a.z) + (safeZ - b.z);
  };
}

function makeProblem(feats, before, cost, origin) {
  const n = feats.length;
  const D = feats.map(a => feats.map(b => cost(a.end, b.start)));
  const S = feats.map(f => cost(origin, f.start));
  const length = o => o.reduce((s, f, k) => s + (k ? D[o[k - 1]][f] : S[f]), 0);
  const feasible = o => { const seen = new Set(); for (const f of o) { if (before[f].some(p => !seen.has(p))) return false; seen.add(f); } return true; };
  return { n, D, S, before, length, feasible, feats };
}

export function greedy(P, subset = [...Array(P.n).keys()], done = new Set(), last = -1) {
  const left = new Set(subset), out = [];
  while (left.size) {
    let best = -1, bd = Infinity;
    for (const f of left) {
      if (P.before[f].some(p => !done.has(p))) continue;
      const d = last < 0 ? P.S[f] : P.D[last][f];
      if (d < bd - 1e-12) { bd = d; best = f; }
    }
    if (best < 0) break;
    left.delete(best); done.add(best); out.push(best); last = best;
  }
  return out;
}

/** 2-opt: reverse a stretch of the visiting order while it helps. Feature direction is never reversed. */
export function twoOpt(P, order) {
  let cur = [...order], len = P.length(cur), improved = true, pass = 0;
  while (improved && pass++ < 60) {
    improved = false;
    for (let i = 0; i < cur.length - 1; i++)
      for (let j = i + 1; j < cur.length; j++) {
        const cand = cur.slice(0, i).concat(cur.slice(i, j + 1).reverse(), cur.slice(j + 1));
        const l = P.length(cand);
        if (l < len - 1e-9 && P.feasible(cand)) { cur = cand; len = l; improved = true; }
      }
  }
  return cur;
}

/** Held–Karp dynamic programming: exact, O(2ⁿ n²). */
export function heldKarp(P) {
  const n = P.n, full = (1 << n) - 1;
  const best = Array.from({ length: 1 << n }, () => null);
  const pm = P.before.map(b => b.reduce((s, p) => s | (1 << p), 0));
  for (let i = 0; i < n; i++) if (!pm[i]) { (best[1 << i] ||= {})[i] = { c: P.S[i], p: -1 }; }
  for (let mask = 1; mask <= full; mask++) {
    const row = best[mask]; if (!row) continue;
    for (const key in row) {
      const u = +key;
      for (let v = 0; v < n; v++) {
        if (mask & (1 << v) || (pm[v] & mask) !== pm[v]) continue;
        const nm = mask | (1 << v), c = row[u].c + P.D[u][v], t = (best[nm] ||= {});
        if (!t[v] || c < t[v].c) t[v] = { c, p: u };
      }
    }
  }
  let end = -1, bc = Infinity;
  for (const k in best[full]) if (best[full][k].c < bc) { bc = best[full][k].c; end = +k; }
  const path = []; let mask = full;
  while (end >= 0) { path.push(end); const p = best[mask][end].p; mask ^= 1 << end; end = p; }
  return path.reverse();
}

/** Try every order, abandoning any branch already longer than the best. */
export function bruteForce(P) {
  let best = null, bl = Infinity; const used = new Array(P.n).fill(false), o = [];
  (function go(len) {
    if (len >= bl) return;
    if (o.length === P.n) { bl = len; best = [...o]; return; }
    for (let f = 0; f < P.n; f++) {
      if (used[f] || P.before[f].some(p => !used[p])) continue;
      const c = o.length ? P.D[o[o.length - 1]][f] : P.S[f];
      used[f] = true; o.push(f); go(len + c); o.pop(); used[f] = false;
    }
  })(0);
  return best;
}

/** Finish each depth before going deeper, nearest-neighbour within a depth. Shallow first. */
export function layerBased(P) {
  const depths = [...new Set(P.feats.map(f => r3(f.zMin)))].sort((a, b) => b - a);
  const done = new Set(), out = [];
  for (const z of depths) {
    const layer = P.feats.map((f, i) => r3(f.zMin) === z ? i : -1).filter(i => i >= 0);
    out.push(...greedy(P, layer, done, out.length ? out[out.length - 1] : -1));
  }
  // anything blocked by an overlapping deeper feature goes last, in a legal order
  const rest = [...Array(P.n).keys()].filter(i => !done.has(i));
  if (rest.length) out.push(...greedy(P, rest, done, out[out.length - 1]));
  return out;
}

export const LIMITS = { exact: 8, dp: 12 };
export const ALGORITHMS = {
  greedy: { name: 'Nearest neighbour', big: 'O(n²)', note: 'Always go to the closest remaining feature.' },
  twoopt: { name: '2-opt', big: 'O(n²) swaps per pass', note: 'Start from nearest neighbour, then uncross the route.' },
  dp: { name: 'Held–Karp (exact)', big: 'O(2ⁿ·n²)', note: `Dynamic programming. Guaranteed shortest, up to ${LIMITS.dp} features.` },
  exact: { name: 'Brute force (exact)', big: 'O(n!)', note: `Tries every order. Guaranteed shortest, up to ${LIMITS.exact} features.` },
  layer: { name: 'Layer by layer', big: 'O(k·n²)', note: 'Clear each depth before going deeper.' },
  hybrid: { name: 'Hybrid', big: 'adaptive', note: 'Picks exact, Held–Karp or 2-opt from the problem size.' },
};

function order(P, alg) {
  const n = P.n;
  if (n < 2) return { o: [...Array(n).keys()], used: alg };
  const two = () => twoOpt(P, greedy(P));
  switch (alg) {
    case 'greedy': return { o: greedy(P), used: 'greedy' };
    case 'twoopt': return { o: two(), used: 'twoopt' };
    case 'dp': return n <= LIMITS.dp ? { o: heldKarp(P), used: 'dp' } : { o: two(), used: 'twoopt' };
    case 'exact': return n <= LIMITS.exact ? { o: bruteForce(P), used: 'exact' } : { o: two(), used: 'twoopt' };
    case 'layer': return { o: layerBased(P), used: 'layer' };
    default: {
      if (n <= LIMITS.exact) return { o: bruteForce(P), used: 'exact' };
      if (n <= LIMITS.dp) return { o: heldKarp(P), used: 'dp' };
      const a = two(), b = twoOpt(P, layerBased(P));
      return { o: P.length(b) < P.length(a) ? b : a, used: 'twoopt' };
    }
  }
}

/** Optimise a program. Tool blocks stay in order so no tool change is ever added. */
export function optimise(text, { algorithm = 'hybrid', mode = '2d', keepOrder = true, machine = MACHINE } = {}) {
  const prog = parseGCode(text);
  const feats = extractFeatures(prog);
  if (!feats.length) return { prog, feats, order: [], before: simulate(prog, machine), empty: true };
  const rapids = prog.moves.filter(m => m.kind === 'rapid');
  const safeZ = Math.max(...rapids.map(m => m.to.z), ...feats.map(f => f.start.z), ...feats.map(f => f.zMin + 2));
  const cost = linkCost(mode, safeZ);
  const t0 = performance.now();
  const full = [], used = new Set();
  let origin = { x: 0, y: 0, z: safeZ }, baseLink = 0, newLink = 0;
  for (const b of [...new Set(feats.map(f => f.block))]) {
    const group = feats.filter(f => f.block === b);
    const P = makeProblem(group, precedence(group, keepOrder), cost, origin);
    const identity = [...Array(group.length).keys()];
    const res = order(P, algorithm);
    baseLink += P.length(identity);
    // Never hand back something worse than the program we were given.
    const o = P.length(res.o) <= P.length(identity) ? res.o : identity;
    newLink += P.length(o);
    used.add(res.used);
    full.push(...o.map(i => group[i]));
    origin = full[full.length - 1].end;
  }
  const ms = performance.now() - t0;
  const out = emit(prog, full, safeZ);
  const after = parseGCode(out);
  return { prog, feats, order: full.map(f => f.id), safeZ, text: out, optProg: after, before: simulate(prog, machine), after: simulate(after, machine),
    baseLink, newLink, ms, used: [...used], check: verifyGeometry(prog, after) };
}

/** Write the program back out in the new order with safe links. */
export function emit(prog, feats, safeZ) {
  const n = v => String(r3(v)), L = ['(REORDERED BY TOTAL SOLVER - CUTS UNCHANGED, VERIFY BEFORE RUNNING)', 'G21 G90 G94 G17'];
  let tool = null, block = null, speed = null, plane = 17;
  const hasTool = prog.events.some(e => e.type === 'tool');
  for (const f of feats) {
    if (f.block !== block) {
      if (block !== null && f.tool !== tool) { L.push(`G0 Z${n(safeZ)}`, 'M5'); speed = null; }
      if (hasTool && f.tool !== tool && f.block > 0) L.push(`T${f.tool} M6`);
      tool = f.tool; block = f.block;
    }
    if (f.speed !== speed) { L.push(`M3 S${n(f.speed || 1000)}`); speed = f.speed; }
    L.push(`G0 Z${n(safeZ)}`, `G0 X${n(f.start.x)} Y${n(f.start.y)}`);
    if (f.start.z < safeZ - 1e-9) L.push(`G0 Z${n(f.start.z)}`);
    for (const m of f.moves) {
      const a = m.arc;
      if (a) {
        if (a.plane !== plane) { L.push(`G${a.plane}`); plane = a.plane; }
        const o = a.plane === 17 ? `I${n(a.center.x - m.from.x)} J${n(a.center.y - m.from.y)}` : a.plane === 18 ? `I${n(a.center.x - m.from.x)} K${n(a.center.z - m.from.z)}` : `J${n(a.center.y - m.from.y)} K${n(a.center.z - m.from.z)}`;
        L.push(`G${a.cw ? 2 : 3} X${n(m.to.x)} Y${n(m.to.y)} Z${n(m.to.z)} ${o} F${n(m.feed)}`);
      } else {
        const ax = ['x', 'y', 'z'].filter(k => Math.abs(m.to[k] - m.from[k]) > 1e-9).map(k => k.toUpperCase() + n(m.to[k]));
        L.push(`G1 ${ax.join(' ')} F${n(m.feed)}`);
      }
    }
  }
  if (plane !== 17) L.push('G17');
  L.push(`G0 Z${n(safeZ)}`, 'M5', 'M30');
  return L.join('\n');
}

/** Prove the part is unchanged: same multiset of cutting moves, same tools, and no rapid through the work. */
export function verifyGeometry(a, b) {
  const key = m => [m.from, m.to].map(p => [p.x, p.y, p.z].map(v => (Math.round(v * 1000) / 1000 || 0).toFixed(3)).join(',')).join('>') + `|T${m.tool}|F${m.feed.toFixed(1)}|${m.arc ? m.arc.sweep.toFixed(2) : ''}`;
  const count = new Map();
  const A = a.moves.filter(m => m.kind === 'cut'), B = b.moves.filter(m => m.kind === 'cut');
  A.forEach(m => count.set(key(m), (count.get(key(m)) || 0) + 1));
  let matched = 0;
  B.forEach(m => { const c = count.get(key(m)); if (c) { matched++; count.set(key(m), c - 1); } });
  // A sideways rapid is unsafe if it travels below the top of the stock, taken as Z0.
  const lowRapids = p => p.moves.filter(m => m.kind === 'rapid' && Math.hypot(m.to.x - m.from.x, m.to.y - m.from.y) > 1e-6 && Math.min(m.from.z, m.to.z) < -1e-9).length;
  return { cuts: A.length, matched, extra: B.length - matched, same: matched === A.length && B.length === A.length, lowRapidsBefore: lowRapids(a), lowRapidsAfter: lowRapids(b) };
}

/** Run every algorithm on one program, for the comparison table. */
export function compare(text, opts) {
  return Object.keys(ALGORITHMS).filter(a => opts.mode === '3d' || a !== 'layer').map(algorithm => {
    const r = optimise(text, { ...opts, algorithm });
    return { algorithm, link: r.newLink, base: r.baseLink, time: r.after?.total, ms: r.ms, used: r.used };
  });
}
