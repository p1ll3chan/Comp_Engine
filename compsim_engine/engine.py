"""Top-level orchestration engine for CompSim modules."""

from __future__ import annotations

from typing import Any, Dict

from .cnc.engine import cnc_engines
from .core.exceptions import ValidationError
from .core.models import SimulationDimension, SimulationRequest, SimulationResult
from .core.registry import EngineRegistry
from .fea.engine import fea_engines


def _coerce_dimension(value: str | SimulationDimension) -> SimulationDimension:
    if isinstance(value, SimulationDimension):
        return value

    normalized = str(value).strip().lower()
    if normalized in {"1d", "one_d", "oned"}:
        return SimulationDimension.ONE_D
    if normalized in {"2d", "two_d", "twod"}:
        return SimulationDimension.TWO_D
    if normalized in {"3d", "three_d", "threed"}:
        return SimulationDimension.THREE_D

    raise ValidationError(f"Unsupported dimension: {value}")


class CompSimEngine:
    """Main entry point that routes requests to module-specific engines."""

    def __init__(self) -> None:
        self.registry = EngineRegistry()
        self._register_default_engines()

    def _register_default_engines(self) -> None:
        for dimension, engine in fea_engines().items():
            self.registry.register("fea", dimension, engine)

        for dimension, engine in cnc_engines().items():
            self.registry.register("cnc", dimension, engine)

    def run(self, domain: str, dimension: str | SimulationDimension, input_data: Dict[str, Any], options: Dict[str, Any] | None = None) -> SimulationResult:
        dim = _coerce_dimension(dimension)
        request = SimulationRequest(
            domain=domain,
            dimension=dim,
            input_data=input_data,
            options=options or {},
        )
        engine = self.registry.get(domain, dim)
        return engine.run(request)

    def list_engines(self) -> Dict[str, str]:
        return self.registry.list()
