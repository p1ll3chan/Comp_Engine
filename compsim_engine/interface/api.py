"""FastAPI interface for web-based simulation workflows."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict

from ..engine import CompSimEngine


def create_app():
    try:
        from fastapi import FastAPI
        from fastapi.responses import FileResponse
        from fastapi.responses import JSONResponse
        from fastapi.staticfiles import StaticFiles
    except Exception as exc:  # pragma: no cover
        raise RuntimeError("FastAPI is not installed. Install with `pip install fastapi uvicorn`.") from exc

    app = FastAPI(title="CompSim Engine API", version="0.1.0")
    engine = CompSimEngine()
    static_dir = Path(__file__).resolve().parent / "static"

    if static_dir.exists():
        app.mount("/static", StaticFiles(directory=static_dir), name="static")

    @app.get("/")
    def index():
        if static_dir.exists():
            return FileResponse(static_dir / "index.html")
        return {"message": "CompSim Engine API"}

    @app.get("/health")
    def health() -> Dict[str, str]:
        return {"status": "ok"}

    @app.get("/engines")
    def list_engines() -> Dict[str, str]:
        return engine.list_engines()

    @app.post("/run")
    def run_simulation(payload: Dict[str, Any]):
        result = engine.run(
            domain=str(payload["domain"]),
            dimension=str(payload["dimension"]),
            input_data=dict(payload.get("input_data", {})),
            options=dict(payload.get("options", {})),
        )

        return JSONResponse(
            {
                "status": result.status,
                "message": result.message,
                "metrics": result.metrics,
                "outputs": result.outputs,
                "metadata": result.metadata,
            }
        )

    return app
