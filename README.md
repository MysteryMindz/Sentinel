# Sentinel

A person briefly crossing a marked zone and someone staying inside it should produce different alerts. Sentinel converts tracked positions and time in the zone into incidents an operator can review.

[**Open browser replay**](https://sentinel-edge-safety.vercel.app) · [Local demo](#run-locally) · [Evidence](docs/VALIDATION.md) · [Demonstrate the application](#demonstrate-the-application)

> **Project status:** Downstream synthetic replay and integration bridge are present. Official PipeGen export, TensorRT and GPU qualification remain incomplete; not safety certified.

**Replay the same crossing**  
Compare Quick, Balanced and Conservative on the same frames. Find the first frame that triggers an incident in each preset, then inspect the exported evidence for that event.

![Illustrative Sentinel workflow: Ingest: Tracked metadata → Evaluate: Zone + dwell rules → Review: Incident workflow → Export: Evidence & receipts](docs/portfolio-flow.svg)

<sub>Animated workflow illustration; not a recording or performance result.</sub>

Workplace hazard-zone incident monitoring for the CraftifAI PipeGen track. Sentinel turns tracked person metadata into time-qualified, reviewable incidents with a configurable polygon zone, confidence filtering, dwell thresholds, cooldown, operator acknowledgment and evidence export.

The rule-comparison lab evaluates Quick, Balanced and Conservative presets on the same frame sequence before applying a change. Incident integrity receipts use canonical SHA-256 hashing with an in-app verifier. A reproducible CPU rule-engine benchmark reports actual local measurements separately from unmeasured detector/GPU performance. See `docs/DIFFERENTIATORS.md` for demonstration steps and limits.

**Current qualification status: incomplete.** The application, metadata bridge and integration instructions are authored here. A genuine PipeGen five-stage session, exported DeepStream application, compiled TensorRT engine, speed report, Pipeline IR screenshot and GPU live-run evidence still have to be produced with CraftifAI. Synthetic replay proves downstream application behavior only. No accuracy, real-world safety or GPU performance claims are made.

## Run locally

Requires Node.js 20 or later. No npm installation or service account is required to run the application.

```powershell
cd outputs/sentinel
npm test
npm start
```

Open http://127.0.0.1:4173 for the animated landing page, then choose **Open workspace**. The dashboard is also available directly at http://127.0.0.1:4173/dashboard.html. The Node service stores incidents under the ignored `data/` directory. It serves a same-origin JSON API and Server-Sent Events for incoming metadata. The shared deterministic domain engine runs in the browser for synthetic replay. Replay data is labeled separately from ingested metadata; provenance indicates the transport path, not an independently attested GPU run.

## Demonstrate the application

1. Start a zone-intrusion synthetic replay and observe the person’s footpoint crossing the restricted polygon.
2. Wait for the configured dwell threshold; inspect the newly created incident.
3. Acknowledge, then resolve the incident. Export JSON or CSV and inspect the recorded provenance and dwell.
4. Change confidence/dwell or draw a new zone; run a safe-passage scenario to check that no hazard incident appears.
5. Use the evidence and pipeline views to distinguish the authored integration from missing official GPU evidence.

The static hosted version supports browser replay and local file import. It does not include a GPU, detector, MQTT broker or the Node ingestion server. Real-time PipeGen ingestion is available in the locally running Node service; configure the bridge on a Linux GPU host after exporting from PipeGen.

## Connect actual PipeGen metadata

Read [the requirements register](docs/REQUIREMENTS.md), then the pipeline instructions in `pipeline/` and the demo/submission notes in `docs/`. Import the natural-language requirement into PipeGen v0.5.1, review its generated IR and model choice, compile TensorRT on the actual GPU, retain the speed report, run its generated `run.sh`, and connect its actual JSON metadata through `pipeline/bridge.py` to `/api/frames`. Do not rename the authored templates as a PipeGen export.

## HTTP contract

- `GET /api/health` and `GET /api/state`: readiness and current engine state.
- `POST /api/frames`: normalized frame or `{ "frames": [...] }`; metadata is validated before incident processing.
- `GET /api/events`: SSE state updates.
- `POST /api/incidents/:id/acknowledge` and `/resolve`: operator state transitions.
- `POST /api/config`: validated rule settings. `POST /api/reset`: local test reset.

Normalized frames contain `sourceId`, millisecond `timestamp` and `objects` with stable `trackId`, `classId: "person"`, `confidence` and `bbox: {x,y,width,height}` in 0..1 image coordinates. The rule uses the bottom-center of each person box. Default dwell is 1,800ms; confidence is 0.55. See engine tests for edge handling.

## Deployment

```powershell
node scripts/build.mjs
```

The `dist/` output is a static browser application. `.openai/hosting.json` records a Sites registration; no deployment succeeded because the connected account changed. `vercel.json` prepares the alternative static deployment. The browser demo is now public at https://sentinel-edge-safety.vercel.app after explicit authorization. Live production browser checks are recorded in `docs/PUBLIC-VALIDATION.json`. For a full local/edge service use `node server.mjs` on the same trusted machine as the bridge. The default bind address is loopback. Do not expose the operator API directly to the internet: authentication, TLS and deployment-specific access controls are required first. `INGEST_TOKEN` protects ingestion when configured; it is not a general operator login.

Rollback for static hosting: redeploy the prior saved version. For the local service: stop the process, retain `data/`, restore the prior source revision, then restart. Never roll back or replace an actual GPU engine across different GPU/driver environments without recompilation and validation.

## Verification and limitations

Tests and browser evidence are recorded in `docs/VALIDATION.md` when complete. Source metadata is not an image detector. Track identity switches, occlusion, missed detections and camera calibration affect real behavior; a false negative is possible. This prototype is an operator aid and has not been certified or validated for workplace safety. No board/FirmGen, Closed Loop or INT8/Jetson bonus is claimed without their actual evidence.

For a synthetic bridge smoke test while the local server is running with default rules:

```powershell
python pipeline/bridge.py --file pipeline/examples/synthetic-intrusion.ndjson --provenance replay --once
```

This is authored example metadata, not a PipeGen or camera output. Keep replay provenance when using it. Importing the same NDJSON file through the dashboard labels it as supplied/unverified metadata.

## License

Project source authored for this submission is available under the MIT license in `LICENSE`. Third-party models, exports, datasets and videos retain their own licenses; none are bundled as if owned by this project.


## Landing page and publishing

The landing page uses the established green/lime palette, an animated zone-entry diagram with pause and manual stages, native FAQ disclosures, mobile navigation, and reduced-motion support. Workspace and feature links open the existing application at `/dashboard.html`; the domain engine and storage contracts are unchanged.

The public demo is https://sentinel-edge-safety.vercel.app.

To push this committed project to your own empty GitHub repository, replace the URL and run from any PowerShell directory:

```powershell
git push "https://github.com/YOUR_USERNAME/YOUR_REPO.git" HEAD:main
```

GitHub credentials with repository write access are required. This command preserves remote history and does not force-push. An existing repository with conflicting history will reject the push rather than overwrite it.
