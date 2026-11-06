import ast
import unittest
from pathlib import Path


class DetectorApiTests(unittest.TestCase):
    def test_detect_endpoint_skips_qr_and_eartag_identification(self):
        source = Path(__file__).parents[1] / "app" / "main.py"
        module = ast.parse(source.read_text(encoding="utf-8"))
        route = next(
            node for node in module.body
            if isinstance(node, ast.AsyncFunctionDef) and node.name == "detect_registered_species"
        )
        calls = [
            node for node in ast.walk(route)
            if isinstance(node, ast.Call)
            and isinstance(node.func, ast.Name)
            and node.func.id == "run_in_threadpool"
        ]

        self.assertEqual(len(calls), 1)
        call = calls[0]
        self.assertEqual(len(call.args), 2)
        self.assertIsInstance(call.args[0], ast.Name)
        self.assertEqual(call.args[0].id, "detect_goat_sheep")
        include_identification = next(
            (keyword.value for keyword in call.keywords if keyword.arg == "include_identification"),
            None,
        )
        self.assertIsInstance(include_identification, ast.Constant)
        self.assertIs(include_identification.value, False)


if __name__ == "__main__":
    unittest.main()
