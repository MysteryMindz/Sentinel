# Sentinel: PipeGen Requirement-stage input

**Authored specification to paste into PipeGen v0.5.1. This file is not a PipeGen export, Pipeline IR, TensorRT engine, speed report or proof of a GPU run.**

Build a workplace hazard-zone person-detection and tracking pipeline called Sentinel. Its output must drive a separate incident application, so PipeGen perception is the sole producer of real detections in live mode. Do not implement synthetic detections as live perception. I will review and approve the five stages in PipeGen: Requirement, Pipeline IR, Model, Compiler, Run.

## Requirement

Run on an x86-64 Linux NVIDIA GPU workstation in an X11 desktop session or NVIDIA Jetson with JetPack 6. Start with a consented video file under `/home` and permit switching to USB camera or RTSP. Keep camera credentials outside source control. Use a single 1280×720 source initially; retain actual configured inference/mux/output dimensions in generated configuration. Real-time video source processing and metadata must continue for frames without people.

Detect **person** objects with a catalog-supported YOLO-family ONNX detector. Prefer a small model appropriate for the target GPU and available parser; select the exact model and parser in the Model stage after checking its license and class mapping. Preserve confidence scores and add tracking with stable unique IDs per camera. A frame must contain source ID, timestamp with timezone or epoch milliseconds, frame dimensions and all tracked person boxes. Do not count object labels other than the selected model's actual person class as people.

Use FP16 TensorRT initially. No specific frame rate or detection accuracy is claimed before measurement. Require the Compiler stage to create a real TensorRT engine and its PipeGen speed report on the target hardware. Engines are hardware/software dependent; rebuild on the deployment GPU when necessary.

## Pipeline IR

Generate the source, decode, stream multiplex/batch, preprocessing, primary inference, tracking, optional OSD/display, and JSON metadata output stages supported by PipeGen. Confirm graph links and source dimensions. Save a screenshot of the actual Pipeline IR node graph. Keep metadata output every frame or at a known interval no greater than 200 ms for useful dwell-rule timing; measure effective cadence in the real run. Retain empty frames in JSON output to allow exit/clear behavior.

## Model

Select a genuinely supported detection ONNX model and matching DeepStream parser; show model provenance, license, input tensor shape and label map. Person mapping must be verified against the model, not assumed from every detector. Set an initial confidence cutoff of 0.55 but send measured detection confidence. Enable NvDCF or another supported tracker. Mark tracking-only detections with unknown confidence honestly; preferably emit detector-backed person confidence at the required cadence. Do not fabricate confidence for untracked or tracker-only objects.

## Compiler

Compile ONNX to a TensorRT FP16 engine. Save the engine, model/config files and full compiler log. Save the original PipeGen speed report including available precision, latency, throughput, hardware and power/accuracy metrics. Distinguish model benchmark throughput from full-pipeline FPS. If trying INT8, use representative calibration data and report measured accuracy, latency and power against FP16. INT8 and Jetson are optional bonuses, not baseline claims.

## Run and actionable output

Generate the actual DeepStream application and its `run.sh`; export the entire PipeGen folder. Run it with the source and configurations created by PipeGen. The application must provide JSON frame metadata (prefer append-only UTF-8 NDJSON) or a JSON MQTT message feed. For each emitted frame use this preferred envelope, with **normalized** box coordinates in [0,1]:

```json
{"sourceId":"workshop-cam","timestamp":1792324800000,"objects":[{"trackId":"42","classId":"person","confidence":0.91,"bbox":{"x":0.64,"y":0.25,"width":0.10,"height":0.52}}]}
```

This example is a schema example with synthetic values, not an observed detection. Emit empty `objects: []` frames. Alternatively emit common DeepStream raw `rect_params` pixel boxes alongside actual coordinate-system `frame_width` and `frame_height`; the supplied Python bridge normalizes those. NVIDIA full `nvmsgconv` schema with `object.id`, `object.person.confidence` and corner-based `object.bbox` is accepted with explicit coordinate dimensions. Pipe-delimited minimal schema without confidence is not sufficient for Sentinel's confidence rule. Choose a full/custom schema preserving confidence.

Sentinel consumes these frames over local HTTP, computes each person's bottom-center point against a user-adjustable hazard polygon, gates by confidence, and raises an incident after 1.8 seconds of continuous qualifying zone presence. It prevents repeat alarm spam with an 8-second per-track cooldown and treats lost tracks as stale after 3 seconds. These values are initial application defaults; retain runtime configuration and incident evidence. Runbook must show one worker entering, dwelling, exiting and one low-confidence/no-person case. JSON incident export and operator acknowledgement are the actionable outputs.

For the mandatory submission preserve the original PipeGen export, IR screenshot, TensorRT speed report, raw runtime log and hardware demonstration. This requirement file and authored adapter are supporting code only.
