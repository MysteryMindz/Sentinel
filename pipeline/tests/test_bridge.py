import importlib.util
import json
import pathlib
import threading
import unittest
from contextlib import contextmanager
from uuid import uuid4
from http.server import BaseHTTPRequestHandler, HTTPServer

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('bridge', ROOT / 'bridge.py') if (ROOT / 'bridge.py').exists() else None
bridge = importlib.util.module_from_spec(spec) if spec else None
if spec:
    spec.loader.exec_module(bridge)

@contextmanager
def scratch():
    # tempfile's mode=0700 directory is inaccessible under this Windows sandbox.
    folder=ROOT/'tests'/('scratch-'+uuid4().hex)
    folder.mkdir()
    try: yield folder
    finally:
        for child in folder.iterdir(): child.unlink()
        folder.rmdir()

class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.assertIsNotNone(bridge, 'metadata bridge must exist')

    def test_normalized_metadata_preserves_track_and_empty_frames(self):
        raw = {'sourceId':'cam1','timestamp':1000,'objects':[{'trackId':'7','classId':'person','confidence':.9,'bbox':{'x':.2,'y':.1,'width':.2,'height':.5}}]}
        self.assertEqual(bridge.normalize_frame(raw), raw)
        self.assertEqual(bridge.normalize_frame({**raw,'objects':[]})['objects'], [])

    def test_deepstream_pixels_are_normalized_and_epoch_iso_parsed(self):
        raw = {'sensorId':'cam1','@timestamp':'2026-10-18T12:00:00Z','frame_width':1000,'frame_height':500,'objects':[{'object_id':12,'class_id':0,'confidence':.88,'rect_params':{'left':200,'top':100,'width':100,'height':300}}]}
        frame = bridge.normalize_frame(raw)
        self.assertEqual(frame['objects'][0]['bbox'], {'x':.2,'y':.2,'width':.1,'height':.6})
        self.assertEqual(frame['objects'][0]['trackId'], '12')
        self.assertEqual(frame['timestamp'], 1792324800000)

    def test_missing_dimensions_and_unknown_confidence_are_rejected(self):
        raw = {'sourceId':'cam1','timestamp':1,'objects':[{'trackId':1,'classId':'person','confidence':-.1,'rect_params':{'left':1,'top':1,'width':2,'height':2}}]}
        with self.assertRaises(ValueError): bridge.normalize_frame(raw)
        raw['objects'][0]['confidence'] = .8
        with self.assertRaises(ValueError): bridge.normalize_frame(raw)

    def test_full_deepstream_schema_uses_corners(self):
        raw = {'sensor':{'id':'s1'},'@timestamp':'2026-10-18T12:00:00Z','object':{'id':'9','person':{'confidence':.7},'bbox':{'topleftx':100,'toplefty':50,'bottomrightx':300,'bottomrighty':400}}}
        self.assertEqual(bridge.normalize_frame(raw,width=1000,height=500)['objects'][0]['bbox'], {'x':.1,'y':.1,'width':.2,'height':.7})

    def test_nan_duplicate_and_out_of_bounds_rejected(self):
        obj = {'trackId':'7','classId':'person','confidence':.9,'bbox':{'x':.2,'y':.1,'width':.2,'height':.5}}
        raw = {'sourceId':'x','timestamp':1,'objects':[obj,obj]}
        with self.assertRaises(ValueError): bridge.normalize_frame(raw)
        raw['objects']=[{**obj,'confidence':float('nan')}]
        with self.assertRaises(ValueError): bridge.normalize_frame(raw)
        raw['objects']=[{**obj,'bbox':{**obj['bbox'],'width':1}}]
        with self.assertRaises(ValueError): bridge.normalize_frame(raw)

    def test_malformed_optional_fields_fail_cleanly_and_bool_class_rejected(self):
        obj={'trackId':'7','classId':'person','confidence':.9,'bbox':{'x':.2,'y':.1,'width':.2,'height':.5},'person':None}
        raw={'sourceId':'x','timestamp':1,'objects':[obj],'sensor':None}
        self.assertEqual(bridge.normalize_frame(raw)['objects'][0]['classId'],'person')
        obj['classId']=False
        with self.assertRaises(ValueError): bridge.normalize_frame(raw)

    def test_tail_keeps_partial_lines_recovers_truncation_and_restarts(self):
        with scratch() as tmp:
            p=pathlib.Path(tmp)/'frames.ndjson'; state=pathlib.Path(tmp)/'offset.json'
            p.write_bytes(b'{"a":1}\n{"b":')
            tail=bridge.JsonTail(p,state)
            records=list(tail.poll())
            self.assertEqual([x[1] for x in records],[{'a':1}])
            tail.commit(records[0][0])
            with p.open('ab') as f: f.write(b'2}\nmalformed\n{"c":3}\n')
            records=list(bridge.JsonTail(p,state).poll())
            self.assertEqual([x[1] for x in records],[{'b':2},None,{'c':3}])
            tail.commit(records[-1][0])
            p.write_bytes(b'{"z":4}\n')
            self.assertEqual(list(bridge.JsonTail(p,state).poll())[0][1], {'z':4})

    def test_http_retry_delivers_after_transient_failure(self):
        received=[]
        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                received.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
                self.send_response(503 if len(received)==1 else 200); self.end_headers(); self.wfile.write(b'{}')
            def log_message(self,*args): pass
        server=HTTPServer(('127.0.0.1',0),Handler)
        thread=threading.Thread(target=server.serve_forever,daemon=True); thread.start()
        try:
            self.assertTrue(bridge.send_frame({'sourceId':'x'},f'http://127.0.0.1:{server.server_port}/api/frames',attempts=2,delay=0))
            self.assertEqual(len(received),2)
        finally:
            server.shutdown(); server.server_close(); thread.join()

if __name__ == '__main__': unittest.main()
