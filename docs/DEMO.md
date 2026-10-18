# Two-minute judge demonstration

Use the correct mode statement at the start. For application-only demonstration: **“This is synthetic metadata replay validating our downstream incident workflow. We have not yet supplied the mandatory PipeGen/GPU evidence.”** For a completed real run, name the actual source, GPU and exported PipeGen project and show those originals. Do not present replay as real detections.

| Time | Show | Explain |
|---|---|---|
| 0:00–0:15 | Hazard camera scene and polygon | Workers can cross a restricted area briefly; a time-qualified rule helps an operator focus on sustained presence. |
| 0:15–0:35 | Person enters the zone; bottom-center footpoint and dwell state | Confidence, polygon membership and continuous dwell are checked against stable tracked identity. In live mode these detections must come from the actual PipeGen pipeline. |
| 0:35–0:55 | Incident appears after configured dwell | The event contains source, track, confidence, dwell, rule/configuration and provenance for review. The cooldown reduces repeat alarm spam. |
| 0:55–1:15 | Acknowledge, resolve and export the event | This is the actionable output, extending perception into an operator workflow. Export is inspectable evidence, not just colored boxes. |
| 1:15–1:35 | Safe transit, low-confidence/no-person case and adjustable polygon | Show a case that should not trigger. Explain occlusion, identity switches and camera calibration limits. |
| 1:35–2:00 | Pipeline/evidence view plus actual originals if available | Show all five PipeGen stages, real IR, TensorRT report, exported app and live runtime; otherwise state these qualification items remain missing. |

Preparation: start `npm start`, open `http://127.0.0.1:4173`, choose the intended source/mode, ensure test reset will not destroy needed evidence, record current thresholds and keep the source/export/evidence windows ready. For a real run, start the generated app and bridge before the timer. Use the same camera source ID for the live scene and metadata. Verify an empty frame clears/retires the track before repeating.

Recovery: export incident evidence before a demo reset. If camera or GPU processing fails, state that failure and use the labeled synthetic replay only to explain the application. It cannot substitute for the mandatory hardware demonstration. Preserve the error log for diagnosis.

Likely judge questions:

- **Why is PipeGen load-bearing?** In the intended real deployment it produces person detections/tracks through ONNX → TensorRT → DeepStream; Sentinel consumes its JSON output and cannot infer people from video itself. Mandatory evidence is needed to establish that integration in this submission.
- **How do you avoid nuisance alerts?** Confidence cutoff, bottom-center polygon membership, dwell threshold, cooldown and stale-track handling; each remains sensitive to detector/tracker quality and camera setup.
- **What sets this apart?** Editable zones, temporal qualification, operator lifecycle, incident exports and explicit evidence/provenance make the result reviewable and actionable.
- **Is this PPE detection?** No PPE model is implemented or claimed. This scope is person-in-hazard-zone monitoring.
- **What is the FPS/accuracy?** Quote only an actual PipeGen report or measured real run, with its method and hardware. Without those, no measured GPU/accuracy claim is available.
- **Does the alarm actuate hardware?** Operator incidents/exports are implemented. No FirmGen-flashed board/physical actuator/Closed Loop bonus is claimed without actual board evidence.
