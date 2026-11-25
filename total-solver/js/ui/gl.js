// A very small WebGL2 renderer: lit, vertex-coloured meshes under the same orthographic camera as View3D.
// One hidden canvas is shared by every view and copied into each, so pages with many views stay cheap.
let G = null;
const VS = `#version 300 es
in vec3 p; in vec3 n; in vec4 c; uniform vec3 C,R,U,F,L; uniform vec4 S; uniform vec2 O; uniform float shade,z0; out vec3 vn; out vec4 vc; out float hz;
void main(){ vec3 q=p; if(shade>.5){ float h=q.z-z0; q.xy-=L.xy/L.z*h; q.z=z0; } vec3 d=q-C; vn=n; vc=c; hz=q.z;
 gl_Position=vec4(dot(d,R)*S.x+O.x,dot(d,U)*S.y+O.y,-dot(d,F)*S.z+(shade>.5?.002:0.),1.); }`;
const FS = `#version 300 es
precision highp float; in vec3 vn; in vec4 vc; in float hz; uniform float shade; uniform vec3 F,L,sky,ground; out vec4 o;
void main(){ if(shade>.5){ o=vec4(0.,0.,0.,.30*shade); return; }
 vec3 n=normalize(vn); if(dot(n,F)<0.) n=-n; float d=max(dot(n,normalize(L)),0.); vec3 H=normalize(normalize(L)+F); float sp=pow(max(dot(n,H),0.),38.);
 float rim=pow(1.-max(dot(n,F),0.),3.); vec3 amb=mix(ground,sky,n.z*.5+.5);
 vec3 base=vc.rgb*(amb+d*.72)+sp*.22+rim*.10; o=vec4(mix(base,vc.rgb*(1.02+sp*.2),vc.a),1.); }`;
function init() {
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true });
  if (!gl) return (G = { gl: null });
  const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  ['p', 'n', 'c'].forEach((a, i) => gl.bindAttribLocation(pr, i, a)); gl.linkProgram(pr);
  const u = {}; for (const k of ['C', 'R', 'U', 'F', 'L', 'S', 'O', 'shade', 'z0', 'sky', 'ground']) u[k] = gl.getUniformLocation(pr, k);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); G = null; });
  return (G = { gl, pr, u, canvas, cache: new WeakMap() });
}
export const hasGL = () => !!(G || init()).gl;

/** mesh: {pos, nor, col:Float32Array, idx?:Uint32Array, ver?:number (bump after editing arrays), noShadow?} */
export function renderMeshes(meshes, cam, w, h) {
  const { gl, pr, u, canvas, cache } = G || init();
  if (!gl) return null;
  if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(w, canvas.width); canvas.height = Math.max(h, canvas.height); }
  gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.useProgram(pr);
  const ca = Math.cos(cam.az), sa = Math.sin(cam.az), ce = Math.cos(cam.el), se = Math.sin(cam.el);
  gl.uniform3fv(u.C, cam.c); gl.uniform3f(u.R, -sa, ca, 0); gl.uniform3f(u.U, -se * ca, -se * sa, ce); gl.uniform3f(u.F, ce * ca, ce * sa, se);
  // key light over the viewer's left shoulder, always from above
  const lx = ce * ca + sa * 0.75, ly = ce * sa - ca * 0.75, lz = 1.35; gl.uniform3f(u.L, lx, ly, lz);
  gl.uniform4f(u.S, 2 * cam.kx / w, 2 * cam.kx / h, 1 / (cam.R * 5), 0); gl.uniform1f(u.z0, cam.z0); gl.uniform2f(u.O, 2 * (cam.ox || 0) / w, -2 * (cam.oy || 0) / h);
  gl.uniform3fv(u.sky, cam.light ? [0.62, 0.66, 0.72] : [0.46, 0.50, 0.57]); gl.uniform3fv(u.ground, cam.light ? [0.40, 0.38, 0.36] : [0.21, 0.23, 0.29]);
  for (const pass of cam.shadow === false ? [0] : [1, 0]) {
    gl.uniform1f(u.shade, pass && cam.light ? 0.55 : pass);
    for (const m of meshes) {
      if (pass && m.noShadow) continue;
      let b = cache.get(m);
      if (!b) { b = { vao: gl.createVertexArray(), bufs: [0, 1, 2].map(() => gl.createBuffer()), ib: m.idx ? gl.createBuffer() : null, ver: -1 }; gl.bindVertexArray(b.vao); b.bufs.forEach((q, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i === 2 ? 4 : 3, gl.FLOAT, false, 0, 0); }); if (b.ib) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW); } cache.set(m, b); }
      gl.bindVertexArray(b.vao);
      if (b.ver !== (m.ver || 0)) { [m.pos, m.nor, m.col].forEach((a, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b.bufs[i]); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); }); b.ver = m.ver || 0; b.n = m.idx ? m.idx.length : m.pos.length / 3; }
      if (b.ib) gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0); else gl.drawArrays(gl.TRIANGLES, 0, b.n);
    }
  }
  gl.bindVertexArray(null);
  return canvas;
}

export const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
};
const hexCache = new Map();
export function hex(x) { if (hexCache.has(x)) return hexCache.get(x); let q = x.trim().replace('#', ''); if (q.length === 3) q = [...q].map(c => c + c).join(''); const v = [0, 2, 4].map(i => parseInt(q.slice(i, i + 2), 16) / 255); hexCache.set(x, v); return v; }
export const isLight = () => document.documentElement.dataset.theme === 'light';

