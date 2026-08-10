"""Numerical computation core: matrix and optimization utilities."""

from .linalg import solve_dense, solve_least_squares
from .matrix import assemble_global_matrix
from .optimization import nearest_neighbor_path

__all__ = [
    "solve_dense",
    "solve_least_squares",
    "assemble_global_matrix",
    "nearest_neighbor_path",
]
