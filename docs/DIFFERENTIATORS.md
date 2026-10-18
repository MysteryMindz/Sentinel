# Additional working features

## Rule comparison before deployment

Open Detection rules, select a comparison input and click Analyze scenario. Three independent instances of the same rule engine evaluate identical detections with the same polygon and cooldown. Quick uses 55 percent confidence and 0.5 second dwell, Balanced uses 65 percent and 1.8 seconds, and Conservative uses 80 percent and 3.5 seconds. The supplied generated example produces 3, 2 and 1 incidents respectively. The exact event decisions and timestamps are inspectable and exportable. A preset can be applied to the active rules without changing polygon or cooldown.

These counts describe deterministic behavior on that example, not detector accuracy or safety superiority. First-event offset is relative to metadata time, not system latency. Current-session metadata is used when available; otherwise the example is explicitly identified. No parameter set is called optimal without labeled real-world validation.

## Incident integrity receipts

Open Evidence and sources, export an integrity receipt, then import it into the verifier. The receipt contains incidents, context and a SHA-256 digest over canonical sorted-key JSON. Changing an incident status or context causes digest verification to fail. Retain the digest separately if comparing against an independently trusted copy.

This is content integrity, not an issuer signature or capture attestation. Anyone who can replace both payload and digest can generate a new matching receipt. It does not prove a camera observation, PipeGen generation, TensorRT compilation, GPU execution, or trustworthy timestamp.

## Reproducible measured local performance

Run `npm run benchmark`. Read `LOCAL-BENCHMARK.md` and the raw repetitions in `LOCAL-BENCHMARK.json`. The benchmark measures actual CPU execution of normalization, geometry, dwell, cooldown and snapshot processing across generated frame metadata. It records runtime, CPU, workload, warmups and measured repetitions. This report is not a PipeGen speed report and does not imply detector or end-to-end video throughput.

## Verification

The complete Node suite now has 25 passing tests, including four comparison and five receipt checks. The existing 12 Python tests remain passing. A fresh isolated-Chrome check verified comparison results, comparison JSON export, preset application, receipt export, a valid receipt, an altered receipt that failed verification, and 390-pixel mobile layout without horizontal overflow. No uncaught browser errors were observed. Images `rule-lab.png`, `receipt-verification.png` and `rule-lab-mobile.png` show the implemented features.

The user reports revised organizer rules allowing software-only submissions; the revised authoritative text/link has not yet been supplied or independently verified. Original hardware/PipeGen requirements remain recorded separately. No report asserts an unperformed GPU run.
