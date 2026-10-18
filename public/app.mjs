import {SafetyEngine, normalizeFrame, DEFAULT_CONFIG} from '/src/engine.mjs';
import {createReceipt,verifyReceipt} from '/src/receipts.mjs';
import {mountLab} from '/lab.mjs';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const storageKey = 'sentinel-workspace-v1';
let persisted = {};
try { persisted = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch {}
let engine;
try { engine = new SafetyEngine(persisted.config || DEFAULT_CONFIG); } catch { engine = new SafetyEngine(DEFAULT_CONFIG); }
if (Array.isArray(persisted.incidents)) engine.incidents = persisted.incidents.filter(i => i && typeof i.id === 'string' && ['open','acknowledged','resolved'].includes(i.status)).slice(0,5000);
let snapshot = engine.getSnapshot();
let apiAvailable = false, running = false, pending = false, elapsed = 0, replayStart = Date.now(), timer;
let currentView = 'overview', selectedId = null, sourceMode = ['replay','import'].includes(persisted.sourceMode)?persisted.sourceMode:'replay', sourceFile = persisted.sourceFile || null;
let editing = false, draftPoints = [], evidence = persisted.evidence || null;
let capturedFrames=[];
const duration = 16000;
const titles = {
  overview:['Hazard zone overview','Monitor restricted areas, review incidents, and inspect each decision.'],
  incidents:['Incident log','A traceable record of every safety decision in this workspace.'],
  pipeline:['Perception and decision pipeline','Inspect the intended video pipeline and the rules running in this app.'],
  evidence:['Runtime evidence','Know what is demonstrated, supplied, and still awaiting verification.'],
  settings:['Detection rules','Tune the decision rules to suit your restricted zone.'],
};
const stages = [
  {name:'Capture',short:'Camera / video source',state:'Demo metadata',path:'M3 6h12v12H3zM15 10l6-3v10l-6-3',text:'The example scenarios generate normalized detection metadata. Connect an exported PipeGen source to evaluate its detections with the same rules.',badge:'Demo data'},
  {name:'Detect',short:'Person object detection',state:'Awaiting detector',path:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M8 8h8v8H8z',text:'The planned detector supplies person boxes and confidence scores. The current site evaluates generated or imported metadata; detector inference has not been executed here.',badge:'External runtime'},
  {name:'Track',short:'Persistent person IDs',state:'Supplied track IDs',path:'M12 3v4m0 10v4M3 12h4m10 0h4M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10',text:'Track IDs arrive with the frame metadata. A target runtime tracker is required to maintain identity across real video frames. The rule engine isolates tracks by source and expires stale dwell intervals.',badge:'Metadata driven'},
  {name:'Evaluate',short:'Polygon + dwell rule',state:'Rules running',path:'m4 5 14-2 3 14-12 4-7-8zM8 11l3 3 5-6',text:'The shared JavaScript rule engine checks person class, confidence, polygon membership at the bottom center of the bounding box, sustained dwell, and repeat alert cooldown.',badge:'Application verified'},
  {name:'Act',short:'Reviewable incident event',state:'Operator workflow',path:'M6 3h12v18H6zM9 8h6m-6 4h6m-6 4h3',text:'Qualifying events enter the incident queue. Operators can acknowledge and resolve incidents, inspect provenance, and export a review bundle. No emergency dispatch or physical control is connected.',badge:'Operator review'},
];
const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const statusText = status => ({open:'Open',acknowledged:'Acknowledged',resolved:'Resolved'}[status] || 'Unknown');
const timeText = value => Number.isFinite(Number(value)) ? new Date(Number(value)).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}) : '—';
const provenanceText = value => value === 'pipegen' ? 'Imported metadata' : 'Demo data';
const badgeClass = status => status === 'open' ? 'danger' : status === 'resolved' ? 'success' : 'warning';
const shortId = id => String(id || '').slice(-8).toUpperCase();

