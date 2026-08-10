import unittest

from compsim_engine.engine import CompSimEngine


class TestCompSimEngine(unittest.TestCase):
    def test_registry_contains_expected_engines(self):
        engine = CompSimEngine()
        registered = engine.list_engines()

        self.assertIn("fea:1d", registered)
        self.assertIn("fea:2d", registered)
        self.assertIn("fea:3d", registered)
        self.assertIn("cnc:2d", registered)
        self.assertIn("cnc:3d", registered)

    def test_run_1d_bar_case(self):
        engine = CompSimEngine()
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

        self.assertEqual(result.status, "ok")
        self.assertIn("displacements", result.outputs)
        # Analytical for two serial bars: u = F*L_total/(E*A)
        expected = 1000.0 * 2.0 / (210e9 * 1e-4)
        self.assertAlmostEqual(result.outputs["displacements"][2], expected, places=10)


if __name__ == "__main__":
    unittest.main()
