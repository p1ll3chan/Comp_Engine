// A light orthographic 3D view on canvas: orbit, zoom, no library. Z is up.
import { h } from './dom.js';
import { tween, easeOut } from './anim.js';
import { renderMeshes, isLight } from './gl.js';

export class View3D {
  constructor({ locked = false, height = 420, az = -0.9, el = 0.42, label = '3D view' } = {}) {
    this.locked = locked; this.az = locked ? -Math.PI / 2 : az; this.el = locked ? Math.PI / 2 : el; this.home = [this.az, this.el]; this.zoom = 1; this.items = []; this.meshes = []; this.bare = false; this.touched = false;
    this.canvas = h('canvas', { class: 'view3d', style: `height:${height}px`, role: 'img', 'aria-label': label, tabindex: locked ? null : 0 });
    this.el0 = this.canvas;
    const c = this.canvas; let drag = null;
    c.addEventListener('pointerdown', e => { if (this.locked) return; this.touched = true; drag = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (!drag) return; this.az -= (e.clientX - drag[0]) * 0.008; this.el = Math.max(-1.5, Math.min(1.57, this.el + (e.clientY - drag[1]) * 0.008)); drag = [e.clientX, e.clientY]; this.draw(); });
    c.addEventListener('pointerup', () => { drag = null; });
    c.addEventListener('wheel', e => { if (this.noZoom || (!e.ctrlKey && this.locked)) return; e.preventDefault(); this.touched = true; this.zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1); }, { passive: false });
    c.addEventListener('keydown', e => { const k = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (k) { e.preventDefault(); this.az += k[0]; this.el = Math.max(-1.5, Math.min(1.57, this.el + k[1])); this.draw(); } if (e.key === '+') this.zoomBy(1.15); if (e.key === '-') this.zoomBy(1 / 1.15); });
    new ResizeObserver(() => this.draw()).observe(c);
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => this.draw());
    addEventListener('ts-theme', () => this.draw());
  }
  zoomBy(f) { this.zoom = Math.max(0.3, Math.min(8, this.zoom * f)); this.draw(); }
  reset() { [this.az, this.el] = this.home; this.zoom = 1; this.draw(); }
  /** Turn smoothly to a named view. */
  view(az, el) {
    this.touched = true; const a0 = this.az, e0 = this.el, d = Math.atan2(Math.sin(az - a0), Math.cos(az - a0)); this.turn?.();
    this.turn = tween(520, f => { const k = easeOut(f); this.az = a0 + d * k; this.el = e0 + (el - e0) * k; this.draw(); });
  }
  /** items: {t:'line', pts:[[x,y,z]…], color, w, dash} | {t:'dot', p, color, r, label} | {t:'text', p, text} | {t:'arrow', a, b(dir unit), color, text} | {t:'sup', p, kind} */
  set(items, bounds, meshes = []) {
    this.items = items; this.meshes = meshes.filter(Boolean);
    const P = bounds || items.flatMap(i => i.pts || (i.p ? [i.p] : []));
    const r = k => { const v = P.map(p => p[k]); return [Math.min(...v), Math.max(...v)]; };
    this.b = P.length ? [r(0), r(1), r(2)] : [[0, 1], [0, 1], [0, 1]];
    this.c = this.b.map(([a, b]) => (a + b) / 2);
    this.R = Math.hypot(...this.b.map(([a, b]) => b - a)) / 2 || 1;
    this.draw();
  }
  project([x, y, z]) {
    const a = x - this.c[0], b = y - this.c[1], d = z - this.c[2], ca = Math.cos(this.az), sa = Math.sin(this.az), ce = Math.cos(this.el), se = Math.sin(this.el);
    // camera sits at azimuth az, elevation el, looking at the centre
    return [this.cx + (-sa * a + ca * b) * this.k, this.cy - (-se * (ca * a + sa * b) + ce * d) * this.k, ce * (ca * a + sa * b) + se * d];
  }
  draw() {
    const c = this.canvas, w = c.clientWidth, hgt = c.clientHeight; if (!w || !this.b) return;
    const dpr = devicePixelRatio || 1; if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr); if (c.height !== Math.round(hgt * dpr)) c.height = Math.round(hgt * dpr);
    const g = c.getContext('2d'), css = getComputedStyle(c), col = n => css.getPropertyValue('--' + n).trim() || n;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hgt);
    this.cx = w / 2 + (this.ox || 0) * w; this.cy = hgt / 2 + (this.oy || 0) * hgt;
    if (this.locked) { const s = [0, 1].map(k => this.b[k][1] - this.b[k][0] || 1); this.k = Math.min((w - 80) / s[0], (hgt - 70) / s[1]) * this.zoom; }
    else {
      // Fit the box at any turn: its footprint sweeps a circle, so the scale does not breathe while orbiting.
      const s = this.b.map(([p, q]) => q - p), rh = Math.hypot(s[0], s[1]) / 2 || this.R, tall = 2 * rh * Math.abs(Math.sin(this.el)) + s[2] * Math.cos(this.el) || this.R;
      this.k = Math.min(w * (this.fx || 0.37) / rh, hgt * 2 * (this.fy || 0.39) / Math.max(tall, rh * 0.5)) * this.zoom;
    }
    const font = css.getPropertyValue('--mono') || 'monospace'; g.font = `12px ${font}`;
    const line = (pts, color, lw, dash) => { g.strokeStyle = col(color); g.lineWidth = lw; g.setLineDash(dash || []); g.lineJoin = g.lineCap = 'round'; g.beginPath(); pts.forEach((p, i) => { const q = this.project(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.stroke(); g.setLineDash([]); };
    const txt = (t, x, y, color = 'ink', align = 'left') => { g.textAlign = align; g.lineWidth = 3.5; g.strokeStyle = col('sheet'); g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = col(color); g.fillText(t, x, y); g.textAlign = 'left'; };
    if (!this.noGrid) this.grid(line);
    if (this.meshes.length) {
      const pw = c.width, ph = c.height, img = renderMeshes(this.meshes, { az: this.az, el: this.el, c: this.c, kx: this.k * dpr, R: this.R, z0: this.z0 ?? this.b[2][0], ox: (this.ox || 0) * pw, oy: (this.oy || 0) * ph, light: isLight(), shadow: this.shadow }, pw, ph);
      if (img) g.drawImage(img, 0, img.height - ph, pw, ph, 0, 0, w, hgt);
    }
    const mean = i => { const P = i.pts || [i.p]; return P.reduce((s, p) => s + this.project(p)[2], 0) / P.length; };
    const solid = this.items.filter(i => i.t === 'line'); solid.sort((a, b) => (a.layer || 0) - (b.layer || 0) || mean(a) - mean(b));
    for (const i of solid) line(i.pts, i.color, i.w || 2, i.dash);
    for (const i of this.items) {
      if (i.t === 'sup') { const q = this.project(i.p); g.fillStyle = col('muted'); g.strokeStyle = col('sheet'); g.beginPath(); if (i.kind === 'fixed') g.rect(q[0] - 7, q[1] - 7, 14, 14); else if (i.kind === 'pinned') { g.moveTo(q[0], q[1] - 3); g.lineTo(q[0] - 9, q[1] + 11); g.lineTo(q[0] + 9, q[1] + 11); g.closePath(); } else g.arc(q[0], q[1] + 5, 6, 0, 7); g.fill(); }
      if (i.t === 'dot') { const q = this.project(i.p); g.fillStyle = col(i.color || 'ink'); g.strokeStyle = col('sheet'); g.lineWidth = 2; g.beginPath(); g.arc(q[0], q[1], i.r || 4, 0, 7); g.fill(); g.stroke(); if (i.label) txt(i.label, q[0] + 8, q[1] - 7, 'muted'); }
      if (i.t === 'arrow') {
        const q = this.project(i.p), e = this.project(i.p.map((v, k) => v + i.dir[k] * this.R * 0.01)); let dx = e[0] - q[0], dy = e[1] - q[1]; const l = Math.hypot(dx, dy), full = this.R * 0.01 * this.k;
        if (l > full * 0.12) { const len = 46 * Math.min(1, l / full + 0.25); dx /= l; dy /= l; const ax = q[0] - dx * (len + 7), ay = q[1] - dy * (len + 7), bx = q[0] - dx * 7, by = q[1] - dy * 7; g.strokeStyle = g.fillStyle = col('load'); g.lineWidth = 2.4; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx - dx * 5, by - dy * 5); g.stroke(); g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - dx * 10 - dy * 5, by - dy * 10 + dx * 5); g.lineTo(bx - dx * 10 + dy * 5, by - dy * 10 - dx * 5); g.fill(); txt(i.text, ax + 5, ay + (dy > 0 ? -4 : 10), 'load'); }
        else { g.strokeStyle = col('load'); g.lineWidth = 2; g.beginPath(); g.arc(q[0], q[1], 8, 0, 7); g.stroke(); txt(i.text, q[0] + 11, q[1] + 16, 'load'); }
      }
      if (i.t === 'text') { const q = this.project(i.p); txt(i.text, q[0] + (i.dx ?? 0), q[1] + (i.dy ?? -8), i.color || 'ink', 'center'); }
    }
    if (!this.noAxes) this.axes(g, col, txt);
    this.after?.(g, w, hgt);
  }
  grid(line) {
    const [[x0, x1], [y0, y1], [zb]] = this.b, z0 = this.z0 ?? zb, span = Math.max(x1 - x0, y1 - y0) || this.R, raw = span / 6, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 5, 10].map(m => m * p).find(v => v >= raw);
    const a0 = Math.floor(x0 / st - 0.5) * st, a1 = Math.ceil(x1 / st + 0.5) * st, b0 = Math.floor(y0 / st - 0.5) * st, b1 = Math.ceil(y1 / st + 0.5) * st;
    for (let x = a0; x <= a1 + 1e-9; x += st) line([[x, b0, z0], [x, b1, z0]], 'grid', 1);
    for (let y = b0; y <= b1 + 1e-9; y += st) line([[a0, y, z0], [a1, y, z0]], 'grid', 1);
    this.step = st;
  }
  axes(g, col, txt) {
    const o = [46, this.canvas.clientHeight - 40], ca = Math.cos(this.az), sa = Math.sin(this.az), ce = Math.cos(this.el), se = Math.sin(this.el);
    [['X', -sa, se * ca], ['Y', ca, se * sa], ['Z', 0, -ce]].forEach(([n, dx, dy]) => { if (Math.hypot(dx, dy) < 0.1) return; g.strokeStyle = col('muted'); g.lineWidth = 1.5; g.beginPath(); g.moveTo(...o); g.lineTo(o[0] + dx * 26, o[1] + dy * 26); g.stroke(); txt(n, o[0] + dx * 35 - 4, o[1] + dy * 35 + 4, 'muted'); });
  }
}
