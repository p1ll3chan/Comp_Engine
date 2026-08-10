"""Visualization helpers for mesh, deformation, and toolpath rendering."""

from .plots import (
    plot_1d_displacement,
    plot_2d_toolpath,
    plot_3d_toolpath,
    plot_fea_2d_nodes,
    plot_fea_3d_nodes,
)

__all__ = [
    "plot_1d_displacement",
    "plot_fea_2d_nodes",
    "plot_fea_3d_nodes",
    "plot_2d_toolpath",
    "plot_3d_toolpath",
]
