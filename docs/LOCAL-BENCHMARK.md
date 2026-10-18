# Measured local rule-engine performance

Measured 2026-10-18T15:22:50.073Z on Intel(R) Core(TM) i5-10300H CPU @ 2.50GHz, win32/x64, Node v24.19.0.

Generated metadata fixture: 2,000 frames, one object per frame, two warmups and eight measured repetitions.

Median processing time per metadata frame: 0.0332 ms. Slowest measured repetition average: 0.0382 ms/frame. These are per-repetition averages, not per-frame latency percentiles.

Normalization, polygon, dwell, cooldown and snapshot processing only. This is not model inference or end-to-end camera performance.

No GPU model inference, TensorRT compilation, detector accuracy, power measurement or PipeGen speed report was produced. Raw repetition measurements and environment are retained in LOCAL-BENCHMARK.json.
