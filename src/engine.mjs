/** Shared deterministic rule engine. No model inference occurs in this module. */
export const DEFAULT_CONFIG = Object.freeze({
  confidence: .55, dwellMs: 1800, cooldownMs: 8000, trackTimeoutMs: 3000,
  zoneId: 'restricted-zone',
  zone: Object.freeze([{x:.56,y:.2},{x:.93,y:.2},{x:.93,y:.88},{x:.56,y:.88}].map(Object.freeze)),
});

const copy = value => structuredClone(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const bounded = (value, min, max, label) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new TypeError(`${label} must be between ${min} and ${max}`);
  return value;
};
const identifier = (value, label) => {
  if (typeof value !== 'string' && typeof value !== 'number') throw new TypeError(`${label} is required`);
  if (typeof value === 'number' && (!Number.isSafeInteger(value) || value<0)) throw new TypeError(`${label} numeric value must be a nonnegative safe integer; use strings for 64-bit IDs`);
  const text = String(value);
  if (!text.length || text.length > 128 || /[\u0000-\u001f]/.test(text) || (typeof value === 'number' && !Number.isFinite(value))) throw new TypeError(`${label} is invalid`);
  return text;
};

/** Accepts normalized frames or a common DeepStream object-metadata envelope. */
export function normalizeFrame(raw) {
  if (!record(raw)) throw new TypeError('frame must be an object');
  const sourceId = identifier(raw.sourceId ?? raw.source_id ?? raw.sensorId, 'sourceId');
  let timestamp = raw.timestamp ?? raw.ts;
  if (typeof timestamp === 'string') timestamp = Date.parse(timestamp);
  bounded(timestamp, 0, Number.MAX_SAFE_INTEGER, 'timestamp');
  const objects = raw.objects ?? raw.object_meta;
  if (!Array.isArray(objects) || objects.length > 1000) throw new TypeError('objects must be an array of at most 1000 detections');
  const seen = new Set();
  return { sourceId, timestamp, objects: objects.map((object, index) => {
    if (!record(object)) throw new TypeError(`objects[${index}] must be an object`);
    const trackId = identifier(object.trackId ?? object.object_id ?? object.tracking_id, 'trackId');
    if(trackId==='18446744073709551615') throw new TypeError('untracked DeepStream object; enable tracking');
    if (seen.has(trackId)) throw new TypeError('duplicate trackId in frame');
    seen.add(trackId);
    const rawClass = object.classId ?? object.class_id ?? object.label;
    const classId = rawClass === 0 || rawClass === '0' || rawClass === 'Person' ? 'person' : identifier(rawClass, 'classId').toLowerCase();
    const confidence = bounded(object.confidence, 0, 1, 'confidence');
    const rectangle = object.bbox ?? object.rect_params ?? object.rect;
    if (!record(rectangle)) throw new TypeError('bbox is required');
    const pixels = !object.bbox;
    const width = pixels ? bounded(raw.frame_width ?? raw.width, 1, 100000, 'frame_width') : 1;
    const height = pixels ? bounded(raw.frame_height ?? raw.height, 1, 100000, 'frame_height') : 1;
    const bbox = {
      x: bounded((rectangle.x ?? rectangle.left) / width, 0, 1, 'bbox.x'),
      y: bounded((rectangle.y ?? rectangle.top) / height, 0, 1, 'bbox.y'),
      width: bounded(rectangle.width / width, Number.EPSILON, 1, 'bbox.width'),
      height: bounded(rectangle.height / height, Number.EPSILON, 1, 'bbox.height'),
    };
    if (bbox.x + bbox.width > 1 + 1e-9 || bbox.y + bbox.height > 1 + 1e-9) throw new TypeError('bbox exceeds frame bounds');
    return {trackId, classId, confidence, bbox};
  }) };
}