// Stress ramp: steel heating up. Lightness rises all the way in the dark theme and falls all the way in the light one.
const HOT = ['#33445f', '#6b3b5c', '#b8413f', '#ee7a2f', '#ffb03a', '#ffe08a'].map(hex), INK = ['#c9d3df', '#f0bd6a', '#e7853b', '#c44a2c', '#8a2530', '#4b1230'].map(hex);
export function heat(t) { const R = isLight() ? INK : HOT, x = Math.max(0, Math.min(0.9999, t)) * (R.length - 1), i = Math.floor(x), c = V.mix(R[i], R[i + 1], x - i); return [...c, isLight() ? 0.1 : Math.max(0, t - 0.3) * 0.75]; }
/** Tension blue, compression red, steel when unloaded. f in −1..1 */
export function pushPull(f) { const L = isLight(), n = L ? hex('#b8c2ce') : hex('#5b6f8e'), e = f > 0 ? hex(L ? '#1f62c0' : '#3f97f5') : hex(L ? '#c8401f' : '#ea5848'), k = Math.min(1, Math.abs(f)) ** 0.7; return [...V.mix(n, e, k), L ? 0.1 : k * 0.5]; }

export class Mesh {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, na, nb, nc, ca, cb = ca, cc = ca) { this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); this.c.push(...ca, ...cb, ...cc); }
  quad(a, b, c, d, n, col) { this.tri(a, b, c, n, n, n, col); this.tri(a, c, d, n, n, n, col); }
  tube(a, b, r, c1, c2 = c1, sides = 10, r2 = r) {
    const x = V.unit(V.sub(b, a)), y = V.unit(V.cross(x, Math.abs(x[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0])), z = V.cross(x, y);
    for (let i = 0; i < sides; i++) {
      const t0 = 2 * Math.PI * i / sides, t1 = 2 * Math.PI * (i + 1) / sides, n0 = V.add(V.add([0, 0, 0], y, Math.cos(t0)), z, Math.sin(t0)), n1 = V.add(V.add([0, 0, 0], y, Math.cos(t1)), z, Math.sin(t1));
      const A0 = V.add(a, n0, r), A1 = V.add(a, n1, r), B0 = V.add(b, n0, r2), B1 = V.add(b, n1, r2);
      this.tri(A0, A1, B1, n0, n1, n1, c1, c1, c2); this.tri(A0, B1, B0, n0, n1, n0, c1, c2, c2);
    }
    return this;
  }
  disc(c, n, r, col, sides = 18) { const y = V.unit(V.cross(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0])), z = V.cross(n, y); const at = i => V.add(V.add(c, y, r * Math.cos(2 * Math.PI * i / sides)), z, r * Math.sin(2 * Math.PI * i / sides)); for (let i = 0; i < sides; i++) this.tri(c, at(i), at(i + 1), n, n, n, col); return this; }
  ball(c, r, col, k = 8) { const at = (i, j) => { const a = Math.PI * i / k, b = 2 * Math.PI * j / k; return [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]; }; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], P = q.map(v => V.add(c, v, r)); this.tri(P[0], P[1], P[2], q[0], q[1], q[2], col); this.tri(P[0], P[2], P[3], q[0], q[2], q[3], col); } return this; }
  box(c, hx, hy, hz, col, ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { const at = (x, y, z) => V.add(V.add(V.add(c, ax[0], x * hx), ax[1], y * hy), ax[2], z * hz); const f = (n, q) => this.quad(...q.map(v => at(...v)), n, col), neg = v => v.map(k => -k);
    f(ax[2], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]); f(neg(ax[2]), [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]]); f(ax[0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]); f(neg(ax[0]), [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]); f(ax[1], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]); f(neg(ax[1]), [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]); return this; }
  /** Sweep a closed profile [[y,z],…] along stations {o, y, z, c}. */
  sweep(st, prof, smooth) {
    const P = st.map(q => prof.map(([a, b]) => V.add(V.add(q.o, q.y, a), q.z, b))), m = prof.length;
    for (let k = 0; k < st.length - 1; k++) for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, A = P[k][i], B = P[k][j], C = P[k + 1][j], D = P[k + 1][i];
      let n0, n1; if (smooth) { n0 = V.unit(V.sub(A, st[k].o)); n1 = V.unit(V.sub(B, st[k].o)); } else n0 = n1 = V.unit(V.cross(V.sub(B, A), V.sub(D, A)));
      this.tri(A, B, C, n0, n1, n1, st[k].c, st[k].c, st[k + 1].c); this.tri(A, C, D, n0, n1, n0, st[k].c, st[k + 1].c, st[k + 1].c);
    }
    for (const k of [0, st.length - 1]) { const n = V.unit(V.cross(st[k].y, st[k].z)); for (let i = 1; i < m - 1; i++) this.tri(P[k][0], P[k][i], P[k][i + 1], n, n, n, st[k].c); }
    return this;
  }
  /** Pass the mesh from the last frame to reuse its GPU buffers. */
  done(old = {}) { return Object.assign(old, { pos: new Float32Array(this.p), nor: new Float32Array(this.n), col: new Float32Array(this.c), ver: (old.ver || 0) + 1 }); }
}