function toast(message) {
  $('#toast').textContent = message; $('#toast').hidden = false;
  clearTimeout(toast.timeout); toast.timeout = setTimeout(()=>$('#toast').hidden=true,4500);
}
function persist() {
  try { localStorage.setItem(storageKey,JSON.stringify({config:snapshot.config,incidents:snapshot.incidents,evidence,sourceMode,sourceFile})); } catch {}
}
async function api(path, body) {
  const response = await fetch(path,{method:body === undefined ? 'GET':'POST',headers:body === undefined ? {}:{'Content-Type':'application/json'},body:body === undefined ? undefined:JSON.stringify(body)});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function navigate(view) {
  if (!titles[view]) view = 'overview'; currentView = view;
  document.querySelectorAll('.view').forEach(el => el.hidden = el.id !== `view-${view}`);
  document.querySelectorAll('.nav-link').forEach(el => {el.classList.toggle('active',el.dataset.view===view); if(el.dataset.view===view)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
  $('#page-title').textContent=titles[view][0]; $('#page-subtitle').textContent=titles[view][1];
  $('#breadcrumb').textContent=({overview:'Overview',incidents:'Incident log',pipeline:'AI pipeline',evidence:'Evidence & sources',settings:'Detection rules'})[view];
  if(location.hash!==`#${view}`) history.replaceState(null,'',`#${view}`);
  render(); window.scrollTo({top:0,behavior:'instant'});
}
document.addEventListener('click',event=>{
  const link=event.target.closest('[data-view]'); if(link){event.preventDefault();navigate(link.dataset.view);}
  const incident=event.target.closest('[data-incident]'); if(incident){ selectedId=incident.dataset.incident; navigate('incidents'); renderDetail(); $('#incident-detail').scrollIntoView({behavior:'smooth',block:'nearest'}); }
  const action=event.target.closest('[data-action]'); if(action) mutateIncident(action.dataset.action,action.dataset.id);
});
window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)));

