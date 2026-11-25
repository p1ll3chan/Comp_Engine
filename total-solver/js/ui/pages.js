import { h, fmt, fill, table, store, nextId, secs } from './dom.js';
import { rich, eqn, tex } from './math.js';
import { femBench, KIND_NAMES } from './bench-fem.js';
import { cncBench } from './bench-cnc.js';
import { drawModel } from './draw2d.js';
import { View3D } from './view3d.js';
import { bridge, tile } from './scenes.js';
import { frameMesh } from './solids.js';
import { Stock } from './stock.js';
import { hasGL } from './gl.js';
import { progress, dial, sparksFrom, tween, ring, calm, loop, RANKS } from './anim.js';
import { analyse } from '../engine/analyse.js';
import { optimise, ALGORITHMS } from '../engine/toolpath.js';
import { verification } from '../engine/verify.js';
import { MATERIALS } from '../engine/sections.js';
import { TOOLS, simulate } from '../engine/gcode.js';
import { LESSONS } from '../content/lessons.js';
import { CASES, caseModel } from '../content/cases.js';
import { PRACTICE } from '../content/practice.js';
import { preset, PRESETS } from '../content/models.js';
import * as REF from '../content/reference.js';

export const BENCHES = {
  lines: { title: 'Springs, bars and trusses', from: 'FEAscript', kinds: ['spring', 'bar', 'truss'], does: 'Push and pull. Displacements, forces, stress, thermal stress and buckling.', use: 'Tie rods, bolts, pipes, roof trusses, footbridges' },
  frame2d: { title: 'Beams and plane frames', from: 'PyFEA-2D', kinds: ['frame2d'], does: 'Bending. Moment and shear diagrams, deflection, stress.', use: 'Hoist beams, brackets, portal frames, jibs' },
  frame3d: { title: 'Space frames', from: 'PyFEA-3D', kinds: ['frame3d'], does: 'Six degrees of freedom per node: bending both ways, torsion, von Mises stress.', use: 'Machine stands, cranked arms, tripods, rigs' },
  cnc2d: { title: 'CNC paths, single depth', from: 'cnc-optimizer-2d', mode: '2d', does: 'Reads G-code, simulates it and finds a shorter safe order.', use: 'Drilling patterns, nested sheet parts' },
  cnc3d: { title: 'CNC paths, many depths', from: 'cnc-optimizer-3d', mode: '3d', does: 'Adds clearance height, depth layers and roughing order.', use: 'Pockets, manifolds, mould cavities' },
};
let pending = null;
const openOn = (bench, model) => { pending = { bench, model }; location.hash = 'solve-' + bench; };
const done = { quiz: id => store.get('quiz.' + id, 0), kase: id => store.get('case.' + id, null) };
const tick = ok => ok ? h('span', { class: 'done' }, '✓ done') : null;

