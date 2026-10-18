import {performance} from 'node:perf_hooks';
import {cpus,platform,arch} from 'node:os';
import {mkdir,writeFile} from 'node:fs/promises';
import {SafetyEngine} from '../src/engine.mjs';
const frames=Array.from({length:2000},(_,i)=>({sourceId:'GENERATED-BENCHMARK',timestamp:1700000000000+i*50,objects:[{trackId:'generated-person',classId:'person',confidence:.95,bbox:{x:i%200<120?.65:.2,y:.3,width:.1,height:.3}}]}));
const runs=[];for(let run=0;run<10;run++){const e=new SafetyEngine();const start=performance.now();for(const f of frames)e.ingest(f,{provenance:'replay'});const elapsedMs=performance.now()-start;if(run>=2)runs.push({elapsedMs,frames:frames.length,incidentCount:e.incidents.length});}
const sorted=runs.map(r=>r.elapsedMs/frames.length).sort((a,b)=>a-b);
const report={schema:'sentinel-local-rule-benchmark-v1',measuredAt:new Date().toISOString(),kind:'measured CPU rule-engine benchmark',workload:{origin:'generated metadata fixture',frames:2000,objectsPerFrame:1,warmupRuns:2,measuredRuns:8},environment:{node:process.version,platform:platform(),architecture:arch(),cpu:cpus()[0]?.model},results:{medianMsPerMetadataFrame:(sorted[3]+sorted[4])/2,slowestRepetitionMsPerMetadataFrame:sorted[7],runs},scope:'Normalization, polygon, dwell, cooldown and snapshot processing only. This is not model inference or end-to-end camera performance.',gpuInferenceExecuted:false,tensorRTEngineCompiled:false,pipegenSpeedReport:false};
await mkdir('docs',{recursive:true});await writeFile('docs/LOCAL-BENCHMARK.json',JSON.stringify(report,null,2)+'\n');
await writeFile('docs/LOCAL-BENCHMARK.md',`# Measured local rule-engine performance\n\nMeasured ${report.measuredAt} on ${report.environment.cpu}, ${report.environment.platform}/${report.environment.architecture}, Node ${report.environment.node}.\n\nGenerated metadata fixture: 2,000 frames, one object per frame, two warmups and eight measured repetitions.\n\nMedian processing time per metadata frame: ${report.results.medianMsPerMetadataFrame.toFixed(4)} ms. Slowest measured repetition average: ${report.results.slowestRepetitionMsPerMetadataFrame.toFixed(4)} ms/frame. These are per-repetition averages, not per-frame latency percentiles.\n\n${report.scope}\n\nNo GPU model inference, TensorRT compilation, detector accuracy, power measurement or PipeGen speed report was produced. Raw repetition measurements and environment are retained in LOCAL-BENCHMARK.json.\n`);
console.log(JSON.stringify({kind:report.kind,medianMsPerMetadataFrame:report.results.medianMsPerMetadataFrame,runs:8,gpuInferenceExecuted:false}));