function renderZone() {
  const points = editing ? draftPoints : snapshot.config.zone;
  $('#zone-polygon').setAttribute('points',points.map(p=>`${p.x*900},${p.y*490}`).join(' '));
  $('#zone-polygon').setAttribute('stroke',editing?'#f5d798':'#d7ee8b');
  $('#zone-points').innerHTML=editing?points.map(p=>`<circle class="zone-edit-point" cx="${p.x*900}" cy="${p.y*490}" r="5"/>`).join(''):'';
}
function renderWorkers() {
  $('#workers').innerHTML=(snapshot.tracks || []).map(track=>{
    const b=track.bbox;if(!b)return '';
    const x=b.x*900,y=b.y*490,w=b.width*900,h=b.height*490,inside=track.insideZone;
    const label=`${String(track.trackId).slice(0,12)} · ${Math.round(track.confidence*100)}%${inside?` · ${(track.dwellMs/1000).toFixed(1)}s`:''}`;
    return `<g class="worker"><circle class="person-silhouette" cx="${x+w/2}" cy="${y+h*.2}" r="${Math.min(w*.19,10)}"/><path class="person-silhouette" d="M${x+w*.3} ${y+h*.35}h${w*.4}l${w*.09} ${h*.35}h${-w*.14}v${h*.28}h${-w*.12}v${-h*.28}h${-w*.09}v${h*.28}h${-w*.12}v${-h*.28}h${-w*.11}z"/><rect class="person-box ${inside?'inside':''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/><rect class="person-tag ${inside?'inside':''}" x="${x}" y="${Math.max(y-20,0)}" width="${Math.max(94,label.length*5.6)}" height="18" rx="2"/><text class="person-text" x="${x+5}" y="${Math.max(y-7,13)}">${esc(label)}</text><circle cx="${x+w/2}" cy="${y+h}" r="3" fill="${inside?'#f6ac88':'#d7ee8b'}"/></g>`;
  }).join('');
}
function emptyQueue() {
  return `<div class="empty-state"><div class="empty-illustration">${icon('M12 2 21 6v7c0 5-9 9-9 9s-9-4-9-9V6zM7 12l3 3 7-7')}</div><div><h3>No incidents recorded</h3><p>Start the intrusion replay to see a person enter the zone and trigger a dwell event.</p><button class="button secondary" id="empty-start">Run intrusion replay</button></div></div>`;
}
function renderQueue() {
  const incidents=snapshot.incidents || [];
  $('#queue-count').textContent=incidents.filter(i=>i.status!=='resolved').length;
  if(!incidents.length){$('#incident-queue').innerHTML=emptyQueue();$('#empty-start').onclick=()=>{$('#scenario').value='intrusion'; resetReplay().then(startReplay);};return;}
  $('#incident-queue').innerHTML=incidents.slice(0,6).map(incident=>`<article class="queue-record"><button class="queue-item ${incident.id===selectedId?'selected':''}" data-incident="${esc(incident.id)}" aria-label="Review incident for ${esc(incident.trackId)}"><div class="queue-item-head"><span class="badge ${badgeClass(incident.status)}">${statusText(incident.status)}</span><span class="subtle">${timeText(incident.createdAt)}</span></div><h3>Restricted zone intrusion</h3><p>${esc(incident.trackId)} · ${esc(incident.sourceId)}</p><dl class="queue-facts"><div><dt>Confidence</dt><dd>${Math.round(incident.confidence*100)}%</dd></div><div><dt>Time in zone</dt><dd>${(incident.dwellMs/1000).toFixed(1)} s</dd></div></dl><div class="queue-item-footer"><span>${provenanceText(incident.provenance)}</span><strong>Review incident <span aria-hidden="true">↗</span></strong></div></button>${incident.status!=='resolved'?`<div class="queue-actions">${incident.status==='open'?`<button class="button secondary" data-action="acknowledge" data-id="${esc(incident.id)}">Acknowledge</button>`:'<span class="ack-note">Acknowledged · awaiting resolution</span>'}<button class="button primary" data-action="resolve" data-id="${esc(incident.id)}">Resolve</button></div>`:'<div class="queue-resolved">Review complete</div>'}</article>`).join('');
}
function renderTable() {
  const query=$('#incident-search').value.toLowerCase().trim(),filter=$('#incident-filter').value;
  const incidents=(snapshot.incidents || []).filter(i=>(filter==='all'||i.status===filter)&&[i.id,i.trackId,i.sourceId,i.status,i.provenance].join(' ').toLowerCase().includes(query));
  $('#incident-table').innerHTML=incidents.map(i=>`<tr><td data-label="Event"><strong>#${esc(shortId(i.id))}</strong><br><span class="subtle">Zone intrusion</span></td><td data-label="Detected">${timeText(i.createdAt)}</td><td data-label="Track / source">${esc(i.trackId)}<br><span class="subtle">${esc(i.sourceId)}</span></td><td data-label="Confidence">${Math.round(i.confidence*100)}%</td><td data-label="Input">${provenanceText(i.provenance)}</td><td data-label="Status"><span class="badge ${badgeClass(i.status)}">${statusText(i.status)}</span></td><td data-label="Review"><button data-incident="${esc(i.id)}">Inspect event</button></td></tr>`).join('');
  $('#table-empty').hidden=incidents.length>0;
  $('#table-empty').innerHTML=`<h3>${snapshot.incidents.length?'No matching incidents':'No incidents recorded'}</h3><p>${snapshot.incidents.length?'Try a different search or status filter.':'Run a replay or import detection frames to evaluate the zone rules.'}</p>`;
}
function renderDetail() {
  const incident=(snapshot.incidents || []).find(i=>i.id===selectedId);$('#incident-detail').hidden=!incident;
  if(!incident)return;
  $('#incident-detail').innerHTML=`<div class="detail-head"><h2>Event #${esc(shortId(incident.id))}</h2><span class="badge ${badgeClass(incident.status)}">${statusText(incident.status)}</span></div><p>${esc(incident.reason)}</p><dl>${[['Track',incident.trackId],['Source',incident.sourceId],['Detected',new Date(incident.createdAt).toLocaleString('en-IN')],['Confidence',`${Math.round(incident.confidence*100)}%`],['Dwell',`${(incident.dwellMs/1000).toFixed(1)} seconds`],['Zone',incident.zoneId],['Provenance',provenanceText(incident.provenance)],['Rule threshold',`${Math.round((incident.rule?.confidence??snapshot.config.confidence)*100)}% / ${((incident.rule?.dwellMs??snapshot.config.dwellMs)/1000).toFixed(1)} s`]].map(([key,value])=>`<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl><div class="detail-actions"><button class="button secondary" data-action="acknowledge" data-id="${esc(incident.id)}" ${incident.status!=='open'?'disabled':''}>Acknowledge event</button><button class="button primary" data-action="resolve" data-id="${esc(incident.id)}" ${incident.status==='resolved'?'disabled':''}>Mark resolved</button></div>`;
}
function renderProvenance() {
  $('#provenance-details').innerHTML=[['Input mode',sourceMode==='external'?'External API metadata':sourceMode==='import'?'Imported detections':'Generated demo data'],['Source file',sourceFile||(sourceMode==='external'?'Ingestion API':'Generated in this browser')],['Execution',apiAvailable?'Local Node.js API + shared rules engine':'Browser rules engine'],['Detections evaluated',snapshot.framesProcessed||0],['Incident records',snapshot.incidents.length],['Detector / GPU','Not executed on this site'],['Evidence manifest',evidence?`${evidence.name} · supplied, not independently verified`:'None supplied']].map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('');
}
function render() {
  const external=sourceMode==='external';
  const open=(snapshot.incidents||[]).filter(i=>i.status!=='resolved').length;
  $('#metric-occupancy').textContent=snapshot.occupancy||0;$('#metric-incidents').textContent=open;$('#metric-frames').textContent=snapshot.framesProcessed||0;$('#metric-confidence').textContent=Math.round(snapshot.config.confidence*100);
  $('#threshold-description').textContent=`${(snapshot.config.dwellMs/1000).toFixed(1)} s minimum dwell`;$('#occupancy-description').textContent=snapshot.occupancy?'Restricted area occupied':'No qualifying person inside';
  $('#nav-count').textContent=open;
  $('#connection-label').textContent=apiAvailable?'Local API connected':'Browser replay';
  $('#mode-name').textContent=external?'External metadata':sourceMode==='import'?'Imported metadata':'Demo data';
  $('#mode-description').textContent=external?'Frame metadata received through the ingestion API.':sourceMode==='import'?'Evaluate uploaded detection metadata with your configured rules.':'Explore zone rules with generated detection metadata.';
  $('#feed-provenance').textContent=external?'API METADATA':sourceMode==='import'?'IMPORTED METADATA':'DEMO DATA';
  $('#feed-status').textContent=external?'Metadata received':running?'Replaying':sourceMode==='import'?'Imported':elapsed>=duration?'Complete':'Paused';
  $('#feed-status').className=`badge ${running?'success':'neutral'}`;
  $('#play span').textContent=running?'Pause replay':elapsed>=duration?'Replay again':elapsed?'Resume replay':'Start replay';
  $('#play svg').innerHTML=running?'<path d="M8 5v14m8-14v14"/>':'<path d="m8 5 11 7-11 7z"/>';
  $('#replay-progress').style.width=`${Math.min(elapsed/duration*100,100)}%`;
  $('#feed-clock').textContent=`00:${String(Math.floor(elapsed/1000)).padStart(2,'0')}.${Math.floor((elapsed%1000)/100)}`;
  renderZone();renderWorkers();renderQueue();if(currentView==='incidents'){renderTable();renderDetail();}if(currentView==='evidence')renderProvenance();
}
async function mutateIncident(action,id) {
  try {if(apiAvailable){await api(`/api/incidents/${encodeURIComponent(id)}/${action}`,{});snapshot=await api('/api/state');}else{engine[action](id);snapshot=engine.getSnapshot();}persist();render();toast(action==='resolve'?'Incident marked resolved.':'Incident acknowledged.');}catch(error){toast(error.message);}
}
function frameAt(time) {
  const t=time/1000,scenario=$('#scenario').value;
  let x=scenario==='safe'?.12+Math.min(t/16,1)*.29:t<9?.12+t*.067:t<12?.723:.723-(t-12)*.11;
  const objects=[{trackId:'PERSON-01',classId:'person',confidence:.94,bbox:{x:Math.max(.05,Math.min(x,.83)),y:.46,width:.065,height:.2}}];
  if(scenario==='multiple'&&t>2)objects.push({trackId:'PERSON-02',classId:'person',confidence:.88,bbox:{x:t<11?.76:.76-(t-11)*.08,y:.3,width:.06,height:.19}});
  if(scenario==='multiple')objects.push({trackId:'PERSON-03',classId:'person',confidence:.91,bbox:{x:.16+Math.sin(t/4)*.06,y:.37,width:.06,height:.19}});
  return {sourceId:'CAM-01',timestamp:replayStart+time,objects};
}
async function ingestFrames(frames,provenance='replay') {
  capturedFrames.push(...frames);if(capturedFrames.length>10000)capturedFrames=capturedFrames.slice(-10000);
  if(apiAvailable){const result=await api('/api/frames',{frames,provenance});snapshot=result.snapshot||result;}
  else{for(const frame of frames)engine.ingest(frame,{provenance});snapshot=engine.getSnapshot();}
  persist();render();
}
async function tick() {
  if(!running||pending)return;pending=true;
  try { elapsed=Math.min(elapsed+200,duration);await ingestFrames([frameAt(elapsed)]);if(elapsed>=duration){pauseReplay();toast('Replay complete. Review the incident queue or try another scenario.');} }
  catch(error){pauseReplay();toast(`Replay paused: ${error.message}`);}finally{pending=false;}
}
function pauseReplay(){running=false;clearInterval(timer);render();}
async function startReplay(){
  if(editing){toast('Save or cancel your zone edit before replaying.');return;}
  if(sourceMode==='import'||sourceMode==='external'||elapsed>=duration)await resetReplay();
  sourceMode='replay';sourceFile=null;running=true;timer=setInterval(tick,160);render();
}
async function resetReplay(){
  capturedFrames=[];
  pauseReplay();elapsed=0;replayStart=Date.now();selectedId=null;sourceMode='replay';sourceFile=null;
  try {if(apiAvailable)snapshot=await api('/api/reset',{});else{engine.reset();snapshot=engine.getSnapshot();}persist();render();}catch(error){toast(error.message);throw error;}
}
$('#play').onclick=()=>running?pauseReplay():startReplay();$('#reset').onclick=()=>resetReplay().then(()=>toast('Replay and incident history reset. Rules preserved.')).catch(()=>{});
$('#scenario').onchange=()=>resetReplay().catch(()=>{});
$('#incident-search').oninput=renderTable;$('#incident-filter').onchange=renderTable;

function download(name,data,type='application/json') {
  const blob=new Blob([data],{type});const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function evidenceBundle(){return {schema:'sentinel-evidence-v1',exportedAt:new Date().toISOString(),application:'Sentinel',input:{mode:sourceMode,sourceFile,verified:false},execution:apiAvailable?'Local Node.js API':'Browser JavaScript',limitations:['No physical camera, GPU, or model inference verified','Replay detections are synthetic','Imported evidence is supplied and not independently verified'],config:snapshot.config,framesEvaluated:snapshot.framesProcessed,incidents:snapshot.incidents,suppliedEvidence:evidence};}
$('#export-top').onclick=$('#export-json').onclick=$('#download-evidence').onclick=()=>{download('sentinel-evidence.json',JSON.stringify(evidenceBundle(),null,2));toast('Evidence bundle downloaded.');};
const receiptPanel=document.createElement('section');receiptPanel.className='panel resources';receiptPanel.innerHTML='<h2>Incident integrity receipt</h2><p>Export a SHA-256 digest of the incident records and their context. Verification detects content changes relative to that digest; it does not authenticate a camera capture, hardware run, or issuer.</p><button class="button secondary" id="create-receipt">Export integrity receipt</button><label class="upload-zone" for="receipt-file"><strong>Verify a receipt</strong><span>Choose a previously exported JSON receipt</span><input id="receipt-file" type="file" accept=".json,application/json"></label><p class="feedback" id="receipt-result" role="status"></p>';
receiptPanel.insertAdjacentHTML('beforeend','<a href="/docs/LOCAL-BENCHMARK.md" target="_blank" rel="noopener">Measured local CPU rule-engine report <span>↗</span></a>');
$('#view-evidence').append(receiptPanel);
$('#create-receipt').onclick=async()=>{try{const receipt=await createReceipt(snapshot.incidents,{config:snapshot.config,input:evidenceBundle().input,application:'Sentinel'});download('sentinel-integrity-receipt.json',JSON.stringify(receipt,null,2));setFeedback('#receipt-result','Receipt exported. Keep its SHA-256 digest separately to detect later edits.');}catch(error){setFeedback('#receipt-result',error.message,true);}};
$('#receipt-file').onchange=async event=>{try{const receipt=JSON.parse(await readFile(event.target.files[0]));const result=await verifyReceipt(receipt);setFeedback('#receipt-result',result.valid?'Digest matches: receipt payload is unchanged relative to its embedded digest. No capture or hardware authenticity is attested.':`Verification failed: ${result.reason||'payload or digest changed'}`,!result.valid);}catch(error){setFeedback('#receipt-result',error.message,true);}};
const labContainer=document.createElement('section');labContainer.id='lab-container';$('#view-settings').append(labContainer);
mountLab({container:labContainer,getFrames:()=>capturedFrames,getConfig:()=>snapshot.config,onApply:async preset=>{pauseReplay();await applyConfig(preset);syncRuleInputs();toast('Comparison preset applied.');}});
$('#export-csv').onclick=()=>{
  const fields=['id','createdAt','sourceId','trackId','confidence','dwellMs','status','provenance','reason'];
  const csv=[fields,...snapshot.incidents.map(i=>fields.map(f=>i[f]??''))].map(row=>row.map(v=>{let cell=String(v);if(/^[\s]*[=+@-]/.test(cell))cell="'"+cell;return `"${cell.replace(/"/g,'""')}"`;}).join(',')).join('\r\n');
  download('sentinel-incidents.csv','\uFEFF'+csv,'text/csv;charset=utf-8');toast('Incident CSV downloaded.');
};
function setFeedback(id,message,error=false){const target=$(id);target.textContent=message;target.classList.toggle('error',error);}
async function applyConfig(patch){if(apiAvailable){await api('/api/config',patch);snapshot=await api('/api/state');}else{engine.updateConfig(patch);snapshot=engine.getSnapshot();}persist();render();}
$('#rules-form').onsubmit=async event=>{
  event.preventDefault();const confidence=Number($('#confidence').value),dwell=Number($('#dwell').value),cooldown=Number($('#cooldown').value);
  if(!Number.isFinite(confidence)||confidence<.01||confidence>1||!Number.isFinite(dwell)||dwell<0||dwell>60||!Number.isFinite(cooldown)||cooldown<0||cooldown>600){setFeedback('#rules-feedback','Use confidence 0.01–1.00, dwell 0–60 s, and cooldown 0–600 s.',true);return;}
  try{pauseReplay();await applyConfig({confidence,dwellMs:Math.round(dwell*1000),cooldownMs:Math.round(cooldown*1000)});setFeedback('#rules-feedback','Rules applied. Dwell observation restarts with the next frame.');toast('Detection rules updated.');}catch(error){setFeedback('#rules-feedback',error.message,true);}
};
$('#edit-zone').onclick=()=>{pauseReplay();editing=true;draftPoints=[];$('#zone-instruction').hidden=false;$('#camera-scene').classList.add('editing');$('#zone-label').setAttribute('visibility','hidden');renderZone();};
$('#floor').addEventListener('click',event=>{
  if(!editing)return;if(draftPoints.length>=12){toast('Maximum 12 points. Save or cancel the polygon.');return;}
  const svg=$('#floor'),point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;const p=point.matrixTransform(svg.getScreenCTM().inverse());
  if(p.x<0||p.x>900||p.y<0||p.y>490)return;draftPoints.push({x:Number((p.x/900).toFixed(5)),y:Number((p.y/490).toFixed(5))});renderZone();
});
function endZoneEdit(){editing=false;draftPoints=[];$('#zone-instruction').hidden=true;$('#camera-scene').classList.remove('editing');$('#zone-label').setAttribute('visibility','visible');renderZone();}
$('#cancel-zone').onclick=endZoneEdit;
$('#save-zone').onclick=async()=>{if(draftPoints.length<3){toast('Add at least three points to define the zone.');return;}try{await applyConfig({zone:draftPoints});endZoneEdit();toast('Restricted zone saved. Dwell observation restarted.');}catch(error){toast(error.message);}};

