#!/usr/bin/env python3
"""DeepStream JSON -> Sentinel HTTP. Authored integration; no inference in this file."""
import argparse
import datetime as dt
import json
import logging
import math
import os
from pathlib import Path
import sys
import time
import urllib.error
import urllib.request

LOG = logging.getLogger('sentinel.bridge')

def number(value, label, low=0, high=float('inf')):
    if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError(f'{label} must be finite in [{low}, {high}]')
    return value

def identifier(value, label):
    if not isinstance(value, (str, int)) or isinstance(value, bool):
        raise ValueError(f'{label} is required')
    value = str(value)
    if not value or len(value) > 128 or any(ord(c) < 32 for c in value):
        raise ValueError(f'{label} is invalid')
    return value

def normalize_frame(raw, width=None, height=None, source=None):
    """Accept canonical, common NvDs metadata JSON, or full nvmsgconv schema.

    Minimal pipe-delimited schema without confidence is deliberately rejected.
    Tracking-only -0.1 confidence is unknown, never silently promoted to 1.0.
    """
    if not isinstance(raw, dict): raise ValueError('frame must be an object')
    sensor=raw.get('sensor') if isinstance(raw.get('sensor'),dict) else {}
    source_id = identifier(source or raw.get('sourceId', raw.get('source_id', raw.get('sensorId', sensor.get('id')))), 'sourceId')
    timestamp = raw.get('timestamp', raw.get('ts', raw.get('@timestamp')))
    if isinstance(timestamp, str):
        parsed = dt.datetime.fromisoformat(timestamp.replace('Z', '+00:00'))
        if parsed.tzinfo is None: raise ValueError('timestamp must specify timezone')
        timestamp = int(parsed.timestamp() * 1000)
    number(timestamp, 'timestamp milliseconds', 0, 9007199254740991)
    objects = raw.get('objects', raw.get('object_meta'))
    if objects is None and isinstance(raw.get('object'), dict): objects = [raw['object']]
    if not isinstance(objects, list) or len(objects) > 1000: raise ValueError('objects must be an array of at most 1000')
    result=[]; seen=set()
    for obj in objects:
        if not isinstance(obj, dict): raise ValueError('need object metadata with confidence; minimal strings unsupported')
        track=identifier(obj.get('trackId', obj.get('object_id', obj.get('tracking_id', obj.get('id')))), 'trackId')
        if track in seen: raise ValueError('duplicate trackId')
        if track == '18446744073709551615': raise ValueError('untracked DeepStream object; enable tracking')
        seen.add(track)
        label=obj.get('classId', obj.get('class_id', obj.get('label')))
        if isinstance(label,bool): raise ValueError('classId cannot be boolean')
        if label is None and 'person' in obj: label='person'
        label = 'person' if label in (0, '0', 'Person', 'person') else identifier(label, 'classId').lower()
        person=obj.get('person') if isinstance(obj.get('person'),dict) else {}
        confidence=obj.get('confidence', person.get('confidence'))
        number(confidence, 'confidence', 0, 1)
        rect=obj.get('bbox', obj.get('rect_params', obj.get('rect')))
        if not isinstance(rect, dict): raise ValueError('bbox is required')
        corners='topleftx' in rect
        pixels=corners or 'bbox' not in obj
        w=number(width or raw.get('frame_width', raw.get('width')), 'frame width', 1, 100000) if pixels else 1
        h=number(height or raw.get('frame_height', raw.get('height')), 'frame height', 1, 100000) if pixels else 1
        if corners:
            left=number(rect.get('topleftx'), 'left'); top=number(rect.get('toplefty'), 'top')
            rw=number(rect.get('bottomrightx'), 'right')-left; rh=number(rect.get('bottomrighty'), 'bottom')-top
        else:
            left=number(rect.get('x', rect.get('left')), 'x'); top=number(rect.get('y', rect.get('top')), 'y')
            rw=number(rect.get('width'), 'width'); rh=number(rect.get('height'), 'height')
        bbox={'x':left/w,'y':top/h,'width':rw/w,'height':rh/h}
        for k,v in bbox.items(): number(v,'bbox.'+k, 0 if k in ('x','y') else 1e-12,1)
        if bbox['x']+bbox['width']>1+1e-9 or bbox['y']+bbox['height']>1+1e-9: raise ValueError('bbox outside frame')
        result.append({'trackId':track,'classId':label,'confidence':confidence,'bbox':bbox})
    return {'sourceId':source_id,'timestamp':timestamp,'objects':result}

