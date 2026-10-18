"""Real Python bridge -> running Sentinel HTTP integration, using synthetic metadata.

Start a disposable Sentinel server, then run:
  python tests/pipeline-integration.py --endpoint http://127.0.0.1:4189/api/frames
This test invokes the bridge normalizer and HTTP transport. It does not invoke
PipeGen, a camera, a neural model, TensorRT, DeepStream, or GPU inference.
"""
import argparse
import importlib.util
import json
from pathlib import Path
import urllib.request
from uuid import uuid4

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('sentinel_bridge', root/'pipeline'/'bridge.py')
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--endpoint', required=True)
    args = parser.parse_args()
    source = 'integration-'+uuid4().hex
    raw = {'source_id':source, 'timestamp':1000, 'frame_width':1920,
           'frame_height':1080, 'objects':[{'object_id':42, 'class_id':0,
           'confidence':.94, 'rect_params':{'left':1248, 'top':324,
           'width':192, 'height':324}}]}
    frames = [raw, {**raw, 'timestamp':2800}]
    for frame in frames:
        normalized = bridge.normalize_frame(frame)
        assert normalized['objects'][0]['bbox'] == {'x':.65,'y':.3,'width':.1,'height':.3}
        assert bridge.send_frame({**normalized, 'provenance':'replay'},args.endpoint,attempts=1)
    # At-least-once transport retries must not create duplicate incidents.
    assert bridge.send_frame({**bridge.normalize_frame(frames[1]),'provenance':'replay'},args.endpoint,attempts=1)
    with urllib.request.urlopen(args.endpoint.rsplit('/api/',1)[0]+'/api/state') as response:
        state=json.load(response)
    incidents=[incident for incident in state['incidents'] if incident['sourceId']==source]
    assert len(incidents)==1, incidents
    assert incidents[0]['provenance']=='replay', incidents[0]
    assert incidents[0]['dwellMs']==1800, incidents[0]
    assert incidents[0]['trackId']=='42', incidents[0]
    assert incidents[0]['status']=='open', incidents[0]
    print(json.dumps({'result':'PASS','evidence':'synthetic metadata through real Python bridge and HTTP server',
                      'provenance':'replay','incidentCount':1,'dwellMs':1800,'duplicateRetrySuppressed':True,
                      'gpuInferenceExecuted':False}))

if __name__=='__main__':main()
