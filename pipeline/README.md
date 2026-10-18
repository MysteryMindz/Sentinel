# PipeGen integration package

Start with `../docs/PIPEGEN_RUNBOOK.md` and paste `requirement.md` into the actual PipeGen Requirement stage. `examples/pipeline.authored-template.json` is explicitly an authored planning template. It is not usable as a PipeGen IR/export by renaming it.

- `bridge.py`: standard-library NDJSON/JSON to Sentinel HTTP adapter, optional paho MQTT input; use `--provenance replay` for all synthetic examples.
- `preflight.sh`: read-only Linux/GPU/tool/session checks.
- `inspect_export.sh`: inventory and read the actual generated export/run.sh before execution.
- `deepstream_probe.py`: optional authored pyds adapter for compatible generated Python apps; GPU runtime unverified.
- `evidence.py`: inventory/hash real evidence and extract explicit source-report metrics without inventing values.
- `evidence-status.json`: current mandatory original files are missing; this is an honest status artifact, not generated GPU evidence.

Verify the adapter/evidence logic:

```bash
python3 -m unittest discover -s pipeline/tests -v
python3 -m py_compile pipeline/bridge.py pipeline/evidence.py pipeline/deepstream_probe.py
```

Python tests cover canonical/pixel/full-schema normalization, invalid/confidence/bounds validation, interrupted tail/checkpoint recovery, real local HTTP retry and honest evidence/metrics handling. They do not run a detector, TensorRT, DeepStream, PipeGen or an MQTT broker.