class JsonTail:
    """Binary NDJSON tail; checkpoint only accepted/explicitly quarantined lines.

    Retries are at least once. The server must reject repeated frame timestamps.
    Concurrent copytruncate during a blocked network call can lose upstream data;
    prefer rename rotation and a separate bridge per output file.
    """
    def __init__(self,path,state=None):
        self.path=Path(path); self.state=Path(state) if state else None; self.offset=0; self.identity=None
        if self.state and self.state.exists():
            try:
                s=json.loads(self.state.read_text()); self.offset=int(s['offset']); self.identity=s['identity']
            except (OSError, ValueError, KeyError): LOG.warning('Ignoring invalid checkpoint')

    def poll(self):
        try: stat=self.path.stat()
        except FileNotFoundError: return
        identity=f'{stat.st_dev}:{stat.st_ino}'
        if self.identity != identity or stat.st_size < self.offset: self.offset=0
        self.identity=identity
        with self.path.open('rb') as f:
            f.seek(self.offset)
            while True:
                line=f.readline(2_000_001)
                if not line: break
                if len(line)>2_000_000: raise ValueError('NDJSON line exceeds 2MB; quarantine upstream file')
                if not line.endswith(b'\n'): break
                end=f.tell()
                try: value=json.loads(line)
                except (ValueError,UnicodeDecodeError): value=None
                yield end,value

    def commit(self,offset):
        self.offset=offset
        if self.state:
            self.state.parent.mkdir(parents=True,exist_ok=True)
            temp=self.state.with_suffix(self.state.suffix+'.tmp')
            temp.write_text(json.dumps({'offset':offset,'identity':self.identity}),encoding='utf-8')
            temp.replace(self.state)

def send_frame(frame,endpoint,attempts=4,delay=.5,token=None):
    payload=json.dumps(frame,allow_nan=False).encode()
    headers={'Content-Type':'application/json'}
    if token: headers['Authorization']='Bearer '+token
    for attempt in range(attempts):
        try:
            request=urllib.request.Request(endpoint,data=payload,headers=headers,method='POST')
            with urllib.request.urlopen(request,timeout=8) as response:
                return 200 <= response.status < 300
        except urllib.error.HTTPError as exc:
            exc.close()
            if 400 <= exc.code < 500 and exc.code not in (408,429):
                raise ValueError(f'ingestion rejected HTTP {exc.code}; check schema/token before resuming') from exc
            LOG.warning('Transient ingestion HTTP %s attempt %s',exc.code,attempt+1)
        except (OSError,urllib.error.URLError): LOG.warning('Ingestion unavailable attempt %s',attempt+1)
        if attempt+1<attempts: time.sleep(min(delay*2**attempt,8))
    return False

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    choice=parser.add_mutually_exclusive_group(required=True)
    choice.add_argument('--file',help='append-only UTF-8 NDJSON from exported app')
    choice.add_argument('--json',help='one JSON frame or array of frames; imported unchanged timestamps')
    choice.add_argument('--mqtt-host',help='optional MQTT input requires paho-mqtt')
    parser.add_argument('--topic',default='sentinel/frames'); parser.add_argument('--mqtt-port',type=int,default=1883)
    parser.add_argument('--endpoint',default='http://127.0.0.1:4173/api/frames')
    parser.add_argument('--provenance',choices=('replay','pipegen'),default='pipegen',help='use replay for fixtures; pipegen only for observed pipeline output')
    parser.add_argument('--width',type=int); parser.add_argument('--height',type=int); parser.add_argument('--source')
    parser.add_argument('--state',help='durable tail offset JSON; one state per file')
    parser.add_argument('--once',action='store_true',help='process current complete lines then exit')
    parser.add_argument('--quarantine',help='append invalid NDJSON records here; required to skip invalid data')
    args=parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO,format='%(asctime)s %(levelname)s %(message)s')
    token=os.environ.get('INGEST_TOKEN')
    def deliver(raw):
        frame=normalize_frame(raw,args.width,args.height,args.source)
        frame['provenance']=args.provenance
        if not send_frame(frame,args.endpoint,token=token): raise ConnectionError('delivery retries exhausted; checkpoint retained')
        LOG.info('Delivered source=%s objects=%s timestamp=%s',frame['sourceId'],len(frame['objects']),frame['timestamp'])
    if args.json:
        value=json.loads(Path(args.json).read_text(encoding='utf-8'))
        for frame in value if isinstance(value,list) else [value]: deliver(frame)
        return
    if args.mqtt_host:
        try: import paho.mqtt.client as mqtt
        except ImportError: parser.error('MQTT mode requires: python -m pip install paho-mqtt; use file mode for no dependencies')
        client=mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        if os.environ.get('MQTT_USERNAME'): client.username_pw_set(os.environ['MQTT_USERNAME'],os.environ.get('MQTT_PASSWORD'))
        if os.environ.get('MQTT_TLS')=='1': client.tls_set()
        client.on_connect=lambda c,u,f,r,p: c.subscribe(args.topic,qos=1)
        def receive(c,u,msg):
            try: deliver(json.loads(msg.payload))
            except (ValueError,ConnectionError):
                LOG.exception('MQTT frame not ingested; MQTT input has no durable local spool; prefer file mode')
        client.on_message=receive; client.connect(args.mqtt_host,args.mqtt_port,60); client.loop_forever(); return
    tail=JsonTail(args.file,args.state)
    while True:
        for offset,raw in tail.poll():
            try:
                if raw is None: raise ValueError('malformed JSON')
                deliver(raw)
            except ValueError as exc:
                # Authorization/server rejection must never silently discard data.
                if str(exc).startswith('ingestion rejected') or not args.quarantine: raise
                with Path(args.quarantine).open('a',encoding='utf-8') as f:
                    f.write(json.dumps({'offset':offset,'reason':str(exc),'record':raw})+'\n')
                LOG.error('Quarantined invalid line at byte %s: %s',offset,exc)
            tail.commit(offset)
        if args.once: break
        time.sleep(.2)

if __name__=='__main__':
    try: main()
    except KeyboardInterrupt: pass
    except Exception as error:
        LOG.error('%s',error); sys.exit(1)