// ---------- home ----------
export function home() {
  const path = [['learn-method', 'What a solver does', 'quiz', 'method'], ['learn-lines', 'Springs, bars, trusses', 'quiz', 'lines'], ['case-tierod', 'Case: the tie rod', 'case', 'tierod'], ['learn-frame2d', 'Beams and frames', 'quiz', 'frame2d'], ['case-hoist', 'Case: the hoist beam', 'case', 'hoist'], ['learn-frame3d', 'Space frames', 'quiz', 'frame3d'], ['case-crank', 'Case: the pipe support', 'case', 'crank'], ['learn-cnc2d', 'G-code and routes', 'quiz', 'cnc2d'], ['case-flange', 'Case: the flanges', 'case', 'flange'], ['learn-trust', 'Can you trust it?', 'quiz', 'trust']];
  const ok = ([, , t, id]) => t === 'quiz' ? done.quiz(id) >= 3 : done.kase(id)?.passed;
  const n = path.filter(ok).length, next = path.find(p => !ok(p));
  const pr = progress(LESSONS, CASES);
  return h('div', { class: 'home' },
    h('section', { class: 'hero' }, bridge(), h('div', { class: 'herotext' },
      h('h1', {}, 'See the forces. Fix the part.'),
      h('p', { class: 'lead' }, 'Five engineering solvers for mechanical students. This bridge is being solved right now, every frame. Load it up and watch it work.'),
      h('div', { class: 'row' }, h('a', { class: 'btn primary big', href: '#learn-method' }, 'Start learning'), h('a', { class: 'btn big', href: '#solve-frame2d' }, 'Open a solver')))),
    h('div', { class: 'page' },
      h('section', {}, h('h2', {}, 'Pick a machine'), h('div', { class: 'tiles' }, Object.entries(BENCHES).map(([id, b]) => h('a', { class: 'tile t-' + id, href: '#solve-' + id }, tile(id), h('div', { class: 'tiletext' }, h('h3', {}, b.title), h('p', {}, b.does)))))),
      h('section', {}, h('h2', {}, 'Broken things to fix'), h('p', { class: 'lead' }, 'Real situations that fail as built. Your job is to make them pass.'),
        h('div', { class: 'strip', tabindex: 0, role: 'region', 'aria-label': 'Case studies' }, CASES.map(c => { const f = failing(c), ok = done.kase(c.id)?.passed; return h('a', { class: 'job' + (ok ? ' fixed' : ''), href: '#case-' + c.id }, h('span', { class: 'field' }, c.field), h('h3', {}, c.title), h('p', { class: 'fail' }, ok ? '✓ You fixed this' : f)); }))),
      h('section', {}, h('div', { class: 'pathhead' }, dial(pr.n / pr.total, 120, `${pr.n} of ${pr.total} complete`), h('div', {}, h('h2', {}, pr.rank), h('p', {}, `${pr.q} of ${LESSONS.length} lessons and ${pr.c} of ${CASES.length} case studies complete. `, pr.next ? `${pr.next.left} more to reach ${pr.next.name}.` : 'Top rank reached.'), next ? h('p', {}, 'Next on the route: ', h('a', { href: '#' + next[0] }, next[1])) : null)),
        h('ol', { class: 'track' }, path.map(p => h('li', { class: (ok(p) ? 'ok' : '') + (p === next ? ' now' : '') + (p[2] === 'case' ? ' kase' : '') }, h('a', { href: '#' + p[0] }, h('i', { 'aria-hidden': 'true' }, ok(p) ? '✓' : ''), h('span', {}, p[1])))))),
      h('section', { class: 'cols' }, h('div', {}, h('h2', {}, 'How to run a problem'), h('ol', { class: 'how' }, ['Sketch it. Mark where it is held and where it is pushed.', 'Estimate the answer by hand, even roughly.', 'Open a solver, start from the nearest example and edit the tables, or drag the joints.', 'Look at the deflected shape, then the balance checks, then the numbers.', 'Open Show working to see how the answer was reached.', 'Change one thing to meet the requirement, and predict what will happen first.'].map(t => h('li', {}, t)))),
        h('div', {}, h('h2', {}, 'When it says it cannot solve'), table(['Message', 'Meaning'], [['No supports', 'Nothing is fixed, so the part floats. Tick at least enough to stop it moving and turning.'], ['Mechanism at v3', 'Node 3 can move vertically without resistance. Add a member or a support.'], ['Zero length', 'Two nodes of a member are at the same place.'], ['Cutting move with the spindle stopped', 'Add M3 and a speed before the first cut.']], { caption: 'Messages' })))));
}
const runCase = (c, m) => c.mode ? optimise(m.gcode, { algorithm: m.algorithm, mode: c.mode, keepOrder: m.keepOrder, machine: m.machine }) : analyse(m);
/** The first requirement the design as built does not meet, in the brief's own words. */
function failing(c) { const m = caseModel(c), bad = c.decide.check(runCase(c, m), m).find(q => !q.ok); return bad ? '✗ ' + bad.label : 'Find the best order'; }

