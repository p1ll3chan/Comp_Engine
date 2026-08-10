"""Demo workflow showing programmatic use of CompSim Engine."""

from compsim_engine.engine import CompSimEngine


def run_demo() -> None:
    engine = CompSimEngine()

    print("Registered engines:")
    for key, name in engine.list_engines().items():
        print(f"  - {key}: {name}")

    print("\nRunning 1D FEA demo...")
    result = engine.run(
        domain="fea",
        dimension="1d",
        input_data={
            "nodes": [0.0, 1.0, 2.0],
            "elements": [
                {"node_i": 0, "node_j": 1, "E": 210e9, "A": 1e-4},
                {"node_i": 1, "node_j": 2, "E": 210e9, "A": 1e-4},
            ],
            "loads": {"2": 1000.0},
            "fixed_dofs": [0],
        },
    )

    print(result.message)
    print("Tip displacement:", result.outputs["displacements"][-1])


if __name__ == "__main__":
    run_demo()
