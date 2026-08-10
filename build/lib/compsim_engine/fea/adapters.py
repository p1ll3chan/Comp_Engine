"""Adapters that bridge CompSim interfaces with existing PyFEA solver code."""

from __future__ import annotations

import importlib.util
import sys
import types
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict

import numpy as np

from ..core.config import all_solvers_dir
from ..core.exceptions import AdapterImportError


def _install_scipy_shim() -> None:
    """Install a minimal scipy.sparse shim when SciPy is unavailable.

    The upstream PyFEA-2D file imports `scipy.sparse` symbols but does not
    require full SciPy behavior for its default solve path.
    """
    if "scipy" in sys.modules:
        return

    scipy_module = types.ModuleType("scipy")
    sparse_module = types.ModuleType("scipy.sparse")
    sparse_linalg_module = types.ModuleType("scipy.sparse.linalg")

    def csr_matrix(data):
        return np.asarray(data)

    def spsolve(a, b):
        return np.linalg.solve(np.asarray(a), np.asarray(b))

    sparse_module.csr_matrix = csr_matrix
    sparse_linalg_module.spsolve = spsolve
    sparse_module.linalg = sparse_linalg_module
    scipy_module.sparse = sparse_module

    sys.modules["scipy"] = scipy_module
    sys.modules["scipy.sparse"] = sparse_module
    sys.modules["scipy.sparse.linalg"] = sparse_linalg_module


@lru_cache(maxsize=8)
def _load_module_from_path(module_name: str, file_path: Path):
    if not file_path.exists():
        raise AdapterImportError(f"Adapter source not found: {file_path}")

    spec = importlib.util.spec_from_file_location(module_name, file_path)
    if spec is None or spec.loader is None:
        raise AdapterImportError(f"Failed creating import spec for: {file_path}")

    module = importlib.util.module_from_spec(spec)
    try:
        spec.loader.exec_module(module)
    except ModuleNotFoundError as exc:
        if exc.name in {"scipy", "scipy.sparse", "scipy.sparse.linalg"}:
            _install_scipy_shim()
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
        else:
            raise
    return module


class PyFEA2DAdapter:
    """Adapter around `All_Solvers_Dir/PyFEA-2D/fea_solver.py`."""

    def __init__(self, source_root: Path | None = None) -> None:
        root = source_root or all_solvers_dir()
        self.module_path = root / "PyFEA-2D" / "fea_solver.py"

    def solve(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        module = _load_module_from_path("pyfea2d_adapter_module", self.module_path)
        solver = module.FEASolver(input_data.get("name", "CompSim 2D FEA"))

        nodes = []
        for node in input_data.get("nodes", []):
            nodes.append(solver.add_node(float(node["x"]), float(node["y"]), node.get("id")))

        for element in input_data.get("elements", []):
            i = int(element["node_i"])
            j = int(element["node_j"])
            solver.add_beam_element(
                nodes[i],
                nodes[j],
                float(element["E"]),
                float(element["I"]),
                float(element["A"]),
                float(element.get("rho", 0.0)),
            )

        for bc in input_data.get("boundary_conditions", []):
            node = nodes[int(bc["node"])]
            solver.set_boundary_condition(
                node,
                fixed_v=bool(bc.get("fixed_v", False)),
                fixed_r=bool(bc.get("fixed_r", False)),
            )

        for load in input_data.get("loads", []):
            node = nodes[int(load["node"])]
            solver.apply_point_load(
                node,
                force_v=float(load.get("force_v", 0.0)),
                moment=float(load.get("moment", 0.0)),
            )

        solver.solve()

        analyzer = module.FEAResultsAnalyzer(solver)
        report = analyzer.generate_summary_report()

        node_results = [
            {
                "id": int(node.id),
                "x": float(node.x),
                "y": float(node.y),
                "displacement_v": float(node.displacement_v),
                "rotation": float(node.rotation),
            }
            for node in solver.nodes
        ]

        return {
            "nodes": node_results,
            "num_dof": int(solver.num_dof),
            "report": report,
            "global_stiffness_shape": list(solver.K_global.shape) if solver.K_global is not None else [0, 0],
        }


class PyFEA3DAdapter:
    """Adapter around `All_Solvers_Dir/PyFEA-3D/fea_solver_3d.py`."""

    def __init__(self, source_root: Path | None = None) -> None:
        root = source_root or all_solvers_dir()
        self.module_path = root / "PyFEA-3D" / "fea_solver_3d.py"

    def solve(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        module = _load_module_from_path("pyfea3d_adapter_module", self.module_path)
        solver = module.FEASolver3D(input_data.get("name", "CompSim 3D FEA"))

        nodes = []
        for node in input_data.get("nodes", []):
            nodes.append(solver.add_node(float(node["x"]), float(node["y"]), float(node["z"]), node.get("id")))

        for element in input_data.get("elements", []):
            i = int(element["node_i"])
            j = int(element["node_j"])
            solver.add_beam_element_3d(
                nodes[i],
                nodes[j],
                float(element["E"]),
                float(element["G"]),
                float(element["A"]),
                float(element["Iy"]),
                float(element["Iz"]),
                float(element["J"]),
                float(element.get("rho", 0.0)),
            )

        for bc in input_data.get("boundary_conditions", []):
            node = nodes[int(bc["node"])]
            kwargs = {k: bool(v) for k, v in bc.items() if k.startswith("fixed_")}
            solver.set_boundary_condition_3d(node, **kwargs)

        for load in input_data.get("loads", []):
            node = nodes[int(load["node"])]
            kwargs = {k: float(v) for k, v in load.items() if k.startswith("force_") or k.startswith("moment_")}
            solver.apply_3d_load(node, **kwargs)

        solver.solve_3d()

        analyzer = module.FEAResultsAnalyzer3D(solver)
        report = analyzer.generate_3d_report()

        node_results = [
            {
                "id": int(node.id),
                "x": float(node.x),
                "y": float(node.y),
                "z": float(node.z),
                "ux": float(node.displacement_x),
                "uy": float(node.displacement_y),
                "uz": float(node.displacement_z),
                "rx": float(node.rotation_x),
                "ry": float(node.rotation_y),
                "rz": float(node.rotation_z),
            }
            for node in solver.nodes
        ]

        return {
            "nodes": node_results,
            "num_dof": int(solver.num_dof),
            "report": report,
            "global_stiffness_shape": list(solver.K_global.shape) if solver.K_global is not None else [0, 0],
        }
