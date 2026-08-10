"""Core abstractions for CompSim Engine."""

from .models import SimulationDimension, SimulationResult, SolverMetadata
from .registry import EngineRegistry

__all__ = [
    "SimulationDimension",
    "SimulationResult",
    "SolverMetadata",
    "EngineRegistry",
]
