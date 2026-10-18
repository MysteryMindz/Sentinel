# Evidence register and capture procedure

**Current Track A qualification remains incomplete until the original PipeGen artifacts and actual NVIDIA runtime are supplied and reviewed.** `pipeline/evidence-status.json` deliberately records these files as missing. Source tests, synthetic screenshots and metadata transport tests do not replace them.

Required original artifacts:

| Artifact | Capture | What a reviewer must verify |
|---|---|---|
| PipeGen export | Export complete generated project after all five stages | Actual generated app/run.sh, selected model/parser/configs, dependency paths and tool provenance |
| Pipeline IR screenshot | Screenshot the real PipeGen node graph | Input → model/inference → tracker → output links correspond to the export |
| TensorRT engine | Keep actual Compiler-stage engine | Produced successfully for the recorded GPU/software environment and actually loaded at runtime |
| PipeGen speed report | Save original report, not transcribed invented values | Precision, model, input dimensions, hardware and measurement meaning; model FPS versus end-to-end FPS |
| Runtime log/video | Capture real DeepStream launch, inference and output | Same engine, live source, no fatal errors, tracked IDs, valid confidence, actionable incident |
| Repository link | Push reviewed source and export through the intended workflow | Repository accessible to judges and no secrets; large models handled through suitable storage |

Run this from the project root **after obtaining actual files**, replacing each path:

```bash
python3 pipeline/evidence.py \
  --ir /home/USER/evidence/pipegen-ir.png \
  --speed-report /home/USER/evidence/pipegen-speed-report.json \
  --runtime-log /home/USER/evidence/sentinel-runtime.log \
  --engine /home/USER/sentinel-pipegen-export/ACTUAL_MODEL.engine \
  --run-script /home/USER/sentinel-pipegen-export/run.sh \
  --output /home/USER/evidence/manifest.json
```

The manifest records SHA-256, byte length and supplied path for each artifact. Supplied files are labeled `supplied-unverified`; even a complete file set does not set `hardwareRunVerified` to true. A human must inspect them and witness the hardware run. A hash proves identity of a file, not authenticity of its contents.

The optional metric parser extracts only explicitly named measured values from supplied JSON/text/log reports. It never invents FPS, derives pipeline FPS from latency, or OCRs screenshot/PDF reports. The original report remains authoritative. Parsed JSON records its key path; text records its exact source line. Missing fields remain absent. Do not label an application processing benchmark as TensorRT or PipeGen speed.

Record this run context beside the originals:

```text
PipeGen version:
GPU/Jetson model and power mode:
OS, driver, DeepStream, TensorRT, JetPack if applicable:
Model identifier/license and ONNX hash:
Input source and consent/license:
Inference input dimensions and mux/tracker rectangle dimensions:
Precision and engine SHA-256:
Model speed report meaning and units:
Observed full-pipeline FPS and method, if measured:
Thresholds, zone polygon and UTC/IST run time:
Representative failures/limitations observed:
```

Optional bonus evidence is separate. INT8 needs actual calibration and measured performance/accuracy trade-off. Jetson needs an actual board run. Closed Loop needs PipeGen **and FirmGen** outputs driving a physical board, with FirmGen PRD/traceability and observed physical behavior. None is established by a draft firmware file, broker topic or mock UI.
