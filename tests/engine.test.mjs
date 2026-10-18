import test from 'node:test';
import assert from 'node:assert/strict';
import { SafetyEngine, normalizeFrame } from '../src/engine.mjs';

const person = (trackId = 'p1', confidence = .95, bbox = { x: .65, y: .4, width: .1, height: .3 }) => ({ trackId, classId: 'person', confidence, bbox });
const frame = (timestamp, objects = [person()], sourceId = 'cam-01') => ({ sourceId, timestamp, objects });

test('snapshot exposes input provenance without asserting inference and clears it on reset',()=>{
  const e=new SafetyEngine();
  assert.equal(e.getSnapshot().lastInput,null);
  e.ingest(frame(1000),{provenance:'pipegen'});
  assert.equal(e.getSnapshot().lastInput.provenance,'pipegen');
  assert.equal(e.getSnapshot().lastInput.sourceId,'cam-01');
  e.ingest(frame(500),{provenance:'replay'});
  assert.equal(e.getSnapshot().lastInput.provenance,'pipegen');
  e.reset();assert.equal(e.getSnapshot().lastInput,null);
});

test('requires continuous dwell and emits one incident per occupancy episode', () => {
  const e = new SafetyEngine();
  assert.equal(e.ingest(frame(1000)).occupancy, 1);
  assert.equal(e.ingest(frame(2799)).incidents.length, 0);
  const hit = e.ingest(frame(2800)).incidents;
  assert.equal(hit.length, 1);
  assert.equal(hit[0].dwellMs, 1800);
  assert.equal(hit[0].status, 'open');
  assert.equal(hit[0].provenance, 'replay');
  assert.equal(e.ingest(frame(18000)).incidents.length, 0);
});

test('ignores low confidence and feet outside polygon, clears lost tracks', () => {
  const e = new SafetyEngine();
  assert.equal(e.ingest(frame(1000, [person('low', .2), person('outside', .99, {x: .1,y: .2,width: .1,height: .2})])).occupancy, 0);
  e.ingest(frame(2000));
  assert.equal(e.ingest(frame(3000, [])).tracks.length, 0);
  assert.equal(e.ingest(frame(4000)).incidents.length, 0);
  assert.equal(e.ingest(frame(5800)).incidents.length, 1);
});

test('duplicates and out of order frames cannot advance dwell or rewind state', () => {
  const e = new SafetyEngine();
  e.ingest(frame(1000));
  assert.equal(e.ingest(frame(1000)).incidents.length, 0);
  assert.equal(e.ingest(frame(500)).timestamp, 1000);
  assert.equal(e.ingest(frame(2800)).incidents.length, 1);
  assert.equal(e.ingest(frame(2800)).incidents.length, 0);
});

test('cooldown survives track exit and sources have independent watermarks', () => {
  const e = new SafetyEngine({ dwellMs: 100, cooldownMs: 1000 });
  e.ingest(frame(1000)); e.ingest(frame(1100)); e.ingest(frame(1200, []));
  e.ingest(frame(1300));
  assert.equal(e.ingest(frame(1400)).incidents.length, 0);
  assert.equal(e.ingest(frame(2100)).incidents.length, 1);
  assert.equal(e.ingest(frame(10, [person()], 'cam-02')).occupancy, 2);
});

test('acknowledges, resolves, updates config, and resets actual incidents', () => {
  const e = new SafetyEngine({ dwellMs: 0 });
  const incident = e.ingest(frame(1000), { provenance: 'pipegen' }).incidents[0];
  assert.equal(incident.provenance, 'pipegen');
  assert.equal(e.acknowledge(incident.id).status, 'acknowledged');
  assert.equal(e.resolve(incident.id).status, 'resolved');
  assert.equal(e.acknowledge('missing'), null);
  assert.throws(() => e.updateConfig({confidence: 2}), /confidence/);
  e.updateConfig({ confidence: .99 });
  assert.equal(e.getSnapshot().config.confidence, .99);
  e.reset();
  assert.equal(e.incidents.length, 0);
});

test('rejects malformed frames and invalid boxes before mutating state', () => {
  for (const raw of [null, {}, frame(-1), frame(1,[person('p',2)]), frame(1,[person('p',.9,{x:1,y:0,width:.2,height:.2})])]) {
    assert.throws(() => normalizeFrame(raw));
  }
  assert.throws(() => new SafetyEngine({zone:[{x:0,y:0}]}), /zone/);
});

test('normalizes DeepStream pixel boxes and person class identifiers', () => {
  const raw = {source_id: 0, timestamp: 5000, frame_width: 1920, frame_height: 1080, objects:[{object_id:42,class_id:0,confidence:.9,rect_params:{left:960,top:216,width:192,height:324}}]};
  const n = normalizeFrame(raw);
  assert.equal(n.sourceId, '0'); assert.equal(n.objects[0].classId, 'person');
  assert.deepEqual(n.objects[0].bbox,{x:.5,y:.2,width:.1,height:.3});
});

test('source and tracker identifiers cannot collide through delimiters', () => {
  const e = new SafetyEngine({dwellMs: 0});
  assert.equal(e.ingest(frame(1000,[person('b:c')],'a')).incidents.length,1);
  assert.equal(e.ingest(frame(1000,[person('c')],'a:b')).incidents.length,1);
});

test('rejects untracked DeepStream sentinel and imprecise numeric tracker IDs',()=>{
  assert.throws(()=>normalizeFrame(frame(1000,[person('18446744073709551615')])),/untracked/);
  assert.throws(()=>normalizeFrame(frame(1000,[person(9007199254740992)])),/trackId/);
});

test('zone editor rejects self crossing and repeated polygon vertices',()=>{
  assert.throws(()=>new SafetyEngine({zone:[{x:.1,y:.1},{x:.9,y:.8},{x:.1,y:.9},{x:.7,y:.1}]}),/zone/);
  assert.throws(()=>new SafetyEngine({zone:[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.9},{x:.1,y:.1},{x:.1,y:.9}]}),/zone/);
});
