"""FEA engines for 1D/2D/3D simulation workflows."""

from __future__ import annotations

from typing import Dict

from ..core.interfaces import BaseEngine
from ..core.models import SimulationDimension, SimulationRequest, SimulationResult, SolverMetadata
from .adapters import PyFEA2DAdapter, PyFEA3DAdapter
from .one_d import BarSolver1D


class FEA1DEngine(BaseEngine):
    @property
    def metadata(self) -> SolverMetadata:
        return SolverMetadata(
            name="CompSim Native 1D Bar Solver",
            domain="fea",
            dimension=SimulationDimension.ONE_D,
            tags=["bar", "linear", "structural"],
        )

    def run(self, request: SimulationRequest) -> SimulationResult:
        data = request.input_data
        solver = BarSolver1D(
            node_positions=list(data["nodes"]),
            elements=list(data["elements"]),
            loads=dict(data.get("loads", {})),
            fixed_dofs=list(data.get("fixed_dofs", [])),
        )
        output = solver.solve()
        return SimulationResult(
            status="ok",
            message="1D FEA solution completed",
            outputs=output,
            metrics={"num_nodes": float(len(data["nodes"])), "num_elements": float(len(data["elements"]))},
        )


class FEA2DEngine(BaseEngine):
    def __init__(self) -> None:
        self.adapter = PyFEA2DAdapter()

    @property
    def metadata(self) -> SolverMetadata:
        return SolverMetadata(
            name="CompSim PyFEA-2D Adapter",
            domain="fea",
            dimension=SimulationDimension.TWO_D,
            tags=["beam", "frame", "adapter"],
        )

    def run(self, request: SimulationRequest) -> SimulationResult:
        output = self.adapter.solve(request.input_data)
        return SimulationResult(
            status="ok",
            message="2D FEA solution completed via PyFEA-2D adapter",
            outputs=output,
            metrics={"num_dof": float(output.get("num_dof", 0))},
        )


class FEA3DEngine(BaseEngine):
    def __init__(self) -> None:
        self.adapter = PyFEA3DAdapter()

    @property
    def metadata(self) -> SolverMetadata:
        return SolverMetadata(
            name="CompSim PyFEA-3D Adapter",
            domain="fea",
            dimension=SimulationDimension.THREE_D,
            tags=["beam", "frame", "spatial", "adapter"],
        )

    def run(self, request: SimulationRequest) -> SimulationResult:
        output = self.adapter.solve(request.input_data)
        return SimulationResult(
            status="ok",
            message="3D FEA solution completed via PyFEA-3D adapter",
            outputs=output,
            metrics={"num_dof": float(output.get("num_dof", 0))},
        )


def fea_engines() -> Dict[SimulationDimension, BaseEngine]:
    return {
        SimulationDimension.ONE_D: FEA1DEngine(),
        SimulationDimension.TWO_D: FEA2DEngine(),
        SimulationDimension.THREE_D: FEA3DEngine(),
    }
