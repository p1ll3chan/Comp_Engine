// Real-world case studies. Every answer is computed from the model when the page opens, and the final
// design check runs on whatever the student has on the bench. `solution` is one acceptable design;
// the tests use it to prove each brief can be met.
import { preset } from './models.js';

const le = (label, v, lim, unit, d = 2) => ({ label: `${label} ${v.toFixed(d)} ${unit}, limit ${lim} ${unit}`.replace(/ +,/g, ','), ok: v <= lim });
const ge = (label, v, lim) => ({ label: `${label} ${Number.isFinite(v) ? v.toFixed(2) : '∞'}, required ${lim}`, ok: v >= lim });

export const CASES = [
  {
    id: 'buffer', bench: 'lines', kinds: ['spring'], model: 'buffer', title: 'Stopping crates at the end of a conveyor', field: 'Materials handling', minutes: 20,
    story: ['A roller conveyor ends at a steel post. Crates push against a bumper plate with a steady 900 N. The bumper is carried by one spring in front (120 N/mm), which bears on a carriage held off the post by two springs side by side (40 N/mm each).',
      'The gap behind the bumper is only 20 mm. Packers have complained that the bumper sometimes hits the carriage hard.'],
    given: [['Steady push', '900 N'], ['Front spring', '120 N/mm'], ['Rear springs', '2 × 40 N/mm, side by side'], ['Travel available', '20 mm'], ['Springs in stock', 'up to 150 N/mm']],
    hand: [['Two springs side by side share the load, so their stiffnesses add.', 'k_{rear} = 40 + 40 = 80 \\text{ N/mm}'], ['In series each spring carries the full 900 N, so the stretches add.', '\\delta = \\frac{900}{80} + \\frac{900}{120} = 11.25 + 7.5 = 18.75 \\text{ mm}']],
    questions: [
      { q: 'How far does the bumper (node 3) move? Give the size of the movement.', unit: 'mm', answer: a => Math.abs(a.res.u[2]), hint: 'Read the last node in the Nodes table.', why: 'It matches the hand calculation, because series and parallel rules are what assembling K does for you.' },
      { q: 'What force does each rear spring carry?', unit: 'N', answer: a => Math.abs(a.res.forces[0]), hint: 'The two rear springs are equal, so they share 900 N equally.', why: 'Equal stiffness and equal movement means equal force. If one were stiffer it would take more.' },
      { q: 'What fraction of the total movement happens in the rear springs?', unit: '%', answer: a => a.res.u[1] / a.res.u[2] * 100, hint: 'Compare node 2 with node 3.', why: 'The softest part of a series chain does most of the moving. To stiffen the assembly, stiffen the softest part first.' },
    ],
    decide: { prompt: 'The static movement must be 12 mm or less so that there is room for impact. Change the spring rates (none above 150 N/mm) or add springs, and pass the check.', check: (a, m) => [le('Bumper movement', Math.abs(a.res.u[2]), 12, 'mm'), { label: 'No spring stiffer than 150 N/mm', ok: m.els.every(e => e.k <= 150) }, { label: 'Load still 900 N', ok: m.nodes.reduce((s, n) => s + (+n.F || 0), 0) === -900 }],
      solution: m => { m.els[0].k = m.els[1].k = 80; m.els[2].k = 150; } },
    debrief: 'Doubling the front spring alone would only remove 3.75 mm. Doubling the rear pair removes 5.6 mm. Engineers find the softest element in the load path before spending money anywhere else.',
  },
  {
    id: 'tierod', bench: 'lines', kinds: ['bar'], model: 'tierod', title: 'A press tie rod that keeps snapping', field: 'Machine maintenance', minutes: 25,
    story: ['A small hydraulic press is held together by steel tie rods. Each carries 85 kN. The rod is 40 mm in diameter along its middle 440 mm, but turned down to 25 mm at both ends, 80 mm each, for the nuts.',
      'Two rods have broken at the turned-down part in a year. The plant wants a factor of safety of at least 2 on yield.'],
    given: [['Force per rod', '85 kN'], ['Ends', '25 mm diameter, 490.9 mm², 80 mm long each'], ['Middle', '40 mm diameter, 1256.6 mm², 440 mm long'], ['Material', 'Mild steel, E = 200 GPa, yield 250 MPa'], ['Stretch allowed', '0.25 mm']],
    hand: [['The same 85 kN passes through every cross-section, so stress depends only on area.', '\\sigma = \\frac{F}{A} = \\frac{85000}{490.9} = 173 \\text{ MPa}'], ['The stretch of each length adds up.', '\\delta = \\frac{F}{E} \\sum \\frac{L_i}{A_i} = \\frac{85000}{200000} (\\frac{160}{490.9} + \\frac{440}{1256.6}) = 0.287 \\text{ mm}']],
    questions: [
      { q: 'What is the factor of safety on yield as built?', unit: '', answer: a => a.metrics.fos, hint: 'Yield strength divided by the largest stress.', why: 'It is below 2 before allowing for the thread, which raises the local stress further.' },
      { q: 'What is the total stretch of the rod?', unit: 'mm', answer: a => a.res.u[3] * 1e3, hint: 'Displacement of the last node.', why: 'The two short ends cause almost half of the stretch although they are a quarter of the length.' },
      { q: 'What is the stress in the middle of the rod?', unit: 'MPa', answer: a => a.res.stress[1] / 1e6, hint: 'Bar 2 in the table.', why: 'The middle is barely working. Material there is wasted while the ends are overloaded.' },
    ],
    decide: { prompt: 'Change the areas so the factor of safety is at least 2, the stretch is 0.25 mm or less and each rod weighs no more than 5.5 kg.', check: a => [ge('Factor of safety', a.metrics.fos, 2), le('Stretch', Math.abs(a.metrics.maxDisp), 0.25, 'mm', 3), le('Mass', a.metrics.mass, 5.5, 'kg'), { label: 'Load still 85 kN', ok: Math.abs(a.res.applied.reduce((s, v) => s + v, 0) - 85e3) < 1 }],
      solution: m => { m.els[0].A = m.els[2].A = 706.9; } },
    debrief: 'A 30 mm end fixes it. The model has no stress concentration: a thread root multiplies the nominal stress by roughly 2 to 3 under repeated loading, which is why the real rods failed at 173 MPa. FEM with bar elements tells you the nominal stress only.',
  },
  {
    id: 'footbridge', bench: 'lines', kinds: ['truss'], model: 'footbridge', title: 'A footbridge over an irrigation canal', field: 'Structures', minutes: 35,
    story: ['A village needs a 12 m footbridge. Two steel Pratt trusses side by side carry the deck. Each truss takes 10 kN at every interior bottom joint from people and deck.',
      'The fabricator proposed 60.3 × 3 tube for the top chord and 48.3 × 3 for everything else. You are asked to check it.'],
    given: [['Span', '12 m, six panels of 2 m'], ['Depth', '1.5 m'], ['Load', '10 kN at each of 5 joints'], ['Steel', 'E = 200 GPa, yield 250 MPa'], ['Required', 'FoS 2.5 on yield and on buckling'], ['Deflection limit', 'span/500 = 24 mm']],
    hand: [['By symmetry each support takes half the load.', 'R = \\frac{5 \\times 10}{2} = 25 \\text{ kN}'], ['Cut the truss at midspan and take moments about the bottom centre joint. The top chord force times the depth balances the bending moment.', 'F_{top} = \\frac{25 \\times 6 - 10 \\times 4 - 10 \\times 2}{1.5} = 60 \\text{ kN (compression)}'], ['A pinned strut buckles at the Euler load.', 'P_{cr} = \\frac{\\pi^2 E I}{L^2}']],
    questions: [
      { q: 'What is the largest compression force in any member?', unit: 'kN', answer: a => a.metrics.maxCompression, hint: 'Look at the top chord near midspan.', why: 'It equals the 60 kN from the method of sections. The solver and the hand method must agree for a statically determinate truss.' },
      { q: 'What is the lowest factor of safety against buckling?', unit: '', answer: a => a.metrics.bucklingFos, hint: 'FoS buckling column in the Members table.', why: 'It is lower than the yield figure. Slender compression members fail by bowing sideways long before the steel yields.' },
      { q: 'How far does the bridge sag at its worst joint?', unit: 'mm', answer: a => a.metrics.maxDisp, hint: 'Largest joint movement in the summary.', why: 'This passes the 24 mm limit, so stiffness is not the problem here. Strength and stability are.' },
    ],
    decide: { prompt: 'Change the sections so both factors of safety reach 2.5 and the truss weighs no more than 200 kg.', check: a => [ge('Yield factor of safety', a.metrics.yieldFos, 2.5), ge('Buckling factor of safety', a.metrics.bucklingFos, 2.5), le('Mass', a.metrics.mass, 200, 'kg', 1), le('Sag', a.metrics.maxDisp, 24, 'mm', 1)],
      solution: m => { m.sections[0].d = 76.1; m.sections[1].d = 60.3; } },
    debrief: 'Moving the same steel further from the centre (larger diameter, same wall) raises I much faster than weight. A bigger tube beats a thicker tube for a strut. A real bridge also needs the top chord held sideways, joint checks and a dynamic check for walking.',
  },
  {
    id: 'hoist', bench: 'frame2d', kinds: ['frame2d'], model: 'hoist', title: 'A 2.5 tonne hoist beam for the workshop', field: 'Lifting equipment', minutes: 30,
    story: ['The workshop wants to hang a 2.5 tonne chain hoist from an I-beam spanning 6 m between brick piers. Someone has an ISMB 250 beam spare.',
      'The hoist maker requires deflection below span/750 so that the trolley does not roll to the middle by itself, and a factor of safety of at least 2 on yield.'],
    given: [['Span', '6 m, simply supported'], ['Load', '25 kN at midspan'], ['Beam', 'ISMB 250: 250 × 125, web 6.9, flange 12.5 mm'], ['Deflection limit', '6000/750 = 8 mm'], ['Self-weight', 'included']],
    hand: [['Bending moment from the load and from the beam’s own weight, w ≈ 0.36 kN/m.', 'M = \\frac{PL}{4} + \\frac{wL^2}{8} = 37.5 + 1.6 = 39.1 \\text{ kN·m}'], ['Stress at the extreme fibre, half the depth from the middle.', '\\sigma = \\frac{M c}{I}'], ['Deflection.', '\\delta = \\frac{PL^3}{48EI} + \\frac{5wL^4}{384EI}']],
    questions: [
      { q: 'What is the largest bending moment?', unit: 'kN·m', answer: a => a.metrics.maxMoment, hint: 'Summary panel.', why: 'PL/4 is 37.5 and self-weight adds the rest.' },
      { q: 'What is the factor of safety on yield?', unit: '', answer: a => a.metrics.fos, hint: 'Summary panel.', why: 'The spare beam is strong enough.' },
      { q: 'What is the midspan deflection?', unit: 'mm', answer: a => a.metrics.maxVert, hint: 'Summary panel, or the v column for node 2.', why: 'It is over the 8 mm limit. The beam is strong enough but not stiff enough, which is common for long beams.' },
    ],
    decide: { prompt: 'Choose a section that deflects 8 mm or less with FoS at least 2 and a beam mass of no more than 300 kg. Keep the 6 m span and the 25 kN load.', check: (a, m) => [le('Deflection', a.metrics.maxVert, 8, 'mm'), ge('Factor of safety', a.metrics.fos, 2), le('Mass', a.metrics.mass, 300, 'kg', 0), { label: 'Span 6 m, load 25 kN, two supports', ok: Math.max(...m.nodes.map(n => +n.x)) - Math.min(...m.nodes.map(n => +n.x)) === 6 && m.nodes.reduce((s, n) => s + (+n.Fy || 0), 0) === -25 && m.nodes.filter(n => n.fy).length === 2 }],
      solution: m => { Object.assign(m.sections[0], { h: 300, b: 140, t: 7.7, tf: 13.1 }); } },
    debrief: 'I grows with roughly the cube of depth, so 50 mm more depth does more than thicker flanges. A stronger steel grade would not help: all steels have nearly the same E. A lifting beam also needs lateral-torsional buckling, flange bending under the trolley wheels and a proof load test.',
  },
  {
    id: 'portal', bench: 'frame2d', kinds: ['frame2d'], model: 'portal', title: 'A shed that sways in the wind', field: 'Industrial buildings', minutes: 35,
    story: ['A storage shed uses portal frames 8 m wide and 4 m tall. Each frame carries 6 kN/m of roof load and 12 kN of wind at the eaves. The column feet were bolted with two small anchors, so they act as pins.',
      'Wall cladding has cracked. The limit for this cladding is height/300, about 13.3 mm of sway.'],
    given: [['Frame', '8 m × 4 m, rigid corners'], ['Section', 'ISMB 250 throughout'], ['Roof load', '6 kN/m'], ['Wind', '12 kN at the left eaves'], ['Sway limit', '13.3 mm']],
    hand: [['Take moments about the left foot. Wind tries to tip the frame, so it loads the right foot more.', 'R_{right} = \\frac{6 \\times 8 \\times 4 + 12 \\times 4}{8} = 30 \\text{ kN}'], ['Sway is indeterminate, so hand estimates are rough. A pin-footed portal sways about', '\\Delta \\approx \\frac{H h^2}{12 E I}(2h + b)']],
    questions: [
      { q: 'What vertical reaction acts at the right foot?', unit: 'kN', answer: a => a.res.R[10] / 1e3, hint: 'Ry of node 4.', why: 'Statics alone gives it, so it checks the model no matter what the stiffnesses are.' },
      { q: 'How much does the eaves node 2 sway?', unit: 'mm', answer: a => Math.abs(a.res.u[3]) * 1e3, hint: 'u of node 2.', why: 'It is about twice the limit, so the cracked cladding is no surprise.' },
      { q: 'What is the largest bending moment anywhere in the frame?', unit: 'kN·m', answer: a => a.metrics.maxMoment, hint: 'Turn on the moment diagram and look at the leeward corner.', why: 'Wind and roof load add at the leeward corner and oppose at the windward one.' },
    ],
    decide: { prompt: 'Bring sway to 13.3 mm or less with FoS at least 1.67 and no more than 620 kg of steel per frame. You may change the feet, the sections or add members.', check: a => [le('Sway', a.metrics.maxSway, 13.3, 'mm'), ge('Factor of safety', a.metrics.fos, 1.67), le('Mass', a.metrics.mass, 620, 'kg', 0)],
      solution: m => { m.nodes[0].fr = m.nodes[3].fr = true; } },
    debrief: 'Fixing the feet costs no steel at all in the frame, but the foundations must now resist a moment. Every boundary condition you tick in a model is a promise somebody has to build.',
  },
  {
    id: 'crank', bench: 'frame3d', kinds: ['frame3d'], model: 'crank', title: 'A cranked pipe support that twists', field: 'Process plant', minutes: 35,
    story: ['A steam line is carried by a bracket that comes 0.6 m out from a wall and then turns 0.4 m sideways to avoid a column. The pipe puts 400 N at the tip.',
      'A fitter made it from I 80 beam because “I-beams are strong”. It visibly droops.'],
    given: [['Arm 1', '0.6 m, straight out from the wall'], ['Arm 2', '0.4 m, sideways'], ['Load', '400 N down at the tip'], ['Section', 'I 80: 80 × 46, web 3.8, flange 5.2 mm'], ['Droop limit', '5 mm'], ['Required', 'FoS 2.5, no heavier than now (5.9 kg)']],
    hand: [['The tip load bends both arms and also twists the first arm.', 'T = P b = 400 \\times 0.4 = 160 \\text{ N·m}'], ['Droop is the sum of two bendings and one twist.', '\\delta = \\frac{P a^3}{3EI} + \\frac{P b^3}{3EI} + \\frac{P b^2 a}{GJ}'], ['For an open section, J is tiny.', 'J \\approx \\frac{1}{3} \\sum b_i t_i^3']],
    questions: [
      { q: 'What torque does the first arm carry?', unit: 'N·m', answer: a => a.metrics.maxTorsion * 1e3, hint: 'T column, member 1, in kN·m.', why: 'It is just the load times its offset. Every section shape carries the same torque; how it copes differs.' },
      { q: 'How far does the tip droop?', unit: 'mm', answer: a => Math.abs(a.res.u[14]) * 1e3, hint: 'uz of node 3.', why: 'Almost all of it is twist. Beyond small angles the linear model overstates it, but the verdict does not change.' },
      { q: 'What is the factor of safety on yield?', unit: '', answer: a => a.metrics.fos, hint: 'Summary panel.', why: 'Shear stress from torsion dominates the von Mises value.' },
    ],
    decide: { prompt: 'Choose another section so the tip droops 5 mm or less with FoS at least 2.5 and mass no more than 5.9 kg.', check: a => [le('Droop', a.metrics.maxVert, 5, 'mm'), ge('Factor of safety', a.metrics.fos, 2.5), le('Mass', a.metrics.mass, 5.9, 'kg')],
      solution: m => { m.sections[0] = { id: 's1', name: 'Tube', shape: 'tube', d: 48.3, t: 3 }; } },
    debrief: 'A closed tube lighter than the I-beam is about forty times stiffer in torsion. Shear flow can circulate around a closed wall; in an open section it has to turn back inside a thickness of a few millimetres.',
  },
  {
    id: 'stand', bench: 'frame3d', kinds: ['frame3d'], model: 'stand', title: 'A milling machine stand that chatters', field: 'Machine tools', minutes: 35,
    story: ['A bench-top mill weighing 2 kN sits on a welded stand of 25 mm box section, 0.8 × 0.6 m and 0.9 m tall. The feet rest on rubber pads and act as pins. Cutting pushes the table sideways with 0.8 kN in total.',
      'Parts come out with chatter marks. The machine maker asks for less than 0.5 mm of static sway at the top.'],
    given: [['Weight', '0.5 kN on each corner'], ['Cutting force', '0.4 kN in x at two corners'], ['Frame', '25 × 25 × 2 box'], ['Sway limit', '0.5 mm'], ['Extra steel allowed', 'total mass 14 kg'], ['Brace strip', '4 × 25 mm flat is already in the Sections tab']],
    hand: [['Each pin-footed leg bends like a cantilever hanging from the top frame. With a stiff top, four legs share the force.', '\\Delta \\approx \\frac{(H/4) h^3}{3EI}'], ['A diagonal carries the side force as axial tension instead, and axial stiffness is far larger than bending stiffness.', '\\Delta \\approx \\frac{F_d L_d}{A E \\cos\\theta}']],
    questions: [
      { q: 'How much does the top of the stand sway?', unit: 'mm', answer: a => a.metrics.maxSway, hint: 'Find the largest ux among the top nodes.', why: 'Over 40 times the limit. The stand is strong enough but very flexible.' },
      { q: 'What is the factor of safety on yield?', unit: '', answer: a => a.metrics.fos, hint: 'Summary panel.', why: 'It would not break, yet it is useless as a machine base. Machine tools are designed for stiffness.' },
      { q: 'What is the mass of the stand?', unit: 'kg', answer: a => a.metrics.mass, hint: 'Summary panel.', why: 'This is the baseline for judging what your fix costs.' },
    ],
    decide: { prompt: 'Bring sway to 0.5 mm or less without exceeding 14 kg. Try adding pinned diagonal members in the side faces: node 1 to node 6, and node 4 to node 7.', check: (a, m) => [le('Sway', a.metrics.maxSway, 0.5, 'mm', 3), le('Mass', a.metrics.mass, 14, 'kg', 1), ge('Factor of safety', a.metrics.fos, 2), { label: 'Feet still pinned and cutting force still 0.8 kN', ok: m.nodes.filter(n => n.sup).every(n => n.sup === 'pinned') && Math.abs(m.nodes.reduce((s, n) => s + (+n.Fx || 0), 0) - 0.8) < 1e-9 }],
      solution: m => { m.els.push({ i: 0, j: 5, sec: 's2', mat: 'steel', pinned: true }, { i: 3, j: 6, sec: 's2', mat: 'steel', pinned: true }); } },
    debrief: 'Two light diagonals do what doubling the tube size could not. They turn bending into axial load. Cutting forces also push in y and reverse direction, so a real stand is braced on all faces, and flat strips only work in tension, so they are used in crossed pairs.',
  },
  {
    id: 'flange', bench: 'cnc2d', mode: '2d', model: 'flange', title: 'Two thousand pipe flanges', field: 'Batch drilling', minutes: 25, options: { batch: 2000, rate: 900 },
    story: ['A job shop drills 12 bolt holes in each of 2000 aluminium flanges. The programmer copied the order from the fitter’s bolt-tightening chart, which goes back and forth between opposite holes.',
      'That order is right for a spanner. Is it right for a drill?'],
    given: [['Holes', '12 on a 90 mm circle'], ['Batch', '2000 parts'], ['Machine rate', '₹900 per hour'], ['Rapid', '6000 mm/min with 1000 mm/s² acceleration'], ['Clearance', 'Z10']],
    hand: [['Opposite holes are one diameter apart, so each pair costs a 90 mm crossing. Neighbouring holes are one chord apart.', 'c = 2 r \\sin(180°/12) = 23.3 \\text{ mm}'], ['The shortest tour is close to eleven chords plus the trip from home.', 'd \\approx 11 \\times 23.3 + 42 = 299 \\text{ mm}']],
    questions: [
      { q: 'What is the XY link distance of the program as written?', unit: 'mm', answer: r => r.baseLink, hint: 'Compare methods tab, first bar.', why: 'Almost all of it is crossings of the circle.' },
      { q: 'What is the shortest possible link distance?', unit: 'mm', answer: r => r.newLink, hint: 'Held–Karp guarantees the optimum for 12 features.', why: 'Going round the circle matches the hand estimate. Nearest neighbour also finds it here because the layout is so regular.' },
      { q: 'How many hours does the whole batch save?', unit: 'h', tol: 0.03, answer: (r, m) => (r.before.total - r.after.total) * m.batch / 3600, hint: 'Cycle time difference × 2000 ÷ 3600.', why: 'Distance fell by about 70 %, cycle time by far less. Drilling itself and tool handling did not change, and short rapids spend most of their time accelerating.' },
    ],
    decide: { prompt: 'Now reduce the cycle time further by editing the program. Each hole retracts to Z10 although the plate is flat. Get the reordered cycle time to 45 s or less, with every hole still 8 mm deep and no sideways rapid below Z2.', check: r => [le('Cycle time', r.after.total, 45, 's'), { label: '12 holes, each to Z−8', ok: r.feats.length === 12 && r.feats.every(f => Math.abs(f.zMin + 8) < 1e-9) }, { label: 'Sideways rapids at Z2 or higher', ok: r.optProg.moves.every(q => q.kind === 'cut' || Math.hypot(q.to.x - q.from.x, q.to.y - q.from.y) < 1e-6 || Math.min(q.from.z, q.to.z) >= 2 - 1e-9) }, { label: 'Drilling feed still 300 mm/min or less', ok: r.prog.moves.every(q => q.kind === 'rapid' || q.feed <= 300) }],
      solution: m => { m.gcode = m.gcode.replace(/Z10/g, 'Z2').replace(/G0 Z2\nG1/g, 'G1'); } },
    debrief: 'Reordering removed the long crossings. Lowering the clearance plane removed the wasted vertical travel, which the 2D solver cannot see. Clamps decide how low you can go.',
  },
  {
    id: 'nest', bench: 'cnc2d', mode: '2d', model: 'nest', title: 'Why the hole must be cut before the outline', field: 'Sheet cutting', minutes: 25, options: { batch: 300, rate: 900 },
    story: ['Six gaskets are cut from one sheet. The program cuts all six centre holes, then all six outlines, in an order somebody typed by hand.',
      'An outline frees the gasket from the sheet. If the hole is cut after that, the loose part spins and is scrapped.'],
    given: [['Parts per sheet', '6'], ['Features', '6 holes and 6 outlines'], ['Rule', 'each hole before its own outline'], ['Batch', '300 sheets']],
    hand: [['Without any rule there are 12! possible orders.', '12! = 479 001 600'], ['Each hole must precede its outline, which halves the count once per part.', '12!/2^6 = 7 484 400']],
    questions: [
      { q: 'What is the link distance as written?', unit: 'mm', answer: r => r.baseLink, hint: 'Compare methods tab.', why: '' },
      { q: 'What is the best link distance that respects the rule?', unit: 'mm', answer: r => r.newLink, hint: 'Use Hybrid or Held–Karp with the order rule on.', why: 'Held–Karp handles the rule by only extending a partial route with features whose predecessors are already in it.' },
      { q: 'How much longer, in percent, is the nearest-neighbour route than the best route?', unit: '%', tol: 0.04, answer: (r, m, tools) => { const g = tools.optimise(m.gcode, { algorithm: 'greedy', mode: '2d' }); return (g.newLink / r.newLink - 1) * 100; }, hint: 'Compare methods tab, nearest neighbour against Held–Karp.', why: 'Greedy choices look good early and leave an expensive trip for the end. 2-opt could not repair it here because most swaps would break the rule.' },
    ],
    decide: { prompt: 'Keep the order rule on and reach a link distance of 470 mm or less. Then switch the rule off and look at step 3 of the working to see which parts would be ruined. Switch it back on to pass.', check: (r, m) => [le('Link distance', r.newLink, 470, 'mm', 1), { label: 'Overlap order rule is on', ok: !!m.keepOrder }, { label: 'All cuts preserved', ok: r.check.same }],
      solution: () => {} },
    debrief: 'An optimiser gives you exactly what you ask for. If the process rule is not in the model, it will happily break it to save a millimetre.',
  },
  {
    id: 'manifold', bench: 'cnc3d', mode: '3d', model: 'manifold', title: 'A hydraulic manifold with deep ports', field: 'Multi-depth drilling', minutes: 30, options: { batch: 800, rate: 1200 },
    story: ['A manifold block has ten ports drilled to 5, 10, 25 and 40 mm. The program retracts to Z60 after every hole because a clamp used to stand 50 mm high. The new fixture has nothing above Z3.',
      'Reordering alone barely helps. Find out why, then fix the real cause.'],
    given: [['Ports', '10, four depths'], ['Clearance in the program', 'Z60'], ['Tallest obstacle now', 'Z3'], ['Batch', '800 parts at ₹1200/h'], ['Z rapid', '3000 mm/min, half the XY rate']],
    hand: [['Each link costs one retract, one crossing and one approach.', 'd = \\Delta_{xy} + (z_s - z_i) + (z_s - z_j)'], ['With a clearance of 60 mm the vertical part is over 100 mm per hole, whatever the order.', '']],
    questions: [
      { q: 'What percentage of the link distance does reordering remove?', unit: '%', tol: 0.03, answer: r => (1 - r.newLink / r.baseLink) * 100, hint: 'Compare methods tab.', why: 'Only the XY part depends on the order. The vertical part is the same for every order, so the best possible saving is small.' },
      { q: 'What is the cycle time of the reordered program?', unit: 's', answer: r => r.after.total, hint: 'Results tab.', why: '' },
      { q: 'What share of the cycle is spent cutting after reordering?', unit: '%', answer: r => r.after.efficiency * 100, hint: 'Results tab, time spent cutting.', why: 'The rest is travel and the tool change. That is what you can attack.' },
    ],
    decide: { prompt: 'Edit the clearance height in the program so the reordered cycle time is 60 s or less. Keep every port at full depth and all sideways rapids at Z5 or higher.', check: r => [le('Cycle time', r.after.total, 60, 's'), { label: 'Ports at 5, 10, 25 and 40 mm depth, ten in total', ok: r.feats.length === 10 && [5, 10, 25, 40].every(d => r.feats.some(f => Math.abs(f.zMin + d) < 1e-9)) }, { label: 'Sideways rapids at Z5 or higher', ok: r.optProg.moves.every(q => q.kind === 'cut' || Math.hypot(q.to.x - q.from.x, q.to.y - q.from.y) < 1e-6 || Math.min(q.from.z, q.to.z) >= 5 - 1e-9) }, { label: 'Feed not above 360 mm/min', ok: r.prog.moves.every(q => q.kind === 'rapid' || q.feed <= 360) }],
      solution: m => { m.gcode = m.gcode.replace(/Z60/g, 'Z5'); } },
    debrief: 'The algorithm was never the bottleneck. Measure where the time goes before choosing what to optimise. Deep holes (40 mm here) would also need peck drilling, G83, to clear chips.',
  },
  {
    id: 'mould', bench: 'cnc3d', mode: '3d', model: 'mould', title: 'Roughing a four-cavity mould', field: 'Multi-pass milling', minutes: 30, options: { batch: 200, rate: 1200 },
    story: ['A mould has four square cavities, each cut in three passes of 2 mm. The program finishes one depth in all four cavities before going deeper, crossing the mould diagonally each time.',
      'You can keep going layer by layer or finish each cavity in turn. Which is quicker, and what else should decide?'],
    given: [['Cavities', '4, at 60 to 70 mm spacing'], ['Passes', '3 per cavity, 2 mm each'], ['Clearance', 'Z20'], ['Rule', 'shallow passes before deep ones in the same cavity']],
    hand: [['Layer by layer needs at least 9 moves between cavities. Cavity by cavity needs 3, plus 8 hops on the spot.', ''], ['Both need 12 retracts, because every pass ends with one.', '']],
    questions: [
      { q: 'What is the link distance with the Layer by layer method?', unit: 'mm', tol: 0.02, answer: (r, m, t) => t.optimise(m.gcode, { algorithm: 'layer', mode: '3d' }).newLink, hint: 'Compare methods tab.', why: 'It visits cavities in a sensible order within a depth, but still has to cross between cavities in every layer.' },
      { q: 'What is the best link distance?', unit: 'mm', answer: r => r.newLink, hint: 'Hybrid or Held–Karp.', why: 'It finishes each cavity before moving on.' },
      { q: 'By what percentage does the best order shorten the whole cycle?', unit: '%', tol: 0.05, answer: r => (1 - r.after.total / r.before.total) * 100, hint: 'Results tab, last row.', why: 'Nearly half of the link distance is gone but the cycle hardly changes, because most of the time is cutting. This is the same limit that Amdahl’s law describes for computers.' },
    ],
    decide: { prompt: 'Bring the reordered cycle to 165 s or less. Change feeds (up to 900 mm/min in the XY cuts) or the clearance height, but keep all 12 passes and their depths.', check: r => [le('Cycle time', r.after.total, 165, 's', 1), { label: '12 passes at Z−2, −4 and −6', ok: r.feats.length === 12 && [2, 4, 6].every(d => r.feats.filter(f => Math.abs(f.zMin + d) < 1e-9).length === 4) }, { label: 'XY feed 900 mm/min or less, plunge feed 150 or less', ok: r.prog.moves.every(q => q.kind === 'rapid' || (Math.hypot(q.to.x - q.from.x, q.to.y - q.from.y) < 1e-6 ? q.feed <= 150 : q.feed <= 900)) }, { label: 'Sideways rapids at Z2 or higher', ok: r.optProg.moves.every(q => q.kind === 'cut' || Math.hypot(q.to.x - q.from.x, q.to.y - q.from.y) < 1e-6 || Math.min(q.from.z, q.to.z) >= 2 - 1e-9) }],
      solution: m => { m.gcode = m.gcode.replace(/F600/g, 'F800'); } },
    debrief: 'Cavity by cavity is quicker, but layer by layer spreads heat and cutting stress evenly, and a worn tool leaves the same error in every cavity. Shops choose for quality as often as for time.',
  },
];

export function caseModel(c) {
  const m = JSON.parse(JSON.stringify(preset(c.model)));
  return c.mode ? { kind: 'cnc' + c.mode, algorithm: 'hybrid', keepOrder: true, batch: 500, rate: 900, ...m, ...(c.options || {}) } : m;
}
