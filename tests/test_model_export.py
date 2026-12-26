"""Verify both model exports and replay held-out data without retraining."""
import json
from pathlib import Path
import unittest
from ml.train import TEST_SEEDS, examples, score

ROOT = Path(__file__).resolve().parents[1]


class ExportTests(unittest.TestCase):
    def test_browser_and_python_share_the_forest(self):
        forest = json.loads((ROOT / 'ml/forest.json').read_text())
        first = (ROOT / 'DrainWatch/model.js').read_text(encoding='utf-8').splitlines()[0]
        self.assertEqual(len(forest), 24)
        self.assertEqual(forest, json.loads(first.removeprefix('const trees=').removesuffix(';')))

    def test_window_metrics(self):
        forest = json.loads((ROOT / 'ml/forest.json').read_text())
        counts = dict(tp=0, tn=0, fp=0, fn=0)
        for seed in TEST_SEEDS:
            for features, target, _, _ in examples(seed):
                predicted = score(forest, features) >= .5
                counts[('t' if target == predicted else 'f') + ('p' if predicted else 'n')] += 1
        self.assertEqual(counts, dict(tp=433, fp=78, tn=2311, fn=58))
