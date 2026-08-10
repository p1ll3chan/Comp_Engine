"""Adapters that integrate local CNC optimization solvers into CompSim."""

from __future__ import annotations

import importlib.util
import tempfile
from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict

from ..core.config import all_solvers_dir
from ..core.exceptions import AdapterImportError, ValidationError


@lru_cache(maxsize=8)
def _load_module_from_path(module_name: str, file_path: Path):
    if not file_path.exists():
        raise AdapterImportError(f"Adapter source not found: {file_path}")

    spec = importlib.util.spec_from_file_location(module_name, file_path)
    if spec is None or spec.loader is None:
        raise AdapterImportError(f"Failed creating import spec for: {file_path}")

    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@contextmanager
def _resolved_gcode_file(input_data: Dict[str, Any]):
    if "gcode_file" in input_data:
        path = Path(str(input_data["gcode_file"])).expanduser().resolve()
        if not path.exists():
            raise ValidationError(f"G-code file not found: {path}")
        yield path
        return

    if "gcode_text" in input_data:
        with tempfile.NamedTemporaryFile("w", suffix=".gcode", delete=True) as tmp:
            tmp.write(str(input_data["gcode_text"]))
            tmp.flush()
            yield Path(tmp.name)
        return

    raise ValidationError("Expected either 'gcode_file' or 'gcode_text' in request input_data")


class CNC2DAdapter:
    """Adapter around `All_Solvers_Dir/cnc-optimizer-2d/cnc_gcode_optimizer.py`."""

    def __init__(self, source_root: Path | None = None) -> None:
        root = source_root or all_solvers_dir()
        self.module_path = root / "cnc-optimizer-2d" / "cnc_gcode_optimizer.py"

    def optimize(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        module = _load_module_from_path("cnc2d_adapter_module", self.module_path)
        engine = module.GCodeOptimizationEngine()

        method = str(input_data.get("optimization_method", "hybrid"))
        with _resolved_gcode_file(input_data) as filepath:
            results = engine.optimize_gcode_file(filepath, optimization_method=method)

        return {
            "optimization_method": method,
            "filepath": str(filepath),
            "improvements": results.get("improvements", {}),
            "optimization_stats": results.get("optimization_stats", {}),
            "original_analysis": results.get("original_analysis", {}),
            "optimized_analysis": results.get("optimized_analysis", {}),
        }


class CNC3DAdapter:
    """Adapter around `All_Solvers_Dir/cnc-optimizer-3d/cnc_gcode_optimizer_3d.py`."""

    def __init__(self, source_root: Path | None = None) -> None:
        root = source_root or all_solvers_dir()
        self.module_path = root / "cnc-optimizer-3d" / "cnc_gcode_optimizer_3d.py"

    def optimize(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        module = _load_module_from_path("cnc3d_adapter_module", self.module_path)
        engine = module.GCodeOptimizationEngine3D()

        method = str(input_data.get("optimization_method", "hybrid_3d"))
        with _resolved_gcode_file(input_data) as filepath:
            results = engine.optimize_3d_gcode_file(filepath, optimization_method=method)

        return {
            "optimization_method": method,
            "filepath": str(filepath),
            "improvements": results.get("improvements_3d", {}),
            "optimization_stats": results.get("optimization_stats_3d", {}),
            "original_analysis": results.get("original_analysis_3d", {}),
            "optimized_analysis": results.get("optimized_analysis_3d", {}),
        }
