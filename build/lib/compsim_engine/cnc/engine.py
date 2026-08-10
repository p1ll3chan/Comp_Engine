"""CNC toolpath optimization engines for 2D/3D manufacturing workflows."""

from __future__ import annotations

from typing import Dict

from ..core.interfaces import BaseEngine
from ..core.models import SimulationDimension, SimulationRequest, SimulationResult, SolverMetadata
from .adapters import CNC2DAdapter, CNC3DAdapter


class CNC2DEngine(BaseEngine):
    def __init__(self) -> None:
        self.adapter = CNC2DAdapter()

    @property
    def metadata(self) -> SolverMetadata:
        return SolverMetadata(
            name="CompSim CNC 2D Adapter",
            domain="cnc",
            dimension=SimulationDimension.TWO_D,
            tags=["gcode", "optimization", "tsp", "dp", "greedy"],
        )

    def run(self, request: SimulationRequest) -> SimulationResult:
        output = self.adapter.optimize(request.input_data)
        return SimulationResult(
            status="ok",
            message="2D CNC optimization completed",
            outputs=output,
            metrics={
                "distance_improvement_pct": float(output.get("improvements", {}).get("distance_reduction", 0.0)),
            },
        )


class CNC3DEngine(BaseEngine):
    def __init__(self) -> None:
        self.adapter = CNC3DAdapter()

    @property
    def metadata(self) -> SolverMetadata:
        return SolverMetadata(
            name="CompSim CNC 3D Adapter",
            domain="cnc",
            dimension=SimulationDimension.THREE_D,
            tags=["gcode", "optimization", "multi-axis", "3d"],
        )

    def run(self, request: SimulationRequest) -> SimulationResult:
        output = self.adapter.optimize(request.input_data)
        return SimulationResult(
            status="ok",
            message="3D CNC optimization completed",
            outputs=output,
            metrics={
                "distance_improvement_pct": float(output.get("improvements", {}).get("distance_reduction", 0.0)),
            },
        )


def cnc_engines() -> Dict[SimulationDimension, BaseEngine]:
    return {
        SimulationDimension.TWO_D: CNC2DEngine(),
        SimulationDimension.THREE_D: CNC3DEngine(),
    }