// ---------- live figures ----------
export function live(spec, title) {
  if (spec.cnc) return liveCnc(spec);
  const P = Object.fromEntries(spec.sliders.map(q => [q[0], q[4]])), area = h('div', { class: 'drawing' }), read = h('div', { class: 'reads' });
  let view = null, phase = 1, cancel = null;
  const draw = () => {
    const m = spec.model(P), an = analyse(m);
    if (m.kind === 'frame3d') {
      view ||= new View3D({ height: 260, label: title || 'Live model' }); if (!view.canvas.isConnected) area.append(view.canvas);
      const pts = m.nodes.map(n => [n.x, n.y, n.z]), size = Math.max(...[0, 1, 2].map(k => Math.max(...pts.map(p => p[k])) - Math.min(...pts.map(p => p[k])))), k = (an.metrics.maxDisp ? Math.min(0.16 * size / (an.metrics.maxDisp / 1e3), 25) : 0) * phase, it = [], solid = hasGL();
      m.els.forEach((e, a) => { const p = pts[e.i], q = pts[e.j], r = an.res.members[a], c = []; for (let t = 0; t <= 16; t++) { const d = r.disp(r.L * t / 16); c.push(p.map((v, z) => v + (q[z] - v) * t / 16 + d[z] * k)); } it.push({ t: 'line', pts: [p, q], color: 'faint', w: 2, dash: [5, 5], layer: -1 }, ...(solid ? [] : [{ t: 'line', pts: c, color: 'accent', w: 5 }])); });
      m.nodes.forEach((n, i) => { if (n.sup && !solid) it.push({ t: 'sup', p: pts[i], kind: n.sup }); const F = [n.Fx || 0, n.Fy || 0, n.Fz || 0], g = Math.hypot(...F); if (g) it.push({ t: 'arrow', p: pts[i].map((v, z) => v + an.res.u[6 * i + z] * k), dir: F.map(v => v / g), text: `${fmt(g, 3)} kN` }); });
      view.z0 = -size * 0.25 + Math.min(...pts.map(p => p[2])); view.set(it, [...pts, ...pts.map(p => [p[0], p[1], p[2] - size * 0.25])], solid ? [view.mesh = frameMesh(m, an, k, size, view.mesh)] : []);
    } else fill(area, drawModel(m, an, { W: area.clientWidth - 12 || 560, deformed: true, labels: false, diagram: spec.diagram || 'none', scale: 1, phase }));
    fill(read, spec.read(an).map(([l, v, u]) => h('div', {}, h('span', {}, l), h('b', {}, fmt(v, 3), u ? h('small', {}, ' ' + u) : null))));
  };
  const el = h('figure', { class: 'live' }, title ? h('figcaption', {}, title) : null, area, h('div', { class: 'sliders' }, spec.sliders.map(([k, l, lo, hi, v, u, step]) => { const out = h('output', {}, `${fmt(v, 3)} ${u}`); return h('label', {}, h('span', {}, l), h('input', { type: 'range', min: lo, max: hi, step: step || (hi - lo) / 100, value: v, oninput: e => { P[k] = +e.target.value; out.textContent = `${fmt(P[k], 3)} ${u}`; draw(); settle(0.2); } }), out); })), read);
  const settle = a => { cancel?.(); cancel = tween(a > 0.5 ? 1500 : 650, f => { phase = 1 - a * (1 - ring(f)); draw(); }); };
  draw(); let met = false; new IntersectionObserver((e, o) => { if (e[0].isIntersecting && !met) { met = true; o.disconnect(); settle(1); } }, { threshold: 0.4 }).observe(el); let w = 0; new ResizeObserver(() => { if (area.isConnected && area.clientWidth !== w) { w = area.clientWidth; draw(); } }).observe(area);
  return el;
}
function liveCnc(spec) {
  const view = new View3D({ height: 320, az: -1.1, el: 0.75, label: 'Toolpath' }), read = h('div', { class: 'reads' }), g = preset(spec.preset).gcode;
  const sel = h('select', { 'aria-label': 'Method', onchange: () => draw() }, h('option', { value: '' }, 'As written'), Object.entries(ALGORITHMS).filter(([k]) => k !== 'layer' || spec.cnc === '3d').map(([k, a]) => h('option', { value: k }, a.name)));
  let run = null;
  function draw() {
    const r = optimise(g, { algorithm: sel.value || 'greedy', mode: spec.cnc }), p = sel.value ? r.optProg : r.prog;
    const st = hasGL() ? new Stock(p, r.prog, 120) : null, lines = (p.moves.map(m => ({ t: 'line', pts: (m.arc ? m.arc.pts : [m.from, m.to]).map(q => [q.x, q.y, q.z]), color: m.kind === 'cut' ? 'cut' : 'rapid', w: m.kind === 'cut' ? 4 : 1.6, dash: m.kind === 'cut' ? null : [5, 4] })).concat(r.feats.map(f => ({ t: 'dot', p: [f.start.x, f.start.y, f.zMin], r: 4, color: 'cut' }))));
    if (st) { let f = calm() ? 1 : 0, spin = 0; view.noGrid = true; view.fx = 0.45; view.fy = 0.44; const rapids = p.moves.filter(m => m.kind === 'rapid').map(m => ({ t: 'line', pts: [m.from, m.to].map(q => [q.x, q.y, q.z]), color: 'rapid', w: 1.4, dash: [5, 4] })); const paint = () => { st.carveTo(f); view.set(rapids, [...st.bounds(), [st.x0, st.y0, r.safeZ]], [st.mesh, f < 1 ? st.tool(spin) : null]); }; paint(); run?.stop(); run = loop(view.canvas, (t, dt) => { if (f >= 1) return; f = Math.min(1, f + dt / 9); spin += dt * 30; paint(); }); } else view.set(lines);
    const s = sel.value ? r.after : r.before;
    fill(read, [['Link distance', sel.value ? r.newLink : r.baseLink, 'mm'], ['Cycle time', s.total, 's'], ['Time spent cutting', s.efficiency * 100, '%']].map(([l, v, u]) => h('div', {}, h('span', {}, l), h('b', {}, fmt(v, 4), h('small', {}, ' ' + u)))));
  }
  draw();
  return h('figure', { class: 'live' }, h('div', { class: 'drawing' }, view.canvas), h('div', { class: 'sliders' }, h('label', { class: 'inline' }, 'Route ', sel)), read);
}

