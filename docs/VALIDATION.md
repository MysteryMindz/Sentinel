# Verification record

Environment: Windows, Node.js 24, bundled Python 3.14, isolated headless Chrome. Verification completed October 18, 2026. These are application and synthetic metadata checks. No detector, camera, TensorRT, DeepStream or PipeGen inference was executed.

## Automated checks

- `npm test`: 25 passing Node tests. Includes polygon geometry, dwell continuity, confidence, cooldown, per-source ordering, tracker validation, input provenance, incident lifecycle, actual HTTP requests, invalid-batch atomicity, source limits, read-only document routes, token/origin validation, disk persistence and deduplication across server restart.
- `npm run check`: JavaScript syntax checks passed for the server, shared engine, dashboard and static builder.
- `npm run build`: static artifact built successfully. It contains the browser app, shared rules engine, documentation and authored pipeline helpers. It contains no GPU inference runtime.
- `python -m unittest discover -s pipeline/tests -v`: 12 passing tests. Normalization, validation, retry after real HTTP 503, checkpoint/tail recovery, missing-evidence inventory and explicit metric extraction.
- `tests/pipeline-integration.py`: real Python normalizer and transport sent synthetic DeepStream pixel metadata to the running HTTP service. One incident appeared with 1,800 ms dwell and replay provenance; a duplicate retry did not create a second incident.

## Browser verification

An isolated headless Chrome instance exercised the current local Node service at 1440 × 1000 and 390 × 844. Observed: intrusion replay generated an incident; inspection, acknowledgment and resolution changed the record; downloaded JSON contained the resolved state and replay provenance; rule configuration was applied through the API; safe passage completed with zero incidents; the mobile page had no horizontal overflow; mandatory PipeGen stages showed their missing evidence; the authored prompt route loaded; no uncaught browser exceptions occurred. The same workflow passed after the final input-provenance correction.

Screenshots: `sentinel-desktop.png`, `sentinel-viewport.png` and `sentinel-mobile.png`. Full-page mobile captures can show the fixed bottom navigation across the capture at the current viewport boundary. Navigation stays fixed during normal scrolling. Replay worker positions and the warehouse drawing are illustrative.

The pitch deck has seven editable slides and speaker notes. The bundled presentation finalizer checked package integrity, slide count, dimensions, text geometry and Arial font declarations. Every slide was rendered and visually inspected; native Microsoft PowerPoint execution was not performed.

## Unverified boundaries

Actual PipeGen generation and export; model source/parser compatibility; GPU/TensorRT/DeepStream runtime; camera/RTSP ingestion; MQTT broker; pyds probe execution; shell helpers on target Linux; real detection quality, latency, power and reliability; board firmware and all optional hardware bonuses. The local operator API is trusted-machine only, not an internet-facing authenticated service.

## Current public release

Published at https://sentinel-edge-safety.vercel.app. Production deployment reached READY. Isolated Chrome verified public access without authentication, source hash parity, comparison presets, intrusion incidents, acknowledgment/resolution, JSON download, reload persistence, and mobile layout. No uncaught browser errors occurred. See PUBLIC-VALIDATION.json for the dated evidence. This is the static browser demo; GPU inference and the local Node ingestion server are not hosted.

## Earlier release attempts

Local application and static package are verified within the scope above. A private Sites registration was created but the connector later selected a different account and returned `project_not_found`; no Sites deployment succeeded. A Vercel production publish was rejected by automatic approval review because the specific public publication/audience lacked explicit authorization. Those attempts did not publish; the later explicitly authorized deployment succeeded. GitHub CLI authentication was invalid. The downloadable source archive and local Git repository do not constitute a submitted repository link.

Highest-priority action: obtain a prepared supported GPU host or sufficient local disk, complete the actual five-stage PipeGen flow, attach genuine IR/TensorRT/runtime artifacts, then connect its output and repeat the real-source incident journey. Confirm the current submission form and deadline with organizers. Publication and final submission remain separate from application validation.

Static deployment artifact also passed an independent isolated-Chrome test: browser-only fallback, synthetic JSON file import, acknowledge/resolve, persisted state after reload, and CSV download. This test served dist/ without any API server before the subsequent public release.


Additional checks: four rule-comparison and five SHA-256 receipt tests pass. Isolated Chrome verified comparison JSON, preset application, receipt export/verification and deliberate tamper detection, plus mobile overflow. Actual CPU rule measurements are retained in LOCAL-BENCHMARK.md/json; no GPU measurements exist. Publication was retried after the user replied ok: team-scoped Vercel access returned403, no CLI credentials were present, and the personal-scope attempt was rejected by automatic approval review for insufficient explicit payload/audience authorization. Those earlier attempts did not publish; the later explicitly authorized production release succeeded.




UI copy refinement: repeated synthetic terminology was shortened to Demo data / Generated example. The evidence view still states that GPU inference was not executed, and exported records retain accurate provenance. Syntax checks, static build and25 Node tests passed for this copy-only update. The UI detector also reported pre-existing typography/contrast warnings outside this copy change; no accessibility certification is claimed.



## Approved UI refinement — live verification

The refinement adds readable hierarchy, direct overview acknowledge/resolve actions, labeled phone navigation, and incident cards on phones. Current verification: 25 Node tests, syntax checks and static build passed. Local Chrome exercised 390px, 1024px and 1440px views, real API-backed incident actions, reload persistence, filtered JSON download, rule comparison, and zone drawing/saving. Production Chrome passed HTTP 200, published source hash parity, comparison presets, intrusion incidents, direct overview actions, exported resolved state, reload persistence, visible mobile labels, no overflow and no uncaught browser exceptions on 2026-10-18. See UI-REFINEMENT.md and PUBLIC-VALIDATION.json. Hardware boundaries remain unchanged.
