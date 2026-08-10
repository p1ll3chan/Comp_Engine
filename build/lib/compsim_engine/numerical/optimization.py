"""Generic optimization helpers shared by CNC and future modules."""

from __future__ import annotations

from typing import Callable, List, Sequence, TypeVar

T = TypeVar("T")


def nearest_neighbor_path(points: Sequence[T], distance_fn: Callable[[T, T], float]) -> List[T]:
    """Construct a greedy nearest-neighbor traversal order."""
    if len(points) <= 1:
        return list(points)

    ordered = [points[0]]
    remaining = list(points[1:])

    while remaining:
        current = ordered[-1]
        next_point = min(remaining, key=lambda p: distance_fn(current, p))
        ordered.append(next_point)
        remaining.remove(next_point)

    return ordered
