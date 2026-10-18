# Pipeline adapter verification

Observed during this task on October 18, 2026:

```text
python -m unittest discover -s outputs/sentinel/pipeline/tests -v
Ran 12 tests — OK

python -m py_compile outputs/sentinel/pipeline/bridge.py outputs/sentinel/pipeline/deepstream_probe.py outputs/sentinel/pipeline/evidence.py
Exit code 0

python outputs/sentinel/pipeline/evidence.py --output outputs/sentinel/pipeline/evidence-status.json
incomplete: .../pipeline/evidence-status.json
```

Those commands were run from the task workspace, which contains `outputs/sentinel`. From the delivered project root, omit `outputs/sentinel/` from the paths.

Tests exercise real local HTTP request/retry against a transient 503 response; canonical/common DeepStream pixel/full-schema normalization; timezone conversion; confidence, bounds, duplicate-track and malformed-field handling; complete-line-only tailing, restart checkpoints and truncation; explicit-source metric extraction and missing-evidence reporting. Test inputs are synthetic fixtures. The transient 503 warning is intentionally produced by the retry test, followed by successful delivery.

Initial tests were observed failing before adapter/evidence implementations. A Windows sandbox temporary-directory ACL issue was resolved by creating ordinary isolated per-test folders inside the tests directory; test scratch is removed at test completion. No production behavior was relaxed to hide invalid metadata or fabricate metrics.

The following remain unverified by these checks: actual PipeGen installation/sign-in/five-stage workflow; model download/parser compatibility; TensorRT compilation and performance; DeepStream/GPU/pyds execution; real USB/RTSP input; actual MQTT broker transport; hardware accuracy/reliability; Shell execution under the target Linux distribution; FirmGen/actuator bonuses. The pad probe passed Python syntax checks only. No firmware, board-flash, INT8 or Jetson claim is made.

The separate Node/browser validation record covers the downstream application. Neither suite establishes mandatory Track A hardware qualification. Next required action: run the genuine five-stage PipeGen flow on a supported Linux NVIDIA host, then ingest its actual output and capture original evidence per `EVIDENCE.md`.