function validateConfig(value) {
  const config = {...DEFAULT_CONFIG, ...value};
  bounded(config.confidence, 0, 1, 'confidence');
  bounded(config.dwellMs, 0, 3600000, 'dwellMs');
  bounded(config.cooldownMs, 0, 86400000, 'cooldownMs');
  bounded(config.trackTimeoutMs, 1, 60000, 'trackTimeoutMs');
  config.zoneId = identifier(config.zoneId, 'zoneId');
  if (!Array.isArray(config.zone) || config.zone.length < 3 || config.zone.length > 32) throw new TypeError('zone needs 3 to 32 polygon vertices');
  config.zone = config.zone.map(point => ({x: bounded(point?.x,0,1,'zone.x'), y: bounded(point?.y,0,1,'zone.y')}));
  validatePolygon(config.zone);
  const area = Math.abs(config.zone.reduce((sum,p,i,points) => { const q = points[(i+1)%points.length]; return sum + p.x*q.y-q.x*p.y; },0))/2;
  if (area < .00001) throw new TypeError('zone polygon must have positive area');
  return config;
}

function validatePolygon(points) {
  const epsilon=1e-10;
  const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const onSegment=(a,b,p)=>Math.abs(orient(a,b,p))<epsilon && p.x>=Math.min(a.x,b.x)-epsilon && p.x<=Math.max(a.x,b.x)+epsilon && p.y>=Math.min(a.y,b.y)-epsilon && p.y<=Math.max(a.y,b.y)+epsilon;
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length],previous=points[(i+points.length-1)%points.length];
    if(Math.abs(orient(previous,a,b))<epsilon && (a.x-previous.x)*(b.x-a.x)+(a.y-previous.y)*(b.y-a.y)<0) throw new TypeError('zone edges cannot overlap');
    for(let j=i+1;j<points.length;j++) {
      const c=points[j],d=points[(j+1)%points.length];
      if(Math.abs(a.x-c.x)<epsilon && Math.abs(a.y-c.y)<epsilon) throw new TypeError('zone vertices must be distinct');
      if(j===i+1 || (i===0 && j===points.length-1)) continue;
      const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);
      if((o1*o2<0 && o3*o4<0) || onSegment(a,b,c) || onSegment(a,b,d) || onSegment(c,d,a) || onSegment(c,d,b)) throw new TypeError('zone polygon cannot cross itself');
    }
  }
}

function inPolygon(point, polygon) {
  let inside = false;
  for (let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const a=polygon[i], b=polygon[j];
    const cross=(point.y-a.y)*(b.x-a.x)-(point.x-a.x)*(b.y-a.y);
    if (Math.abs(cross)<1e-10 && point.x>=Math.min(a.x,b.x)-1e-10 && point.x<=Math.max(a.x,b.x)+1e-10 && point.y>=Math.min(a.y,b.y)-1e-10 && point.y<=Math.max(a.y,b.y)+1e-10) return true;
    if ((a.y>point.y)!==(b.y>point.y) && point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x) inside=!inside;
  }
  return inside;
}

export class SafetyEngine {
  constructor(config = {}) {
    this.config = validateConfig(config);
    this.incidents = [];
    this.tracks = new Map();
    this.watermarks = new Map();
    this.cooldowns = new Map();
    this.framesProcessed = 0;
    this.sequence = 0;
    this.timestamp = 0;
    this.lastInput = null;
  }