async function readFile(file){if(!file)throw new Error('Choose a file first.');if(file.size>5*1024*1024)throw new Error('File exceeds 5 MB. Choose a smaller file.');return await file.text();}
$('#frames-file').onchange=async event=>{
  pauseReplay();const file=event.target.files[0];if(!file)return;
  try{
    const text=await readFile(file);let raw;
    try{raw=JSON.parse(text);}catch{raw=text.split(/\r?\n/).filter(line=>line.trim()).map((line,index)=>{try{return JSON.parse(line);}catch{throw new Error(`Invalid JSON on line ${index+1}.`);}});}
    const frames=Array.isArray(raw)?raw:Array.isArray(raw.frames)?raw.frames:[raw];
    if(!frames.length||frames.length>10000)throw new Error('Provide 1–10,000 detection frames.');
    const normalized=frames.map((frame,index)=>{try{return normalizeFrame(frame);}catch(error){throw new Error(`Frame ${index+1}: ${error.message}`);}}).sort((a,b)=>a.timestamp-b.timestamp);
    await resetReplay();sourceMode='import';sourceFile=file.name;
    for(let i=0;i<normalized.length;i+=100)await ingestFrames(normalized.slice(i,i+100),'pipegen');
    setFeedback('#frames-feedback',`${normalized.length} supplied frames evaluated. ${snapshot.incidents.length} incidents recorded. Source remains unverified.`);toast('Detection frames imported. Inspect the monitor or incident log.');render();
  }catch(error){setFeedback('#frames-feedback',error.message,true);}
};
$('#evidence-file').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;try{const data=JSON.parse(await readFile(file));if(!data||typeof data!=='object')throw new Error('Evidence manifest must be a JSON object or array.');evidence={name:file.name,importedAt:new Date().toISOString(),verification:'supplied-unverified',data};persist();$('#evidence-preview').hidden=false;$('#evidence-preview').textContent=JSON.stringify(data,null,2);setFeedback('#evidence-feedback','Manifest attached locally. Its claims are supplied and unverified.');renderProvenance();}catch(error){setFeedback('#evidence-feedback',error.message,true);}
};
$('#pipeline-summary').innerHTML=stages.map(s=>`<div class="pipeline-stage"><span class="stage-symbol">${icon(s.path)}</span><strong>${s.name}</strong><small>${s.short}</small><span class="stage-state">${s.state}</span></div>`).join('');
$('#pipeline-detail').innerHTML=stages.map(s=>`<article class="pipeline-row"><span class="stage-symbol">${icon(s.path)}</span><div><h3>${s.name}</h3><p>${s.text}</p></div><span class="badge ${s.name==='Evaluate'||s.name==='Act'?'success':'neutral'}">${s.badge}</span></article>`).join('');
$('#pipeline-detail').insertAdjacentHTML('beforebegin',`<section class="panel lifecycle"><h2>PipeGen delivery lifecycle</h2><p>The required platform stages are separate from the application decision path below. A source file is not evidence of successful target execution.</p><div class="lifecycle-stages">${[['Requirement','Authored prompt ready','/pipeline/requirement.md'],['Pipeline IR','Not generated',null],['Model','Not exported',null],['Compiler','No TensorRT report',null],['Run','No GPU evidence',null]].map(([name,state,link])=>`<div><strong>${name}</strong><span class="badge ${link?'success':'warning'}">${state}</span>${link?`<a href="${link}" target="_blank">Read prompt ↗</a>`:''}</div>`).join('')}</div></section>`);
$('#local-date').textContent=new Date().toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'});
function syncRuleInputs(){$('#confidence').value=snapshot.config.confidence;$('#dwell').value=snapshot.config.dwellMs/1000;$('#cooldown').value=snapshot.config.cooldownMs/1000;}
syncRuleInputs();navigate(location.hash.slice(1)||'overview');
if(evidence){$('#evidence-preview').hidden=false;$('#evidence-preview').textContent=JSON.stringify(evidence.data,null,2);}
try{
  const health=await api('/api/health');
  if(health){apiAvailable=true;snapshot=await api('/api/state');syncRuleInputs();render();
    const events=new EventSource('/api/events');
    events.addEventListener('state',event=>{try{const state=JSON.parse(event.data);if(state.config&&Array.isArray(state.incidents)){snapshot=state;if(state.lastInput?.provenance==='pipegen'&&sourceMode!=='import'){sourceMode='external';if(running){running=false;clearInterval(timer);}}persist();render();}}catch{}});
    events.onerror=()=>{ $('#connection-label').textContent='API stream reconnecting'; };
  }
}catch {apiAvailable=false;render();}
