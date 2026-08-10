# CompSim Engine

CompSim Engine is a unified computational framework for:
- Finite element simulation (`1D`, `2D`, `3D`)
- CNC toolpath optimization (`2D`, `3D`)
- Numerical computation core (linear systems, matrix assembly, optimization helpers)
- Visualization layer (mesh/deformation/toolpaths)
- Interface layer (CLI + FastAPI)

The architecture is intentionally modular so it can be extended toward CFD and multi-physics coupling.

## Current Integration

This repository now wraps your existing solver work from:
- `All_Solvers_Dir/PyFEA-2D`
- `All_Solvers_Dir/PyFEA-3D`
- `All_Solvers_Dir/cnc-optimizer-2d`
- `All_Solvers_Dir/cnc-optimizer-3d`

A native 1D bar FEA solver is also included inside `compsim_engine/fea/one_d.py`.

## Architecture

```
compsim_engine/
  core/            # contracts, models, registry, config
  numerical/       # matrix/linear-algebra/optimization primitives
  fea/             # 1D native solver + 2D/3D adapters
  cnc/             # 2D/3D optimization adapters
  visualization/   # plotting utilities
  interface/       # CLI + FastAPI API
  multiphysics/    # coupling scaffold for future CFD/FSI growth
```

See `docs/ARCHITECTURE.md` for module-level details.

## Quick Start

### 1) List available engines

```bash
python -m compsim_engine.interface.cli list
```

### 2) Run 1D FEA example

```bash
python -m compsim_engine.interface.cli run \
  --domain fea \
  --dimension 1d \
  --input-json examples/fea_1d_input.json
```

### 3) Run API server (optional)

```bash
pip install .[web]
uvicorn compsim_engine.interface.api:create_app --factory --reload
```

Then use:
- `GET /` (web console)
- `GET /health`
- `GET /engines`
- `POST /run`

## Input Payload Examples

### 1D FEA (`domain=fea`, `dimension=1d`)

```json
{
  "nodes": [0.0, 1.0, 2.0],
  "elements": [
    {"node_i": 0, "node_j": 1, "E": 210000000000.0, "A": 0.0001},
    {"node_i": 1, "node_j": 2, "E": 210000000000.0, "A": 0.0001}
  ],
  "loads": {"2": 1000.0},
  "fixed_dofs": [0]
}
```

### 2D FEA Adapter (`domain=fea`, `dimension=2d`)

```json
{
  "name": "2D Frame",
  "nodes": [{"x": 0, "y": 0}, {"x": 2, "y": 0}],
  "elements": [{"node_i": 0, "node_j": 1, "E": 210000000000.0, "I": 1e-6, "A": 0.01}],
  "boundary_conditions": [{"node": 0, "fixed_v": true, "fixed_r": true}],
  "loads": [{"node": 1, "force_v": -1000.0}]
}
```

### 2D CNC Adapter (`domain=cnc`, `dimension=2d`)

```json
{
  "gcode_file": "path/to/file.gcode",
  "optimization_method": "hybrid"
}
```

## Multi-Physics Roadmap

`compsim_engine/multiphysics/coupler.py` contains a partitioned coupling scaffold to support future:
- FEA-CFD coupling
- Thermo-mechanical analysis
- Other iterative coupled-field simulations

## Dependency Notes

- Core 1D workflows run with NumPy + Matplotlib.
- 2D/3D adapters reuse your existing solver files.
- If SciPy is unavailable, the framework provides a compatibility shim for the imported sparse symbols used by `PyFEA-2D`.
- For full scientific stack parity, install: `pip install .[scientific]`.
# Comp_Engine
# Comp_Engine