  ingest(raw, {provenance = 'replay'} = {}) {
    if (!['replay','pipegen'].includes(provenance)) throw new TypeError('provenance must be replay or pipegen');
    const frame = normalizeFrame(raw);
    const previousTime = this.watermarks.get(frame.sourceId);
    if (previousTime !== undefined && frame.timestamp <= previousTime) return {...this.getSnapshot(), incidents:[], ignored:true};
    if (!this.watermarks.has(frame.sourceId) && this.watermarks.size >= 64) throw new RangeError('at most 64 sources are supported');
    this.watermarks.set(frame.sourceId,frame.timestamp);
    this.timestamp = Math.max(this.timestamp, frame.timestamp);
    this.framesProcessed++;
    this.lastInput = {sourceId:frame.sourceId,timestamp:frame.timestamp,provenance,receivedAt:Date.now()};
    const visible = new Set();
    const incidents = [];
    for (const object of frame.objects) {
      if (object.classId !== 'person' || object.confidence < this.config.confidence) continue;
      const key = JSON.stringify([frame.sourceId,object.trackId]);
      visible.add(key);
      let prior = this.tracks.get(key);
      if (prior && frame.timestamp-prior.timestamp > this.config.trackTimeoutMs) prior = undefined;
      const footpoint = {x:object.bbox.x+object.bbox.width/2,y:object.bbox.y+object.bbox.height};
      const insideZone = inPolygon(footpoint,this.config.zone);
      const enteredAt = insideZone ? (prior?.insideZone ? prior.enteredAt : frame.timestamp) : null;
      const dwellMs = insideZone ? frame.timestamp-enteredAt : 0;
      const track = {...object,sourceId:frame.sourceId,timestamp:frame.timestamp,footpoint,insideZone,enteredAt,dwellMs,alerted:insideZone && Boolean(prior?.insideZone && prior.alerted)};
      const lastIncident = this.cooldowns.get(key) ?? -Infinity;
      if (insideZone && !track.alerted && dwellMs >= this.config.dwellMs && frame.timestamp-lastIncident >= this.config.cooldownMs) {
        const incident = {
          id: `inc-${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${++this.sequence}`}`,
          severity:'critical',status:'open',sourceId:frame.sourceId,trackId:object.trackId,
          createdAt:frame.timestamp,timestamp:frame.timestamp,dwellMs,confidence:object.confidence,
          zoneId:this.config.zoneId,reason:'Person remained inside the restricted zone beyond the dwell threshold.',
          provenance,bbox:copy(object.bbox),rule:{confidence:this.config.confidence,dwellMs:this.config.dwellMs},
        };
        this.incidents.unshift(incident);
        if (this.incidents.length>5000) this.incidents.length=5000;
        incidents.push(copy(incident));
        this.cooldowns.set(key,frame.timestamp);
        track.alerted = true;
      }
      this.tracks.set(key,track);
    }
    for (const [key,track] of this.tracks) {
      if (track.sourceId===frame.sourceId && !visible.has(key)) this.tracks.delete(key);
    }
    for (const [key,time] of this.cooldowns) {
      if (!this.tracks.has(key) && this.timestamp-time>this.config.cooldownMs+60000) this.cooldowns.delete(key);
    }
    return {...this.getSnapshot(),incidents};
  }

  getSnapshot() {
    const tracks = [...this.tracks.values()].map(copy);
    return {config:copy(this.config),tracks,incidents:copy(this.incidents),occupancy:tracks.filter(t=>t.insideZone).length,timestamp:this.timestamp,framesProcessed:this.framesProcessed,sources:[...this.watermarks.keys()],lastInput:copy(this.lastInput)};
  }

  acknowledge(id) {
    const incident = this.incidents.find(i=>i.id===id);
    if (!incident) return null;
    if (incident.status==='open') { incident.status='acknowledged'; incident.acknowledgedAt=Date.now(); }
    return copy(incident);
  }

  resolve(id) {
    const incident = this.incidents.find(i=>i.id===id);
    if (!incident) return null;
    if (incident.status!=='resolved') { incident.status='resolved'; incident.resolvedAt=Date.now(); }
    return copy(incident);
  }

  updateConfig(patch) {
    if (!record(patch)) throw new TypeError('config must be an object');
    const allowed = Object.keys(DEFAULT_CONFIG);
    for (const key of Object.keys(patch)) if (!allowed.includes(key)) throw new TypeError(`unknown config field: ${key}`);
    this.config = validateConfig({...this.config,...patch});
    // A changed safety rule starts a new observation interval.
    this.tracks.clear();
    return copy(this.config);
  }

  reset() {
    this.incidents=[]; this.tracks.clear(); this.watermarks.clear(); this.cooldowns.clear(); this.timestamp=0; this.framesProcessed=0; this.lastInput=null;
    return this.getSnapshot();
  }
}
