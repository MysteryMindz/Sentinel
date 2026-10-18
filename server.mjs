import http from 'node:http';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
import { SafetyEngine, normalizeFrame } from './src/engine.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const TYPES = {'.html':'text/html; charset=utf-8','.md':'text/plain; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon','.webm':'video/webm','.mp4':'video/mp4'};
const fault = (status,message) => Object.assign(new Error(message),{status});
function reply(res,status,value) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
async function readJson(req) {
  if (!(req.headers['content-type']??'').toLowerCase().startsWith('application/json')) throw fault(415,'Content-Type must be application/json');
  let size=0; const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>1048576) throw fault(413,'JSON body exceeds 1 MiB');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch {throw fault(400,'Invalid JSON body');}
}
function tokenMatches(header, token) {
  const expected=Buffer.from(`Bearer ${token}`), actual=Buffer.from(header??'');
  return expected.length===actual.length && timingSafeEqual(expected,actual);
}

export async function createApp({dataDir=resolve(ROOT,'data'),ingestToken=process.env.INGEST_TOKEN??'',engine=new SafetyEngine()}={}) {
  await mkdir(dataDir,{recursive:true});
  const statePath=resolve(dataDir,'state.json');
  try {
    const saved=JSON.parse(await readFile(statePath,'utf8'));
    if(saved.version!==1 || !Array.isArray(saved.incidents) || saved.incidents.length>5000) throw new Error('Invalid persisted state format');
    engine.updateConfig(saved.config);
    for(const incident of saved.incidents) {
      if(!incident || typeof incident.id!=='string' || !['open','acknowledged','resolved'].includes(incident.status) || !['replay','pipegen'].includes(incident.provenance) || !Number.isFinite(incident.createdAt)) throw new Error('Invalid persisted incident');
    }
    engine.incidents=structuredClone(saved.incidents);
    const watermarks=saved.watermarks??[];
    const cooldowns=saved.cooldowns??[];
    if(!Array.isArray(watermarks) || watermarks.length>64 || !Array.isArray(cooldowns) || cooldowns.length>64000) throw new Error('Invalid persisted deduplication state');
    for(const entry of watermarks) {
      if(!Array.isArray(entry) || entry.length!==2) throw new Error('Invalid persisted source watermark');
      const frame=normalizeFrame({sourceId:entry[0],timestamp:entry[1],objects:[]});
      if(engine.watermarks.has(frame.sourceId)) throw new Error('Duplicate persisted source watermark');
      engine.watermarks.set(frame.sourceId,frame.timestamp);
      engine.timestamp=Math.max(engine.timestamp,frame.timestamp);
    }
    for(const entry of cooldowns) {
      if(!Array.isArray(entry) || entry.length!==2 || typeof entry[0]!=='string') throw new Error('Invalid persisted cooldown');
      const pair=JSON.parse(entry[0]);
      if(!Array.isArray(pair) || pair.length!==2 || pair.some(value=>typeof value!=='string' || !value.length || value.length>128 || /[\u0000-\u001f]/.test(value)) || JSON.stringify(pair)!==entry[0]) throw new Error('Invalid persisted cooldown identity');
      if(!engine.watermarks.has(pair[0]) || typeof entry[1]!=='number' || !Number.isFinite(entry[1]) || entry[1]<0 || entry[1]>engine.watermarks.get(pair[0]) || engine.cooldowns.has(entry[0])) throw new Error('Invalid persisted cooldown timestamp');
      engine.cooldowns.set(entry[0],entry[1]);
    }
  } catch(error) {
    if(error.code!=='ENOENT') throw new Error(`Cannot restore state; preserve and inspect ${statePath}: ${error.message}`);
  }
  const streams=new Set();
  let mutations=Promise.resolve();
  let persistenceError=null;
  async function persist() {
    const temporary=statePath+'.tmp';
    const cooldowns=[...engine.cooldowns.entries()].sort((a,b)=>b[1]-a[1]).slice(0,64000);
    await writeFile(temporary,JSON.stringify({version:1,config:engine.config,incidents:engine.incidents,watermarks:[...engine.watermarks.entries()],cooldowns},null,2),'utf8');
    await rename(temporary,statePath);
    persistenceError=null;
  }
  function broadcast() {
    const message=`event: state\ndata: ${JSON.stringify(engine.getSnapshot())}\n\n`;
    for(const res of streams) {
      if(res.writableLength>1048576) {res.end(); streams.delete(res);}
      else res.write(message);
    }
  }
  function mutate(action) {
    const job=mutations.catch(()=>{}).then(async()=>{
      const result=action();
      try {await persist();} catch(error) {persistenceError=error.message; throw fault(503,'State persistence failed; inspect server storage before retrying');}
      broadcast();
      return result;
    });
    mutations=job;
    return job;
  }
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    try {
      const host=req.headers.host;
      if(!host) throw fault(400,'Host header is required');
      const url=new URL(req.url,`http://${host}`);
      const path=decodeURIComponent(url.pathname);
      if(req.method==='GET' && path==='/api/health') return reply(res,persistenceError?503:200,{status:persistenceError?'degraded':'ok',service:'sentinel',mode:'metadata-rule-engine',inferenceExecuted:false,persistence:persistenceError?'failed':'ready',ingestTokenRequired:Boolean(ingestToken)});
      if(req.method==='GET' && path==='/api/state') return reply(res,200,engine.getSnapshot());
      if(req.method==='GET' && path==='/api/events') {
        if(streams.size>=50) throw fault(429,'Too many event streams');
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive'});
        res.write(`event: state\ndata: ${JSON.stringify(engine.getSnapshot())}\n\n`);
        streams.add(res);
        req.on('close',()=>streams.delete(res));
        return;
      }
      if(req.method==='POST') {
        const origin=req.headers.origin;
        if(origin && origin!==`http://${host}` && origin!==`https://${host}`) throw fault(403,'Cross-origin writes are not allowed');
        if(path==='/api/frames' && ingestToken && !tokenMatches(req.headers.authorization,ingestToken)) throw fault(401,'Valid ingestion Bearer token required');
        const body=await readJson(req);
        if(path==='/api/frames') {
          const batch=Array.isArray(body?.frames)?body.frames:[body];
          if(batch.length===0 || batch.length>120) throw fault(400,'frames must contain 1 to 120 frames');
          const frames=batch.map(normalizeFrame); // Validate the entire batch before any mutation.
          const provenance=body?.provenance??'pipegen';
          if(!['replay','pipegen'].includes(provenance)) throw fault(400,'provenance must be replay or pipegen');
          const result=await mutate(()=>{
            const sources=new Set([...engine.watermarks.keys(),...frames.map(frame=>frame.sourceId)]);
            if(sources.size>64) throw fault(400,'at most 64 sources are supported');
            const incidents=[];
            for(const frame of frames) incidents.push(...engine.ingest(frame,{provenance}).incidents);
            return {...engine.getSnapshot(),newIncidents:incidents,accepted:frames.length};
          });
          return reply(res,200,result);
        }
        const incidentRoute=path.match(/^\/api\/incidents\/([^/]+)\/(acknowledge|resolve)$/);
        if(incidentRoute) {
          const incident=await mutate(()=>{
            const incident=engine[incidentRoute[2]](incidentRoute[1]);
            if(!incident) throw fault(404,'Incident not found');
            return incident;
          });
          return reply(res,200,{incident});
        }
        if(path==='/api/config') return reply(res,200,await mutate(()=>({config:engine.updateConfig(body)})));
        if(path==='/api/reset') return reply(res,200,await mutate(()=>engine.reset()));
        throw fault(404,'API route not found');
      }
      if(req.method!=='GET' && req.method!=='HEAD') throw fault(405,'Method not allowed');
      if(path.startsWith('/api/')) throw fault(404,'API route not found');
      const source=path.startsWith('/src/');
      const artifact=path.match(/^\/(docs|pipeline)\/(.+)$/);
      if(artifact && !['.md','.json'].includes(extname(artifact[2]).toLowerCase())) throw fault(404,'File not found');
      const base=resolve(ROOT,source?'src':artifact?artifact[1]:'public');
      const relative=source?path.slice(5):artifact?artifact[2]:(path==='/'?'index.html':path.slice(1));
      const absolute=resolve(base,relative);
      if(!absolute.startsWith(base+sep) || relative.split(/[\\/]/).some(p=>p.startsWith('.'))) throw fault(404,'File not found');
      let content;
      try {content=await readFile(absolute);} catch {throw fault(404,'File not found');}
      res.writeHead(200,{'Content-Type':TYPES[extname(absolute)]??'application/octet-stream','Cache-Control':'no-cache'});
      res.end(req.method==='HEAD'?undefined:content);
    } catch(error) {
      if(res.headersSent) {res.end(); return;}
      const status=error.status??(error instanceof TypeError || error instanceof RangeError || error instanceof URIError ?400:500);
      if(status===500) console.error(error);
      reply(res,status,{error:status===500?'Internal server error':error.message});
    }
  });
  server.requestTimeout=15000;
  server.headersTimeout=10000;
  const heartbeat=setInterval(()=>{for(const res of streams) res.write(': keepalive\n\n');},20000);
  heartbeat.unref();
  server.on('close',()=>{clearInterval(heartbeat);for(const res of streams) res.end();streams.clear();});
  return {server,engine,statePath};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const host=process.env.HOST??'127.0.0.1';
  const port=Number(process.env.PORT??4173);
  if(!Number.isInteger(port) || port<1 || port>65535) throw new Error('PORT must be an integer from 1 to 65535');
  const {server}=await createApp();
  server.listen(port,host,()=>console.log(`Sentinel ready at http://${host}:${port} — metadata replay and rule engine; GPU inference is external.`));
  for(const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{server.close(()=>process.exit(0));server.closeAllConnections();});
}
