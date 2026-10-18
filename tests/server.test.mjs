import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.mjs';

const frame = timestamp => ({sourceId:'cam-test',timestamp,objects:[{trackId:'person-7',classId:'person',confidence:.92,bbox:{x:.6,y:.3,width:.1,height:.3}}]});
async function running(dataDir, options={}) {
  const app=await createApp({dataDir,...options});
  assert.ok(app.server, 'createApp returns a real HTTP server');
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  return {...app,base, stop:()=>new Promise(resolve=>app.server.close(resolve))};
}

test('HTTP ingestion, incident workflow and restart retain real disk state', async t=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-test-')); t.after(()=>rm(dir,{recursive:true,force:true}));
  let app=await running(dir);
  t.after(async()=>{if(app?.server.listening) await app.stop();});
  const post=(path,body)=>fetch(app.base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await fetch(app.base+'/api/health')).status,200);
  assert.equal((await post('/api/frames',{frames:[frame(1000),frame(2800)]})).status,200);
  let state=await (await fetch(app.base+'/api/state')).json();
  assert.equal(state.incidents.length,1);
  assert.equal(state.incidents[0].provenance,'pipegen');
  const id=state.incidents[0].id;
  assert.equal((await post(`/api/incidents/${id}/acknowledge`,{})).status,200);
  assert.equal((await post(`/api/incidents/${id}/resolve`,{})).status,200);
  await app.stop(); app=await running(dir);
  state=await (await fetch(app.base+'/api/state')).json();
  assert.equal(state.incidents[0].status,'resolved');
  // A bridge retries at least once; a restart must retain deduplication state.
  assert.equal((await post('/api/frames',{frames:[frame(1000),frame(2800)]})).status,200);
  state=await (await fetch(app.base+'/api/state')).json();
  assert.equal(state.incidents.length,1);
  assert.equal(state.framesProcessed,0);
  // The tracks themselves are deliberately fresh after restart. Source-level
  // cooldown still applies when the same identifier appears in a new episode.
  await post('/api/frames',{frames:[frame(3000),frame(4800)]});
  state=await (await fetch(app.base+'/api/state')).json();
  assert.equal(state.incidents.length,1);
  assert.equal((await post('/api/reset',{})).status,200);
  state=await (await fetch(app.base+'/api/state')).json();
  assert.equal(state.incidents.length,0);
});

test('invalid batches are atomic; JSON, token and origin checks fail safely', async t=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-auth-')); t.after(()=>rm(dir,{recursive:true,force:true}));
  const app=await running(dir,{ingestToken:'test-secret'}); t.after(app.stop);
  const post=(body,headers={})=>fetch(app.base+'/api/frames',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  assert.equal((await post(frame(1000))).status,401);
  assert.equal((await post(frame(1000),{'Authorization':'Bearer test-secret',Origin:'https://evil.test'})).status,403);
  assert.equal((await post({frames:[frame(1000),{}]},{'Authorization':'Bearer test-secret'})).status,400);
  const state=await (await fetch(app.base+'/api/state')).json();
  assert.equal(state.framesProcessed,0);
  assert.equal((await post(frame(1000),{'Authorization':'Bearer test-secret'})).status,200);
  assert.equal((await fetch(app.base+'/api/frames',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer test-secret'},body:'{bad'})).status,400);
  assert.equal((await fetch(app.base+'/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"confidence":2}'})).status,400);
});

test('static files serve from public and source without exposing persistence',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-static-')); t.after(()=>rm(dir,{recursive:true,force:true}));
  const app=await running(dir); t.after(app.stop);
  const source=await fetch(app.base+'/src/engine.mjs'); assert.equal(source.status,200);
  assert.match(await source.text(),/class SafetyEngine/);
  assert.equal((await fetch(app.base+'/data/state.json')).status,404);
  assert.equal((await fetch(app.base+'/server.mjs')).status,404);
  const docs=await fetch(app.base+'/docs/REQUIREMENTS.md');
  assert.equal(docs.status,200);
  assert.match(docs.headers.get('content-type'),/text\/plain/);
  assert.equal((await fetch(app.base+'/pipeline/requirement.md')).status,200);
  assert.equal((await fetch(app.base+'/pipeline/bridge.py')).status,404);
});

test('source capacity rejection cannot partially ingest a valid batch', async t=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-capacity-')); t.after(()=>rm(dir,{recursive:true,force:true}));
  const app=await running(dir); t.after(app.stop);
  const frames=Array.from({length:65},(_,i)=>({...frame(1000),sourceId:`cam-${i}`}));
  const response=await fetch(app.base+'/api/frames',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({frames})});
  assert.equal(response.status,400);
  const state=await (await fetch(app.base+'/api/state')).json();
  assert.equal(state.framesProcessed,0);
});

test('refuses corrupt or over-capacity persisted deduplication state', async t=>{
  const dir=await mkdtemp(join(tmpdir(),'sentinel-corrupt-')); t.after(()=>rm(dir,{recursive:true,force:true}));
  const base={version:1,config:{},incidents:[]};
  const invalid=[
    {...base,watermarks:Array.from({length:65},(_,i)=>[`cam-${i}`,1000])},
    {...base,watermarks:[['cam',-1]]},
    {...base,watermarks:[['cam',1000],['cam',2000]]},
    {...base,watermarks:[['cam',1000]],cooldowns:[['["cam","track"]',2000]]},
    {...base,watermarks:[['cam',1000]],cooldowns:[['malformed',1000]]},
  ];
  for(const value of invalid) {
    await writeFile(join(dir,'state.json'),JSON.stringify(value));
    await assert.rejects(()=>createApp({dataDir:dir}),/Cannot restore state/);
  }
});
