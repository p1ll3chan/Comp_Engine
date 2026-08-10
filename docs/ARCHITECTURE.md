# CompSim Engine Architecture

## Goals
- Keep solver modules decoupled from interface concerns.
- Preserve and reuse existing solver IP under `All_Solvers_Dir` through adapters.
- Enable future extension to CFD and coupled multi-physics with minimal refactor.

## Layers

1. `core`
- Common models (`SimulationRequest`, `SimulationResult`, `SimulationDimension`).
- Engine contracts (`BaseEngine`, `CoupledEngine`).
- Registry for pluggable domain/dimension engines.

2. `numerical`
- Shared numerical primitives for matrix assembly and linear solves.
- Common optimization helper (`nearest_neighbor_path`) used by future modules.

3. `fea`
- `one_d.py`: native 1D bar element solver.
- `adapters.py`: bridge to `PyFEA-2D` and `PyFEA-3D` code.
- `engine.py`: dimension-specific engine wrappers implementing `BaseEngine`.

4. `cnc`
- `adapters.py`: bridge to 2D and 3D G-code optimizer code.
- `engine.py`: unified `BaseEngine` adapters for CNC optimization workflows.

5. `visualization`
- Plots for displacements and toolpaths independent of solver internals.

6. `interface`
- CLI for local workflows.
- FastAPI for web integration and external UI clients.

7. `multiphysics`
- Partitioned iterative coupling scaffold for future physics modules (e.g., CFD).

## Scalability Notes
- Adapters isolate third-party/legacy solver APIs from core contracts.
- Adding a new solver requires implementing `BaseEngine` and registering it.
- Future CFD engine can register as `domain='cfd'` with `2d/3d` dimensions.
- Coupled workflows can be orchestrated using `PartitionedCoupler`.
