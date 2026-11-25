// Cross-sections and materials. Dimensions in mm, results in SI (m², m⁴, m³).
// PyFEA-2D guessed the extreme-fibre distance as c = √(12 I)/2, which is not even a length.
// Here c always comes from the real shape.

const mm = 1e-3;
export const SHAPES = {
  round: { name: 'Solid round', dims: { d: 'Diameter d' } },
  tube: { name: 'Round tube', dims: { d: 'Outer dia. d', t: 'Wall t' } },
  rect: { name: 'Rectangle', dims: { b: 'Width b', h: 'Depth h' } },
  box: { name: 'Box', dims: { b: 'Width b', h: 'Depth h', t: 'Wall t' } },
  ibeam: { name: 'I-beam', dims: { b: 'Flange b', h: 'Depth h', t: 'Web t', tf: 'Flange tf' } },
};

/**
 * Iz: bending in the plane of depth h (the strong direction when h > b).
 * Iy: bending in the plane of width b. J: torsion constant. Wt: τ_max = T / Wt.
 */
export function sectionProps(s) {
  const v = k => {
    const x = Number(s[k]);
    if (!(x > 0)) throw new Error(`Section ${s.name || ''}: ${SHAPES[s.shape].dims[k] || k} must be greater than zero.`);
    return x * mm;
  };
  const bad = msg => { throw new Error(`Section ${s.name || ''}: ${msg}`); };
  switch (s.shape) {
    case 'round': {
      const d = v('d'), I = Math.PI * d ** 4 / 64;
      return { A: Math.PI * d * d / 4, Iz: I, Iy: I, J: 2 * I, Wt: Math.PI * d ** 3 / 16, cy: d / 2, cz: d / 2, round: true };
    }
    case 'tube': {
      const d = v('d'), t = v('t'), di = d - 2 * t;
      if (di <= 0) bad('wall is thicker than the radius.');
      const I = Math.PI * (d ** 4 - di ** 4) / 64;
      return { A: Math.PI * (d * d - di * di) / 4, Iz: I, Iy: I, J: 2 * I, Wt: 4 * I / d, cy: d / 2, cz: d / 2, round: true };
    }
    case 'rect': {
      const b = v('b'), h = v('h'), a = Math.max(b, h), c = Math.min(b, h);
      return { A: b * h, Iz: b * h ** 3 / 12, Iy: h * b ** 3 / 12,
        J: a * c ** 3 * (1 / 3 - 0.21 * (c / a) * (1 - c ** 4 / (12 * a ** 4))),
        Wt: a * a * c * c / (3 * a + 1.8 * c), cy: h / 2, cz: b / 2 };
    }
    case 'box': {
      const b = v('b'), h = v('h'), t = v('t'), bi = b - 2 * t, hi = h - 2 * t;
      if (bi <= 0 || hi <= 0) bad('wall is too thick for the outside dimensions.');
      const Am = (b - t) * (h - t);
      return { A: b * h - bi * hi, Iz: (b * h ** 3 - bi * hi ** 3) / 12, Iy: (h * b ** 3 - hi * bi ** 3) / 12,
        J: 2 * t * Am * Am / (b + h - 2 * t), Wt: 2 * Am * t, cy: h / 2, cz: b / 2 };
    }
    case 'ibeam': {
      const b = v('b'), h = v('h'), t = v('t'), tf = v('tf'), hw = h - 2 * tf;
      if (hw <= 0 || t > b) bad('flanges or web do not fit inside the outside dimensions.');
      const J = (2 * b * tf ** 3 + hw * t ** 3) / 3;
      return { A: 2 * b * tf + hw * t, Iz: (b * h ** 3 - (b - t) * hw ** 3) / 12, Iy: (2 * tf * b ** 3 + hw * t ** 3) / 12,
        J, Wt: J / Math.max(tf, t), cy: h / 2, cz: b / 2 };
    }
    default: throw new Error(`Unknown section shape "${s.shape}".`);
  }
}

// E, G in GPa · fy in MPa · rho in kg/m³ · alpha in 1e-6/°C. Typical handbook values.
export const MATERIALS = {
  steel: { name: 'Mild steel (Fe 250)', E: 200, G: 77, fy: 250, rho: 7850, alpha: 12 },
  s355: { name: 'Structural steel S355', E: 210, G: 81, fy: 355, rho: 7850, alpha: 12 },
  ss304: { name: 'Stainless steel 304', E: 193, G: 75, fy: 215, rho: 8000, alpha: 17.3 },
  al6061: { name: 'Aluminium 6061-T6', E: 69, G: 26, fy: 276, rho: 2700, alpha: 23.6 },
  brass: { name: 'Brass (C360)', E: 100, G: 37, fy: 200, rho: 8500, alpha: 20.5 },
  ti64: { name: 'Titanium Ti-6Al-4V', E: 114, G: 44, fy: 880, rho: 4430, alpha: 8.6 },
  timber: { name: 'Timber C24 (along grain)', E: 11, G: 0.69, fy: 24, rho: 420, alpha: 5 },
};
