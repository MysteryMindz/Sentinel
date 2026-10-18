# Sentinel requirements and delivery register

Authoritative source: user-supplied `Embedded SF_ CraftifAI Physical AI Hackathon — Official Problem Statement.docx`, sections Core Challenge, Mandatory Requirements, Submission & Deliverables and Setup Checklist. Track A selected. User's announcement specifies October 18, 2026, 21:00 IST; the attached older venue brief says 16:00 and its linked Luma event describes October 10 in San Francisco. We follow the user's deadline for this build; organizer acceptance and the current submission form need confirmation. Track B is an alternative, not a requirement to implement both tracks.

## Acceptance matrix

| ID | Source and classification | Observable acceptance | Owner / priority / budget | Evidence / status |
|---|---|---|---|---|
| A1 | Mandatory Requirements: full PipeGen flow / mandatory | Requirement, Pipeline IR, Model, Compiler and Run completed inside actual PipeGen | User account + GPU / P0 / external | Authored prompt and integration only; actual flow missing |
| A2 | Mandatory Requirements: TensorRT / mandatory | A model compiled to TensorRT with PipeGen speed report | GPU / P0 / external | Missing actual engine/report; never substitute a sample report |
| A3 | Mandatory Requirements: live run / mandatory | Exported DeepStream app runs on video/camera/RTSP on Linux NVIDIA GPU or Jetson | GPU / P0 / external | GTX 1650 and Ubuntu WSL2 present; PipeGen/Docker absent; ~26 GiB host free space below reported image footprint |
| A4 | Mandatory Requirements: actionable output / mandatory | Person metadata generates time-qualified hazard incidents and JSON output | Engine agent / P0 / 12 min | Implemented downstream: 16 Node tests, 12 Python tests, real HTTP and browser journey; actual detector input unverified |
| A5 | Mandatory Requirements: deep integration / mandatory | Actual PipeGen metadata is the perception input; no other detector silently stands in | Pipeline agent / P0 / 14 min | Adapter authored; live integration unverified until A1–A3 |
| S1 | Submission & Deliverables: working prototype / mandatory | Demonstrate real GPU pipeline and actionable UI | All / P0 / external + 5 min QA | Browser replay supports app QA only; GPU demo missing |
| S2 | Submission & Deliverables: source / mandatory | Repository link includes actual PipeGen export folder | Root + user / P0 / 4 min | Source archive provided; GitHub authentication invalid and actual export missing |
| S3 | Submission & Deliverables: description / mandatory | Explain problem, track, inputs/tasks/models/precision/outputs | Pipeline agent / P0 / 2 min | Documentation in docs and pipeline; actual selected model awaits PipeGen |
| S4 | Submission & Deliverables: evidence / mandatory | Pipeline IR screenshot and real TensorRT speed report | User GPU / P0 / external | Missing; evidence capture tools must preserve this gap |
| B1 | Closed loop / optional | PipeGen event drives FirmGen-generated physical-board action | Deferred | Hardware unavailable; no bonus claim |
| B2 | Edge optimization / optional | INT8 or Jetson plus measured speed/power/accuracy tradeoffs | Deferred | No measurements or bonus claim |
| P1 | Proposed differentiation | Footpoint polygon zones + dwell threshold + confidence filtering + cooldown | Engine agent / P1 / 8 min | Implemented and verified with synthetic geometry/timing tests |
| P2 | Proposed differentiation | Incident acknowledge/resolve, local durable state, export with provenance | Engine + UI / P1 / 8 min | Implemented; HTTP restart persistence and Chrome ack/resolve/export checks passed |
| P3 | Proposed differentiation | Editable zone, scenarios, evidence import, clear replay labeling | UI agent / P1 / 12 min | Implemented; desktop and 390px Chrome checked. Zone geometry validated; freehand pointer editing not separately automated. |

## Architecture and plan

Flow: actual PipeGen DeepStream metadata → Python bridge → Node HTTP ingestion → shared deterministic zone engine → persisted incidents and SSE → operations dashboard → operator acknowledgment and JSON/CSV export. Browser-only replay runs the same zone engine locally and stores its own state in localStorage. This mode demonstrates downstream logic and is visibly synthetic.

1. Engine agent owns `src/`, `tests/`, `server.mjs` and `package.json`: write failing behavior tests; implement ingestion, validation, time-qualified detection, lifecycle and persistence; run tests.
2. Dashboard agent owns `public/`: implement responsive incident operations, replay, config, import/export and honest integration status; root verifies actual interactions.
3. Pipeline agent owns `pipeline/`, `firmware/` and docs other than this file: prompt, bridge, real-runtime preflight, evidence tools and demo instructions; verify parser/bridge behavior.
4. Root owns build/package/deployment: collect agent changes, run complete checks, exercise critical UI flows, inspect mobile, package source and deployment, reconcile this matrix.

Dependencies: UI and server use `SafetyEngine`, `normalizeFrame` and `DEFAULT_CONFIG`; metadata uses normalized 0..1 boxes and per-source timestamps. External service errors must be visible, malformed payloads rejected, timestamps ordered, no fabricated GPU statistics, no raw camera frames persisted by default. This is a hackathon prototype, not a certified safety system.

## Verification risks

- Source dimensions are required before pixel boxes can be normalized.
- Tracker identity switches can repeat incidents; cooldown limits repetition but cannot repair detector tracking.
- Delayed/reordered metadata must not invent elapsed dwell.
- Replay/UI state is separate from live server state; label provenance at the incident boundary.
- No physical camera or GPU accuracy claim is supported by synthetic tests.

## Build timebox

The build began about 20:26 IST, with delivery targeted by 20:56 IST. Complete implementation in the first 18 minutes, integration/browser QA in the next 7, packaging/audit in the final 5. Missing external GPU/account evidence remains a visible qualification blocker regardless of code completeness.


## Additional completed features
P4: Rule comparison lab implemented; four tests and browser analyze/export/apply passed.
P5: SHA-256 content receipts implemented; five tests and browser original/altered verification passed. No issuer or hardware attestation.
P6: Actual local CPU rule-engine measurements recorded in LOCAL-BENCHMARK.md and raw JSON. Not a TensorRT or PipeGen report.

