import test from 'node:test';
import assert from 'node:assert/strict';
import { createReceipt, verifyReceipt } from '../src/receipts.mjs';

const incident = {id:'inc-1',status:'open',sourceId:'synthetic-camera',createdAt:1000,provenance:'replay'};

test('creates a verifiable SHA256 integrity receipt over incidents and context',async()=>{
  const receipt=await createReceipt([incident],{mode:'synthetic',verified:false});
  assert.equal(receipt.schema,'sentinel-receipt-v1');
  assert.equal(receipt.algorithm,'SHA-256');
  assert.match(receipt.sha256,/^[a-f0-9]{64}$/);
  assert.ok(Number.isFinite(Date.parse(receipt.createdAt)));
  assert.deepEqual(await verifyReceipt(receipt),{valid:true});
  assert.deepEqual(receipt.payload.incidents,[incident]);
});

test('canonical object key ordering produces the known independently calculated digest',async()=>{
  // SHA-256 of literal UTF-8 {"context":{},"incidents":[]}.
  const empty=await createReceipt([]);
  assert.equal(empty.sha256,'52db1a0e91b1cda52f230ca2c7a1fca52a6f0617da801075cf22285b2871266f');
  const a=await createReceipt([{id:'x',nested:{b:2,a:1}}],{z:2,a:1});
  const b=await createReceipt([{nested:{a:1,b:2},id:'x'}],{a:1,z:2});
  assert.equal(a.sha256,b.sha256);
  assert.deepEqual(await verifyReceipt({...a,payload:{context:{a:1,z:2},incidents:[{nested:{a:1,b:2},id:'x'}]}}),{valid:true});
});

test('status, hash, array order, and context edits invalidate a receipt',async()=>{
  const receipt=await createReceipt([incident,{...incident,id:'inc-2'}],{mode:'synthetic'});
  for(const mutate of [r=>r.payload.incidents[0].status='resolved',r=>r.sha256='0'.repeat(64),r=>r.payload.context.mode='camera',r=>r.payload.incidents.reverse()]) {
    const changed=structuredClone(receipt); mutate(changed);
    const result=await verifyReceipt(changed);
    assert.equal(result.valid,false);
    assert.match(result.reason,/digest/i);
  }
});

test('rejects malformed receipts and non-JSON values without throwing from verifier',async()=>{
  const receipt=await createReceipt([incident]);
  for(const malformed of [null,{},[],{...receipt,schema:'other'},{...receipt,algorithm:'MD5'},{...receipt,sha256:'bad'},{...receipt,createdAt:'invalid'},{...receipt,payload:{incidents:{},context:{}}}]) {
    const result=await verifyReceipt(malformed);
    assert.equal(result.valid,false);assert.equal(typeof result.reason,'string');
  }
  await assert.rejects(()=>createReceipt({}),/incidents/);
  await assert.rejects(()=>createReceipt([],{number:NaN}),/JSON/);
  await assert.rejects(()=>createReceipt([],{unset:undefined}),/JSON/);
  const cycle={};cycle.self=cycle;
  await assert.rejects(()=>createReceipt([],{cycle}),/JSON/);
});

test('receipt payload is isolated from subsequent caller mutations',async()=>{
  const incidents=[{...incident}],context={source:{name:'synthetic'}};
  const receipt=await createReceipt(incidents,context);
  incidents[0].status='resolved';context.source.name='altered';
  assert.equal(receipt.payload.incidents[0].status,'open');
  assert.equal(receipt.payload.context.source.name,'synthetic');
  assert.deepEqual(await verifyReceipt(receipt),{valid:true});
});
