import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, caseModel } from '../js/content/cases.js';
import { PRESETS } from '../js/content/models.js';
import { analyse } from '../js/engine/analyse.js';
import { optimise } from '../js/engine/toolpath.js';

const run = (c, m) => c.mode ? optimise(m.gcode, { algorithm: m.algorithm, mode: c.mode, keepOrder: m.keepOrder }) : analyse(m);
for (const c of CASES) {
  test(`case "${c.id}": answers are finite and the starting design is not already a pass`, () => {
    const m = caseModel(c), a = run(c, m);
    for (const q of c.questions) { const v = q.answer(a, m, { optimise }); assert.ok(Number.isFinite(v) && Math.abs(v) > 1e-9, `${q.q} -> ${v}`); }
    if (c.id !== 'nest') assert.ok(c.decide.check(a, m).some(k => !k.ok), 'nothing to decide');
  });
  test(`case "${c.id}": the brief can be met`, () => {
    const m = caseModel(c); c.decide.solution(m);
    for (const k of c.decide.check(run(c, m), m)) assert.ok(k.ok, k.label);
  });
}
for (const k of ['spring', 'bar', 'truss', 'frame2d', 'frame3d']) for (const p of PRESETS[k])
  test(`preset "${p.id}" is in equilibrium`, () => { const a = analyse(p.model); for (const [l, v] of a.balance) assert.ok(Math.abs(v) < 1e-6, `${l} ${v}`); assert.ok(a.res.residual < 1e-9); });
for (const mode of ['2d', '3d']) for (const p of PRESETS['cnc' + mode])
  test(`preset "${p.id}" reorders safely`, () => { const r = optimise(p.model.gcode, { mode }); assert.ok(r.check.same); assert.equal(r.check.lowRapidsAfter, 0); assert.equal(r.prog.warnings.length, 0); });
