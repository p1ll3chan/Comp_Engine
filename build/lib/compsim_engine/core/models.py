"""Core data models shared across domains (FEA, CNC, multi-physics)."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional


class SimulationDimension(str, Enum):
    ONE_D = "1d"
    TWO_D = "2d"
    THREE_D = "3d"


@dataclass(frozen=True)
class SolverMetadata:
    name: str
    domain: str
    dimension: SimulationDimension
    version: str = "0.1.0"
    supports_transient: bool = False
    supports_nonlinear: bool = False
    tags: List[str] = field(default_factory=list)


@dataclass
class SimulationResult:
    status: str
    message: str
    outputs: Dict[str, Any] = field(default_factory=dict)
    metrics: Dict[str, float] = field(default_factory=dict)
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class SimulationRequest:
    """Generic request payload for pluggable simulation modules."""

    domain: str
    dimension: SimulationDimension
    input_data: Dict[str, Any]
    options: Dict[str, Any] = field(default_factory=dict)


@dataclass
class CouplingState:
    """Shared state container for future multi-physics couplings."""

    fields: Dict[str, Any] = field(default_factory=dict)
    residuals: Dict[str, float] = field(default_factory=dict)
    converged: bool = False
    iteration: int = 0
    notes: Optional[str] = None
