# Sentinel project conventions

Use Node 20+ and plain ES modules. No npm installation is required for the application. The Python metadata bridge uses the standard library, with MQTT optional. Keep `src/engine.mjs` usable in Node and browsers. Keep replay provenance separate from PipeGen provenance and never show invented benchmarks. Test domain changes with `npm test`. Serve with `node server.mjs`. Run static packaging with `node scripts/build.mjs`. Real qualification requires the actual PipeGen export, IR screenshot, TensorRT report and GPU live run; authored templates are not those artifacts. Never commit runtime data, model weights or credentials.

