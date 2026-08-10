"""Matplotlib-based visualization utilities for solver outputs."""

from __future__ import annotations

from typing import Iterable, Sequence


def _import_matplotlib():
    import matplotlib.pyplot as plt

    return plt


def plot_1d_displacement(node_positions: Sequence[float], displacements: Sequence[float], scale: float = 1.0):
    plt = _import_matplotlib()
    fig, ax = plt.subplots(figsize=(8, 4))
    deformed = [x + scale * u for x, u in zip(node_positions, displacements)]

    ax.plot(node_positions, [0.0] * len(node_positions), "k--", label="original")
    ax.plot(deformed, [0.0] * len(deformed), "r-o", label="deformed")
    ax.set_xlabel("X")
    ax.set_yticks([])
    ax.set_title(f"1D Bar Deformation (scale={scale})")
    ax.grid(True, alpha=0.3)
    ax.legend()
    return fig


def plot_fea_2d_nodes(nodes: Iterable[dict], scale: float = 1.0):
    plt = _import_matplotlib()
    fig, ax = plt.subplots(figsize=(8, 6))

    nodes_list = list(nodes)
    x = [n["x"] for n in nodes_list]
    y = [n["y"] for n in nodes_list]
    y_def = [n["y"] + scale * n.get("displacement_v", 0.0) for n in nodes_list]

    ax.scatter(x, y, color="black", label="original nodes")
    ax.scatter(x, y_def, color="red", label="deformed nodes")
    ax.set_title(f"2D Node Deformation (scale={scale})")
    ax.set_xlabel("X")
    ax.set_ylabel("Y")
    ax.grid(True, alpha=0.3)
    ax.legend()
    return fig


def plot_fea_3d_nodes(nodes: Iterable[dict], scale: float = 1.0):
    plt = _import_matplotlib()
    fig = plt.figure(figsize=(8, 6))
    ax = fig.add_subplot(111, projection="3d")

    nodes_list = list(nodes)
    x = [n["x"] for n in nodes_list]
    y = [n["y"] for n in nodes_list]
    z = [n["z"] for n in nodes_list]

    x_def = [n["x"] + scale * n.get("ux", 0.0) for n in nodes_list]
    y_def = [n["y"] + scale * n.get("uy", 0.0) for n in nodes_list]
    z_def = [n["z"] + scale * n.get("uz", 0.0) for n in nodes_list]

    ax.scatter(x, y, z, color="black", label="original nodes")
    ax.scatter(x_def, y_def, z_def, color="red", label="deformed nodes")
    ax.set_title(f"3D Node Deformation (scale={scale})")
    ax.set_xlabel("X")
    ax.set_ylabel("Y")
    ax.set_zlabel("Z")
    ax.legend()
    return fig


def plot_2d_toolpath(points: Sequence[tuple[float, float]]):
    plt = _import_matplotlib()
    fig, ax = plt.subplots(figsize=(8, 6))
    if points:
        x, y = zip(*points)
        ax.plot(x, y, "b-o")
    ax.set_title("2D Toolpath")
    ax.set_xlabel("X")
    ax.set_ylabel("Y")
    ax.grid(True, alpha=0.3)
    return fig


def plot_3d_toolpath(points: Sequence[tuple[float, float, float]]):
    plt = _import_matplotlib()
    fig = plt.figure(figsize=(8, 6))
    ax = fig.add_subplot(111, projection="3d")
    if points:
        x, y, z = zip(*points)
        ax.plot(x, y, z, "b-o")
    ax.set_title("3D Toolpath")
    ax.set_xlabel("X")
    ax.set_ylabel("Y")
    ax.set_zlabel("Z")
    return fig
