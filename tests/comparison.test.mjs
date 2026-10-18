import test from 'node:test';
import assert from 'node:assert/strict';
import {compareRules,presetConfigs,createComparisonExample} from '../src/comparison.mjs';
import {DEFAULT_CONFIG} from '../src/engine.mjs';

test('same synthetic sequence yields explainable confidence and dwell differences',()=>{
  const frames=createComparisonExample(),original=JSON.stringify(frames);
  const report=compareRules(frames,presetConfigs(DEFAULT_CONFIG));
  assert.deepEqual(report.results.map(r=>r.incidentCount),[3,2,1]);
  assert.deepEqual(report.results.map(r=>r.firstAlertOffsetMs),[600,4000,9000]);
  assert.equal(report.frameCount,51);assert.equal(report.sourceCount,1);
  assert.ok(report.results.every(r=>r.framesEvaluated===51));
  assert.equal(JSON.stringify(frames),original,'comparison does not mutate source metadata');
});
test('apply presets preserves baseline polygon and cooldown',()=>{
  const configs=presetConfigs({...DEFAULT_CONFIG,cooldownMs:14000});
  assert.ok(configs.every(config=>config.cooldownMs===14000));
  assert.deepEqual(configs[0].zone,DEFAULT_CONFIG.zone);
  configs[0].zone[0].x=.1;assert.equal(DEFAULT_CONFIG.zone[0].x,.56);
});
test('confidence below every preset and empty input behave explicitly',()=>{
  const frames=createComparisonExample().map(frame=>({...frame,objects:frame.objects.map(person=>({...person,confidence:.2}))}));
  const report=compareRules(frames,presetConfigs(DEFAULT_CONFIG));
  assert.deepEqual(report.results.map(r=>r.incidentCount),[0,0,0]);
  assert.ok(report.results.every(r=>r.firstAlertOffsetMs===null));
  assert.throws(()=>compareRules([],presetConfigs(DEFAULT_CONFIG)),/1–10,000/);
});
test('duplicate timestamps are ignored consistently and tracks remain source isolated',()=>{
  const frame={sourceId:'A',timestamp:1000,objects:[{trackId:'same',classId:'person',confidence:.9,bbox:{x:.7,y:.3,width:.05,height:.2}}]};
  const report=compareRules([frame,frame,{...frame,sourceId:'B'}],[{...DEFAULT_CONFIG,name:'Instant',dwellMs:0}]);
  assert.equal(report.results[0].ignoredFrames,1);assert.equal(report.results[0].incidentCount,2);assert.equal(report.sourceCount,2);
});
