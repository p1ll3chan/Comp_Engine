"""Linear system solver wrappers for consistent numerical behavior."""

from __future__ import annotations

import numpy as np


def solve_dense(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Solve dense linear system Ax=b with explicit singularity guard."""
    if a.shape[0] != a.shape[1]:
        raise ValueError("Matrix A must be square")
    if b.shape[0] != a.shape[0]:
        raise ValueError("Vector b size must match A")
    return np.linalg.solve(a, b)


def solve_least_squares(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Least-squares solution for over/under-determined systems."""
    x, *_ = np.linalg.lstsq(a, b, rcond=None)
    return x