// ---------- solvers ----------
export function solver(id) {
  const b = BENCHES[id]; if (!b) return notFound();
  const take = pending?.bench === id ? pending.model : null; pending = null;
  const bench = b.mode ? cncBench({ mode: b.mode, storageKey: id }) : femBench({ kinds: b.kinds, storageKey: id });
  if (take) bench.load(take);
  return h('div', { class: 'page wide' }, h('header', { class: 'pagehead' }, h('div', {}, h('h1', {}, b.title), h('p', {}, b.does)), h('nav', { class: 'links', 'aria-label': 'About this solver' }, h('a', { href: '#learn-' + id }, 'Lesson'), CASES.filter(c => c.bench === id).map(c => h('a', { href: '#case-' + c.id }, c.title)))), bench.el);
}

// ---------- learn ----------
export function learn() {
  return h('div', { class: 'page' }, h('h1', {}, 'Lessons'), h('p', { class: 'lead' }, 'Short, with live figures. Each ends with three questions. Read them in order if the subject is new.'),
    h('ol', { class: 'cards' }, LESSONS.map(l => h('li', {}, h('h2', {}, h('a', { href: '#learn-' + l.id }, l.title)), h('p', {}, l.goal), h('p', { class: 'small' }, `${l.minutes} min`, ' ', tick(done.quiz(l.id) >= 3))))));
}
export function lesson(id) {
  const l = LESSONS.find(q => q.id === id); if (!l) return notFound();
  const k = LESSONS.indexOf(l), nx = LESSONS[k + 1];
  return h('article', { class: 'page lesson' }, h('p', { class: 'crumb' }, h('a', { href: '#learn' }, 'Lessons'), ` / ${k + 1} of ${LESSONS.length}`), h('h1', {}, l.title), h('p', { class: 'lead' }, l.goal),
    l.blocks.map(block), h('h2', {}, 'Check yourself'), quiz(l),
    h('nav', { class: 'nextprev', 'aria-label': 'Lessons' }, h('a', { class: 'btn', href: '#solve-' + l.bench }, 'Open the solver'), nx ? h('a', { class: 'btn primary', href: '#learn-' + nx.id }, `Next: ${nx.title}`) : h('a', { class: 'btn primary', href: '#cases' }, 'Go to the case studies')));
}
function block(b) {
  if (typeof b === 'string') return h('p', {}, rich(b));
  if (b.h) return h('h2', {}, b.h);
  if (b.eq) return eqn(b.eq);
  if (b.list) return h(b.ordered ? 'ol' : 'ul', {}, b.list.map(t => h('li', {}, rich(t))));
  if (b.note) return h('div', { class: 'note' }, rich(b.note));
  if (b.live) return live(b.live);
  if (b.try) return h('p', { class: 'try' }, h('a', { href: '#' + b.try.to }, b.try.text));
  if (b.table) return table(b.table.head, b.table.rows, { caption: 'Table' });
  return null;
}
function quiz(l) {
  const right = new Set(), score = h('p', { class: 'small', role: 'status' });
  return h('div', { class: 'quiz' }, l.quiz.map((q, n) => {
    const order = q.a.map((_, i) => i).sort((a, b) => ((a * 7 + n * 5 + l.id.length) % 3) - ((b * 7 + n * 5 + l.id.length) % 3)), msg = h('p', { class: 'fb', role: 'status' }), name = nextId('q');
    return h('fieldset', {}, h('legend', {}, rich(q.q)), order.map(i => h('label', {}, h('input', { type: 'radio', name, onchange: () => { const ok = i === 0; msg.className = 'fb ' + (ok ? 'ok' : 'no'); msg.textContent = (ok ? '✓ Right. ' : '✗ Not that one. ') + (ok ? q.why : 'Think it through and try another.'); if (ok) { if (!right.has(n)) sparksFrom(msg.parentElement, 36, 0.7); right.add(n); } else right.delete(n); score.textContent = `${right.size} of ${l.quiz.length} right`; if (right.size > done.quiz(l.id)) store.set('quiz.' + l.id, right.size); } }), h('span', {}, rich(q.a[i])))), msg);
  }), score);
}

