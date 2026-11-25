// The block of metal, as a height map the tool carves while the program runs.
import { toolOf } from '../engine/gcode.js';
import { Mesh, hex, isLight } from './gl.js';

export class Stock {
  constructor(prog, refProg = prog, res = 150) {
    const cuts = refProg.moves.filter(m => m.kind === 'cut'), pts = cuts.flatMap(m => m.arc ? m.arc.pts : [m.from, m.to]);
    const rad = Math.max(...cuts.map(m => toolOf(m.tool).d / 2), 1), pad = rad + 5;
    const r = k => [Math.min(...pts.map(p => p[k])), Math.max(...pts.map(p => p[k]))];
    const [x0, x1] = r('x'), [y0, y1] = r('y'), zs = r('z');
    this.x0 = x0 - pad; this.y0 = y0 - pad; const w = x1 - x0 + 2 * pad, d = y1 - y0 + 2 * pad;
    this.s = Math.max(w, d) / res; this.nx = Math.ceil(w / this.s) + 1; this.ny = Math.ceil(d / this.s) + 1;
    const side = cuts.filter(m => Math.hypot(m.to.x - m.from.x, m.to.y - m.from.y) > 1e-6).map(m => Math.max(m.from.z, m.to.z));
    this.top = Math.max(0, ...side); this.bot = Math.min(zs[0], 0) - Math.max(3, (this.top - zs[0]) * 0.35);
    this.h = new Float32Array(this.nx * this.ny); this.prog = prog; this.total = prog.moves.reduce((s, m) => s + m.time, 0);
    this.build(); this.reset();
  }
  reset() { this.h.fill(this.top); this.at = 0; this.mi = 0; this.mt = 0; this.pos = null; this.cutting = false; this.dirty = true; }
  setProgram(p) { this.prog = p; this.total = p.moves.reduce((s, m) => s + m.time, 0); this.reset(); }
  stamp(x, y, z, t) {
    const r = t.d / 2, ball = t.type === 'Ball mill', s = this.s, R = Math.max(r, s * 0.75), i0 = Math.max(0, Math.ceil((x - R - this.x0) / s)), i1 = Math.min(this.nx - 1, Math.floor((x + R - this.x0) / s)), j0 = Math.max(0, Math.ceil((y - R - this.y0) / s)), j1 = Math.min(this.ny - 1, Math.floor((y + R - this.y0) / s));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = this.x0 + i * s - x, dy = this.y0 + j * s - y, q = dx * dx + dy * dy; if (q > R * R) continue; const zz = ball ? z + r - Math.sqrt(Math.max(0, r * r - Math.min(q, r * r))) : z, k = j * this.nx + i; if (zz < this.h[k]) { this.h[k] = zz; this.dirty = true; } }
  }
  /** Carve up to fraction f of the program's running time. */
  carveTo(f) {
    const T = f * this.total; if (T < this.at - 1e-9) this.reset();
    const M = this.prog.moves;
    while (this.mi < M.length) {
      const m = M[this.mi], left = m.time - this.mt, go = Math.min(left, T - this.at); if (go <= 0 && left > 0) break;
      const a = m.time ? this.mt / m.time : 0, b = m.time ? (this.mt + go) / m.time : 1, P = m.arc ? m.arc.pts : [m.from, m.to], N = P.length - 1;
      const at = t => { const q = Math.min(N - 1e-9, t * N), i = Math.floor(q), g = q - i; return ['x', 'y', 'z'].map(c => P[i][c] + (P[i + 1][c] - P[i][c]) * g); };
      if (m.kind === 'cut') { const tl = toolOf(m.tool), n = Math.max(1, Math.ceil(m.length * (b - a) / (this.s * 0.6))); for (let i = 0; i <= n; i++) this.stamp(...at(a + (b - a) * i / n), tl); }
      this.pos = at(b); this.cutting = m.kind === 'cut'; this.move = m; this.mt += go; this.at += go;
      if (this.mt >= m.time - 1e-9) { this.mi++; this.mt = 0; } else break;
    }
    if (f >= 1) this.cutting = false;
    if (this.dirty) this.update();
  }
  build() {
    const { nx, ny } = this, n = nx * ny, sk = 2 * (2 * nx + 2 * ny), idx = [];
    this.mesh = { pos: new Float32Array((n + sk) * 3), nor: new Float32Array((n + sk) * 3), col: new Float32Array((n + sk) * 4), ver: 1 };
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + 1, a + nx + 1, a, a + nx + 1, a + nx); }
    let v = n; this.edges = [];
    const side = (list, nrm) => { const s0 = v; list.forEach(k => { this.edges.push([v, k, nrm, 0], [v + 1, k, nrm, 1]); v += 2; }); for (let q = 0; q < list.length - 1; q++) { const a = s0 + 2 * q; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
    const row = j => Array.from({ length: nx }, (_, i) => j * nx + i), colm = i => Array.from({ length: ny }, (_, j) => j * nx + i);
    side(row(0), [0, -1, 0]); side(row(ny - 1), [0, 1, 0]); side(colm(0), [-1, 0, 0]); side(colm(nx - 1), [1, 0, 0]);
    this.mesh.idx = new Uint32Array(idx);
  }
  update() {
    const { nx, ny, s, h, mesh: { pos, nor, col } } = this, L = isLight(), raw = hex(L ? '#aab6c4' : '#7f93b2'), cut = hex(L ? '#e9eef4' : '#dbe6f5'), deep = hex(L ? '#8fb4e0' : '#4f8fd6'), sd = hex(L ? '#8d9aaa' : '#5a6d8c'), span = Math.max(this.top - this.bot, 1e-6);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, z = h[k], l = h[i ? k - 1 : k], r = h[i < nx - 1 ? k + 1 : k], d = h[j ? k - nx : k], u = h[j < ny - 1 ? k + nx : k];
      pos[3 * k] = this.x0 + i * s; pos[3 * k + 1] = this.y0 + j * s; pos[3 * k + 2] = z;
      let a = (l - r) / (2 * s), b = (d - u) / (2 * s); const q = Math.hypot(a, b, 1); nor[3 * k] = a / q; nor[3 * k + 1] = b / q; nor[3 * k + 2] = 1 / q;
      const dz = this.top - z; let c = raw; if (dz > 1e-4) { const t = Math.min(1, dz / span); c = [0, 1, 2].map(m => cut[m] + (deep[m] - cut[m]) * t); }
      col[4 * k] = c[0]; col[4 * k + 1] = c[1]; col[4 * k + 2] = c[2]; col[4 * k + 3] = 0;
    }
    for (const [v, k, n, low] of this.edges) { pos[3 * v] = pos[3 * k]; pos[3 * v + 1] = pos[3 * k + 1]; pos[3 * v + 2] = low ? this.bot : h[k]; nor.set(n, 3 * v); col.set([...sd, 0], 4 * v); }
    this.mesh.ver++; this.dirty = false;
  }
  bounds() { const X = this.x0 + (this.nx - 1) * this.s, Y = this.y0 + (this.ny - 1) * this.s; return [[this.x0, this.y0, this.bot], [X, Y, this.top + (X - this.x0) * 0.16]]; }
  /** Tool and holder at the current position. */
  tool(spin) {
    if (!this.pos || !this.move) return null;
    const t = toolOf(this.move.tool), S = Math.max((this.nx - 1), (this.ny - 1)) * this.s, r = Math.max(t.d / 2, S * 0.012), [x, y, z] = this.pos, l = S * 0.13, M = new Mesh(), a = [...hex('#ffd98a'), 0.15], b = [...hex(isLight() ? '#566579' : '#c3d0e4'), 0];
    const ball = t.type === 'Ball mill', z0 = ball ? z + r : z; if (ball) M.ball([x, y, z0], r, a);
    const n = 12; for (let i = 0; i < n; i++) { const t0 = spin + 2 * Math.PI * i / n, t1 = spin + 2 * Math.PI * (i + 1) / n, c = i % 4 < 2 ? a : [...hex('#9a7a3c'), 0], p = (q, tw, zz) => [x + r * Math.cos(q + tw), y + r * Math.sin(q + tw), zz], nn = q => [Math.cos(q), Math.sin(q), 0];
      for (let k = 0; k < 6; k++) { const f0 = k / 6, f1 = (k + 1) / 6; M.tri(p(t0, f0 * 2.4, z0 + l * f0), p(t1, f0 * 2.4, z0 + l * f0), p(t1, f1 * 2.4, z0 + l * f1), nn(t0 + f0 * 2.4), nn(t1 + f0 * 2.4), nn(t1 + f1 * 2.4), c); M.tri(p(t0, f0 * 2.4, z0 + l * f0), p(t1, f1 * 2.4, z0 + l * f1), p(t0, f1 * 2.4, z0 + l * f1), nn(t0 + f0 * 2.4), nn(t1 + f1 * 2.4), nn(t0 + f1 * 2.4), c); } }
    const R = r * 1.5 + S * 0.014; M.tube([x, y, z0 + l], [x, y, z0 + l * 1.3], r * 1.15, b, b, 18, R).tube([x, y, z0 + l * 1.3], [x, y, z0 + l * 2], R, b, b, 18).disc([x, y, z0 + l * 2], [0, 0, 1], R, b);
    return (this.tm = M.done(this.tm));
  }
}
