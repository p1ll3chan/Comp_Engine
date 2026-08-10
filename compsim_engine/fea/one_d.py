"""Native 1D bar finite element solver for fast baseline workflows."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List

import numpy as np

from ..numerical.linalg import solve_dense


@dataclass
class BarElement1D:
    node_i: int
    node_j: int
    e: float
    area: float
    length: float

    def stiffness(self) -> np.ndarray:
        k = self.e * self.area / self.length
        return k * np.array([[1.0, -1.0], [-1.0, 1.0]], dtype=float)


class BarSolver1D:
    """Small 1D bar solver with displacement BC elimination."""

    def __init__(self, node_positions: List[float], elements: List[Dict], loads: Dict[int, float], fixed_dofs: List[int]):
        self.node_positions = node_positions
        self.elements = [
            BarElement1D(
                node_i=int(el["node_i"]),
                node_j=int(el["node_j"]),
                e=float(el["E"]),
                area=float(el["A"]),
                length=abs(node_positions[int(el["node_j"])] - node_positions[int(el["node_i"])]),
            )
            for el in elements
        ]
        self.loads = loads
        self.fixed_dofs = set(fixed_dofs)

    def solve(self) -> Dict[str, object]:
        n = len(self.node_positions)
        k_global = np.zeros((n, n), dtype=float)
        f_global = np.zeros(n, dtype=float)

        for element in self.elements:
            k_local = element.stiffness()
            dofs = (element.node_i, element.node_j)
            for i, gi in enumerate(dofs):
                for j, gj in enumerate(dofs):
                    k_global[gi, gj] += k_local[i, j]

        for dof, force in self.loads.items():
            f_global[int(dof)] += float(force)

        free_dofs = [i for i in range(n) if i not in self.fixed_dofs]
        if not free_dofs:
            return {
                "displacements": [0.0] * n,
                "reactions": [0.0] * n,
                "stiffness_matrix": k_global.tolist(),
                "force_vector": f_global.tolist(),
            }

        k_ff = k_global[np.ix_(free_dofs, free_dofs)]
        f_f = f_global[free_dofs]

        u = np.zeros(n, dtype=float)
        u[free_dofs] = solve_dense(k_ff, f_f)

        reactions = (k_global @ u) - f_global

        return {
            "displacements": u.tolist(),
            "reactions": reactions.tolist(),
            "stiffness_matrix": k_global.tolist(),
            "force_vector": f_global.tolist(),
        }
