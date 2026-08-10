"""Matrix assembly helpers used by finite element formulations."""

from __future__ import annotations

from typing import Iterable, Sequence

import numpy as np


def assemble_global_matrix(size: int, element_contributions: Iterable[tuple[np.ndarray, Sequence[int]]]) -> np.ndarray:
    """Assemble a dense global matrix from local element matrices and index maps."""
    k_global = np.zeros((size, size), dtype=float)

    for k_local, dof_indices in element_contributions:
        for i, gi in enumerate(dof_indices):
            if gi < 0:
                continue
            for j, gj in enumerate(dof_indices):
                if gj < 0:
                    continue
                k_global[gi, gj] += float(k_local[i, j])

    return k_global
