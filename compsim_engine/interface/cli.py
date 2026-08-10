"""Command line interface for CompSim Engine."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any, Dict

from ..engine import CompSimEngine


def _read_json_file(path: str) -> Dict[str, Any]:
    data = Path(path).read_text(encoding="utf-8")
    return json.loads(data)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="CompSim Engine CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    list_cmd = sub.add_parser("list", help="List registered engines")
    list_cmd.set_defaults(command="list")

    run_cmd = sub.add_parser("run", help="Run a simulation")
    run_cmd.add_argument("--domain", required=True, choices=["fea", "cnc"], help="Simulation domain")
    run_cmd.add_argument("--dimension", required=True, choices=["1d", "2d", "3d"], help="Dimension")
    run_cmd.add_argument("--input-json", required=True, help="Path to JSON input payload")

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    engine = CompSimEngine()

    if args.command == "list":
        print(json.dumps(engine.list_engines(), indent=2))
        return 0

    input_data = _read_json_file(args.input_json)
    result = engine.run(domain=args.domain, dimension=args.dimension, input_data=input_data)

    payload = {
        "status": result.status,
        "message": result.message,
        "metrics": result.metrics,
        "outputs": result.outputs,
    }
    print(json.dumps(payload, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
