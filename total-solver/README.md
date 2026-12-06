# ForgeSim: Engineering Design Verification & G-Code Simulation Platform

Five mechanical-engineering solvers on one learning platform. It runs entirely in the browser, with no server and no runtime dependencies.

| Solver | Built from | What it solves |
|---|---|---|
| Springs, bars and trusses | FEAscript | Axial force, stress, thermal stress, truss forces, Euler buckling |
| Beams and plane frames | PyFEA-2D | Bending moment, shear, deflection, stress, self-weight, uniform loads |
| Space frames | PyFEA-3D | 6 DOF per node, torsion, von Mises stress, pinned braces |
| CNC paths, single depth | cnc-optimizer-2d | G-code simulation and reordering in XY |
| CNC paths, many depths | cnc-optimizer-3d | Clearance height, depth layers, roughing order |

Around the solvers: 7 lessons with live figures and quizzes, 11 case studies that end in a design to fix, 16 kinds of practice problem with fresh numbers, a reference section, and a verification page that recomputes 24 known answers on the spot.

## Look and motion

The motion shows engineering, and every frame comes from the engine: a truck drives over a bridge that is re-solved as it moves, members glow with von Mises stress, stock is carved by the G-code, structures ring down to their deflected shape, and the stiffness matrix assembles element by element. Joints can be dragged in trusses and frames. The 3D is a small WebGL2 renderer in `js/ui/gl.js`; without WebGL the views fall back to lines. With the system set to reduced motion, everything holds still. Dark is the default and the header button switches to light.

## Run it

Easiest: open `dist/total-solver.html` by double-clicking it. That one file is the whole platform and works offline.

From source (ES modules need a web server):

```bash
cd total-solver
npm start              # http://localhost:8080
```

To put it online, upload `dist/total-solver.html` as `index.html`, or publish this folder with GitHub Pages or Netlify.

## Test and build

```bash
npm test               # engine, content and regression tests (Node 20 or newer)
npm install && npm run build   # rebuild dist/total-solver.html
python3 tools/make_fixtures.py # re-run the original Python solvers for the regression data
```

## How it is organised

```
js/engine/    solvers; no DOM, usable from Node
  linalg      partitioned LDLᵀ solve, mechanism detection
  fem1d truss2d frame2d frame3d    elements
  gcode toolpath                   interpreter, simulator, sequencing
  analyse     workshop units in, results out (shared by the UI, the case studies and the tests)
  verify      closed-form comparisons
js/content/   example models, lessons, case studies, practice, reference
js/ui/        pages, workbenches, drawing, equations
```

To add a case study, add an entry to `js/content/cases.js`. `npm test` checks that its answers are finite, that the starting design fails the brief, and that your sample solution meets it.

## Units

Nodes in m (mm for springs and bars), forces kN (N for springs), sections mm, E GPa, stress MPa. The engine works in SI throughout, except springs, which use N and mm.

## What was corrected

| Original | Problem | Now |
|---|---|---|
| PyFEA-2D | `[v, θ]` rotated with a 2×2 matrix and no axial stiffness; a vertical column shortened 100× too much | 3 DOFs per node, 6×6 transformation |
| PyFEA-2D | Fibre distance `√(12I)/2`; stress about 7× too low for a 100×200 bar | From the real cross-section |
| PyFEA web pages | Formulas with scaling factors and an accuracy figure clamped to 99.9 % or 95 % | The real solver runs in the page |
| FEAscript | Cached member geometry, so moved nodes gave stale answers; 10²⁰ penalty supports | Recomputed each time; supports eliminated |
| CNC optimisers | Reordered single cut points (a rectangle lost a side) and linked them at cutting depth | Whole features reordered, links at the clearance plane, every cut verified |
| CNC optimisers | `T1 M06`, modal lines and arcs over 180° misread; acceleration unused | Interpreted and timed properly |

Where the originals were right (horizontal beams in PyFEA-2D, frames in PyFEA-3D, the FEAscript unit tests) the new engine is tested to give the same numbers.

## Limits

Linear, elastic, static, small displacements. Slender Euler–Bernoulli members. No stress concentrations, lateral-torsional buckling, fatigue or vibration. For learning: check real designs against the governing code, and dry-run any G-code.
