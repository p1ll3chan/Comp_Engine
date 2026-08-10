"""Simple registry for pluggable simulation engines."""

from __future__ import annotations

from typing import Dict, Tuple

from .exceptions import EngineNotFoundError
from .interfaces import BaseEngine
from .models import SimulationDimension


class EngineRegistry:
    def __init__(self) -> None:
        self._engines: Dict[Tuple[str, SimulationDimension], BaseEngine] = {}

    def register(self, domain: str, dimension: SimulationDimension, engine: BaseEngine) -> None:
        self._engines[(domain, dimension)] = engine

    def get(self, domain: str, dimension: SimulationDimension) -> BaseEngine:
        key = (domain, dimension)
        if key not in self._engines:
            raise EngineNotFoundError(f"No engine registered for domain={domain!r}, dimension={dimension.value!r}")
        return self._engines[key]

    def list(self) -> Dict[str, str]:
        return {
            f"{domain}:{dimension.value}": engine.metadata.name
            for (domain, dimension), engine in self._engines.items()
        }
