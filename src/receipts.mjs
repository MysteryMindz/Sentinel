/**
 * Content-integrity receipts, using SHA-256 over canonical sorted-key JSON.
 *
 * A receipt detects payload edits relative to its stored digest. Anyone who can
 * edit the payload can also compute a replacement digest: this is NOT a digital
 * signature, trusted timestamp, or attestation of original capture, provenance,
 * PipeGen execution, detector accuracy, DeepStream, TensorRT, or GPU use. There
 * is no signing authority. createdAt is informational and outside the digest.
 * Compare the digest with a separately retained trusted copy when integrity
 * against deliberate replacement matters. Replay provenance is never upgraded.
 */
const SCHEMA='sentinel-receipt-v1';
const ALGORITHM='SHA-256';
const isRecord=value=>value!==null && typeof value==='object' && !Array.isArray(value) && (Object.getPrototypeOf(value)===Object.prototype || Object.getPrototypeOf(value)===null);

function canonicalJSON(value) {
  const ancestors=new Set();
  let visited=0;
  function encode(item,depth) {
    if(++visited>200000 || depth>64) throw new TypeError('JSON payload exceeds receipt complexity limit');
    if(item===null) return 'null';
    if(typeof item==='string' || typeof item==='boolean') return JSON.stringify(item);
    if(typeof item==='number' && Number.isFinite(item)) return JSON.stringify(item);
    if(typeof item!=='object' || (!Array.isArray(item) && !isRecord(item))) throw new TypeError('Receipt values must be finite plain JSON values');
    if(ancestors.has(item)) throw new TypeError('JSON payload cannot contain circular references');
    if(Object.getOwnPropertySymbols(item).length) throw new TypeError('JSON payload cannot contain symbol keys');
    ancestors.add(item);
    let result;
    if(Array.isArray(item)) {
      const parts=[];
      for(let i=0;i<item.length;i++) {
        if(!Object.hasOwn(item,i)) throw new TypeError('JSON arrays cannot contain missing entries');
        parts.push(encode(item[i],depth+1));
      }
      result='['+parts.join(',')+']';
    } else {
      result='{'+Object.keys(item).sort().map(key=>JSON.stringify(key)+':'+encode(item[key],depth+1)).join(',')+'}';
    }
    ancestors.delete(item);
    return result;
  }
  const canonical=encode(value,0);
  if(canonical.length>5*1024*1024) throw new TypeError('JSON receipt payload exceeds 5 MiB');
  return canonical;
}

function validatePayload(payload) {
  if(!isRecord(payload) || Object.keys(payload).sort().join(',')!=='context,incidents') throw new TypeError('Receipt payload requires incidents and context');
  if(!Array.isArray(payload.incidents) || payload.incidents.length>5000 || !payload.incidents.every(isRecord)) throw new TypeError('incidents must be an array of at most 5000 JSON objects');
  if(!isRecord(payload.context)) throw new TypeError('context must be a plain JSON object');
  return canonicalJSON(payload);
}

async function digest(canonical) {
  if(!globalThis.crypto?.subtle) throw new Error('WebCrypto SHA-256 is unavailable; use HTTPS or localhost');
  const bytes=new TextEncoder().encode(canonical);
  const hash=await globalThis.crypto.subtle.digest(ALGORITHM,bytes);
  return [...new Uint8Array(hash)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}

export async function createReceipt(incidents,context={}) {
  const canonical=validatePayload({incidents,context});
  return {schema:SCHEMA,algorithm:ALGORITHM,payload:JSON.parse(canonical),sha256:await digest(canonical),createdAt:new Date().toISOString()};
}

export async function verifyReceipt(receipt) {
  try {
    if(!isRecord(receipt) || receipt.schema!==SCHEMA || receipt.algorithm!==ALGORITHM) return {valid:false,reason:'Unsupported or malformed receipt schema/algorithm'};
    if(typeof receipt.sha256!=='string' || !/^[a-f0-9]{64}$/.test(receipt.sha256)) return {valid:false,reason:'Malformed SHA-256 digest'};
    if(typeof receipt.createdAt!=='string' || !Number.isFinite(Date.parse(receipt.createdAt)) || new Date(receipt.createdAt).toISOString()!==receipt.createdAt) return {valid:false,reason:'Malformed receipt creation timestamp'};
    const canonical=validatePayload(receipt.payload);
    if(await digest(canonical)!==receipt.sha256) return {valid:false,reason:'Payload digest mismatch: incident or context content has changed'};
    return {valid:true};
  } catch(error) {
    return {valid:false,reason:error instanceof Error?error.message:'Malformed receipt'};
  }
}
