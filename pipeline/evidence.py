#!/usr/bin/env python3
"""Inventory real supplied Track A evidence; missing evidence stays missing."""
import argparse
import datetime as dt
import hashlib
import json
import math
from pathlib import Path
import re

KINDS=('irScreenshot','speedReport','runtimeLog','tensorRTEngine','pipegenRunScript')

def parse_metrics(text):
    """Extract explicitly named measurements only. Never infer FPS from latency.

    Extracted numbers are source claims, not independent benchmark validation.
    Screenshots/PDFs are hashed but not OCR-parsed by this dependency-free tool.
    """
    rows=[]
    try: data=json.loads(text)
    except (ValueError,TypeError): data=None
    if data is not None:
        def walk(value,path=''):
            if isinstance(value,dict):
                for key,item in value.items():
                    p=f'{path}.{key}' if path else key
                    metric=key.lower().replace('_','')
                    if isinstance(item,(float,int)) and not isinstance(item,bool) and math.isfinite(item) and any(word in metric for word in ('fps','latency','throughput','power','accuracy')):
                        rows.append({'metric':key,'value':item,'unit':'as supplied in source JSON','jsonPath':p})
                    elif isinstance(item,(dict,list)): walk(item,p)
            elif isinstance(value,list):
                for i,item in enumerate(value): walk(item,f'{path}[{i}]')
        walk(data)
        return rows
    patterns=[('fps',r'([0-9]+(?:\.[0-9]+)?)\s*(?:FPS|frames\s*/\s*s)\b','FPS'),('latency',r'\blatency\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)\s*ms\b','ms'),('power',r'\bpower\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)\s*W\b','W')]
    for line in text.splitlines():
        for metric,pattern,unit in patterns:
            match=re.search(pattern,line,re.I)
            if match: rows.append({'metric':metric,'value':float(match.group(1)),'unit':unit,'sourceLine':line[:1000]})
    return rows

def artifact(kind,path):
    if not path or not Path(path).is_file(): return {'kind':kind,'status':'missing','path':str(path) if path else None}
    path=Path(path).resolve(); digest=hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''): digest.update(chunk)
    return {'kind':kind,'status':'supplied-unverified','path':str(path),'bytes':path.stat().st_size,'sha256':digest.hexdigest()}

def build_manifest(paths):
    rows=[artifact(kind,paths.get(kind)) for kind in KINDS]
    present=all(row['status']!='missing' and row['bytes']>0 for row in rows)
    return {'schemaVersion':1,'project':'Sentinel','generatedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'status':'supplied-files-require-human-review' if present else 'incomplete','requiredFilesPresent':present,'hardwareRunVerified':False,'note':'File presence and hashes do not verify authentic PipeGen generation, model quality or live hardware. Reviewer must inspect original artifacts and witness runtime.','artifacts':rows}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ir',help='actual Pipeline IR screenshot')
    parser.add_argument('--speed-report',help='original PipeGen report image/PDF/JSON/text')
    parser.add_argument('--runtime-log'); parser.add_argument('--engine'); parser.add_argument('--run-script')
    parser.add_argument('--output',default='evidence/manifest.json')
    args=parser.parse_args()
    paths=dict(zip(KINDS,[args.ir,args.speed_report,args.runtime_log,args.engine,args.run_script]))
    manifest=build_manifest(paths)
    if args.speed_report and Path(args.speed_report).is_file():
        report=Path(args.speed_report)
        manifest['reportedMetrics']=parse_metrics(report.read_text(encoding='utf-8',errors='replace')) if report.suffix.lower() in ('.json','.txt','.log','.csv') else []
        manifest['metricNote']='Measurements copied from supplied report only; no independent benchmark was run. Model benchmark FPS is not automatically full-pipeline FPS.'
    output=Path(args.output); output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(manifest,indent=2,allow_nan=False)+'\n',encoding='utf-8')
    print(f'{manifest["status"]}: {output}')

if __name__=='__main__': main()
