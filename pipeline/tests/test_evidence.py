import importlib.util
import pathlib
import unittest

ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('evidence',ROOT/'evidence.py') if (ROOT/'evidence.py').exists() else None
evidence=importlib.util.module_from_spec(spec) if spec else None
if spec: spec.loader.exec_module(evidence)

class EvidenceTests(unittest.TestCase):
    def setUp(self): self.assertIsNotNone(evidence,'evidence collector must exist')
    def test_absent_metrics_are_not_fabricated(self):
        self.assertEqual(evidence.parse_metrics('No measured speed report supplied'),[])
    def test_report_preserves_observed_values_without_pipeline_claims(self):
        rows=evidence.parse_metrics('Model throughput: 31.25 FPS\nLatency: 4.2 ms\nPower: 19 W')
        self.assertEqual([(r['metric'],r['value'],r['unit']) for r in rows],[('fps',31.25,'FPS'),('latency',4.2,'ms'),('power',19.,'W')])
        self.assertIn('Model throughput',rows[0]['sourceLine'])
    def test_json_metrics_keep_path(self):
        rows=evidence.parse_metrics('{"benchmark":{"fps":24.5,"precision":"FP16"}}')
        self.assertEqual(rows[0]['jsonPath'],'benchmark.fps')
        self.assertEqual(rows[0]['value'],24.5)
    def test_missing_evidence_manifest_is_incomplete(self):
        manifest=evidence.build_manifest({})
        self.assertFalse(manifest['requiredFilesPresent'])
        self.assertEqual(manifest['status'],'incomplete')
        self.assertTrue(all(row['status']=='missing' for row in manifest['artifacts']))

if __name__=='__main__': unittest.main()
