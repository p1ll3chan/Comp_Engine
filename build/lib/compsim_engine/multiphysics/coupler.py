"""Partitioned coupling scaffold for extending CompSim toward multi-physics."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable, Dict

from ..core.interfaces import CoupledEngine
from ..core.models import CouplingState, SimulationResult


@dataclass
class PartitionedCoupler(CoupledEngine):
    """Minimal fixed-point coupling loop for future FEA-CFD style workflows."""

    update_fn: Callable[[CouplingState], CouplingState]
    convergence_fn: Callable[[CouplingState], bool]
    max_iterations: int = 25
    state: CouplingState = field(default_factory=CouplingState)

    def initialize(self) -> None:
        self.state.iteration = 0
        self.state.converged = False

    def iterate(self) -> None:
        while self.state.iteration < self.max_iterations and not self.state.converged:
            self.state = self.update_fn(self.state)
            self.state.iteration += 1
            self.state.converged = self.convergence_fn(self.state)

    def finalize(self) -> SimulationResult:
        status = "ok" if self.state.converged else "warning"
        message = (
            "Coupled solve converged"
            if self.state.converged
            else f"Coupled solve reached max_iterations={self.max_iterations} without convergence"
        )
        return SimulationResult(
            status=status,
            message=message,
            outputs={"fields": self.state.fields, "residuals": self.state.residuals},
            metrics={"iterations": float(self.state.iteration)},
            metadata={"converged": self.state.converged},
        )

    def summary(self) -> Dict[str, object]:
        return {
            "iteration": self.state.iteration,
            "converged": self.state.converged,
            "residuals": self.state.residuals,
        }
