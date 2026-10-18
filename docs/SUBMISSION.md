# Submission copy and final checklist

**Use this status honestly:** Application prototype and integration package complete subject to recorded tests; mandatory PipeGen export, TensorRT/IR report and real supported hardware run remain to be obtained. Replace this status only after inspecting actual evidence. Do not submit fabricated screenshots or claim every mandatory condition has been met.

## Project description

**Sentinel — time-qualified hazard-zone incident monitoring**

Track: A, PipeGen (Perception).

Sentinel turns tracked person metadata into actionable workplace hazard-zone incidents. Its intended perception path is a PipeGen-generated ONNX person detector compiled to FP16 TensorRT and run in DeepStream on a supported NVIDIA Linux GPU/Jetson. Frame metadata flows through a validated JSON/optional MQTT adapter to the operator application. A configurable hazard polygon, confidence threshold, continuous dwell and per-track cooldown determine when an incident is created. Operators can review, acknowledge, resolve and export incidents with recorded provenance.

The authored application supports synthetic metadata replay for reproducible downstream demonstrations. Replay is labeled as replay and is not evidence of live camera inference. The bridge and requirement template are authored supporting integration code, not a substitute for the actual PipeGen five-stage flow/export. No measured accuracy, FPS, INT8/Jetson, FirmGen or Closed Loop bonus is claimed without the corresponding originals and observed run.

## Fields to fill from actual run

```text
Repository URL:
Team name and members:
PipeGen export location in repository:
Actual source type and source dimensions:
Actual model name, source/license and parser:
Actual precision and target GPU/runtime versions:
Actual JSON/MQTT output path/topic:
IR screenshot and speed-report links:
Hardware demonstration/runtime evidence link:
Measured metrics and measurement method, if any:
Known failures and unverified items:
```

Do not leave placeholders looking like completed claims. Keep camera/RTSP/broker credentials out of repository/video. Review model/video licenses before sharing files. If a large model/export cannot be committed directly, provide the appropriate judge-accessible artifact path and exact reproduction instructions while keeping original export structure.

## Submission authority and deadline conflict

The supplied official DOCX lists a 4:00 pm deadline; the user's later announcement says **October 18, 2026, 9:00 PM IST**, with a submission form to be shared. This package follows the user's stated current deadline, but the conflict requires confirmation with organizers. The DOCX names a [PipeGen submission form](https://forms.gle/eJyeCKCG2UH757QZ8); do not assume that form is the current active event form without checking the current announcement/organizer channel. The [event page](https://luma.com/5z8w42mq) is supplementary context.

## Before submission

- Confirm the current form and deadline with organizers.
- Obtain and inspect genuine PipeGen five-stage export, IR screenshot, compiled engine and original speed report.
- Demonstrate the real pipeline on supported NVIDIA GPU/Jetson hardware and save runtime evidence.
- Exercise person entry/dwell/exit and a non-trigger case end to end with the bridge and application.
- Export an incident showing correct source, timeline, rule configuration and provenance.
- Run app and Python tests; review `docs/VALIDATION.md` when available and state any remaining gaps.
- Supply a working repository link and accessible evidence; optional pitch/video only if useful.
- Submit only claims supported by those artifacts. Current application replay alone does not meet mandatory Track A qualification.

## Public application demo
https://sentinel-edge-safety.vercel.app is publicly accessible. Its incident workflow, comparison lab and exports passed production-browser checks. It is a static browser application with local browser storage; it does not host actual PipeGen/GPU inference. A public app URL does not replace the required repository URL or original tool evidence under the supplied brief.