// ---------- cases ----------
export function cases() {
  return h('div', { class: 'page' }, h('h1', {}, 'Case studies'), h('p', { class: 'lead' }, 'Each starts with something that is not working. Estimate, model, answer, then change the design until it meets the brief.'),
    Object.entries(BENCHES).map(([id, b]) => h('section', {}, h('h2', {}, b.title), h('ul', { class: 'caselist' }, CASES.filter(c => c.bench === id).map(c => { const p = done.kase(c.id); return h('li', {}, h('a', { href: '#case-' + c.id }, c.title), h('span', { class: 'small' }, `${c.field}, ${c.minutes} min`), p?.passed ? tick(true) : p?.ans ? h('span', { class: 'small' }, `${p.ans} of 3 answered`) : null); })))));
}
export function caseStudy(id) {
  const c = CASES.find(q => q.id === id); if (!c) return notFound();
  const orig = caseModel(c), base = runCase(c, orig), state = { ans: new Set(), passed: !!done.kase(id)?.passed };
  const save = () => store.set('case.' + id, { ans: Math.max(state.ans.size, done.kase(id)?.ans || 0), passed: state.passed });
  const verdict = h('div', { class: 'verdict', role: 'status' }), debrief = h('div', { class: 'note', hidden: !state.passed }, h('b', {}, 'What this teaches'), h('p', {}, c.debrief));
  const hudList = h('ul'), hud = h('aside', { class: 'mission', 'aria-label': 'Design checks' }, h('b', {}, 'Brief'), hudList); let lastPass = null;
  const onResult = (a, m, err) => {
    if (!a) return fill(verdict, h('p', {}, err || 'Fix the model to see the checks.'));
    let list; try { list = c.decide.check(a, m); } catch { list = [{ ok: false, label: 'The model no longer matches the brief.' }]; }
    const pass = list.every(q => q.ok);
    if (pass && !state.passed) { state.passed = true; save(); debrief.hidden = false; }
    if (pass && lastPass === false) sparksFrom(hud, 170, 1.15); lastPass = pass;
    fill(hudList, list.map(q => h('li', { class: q.ok ? 'ok' : 'no' }, h('span', { 'aria-hidden': 'true' }, q.ok ? '✓' : '✗'), ' ', q.label)), h('li', { class: 'sum' + (pass ? ' ok' : '') }, pass ? 'Brief met' : `${list.filter(q => q.ok).length} of ${list.length}`));
    fill(verdict, h('ul', { class: 'checks' }, list.map(q => h('li', { class: q.ok ? 'ok' : 'no' }, h('span', { 'aria-hidden': 'true' }, q.ok ? '✓' : '✗'), ' ', q.label))), h('p', { class: pass ? 'fb ok' : 'fb' }, pass ? '✓ The design meets the brief.' : 'Not met yet. Change the model above; this updates as you work.'));
  };
  const bench = c.mode ? cncBench({ mode: c.mode, model: orig, compact: true, onResult }) : femBench({ kinds: c.kinds, model: orig, compact: true, onResult });
  const st = (n, t, ...k) => h('section', { class: 'stage' }, h('h2', {}, h('span', { class: 'stepno' }, n), t), k);
  return h('article', { class: 'page wide case' }, h('p', { class: 'crumb' }, h('a', { href: '#cases' }, 'Case studies'), ` / ${c.field}`), h('h1', {}, c.title),
    st(1, 'The situation', h('div', { class: 'cols' }, h('div', {}, c.story.map(t => h('p', {}, t))), h('dl', { class: 'given' }, c.given.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))))),
    st(2, 'Estimate by hand', h('p', {}, 'Work it out on paper first. Open this to compare.'), h('details', { class: 'fold' }, h('summary', {}, 'Show the estimate'), c.hand.map(([t, e]) => [h('p', {}, t), e ? eqn(e) : null]))),
    st(3, 'Run the model', h('p', {}, 'The design as built is loaded. Questions in step 4 are about this original, whatever you change here.'), bench.el),
    st(4, 'Answer from the results', h('p', {}, `Two or three significant figures are enough.`), c.questions.map((q, i) => ask(q, () => q.answer(base, orig, { optimise }), ok => { if (ok) { if (!state.ans.has(i)) sparksFrom(document.activeElement || document.body, 40, 0.7); state.ans.add(i); save(); } }))),
    st(5, 'Improve the design', h('p', {}, c.decide.prompt), h('p', {}, 'Edit the model in step 3. These checks follow it:'), verdict, debrief), hud);
}
function ask(q, get, on) {
  const id = nextId('a'), msg = h('p', { class: 'fb', role: 'status' }), inp = h('input', { id, class: 'num', type: 'text', inputmode: 'decimal', autocomplete: 'off' });
  let tries = 0;
  const check = () => { const v = Number(inp.value.trim().replace(',', '.').replace('−', '-')); if (!inp.value.trim() || !Number.isFinite(v)) { msg.className = 'fb no'; msg.textContent = 'Enter a number.'; return; }
    const t = get(), ok = Math.abs(Math.abs(v) - Math.abs(t)) <= (q.tol || 0.02) * Math.abs(t) + 1e-9; tries++;
    msg.className = 'fb ' + (ok ? 'ok' : 'no'); const near10 = [1e3, 1e-3, 10, 0.1, 1e6, 1e-6].some(k => Math.abs(Math.abs(v) * k - Math.abs(t)) <= 0.02 * Math.abs(t));
    fill(msg, ok ? `✓ ${fmt(t)} ${q.unit}. ${q.why || ''}` : near10 ? '✗ The digits are right but the power of ten is not. Check your units.' : `✗ Not within 2 %. ${q.hint || ''}`, !ok && tries > 1 ? h('button', { type: 'button', class: 'btn sm', onclick: () => { msg.className = 'fb'; fill(msg, `Answer: ${fmt(t)} ${q.unit}. ${q.why || ''}`); } }, 'Show answer') : null); on?.(ok); };
  return h('form', { class: 'ask', onsubmit: e => { e.preventDefault(); check(); } }, h('label', { for: id }, rich(q.q)), h('div', { class: 'row' }, inp, q.unit ? h('span', {}, q.unit) : null, h('button', { class: 'btn' }, 'Check')), msg);
}

