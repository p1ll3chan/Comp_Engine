// Solid members for space frames: the real cross-section swept along the deflected axis, coloured by stress.
import { Mesh, V, heat, hex, isLight } from './gl.js';

export function profile(sec, scale = 1) {
  const m = 1e-3 * scale, r = (b, h) => [[-h / 2, -b / 2], [h / 2, -b / 2], [h / 2, b / 2], [-h / 2, b / 2]].map(p => p.map(v => v * m));
  if (sec.shape === 'round' || sec.shape === 'tube') return { p: Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8) * sec.d / 2 * m, Math.sin(i * Math.PI / 8) * sec.d / 2 * m]), smooth: true };
  if (sec.shape === 'ibeam') { const { h, b, t, tf } = sec; return { p: [[-h / 2, -b / 2], [-h / 2, b / 2], [-h / 2 + tf, b / 2], [-h / 2 + tf, t / 2], [h / 2 - tf, t / 2], [h / 2 - tf, b / 2], [h / 2, b / 2], [h / 2, -b / 2], [h / 2 - tf, -b / 2], [h / 2 - tf, -t / 2], [-h / 2 + tf, -t / 2], [-h / 2 + tf, -b / 2]].map(q => q.map(v => v * m)), cap: false }; }
  return { p: r(+sec.b || 50, +sec.h || 50) };
}
export function frameMesh(model, an, k, size, old) {
  const M = new Mesh(), top = Math.max(...an.res.members.map(r => r.peak.vm), 1e-9), P = model.nodes.map(q => [+q.x || 0, +q.y || 0, +q.z || 0]);
  let rj = 0;
  model.els.forEach((e, a) => {
    const r = an.res.members[a], R = an.res.elements[a].R, sec = model.sections.find(s => s.id === e.sec) || model.sections[0], big = Math.max(+sec.d || 0, +sec.b || 0, +sec.h || 0) * 1e-3 || 0.03;
    const sc = Math.max(1, 0.022 * size / big), prof = profile(sec, sc), st = [], n = e.pinned ? 1 : 18;
    if (!e.pinned) rj = Math.max(rj, big * sc * 0.55);
    for (let i = 0; i <= n; i++) {
      const x = r.L * i / n, d = r.disp(x), o = P[e.i].map((v, c) => v + (P[e.j][c] - v) * i / n + d[c] * k);
      const d2 = r.disp(Math.min(r.L, x + r.L * 0.01)), d1 = r.disp(Math.max(0, x - r.L * 0.01));
      const tx = V.unit(R[0].map((v, c) => v * r.L * 0.02 + (d2[c] - d1[c]) * k));
      let z = V.unit(V.cross(tx, R[1])), y = V.cross(z, tx);
      const tw = Math.max(-0.9, Math.min(0.9, (r.d[3] + (r.d[9] - r.d[3]) * i / n) * k));      // show the twist as well
      const c = Math.cos(tw), s = Math.sin(tw), y2 = V.add(V.add([0, 0, 0], y, c), z, s), z2 = V.add(V.add([0, 0, 0], z, c), y, -s);
      st.push({ o, y: y2, z: z2, c: heat(r.vmAt(x).vm / top) });
    }
    M.sweep(st, prof.p, prof.smooth);
  });
  model.nodes.forEach((q, i) => {
    const dark = isLight() ? hex('#5d6b7c') : hex('#8fa3c0');
    if (q.sup) M.box([P[i][0], P[i][1], P[i][2] - 0.012 * size], 0.045 * size, 0.045 * size, 0.012 * size, [...dark, 0]);
  });
  const out = M.done(old); out.minZ = Infinity; for (let i = 2; i < out.pos.length; i += 3) if (out.pos[i] < out.minZ) out.minZ = out.pos[i];
  return out;
}
