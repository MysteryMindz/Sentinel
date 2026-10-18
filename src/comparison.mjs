import {SafetyEngine, normalizeFrame, DEFAULT_CONFIG} from './engine.mjs';

export const RULE_PRESETS = Object.freeze([
  Object.freeze({name:'Quick', confidence:.55, dwellMs:500}),
  Object.freeze({name:'Balanced', confidence:.65, dwellMs:1800}),
  Object.freeze({name:'Conservative', confidence:.8, dwellMs:3500}),
]);

/** Compare rules against one identical immutable metadata sequence, never model accuracy. */
export function compareRules(frames, configs) {
  if (!Array.isArray(frames) || frames.length === 0 || frames.length > 10000) throw new TypeError('Supply 1–10,000 metadata frames.');
  if (!Array.isArray(configs) || configs.length === 0 || configs.length > 12) throw new TypeError('Supply 1–12 named rule configurations.');
  const normalized = frames.map(normalizeFrame).sort((a,b)=>a.timestamp-b.timestamp);
  const firstTimestamp = normalized[0].timestamp;
  const sources = [...new Set(normalized.map(frame=>frame.sourceId))];
  const results = configs.map((candidate,index)=>{
    const {name = `Rules ${index+1}`, ...config} = candidate;
    const engine = new SafetyEngine(config);
    let ignoredFrames = 0;
    for (const frame of normalized) if(engine.ingest(frame,{provenance:'replay'}).ignored) ignoredFrames++;
    const incidents = engine.getSnapshot().incidents.sort((a,b)=>a.createdAt-b.createdAt);
    return {
      name:String(name), config:structuredClone(engine.config), incidentCount:incidents.length,
      firstAlertOffsetMs:incidents.length?incidents[0].createdAt-firstTimestamp:null,
      framesEvaluated:engine.framesProcessed, ignoredFrames,
      alertedTracks:new Set(incidents.map(event=>JSON.stringify([event.sourceId,event.trackId]))).size,
      events:incidents.map(({sourceId,trackId,createdAt,confidence,dwellMs})=>({sourceId,trackId,timestamp:createdAt,offsetMs:createdAt-firstTimestamp,confidence,dwellMs})),
    };
  });
  return {kind:'rule-comparison',metricScope:'Identical supplied metadata; no detector accuracy or GPU performance measurement',frameCount:normalized.length,sourceCount:sources.length,sources,firstTimestamp,lastTimestamp:normalized.at(-1).timestamp,results};
}

export function presetConfigs(baseline = DEFAULT_CONFIG) {
  return RULE_PRESETS.map(preset=>({...structuredClone(baseline),...preset}));
}

/** Synthetic short crossing, medium stay, and sustained stay; positions are normalized. */
export function createComparisonExample() {
  const frames=[];
  for(let timestamp=0;timestamp<=10000;timestamp+=200){
    const objects=[{trackId:'SAFE-WALKER',classId:'person',confidence:.96,bbox:{x:.15,y:.35,width:.06,height:.2}}];
    if(timestamp<=1200) objects.push({trackId:'BRIEF-LOW-CONFIDENCE',classId:'person',confidence:.62,bbox:{x:.7,y:.35,width:.06,height:.2}});
    if(timestamp>=2200&&timestamp<=4600) objects.push({trackId:'MEDIUM-STAY',classId:'person',confidence:.74,bbox:{x:.72,y:.4,width:.06,height:.2}});
    if(timestamp>=5400) objects.push({trackId:'SUSTAINED-STAY',classId:'person',confidence:.92,bbox:{x:.75,y:.42,width:.06,height:.2}});
    frames.push({sourceId:'SYNTHETIC-LAB',timestamp:1800000000000+timestamp,objects});
  }
  return frames;
}