// ---------- practice ----------
export function practice() {
  let filter = 'all', streak = 0; const box = h('div', { class: 'practice' }), list = h('div', { class: 'seg', role: 'group', 'aria-label': 'Topic' }), tally = h('p', { class: 'small', role: 'status' });
  const say = () => { tally.textContent = `${store.get('prac', 0)} solved in total${streak > 1 ? `, ${streak} in a row` : ''}`; };
  const next = () => { const pool = PRACTICE.filter(p => filter === 'all' || p.bench === filter); show(pool[Math.floor(Math.random() * pool.length)]); };
  function show(P) {
    const m = P.make(Math.random); let counted = false;
    fill(box, h('div', { class: 'problem' }, h('p', { class: 'small' }, `${BENCHES[P.bench].title}, level ${P.level} of 3`), h('h2', {}, P.title), ask({ q: m.text, unit: m.unit, hint: 'Open the steps if you are stuck.' }, () => m.answer, ok => { if (ok && !counted) { counted = true; sparksFrom(box, 60, 0.8); streak++; store.set('prac', store.get('prac', 0) + 1); } else if (!ok) streak = 0; say(); }),
      h('details', { class: 'fold' }, h('summary', {}, 'Show the steps'), m.steps.map(t => /[\\=]/.test(t) ? eqn(t) : h('p', {}, t))),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: next }, 'Next problem'), h('button', { type: 'button', class: 'btn', onclick: () => show(P) }, 'Same problem, new numbers'), m.model ? h('button', { type: 'button', class: 'btn', onclick: () => openOn(P.bench, m.model) }, 'Open it in the solver') : null)));
  }
  const tabs = () => fill(list, [['all', 'All'], ...Object.entries(BENCHES).map(([k, b]) => [k, b.title])].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(filter === k), onclick: () => { filter = k; tabs(); next(); } }, l)));
  tabs(); say(); next();
  return h('div', { class: 'page' }, h('h1', {}, 'Practice'), h('p', { class: 'lead' }, `${PRACTICE.length} kinds of problem with new numbers every time. Answers within 2 % are accepted.`), list, tally, box,
    h('section', {}, h('h2', {}, 'Choose a problem'), h('ul', { class: 'chooser' }, PRACTICE.map(p => h('li', {}, h('button', { type: 'button', class: 'btn sm', onclick: () => { show(p); box.scrollIntoView({ block: 'center' }); } }, p.title))))));
}

