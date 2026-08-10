"""Configuration helpers for local solver adapter locations."""

from __future__ import annotations

import os
from pathlib import Path


def project_root() -> Path:
    return Path(__file__).resolve().parents[2]


def all_solvers_dir() -> Path:
    env_path = os.getenv("COMPSIM_ALL_SOLVERS_DIR")
    if env_path:
        return Path(env_path).expanduser().resolve()
    return (project_root() / "All_Solvers_Dir").resolve()
