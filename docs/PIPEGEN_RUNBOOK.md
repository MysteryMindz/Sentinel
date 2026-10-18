# Run Sentinel with real PipeGen perception

The authored application is ready to consume metadata. **The mandatory PipeGen tool flow and live NVIDIA run are not demonstrated by source code, synthetic replay, an authored graph/configuration or a hash manifest.** Complete the following on a suitable host and retain original evidence. The default local application port is 4173.

## 1. Prepare the actual GPU host

Use x86-64 Linux with NVIDIA GPU or Jetson with JetPack 6, and an X11 desktop session as specified in the supplied brief. A Windows NVIDIA driver alone does not establish a supported PipeGen/DeepStream runtime. Install PipeGen v0.5.1 using the [official developer portal](https://developer.craftifai.com/dashboard?tab=downloads), sign in, and follow its dependency instructions for the target platform. Keep the consented test video under `/home`.

From the Sentinel project directory on that host:

```bash
bash pipeline/preflight.sh > preflight.log 2>&1
cat preflight.log
```

Fix any failures before continuing. The script checks version, OS/session and available NVIDIA/GStreamer tools; it does not install anything or guarantee model compatibility. Jetson may lack `nvidia-smi`; check JetPack through installed packages and the board's own runtime tools. Keep the exact GPU, driver, JetPack if applicable, TensorRT and DeepStream versions with your evidence.

## 2. Complete all five stages in PipeGen

The official tool is a guided workflow. No undocumented headless generation/compile/export CLI flags are assumed here. `pipegen --version` is the version check explicitly required by the brief; use the installed application and its own controls for the five stages.

1. **Requirement:** Paste `pipeline/requirement.md`, select your actual source and resolve any tool questions. Use the explicit person-detection, tracking and confidence-preserving JSON output requirements.
2. **Pipeline IR:** Review the actual generated source, inference, tracking and output nodes and links. Save the actual node graph screenshot. Check coordinate dimensions and empty-frame output.
3. **Model:** Select a catalog-supported YOLO-family ONNX model and its compatible parser. Record exact model identifier, input shape, person label mapping and license. The sample authored JSON does not select a working model for you.
4. **Compiler:** Compile FP16 TensorRT on the target host. Save the actual engine, compiler log and original PipeGen speed report. Resolve all compile errors. A `.engine` filename is not compilation evidence by itself.
5. **Run:** Run the actual generated DeepStream application on the consented video/USB/RTSP source. Export the complete generated folder, including the real `run.sh`, models/configs and dependencies needed by that export. Preserve relative paths.

Inspect the export before executing it:

```bash
bash pipeline/inspect_export.sh /home/USER/sentinel-pipegen-export
```

Read the real generated `run.sh`; use its actual documented arguments if present. A typical *argument-free* script can be run as below only after confirming it needs no arguments:

```bash
cd /home/USER/sentinel-pipegen-export
set -o pipefail
bash ./run.sh 2>&1 | tee /home/USER/sentinel-runtime.log
```

Do not replace the generated app with our Python bridge and call that the PipeGen flow. The bridge performs transport/validation only and does no inference.

## 3. Connect metadata to the application

Start the local service with `npm start` from the Sentinel folder; open `http://127.0.0.1:4173`. If the service uses `INGEST_TOKEN`, set the same environment variable in the bridge shell. Never put tokens, MQTT passwords or RTSP credentials in source files.

Preferred PipeGen output: one frame per line as UTF-8 NDJSON with source ID, epoch-millisecond/ISO timestamp, stable tracking ID, person class, confidence and boxes. Keep no-person frames. If boxes are already normalized in `bbox`, no dimensions are needed. If using raw `rect_params` pixels, include `frame_width`/`frame_height`, or supply the actual tracker coordinate dimensions explicitly:

```bash
python3 pipeline/bridge.py --file /home/USER/sentinel/frames.ndjson \
  --state /home/USER/sentinel/bridge-offset.json \
  --quarantine /home/USER/sentinel/invalid-metadata.ndjson \
  --endpoint http://127.0.0.1:4173/api/frames \
  --provenance pipegen
```

For dimensionless full NVIDIA `nvmsgconv` pixel JSON, add `--width ACTUAL_WIDTH --height ACTUAL_HEIGHT`. Use tracker/mux coordinate dimensions, which can differ from original camera dimensions. Wrong dimensions can place a person in the wrong zone. Full schema supports a single object per message and may omit empty frames: prefer a frame-level custom output/probe if exits and dwell timing must be reliable. Pipe-delimited minimal metadata without confidence is rejected; choosing confidence 1.0 would be fabricated evidence. Tracking-only confidence -0.1 and untracked ID `18446744073709551615` are rejected. Configure inference cadence to deliver valid detector confidence at the required interval.

`pipeline/deepstream_probe.py` is an optional authored helper for a generated **Python** DeepStream app with NVIDIA `pyds` available. Attach it after the tracker and before tiling/OSD and pass the actual rectangle-coordinate width/height. It emits frame-level NDJSON including empty frames. This helper has syntax verification only here: its pyds/GPU runtime is unverified. A generated C++ app needs its own supported metadata output or a matching C++ pad probe; this file is not a drop-in C++ adapter.

For a bounded JSON file containing a frame or array of frames:

```bash
python3 pipeline/bridge.py --json /home/USER/sentinel/observed-frames.json --provenance pipegen
```

For the included synthetic **schema example**, always preserve replay labeling:

```bash
python3 pipeline/bridge.py --json pipeline/examples/frame-schema.json --provenance replay
```

Do not replay old frames into an already advanced source timeline; reset a test instance or choose a distinct source ID. `--source replay-review-1` overrides the input source ID without inventing detections. Wall-clock timestamps are used for provenance and temporal order; never mix source clocks or milliseconds with seconds.

## 4. Optional MQTT input

File mode needs only Python's standard library. MQTT mode requires `paho-mqtt` (v2 API), a broker and the actual PipeGen output topic:

```bash
python3 -m pip install paho-mqtt
python3 pipeline/bridge.py --mqtt-host 127.0.0.1 --topic sentinel/frames --provenance pipegen
```

The command installs a third-party Python package from the configured package index; review dependencies/version in your environment. Broker username/password are read from `MQTT_USERNAME`/`MQTT_PASSWORD`; set `MQTT_TLS=1` for TLS and select the correct `--mqtt-port`. No broker is bundled or silently provisioned. MQTT callback input has no durable local spool and cannot guarantee ingestion during HTTP outages; use file mode for resumable evidence capture. No actuator/FirmGen/Closed Loop claim follows from MQTT input alone.

## 5. Recovery and operational limits

File mode checkpoints only successful delivery or explicitly quarantined malformed/schema-invalid input. It leaves partial trailing lines unread until completed, retries transient HTTP failures with bounded backoff, and resumes byte offsets across restart. Invalid input stops the process unless `--quarantine` is supplied; authorization and permanent server errors always stop it. Treat that stderr as actionable, fix the cause and restart. Do not discard rejected files.

Rotation is detected by file identity or size shrink. Prefer rename rotation with a separate bridge per active file; concurrent copytruncate during an in-flight request can lose upstream data. Delivery is at least once, not exactly once: a crash between HTTP acceptance and checkpoint can repeat a frame. The app rejects/drops stale timestamps rather than counting them as a new temporal sample. Check the actual service response when recovering. Checkpoint files belong to one stream file and should not be shared between bridge processes.

Keep the service and bridge on the same trusted edge host where possible. Loopback is the default. Hosting the static UI does not host the Node ingestion process or a GPU pipeline. If ingest crosses machines, set up an explicit trusted network, authentication and TLS reverse proxy before changing the bind address. `INGEST_TOKEN` covers ingestion, not a complete multi-user operator auth system.

## 6. Capture mandatory evidence

Follow `docs/EVIDENCE.md`. Measure false positives/negatives with representative consented footage and record your method before making accuracy claims. Retain a screen recording showing both actual live inference and the downstream alert. The application has no verified safety certification and should not drive dangerous machinery.