// ---------- reference ----------
export function reference() {
  const sec = (t, ...k) => h('section', {}, h('h2', {}, t), k), defs = (rows, cap) => table(['', ''], rows, { caption: cap, cls: 'defs' });
  return h('div', { class: 'page' }, h('h1', {}, 'Reference'),
    sec('Formulas', h('div', { class: 'formulas' }, REF.FORMULAS.map(([t, f]) => h('div', {}, h('h3', {}, t), h('dl', {}, f.map(([l, e]) => h('div', {}, h('dt', {}, l), h('dd', {}, tex(e)))))))), h('p', { class: 'small' }, 'L length, A area, E modulus, I second moment, c distance to the outside of the section, w load per length, N spindle speed, z teeth, D tool diameter.')),
    sec('Section properties', table(['Shape', 'A', 'I (strong)', 'J'], REF.SECTIONS.map(([n, ...e]) => [n, ...e.map(q => tex(q))]), { caption: 'Section properties' })),
    sec('Materials', table(['Material', 'E (GPa)', 'G (GPa)', 'Yield (MPa)', 'Density (kg/m³)', 'α (10⁻⁶/°C)'], Object.values(MATERIALS).map(m => [m.name, m.E, m.G, m.fy, m.rho, m.alpha]), { caption: 'Materials' }), h('p', { class: 'small' }, 'Typical handbook values for learning. For timber the yield column is bending strength.')),
    sec('Units', defs(REF.UNITS, 'Units')), sec('Sign conventions', defs(REF.SIGNS, 'Signs')),
    sec('G-code understood here', defs(REF.GCODES, 'G-code')), sec('Tool table', table(['Tool', 'Type', 'Diameter (mm)', 'Teeth'], Object.entries(TOOLS).map(([k, t]) => [`T${k}`, t.type, t.d, t.flutes]), { caption: 'Tools' })),
    sec('Glossary', defs(REF.GLOSSARY, 'Glossary')));
}

