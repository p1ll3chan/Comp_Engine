// Motion helpers. Everything here goes still when the reader asks for reduced motion.
import { h, s, store, fmt } from './dom.js';

const mq = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => mq.matches;

/** Call fn(seconds, dt) every frame while el is on the page, on screen and the tab is visible. */
export function loop(el, fn, still = 1) {
  let on = false, seen = false, raf = 0, last = 0, t = 0;
  if (calm()) { requestAnimationFrame(() => fn(still, 0)); return { stop() {} }; }
  const tick = now => {
    raf = 0;
    if (!el.isConnected) { if (seen) io.disconnect(); return; }
    seen = true;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now; t += dt;
    fn(t, dt);
    if (on && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const go = () => { if (!raf && on) { last = 0; raf = requestAnimationFrame(tick); } };
  requestAnimationFrame(() => { if (el.isConnected && !seen) fn(0.9, 0); });      // first frame even when off screen
  const io = new IntersectionObserver(e => { on = e[e.length - 1].isIntersecting; go(); }, { rootMargin: '60px' });
  io.observe(el);
  const vis = () => { if (!el.isConnected && seen) document.removeEventListener('visibilitychange', vis); else go(); };
  document.addEventListener('visibilitychange', vis);
  return { stop() { on = false; io.disconnect(); cancelAnimationFrame(raf); raf = 0; document.removeEventListener('visibilitychange', vis); } };
}

/** One-shot animation: fn(0..1 elapsed fraction). Returns a cancel function. */
export function tween(ms, fn, end) {
  if (calm() || document.hidden) { fn(1); end?.(); return () => {}; }
  let raf, t0;
  const tick = now => { t0 ??= now; const f = Math.min(1, (now - t0) / ms); fn(f); if (f < 1) raf = requestAnimationFrame(tick); else end?.(); };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
export const easeOut = f => 1 - (1 - f) ** 3;
/** Unit step response of a lightly damped spring: how a real structure arrives at its deflection. */
export const ring = (f, cycles = 2.5, damp = 5) => f >= 1 ? 1 : 1 - Math.exp(-damp * f) * Math.cos(2 * Math.PI * cycles * f);

/** Roll a number from its previous value to the new one. */
export function roll(el, from, to, show = fmt) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || Math.abs(from - to) < 1e-9 * Math.max(1, Math.abs(to))) { el.textContent = show(to); return; }
  tween(420, f => { el.textContent = f >= 1 ? show(to) : show(from + (to - from) * easeOut(f), 3); });
}

// ---- grinding sparks ----
let cv, parts = [], running = false;
export function sparks(x, y, n = 70, power = 1) {
  if (calm()) return;
  if (!cv) { cv = h('canvas', { class: 'sparks', 'aria-hidden': 'true' }); document.body.append(cv); }
  const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d;
  for (let i = 0; i < n; i++) { const a = -Math.PI * (0.12 + 0.76 * Math.random()), v = (180 + Math.random() * 620) * power; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.5 + Math.random() * 0.9, t: 0 }); }
  if (running) return; running = true; let last = 0;
  const g = cv.getContext('2d');
  requestAnimationFrame(function tick(now) {
    const dt = Math.min(0.04, last ? (now - last) / 1000 : 0.016); last = now;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight); g.lineCap = 'round';
    parts = parts.filter(p => (p.t += dt) < p.l);
    for (const p of parts) {
      p.vy += 1100 * dt; p.vx *= 0.985; const px = p.x, py = p.y; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y > innerHeight - 4 && p.vy > 0) { p.vy *= -0.35; p.vx *= 0.6; }
      const f = p.t / p.l; g.strokeStyle = f < 0.25 ? '#fff6d6' : f < 0.6 ? '#ffc24b' : '#ea5848'; g.globalAlpha = 1 - f * f; g.lineWidth = 2.2 * (1 - f * 0.6);
      g.beginPath(); g.moveTo(px - p.vx * 0.012, py - p.vy * 0.012); g.lineTo(p.x, p.y); g.stroke();
    }
    g.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(tick); else { running = false; g.clearRect(0, 0, innerWidth, innerHeight); }
  });
}
export function sparksFrom(el, n, p) { const r = el.getBoundingClientRect(); sparks(r.left + Math.min(r.width / 2, 160), r.top + r.height / 2, n, p); }

// ---- progress, shown on a dial gauge ----
export const RANKS = [[0, 'Apprentice'], [3, 'Fitter'], [7, 'Machinist'], [12, 'Design engineer'], [18, 'Chief engineer']];
export function progress(lessons, cases) {
  const q = lessons.filter(l => store.get('quiz.' + l.id, 0) >= 3).length, c = cases.filter(k => store.get('case.' + k.id, null)?.passed).length, n = q + c;
  const rank = [...RANKS].reverse().find(r => n >= r[0]), next = RANKS.find(r => r[0] > n);
  return { n, total: lessons.length + cases.length, q, c, rank: rank[1], next: next ? { name: next[1], left: next[0] - n } : null };
}
export function dial(frac, size = 40, label = '') {
  const a = -135 + 270 * Math.max(0, Math.min(1, frac)), ticks = [];
  for (let i = 0; i <= 20; i++) { const t = (-135 + 13.5 * i - 90) * Math.PI / 180, r = i % 5 ? 40 : 36; ticks.push(s('line', { x1: 50 + r * Math.cos(t), y1: 50 + r * Math.sin(t), x2: 50 + 44 * Math.cos(t), y2: 50 + 44 * Math.sin(t), class: i / 20 <= frac + 1e-9 && frac > 0 ? 'lit' : '' })); }
  const needle = s('g', { class: 'needle', style: 'transform:rotate(-135deg)' }, s('path', { d: 'M48.4 56 L50 14 L51.6 56 Z' }), s('circle', { cx: 50, cy: 50, r: 5 }));
  requestAnimationFrame(() => requestAnimationFrame(() => { needle.style.transform = `rotate(${a}deg)`; }));
  return s('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'dial', role: 'img', 'aria-label': label }, s('circle', { cx: 50, cy: 50, r: 47.5, class: 'bezel' }), ticks, needle);
}