// ---------- verification ----------
const sci = v => fmt(v * 1e15, 2) === '0' ? '0' : `${fmt(+v.toExponential(1).split('e')[0])}×10${[...v.toExponential(1).split('e')[1].replace('+', '')].map(c => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]).join('')}`;
export function verify() {
  const t0 = performance.now(), rows = verification(), ms = performance.now() - t0, worst = Math.max(...rows.map(r => r.error));
  return h('div', { class: 'page' }, h('h1', {}, 'Verification'), h('p', { class: 'lead' }, `${rows.length} problems with known answers, solved just now in ${fmt(ms, 3)} ms. Largest relative difference: ${sci(worst)}.`),
    h('p', {}, 'The expected column comes from the formula on the right, worked out separately from the solver. Agreement here shows that the method is coded correctly. It does not show that your model is right.'),
    Object.entries(BENCHES).map(([id, b]) => h('section', {}, h('h2', {}, b.title), table(['Problem', 'Solver', 'Expected', 'Unit', 'Difference', 'Expected from'], rows.filter(r => r.solver === id).map(r => [r.name, r.computed, r.exact, r.unit, h('span', { class: r.error < 1e-6 ? 'oktxt' : 'badtxt' }, `${r.error < 1e-6 ? '✓' : '✗'} ${r.error === 0 ? 'none' : sci(r.error)}`), r.formula]), { caption: b.title }))),
    h('section', {}, h('h2', {}, 'What changed from the earlier prototypes'), table(['Prototype', 'Problem found', 'Now'], [['PyFEA-2D', 'Two DOFs per node rotated with a 2×2 matrix. A vertical column shortened 100 times too much under 10 kN.', 'Three DOFs per node with axial stiffness'], ['PyFEA-2D', 'Outer-fibre distance taken as √(12 I)/2. Stress about 7 times too low for a 100 × 200 bar.', 'Taken from the actual section'], ['PyFEA-2D and 3D web pages', 'Showed formulas with scaling factors and an accuracy figure that could not fall below 99.9 % or 95 %.', 'The real solver runs in the page'], ['FEAscript', 'Kept a member’s old length after its node moved. Supports added as 10²⁰ springs.', 'Geometry recomputed, supports eliminated'], ['CNC optimisers', 'Reordered single cut points, so a rectangle lost a side. Linked cuts with rapids at cutting depth.', 'Whole features reordered, links at the clearance plane, every cut checked'], ['CNC optimisers', 'Missed tool changes, modal moves and long arcs. Ignored acceleration.', 'All interpreted and timed']], { caption: 'Changes' })));
}
export const notFound = () => h('div', { class: 'page' }, h('h1', {}, 'That page does not exist'), h('p', {}, h('a', { href: '#home' }, 'Go to the start page')));
