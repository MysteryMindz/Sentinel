"""Optional NDJSON writer for a generated *Python* DeepStream app.

Authored adapter, not PipeGen-generated. Requires NVIDIA pyds and Gst bindings
already installed with the chosen DeepStream release. Attach after the tracker
and before tiling/OSD so boxes share one known coordinate system. Not executed
on GPU in this package. Prefer PipeGen's built-in JSON output when available.
"""
import json
import time

def attach_frame_writer(pad, output_path, frame_width, frame_height, source_prefix='workshop'):
    """frame_width/height MUST match the post-mux tracker rectangle coordinates.

    In generated app setup: attach_frame_writer(tracker.get_static_pad('src'),
        '/home/USER/sentinel/frames.ndjson', MUX_WIDTH, MUX_HEIGHT)
    Keep the returned handle alive until pipeline shutdown, then close it.
    """
    import pyds
    from gi.repository import Gst
    if not pad or frame_width <= 0 or frame_height <= 0: raise ValueError('pad and real coordinate dimensions required')
    output=open(output_path,'a',encoding='utf-8',buffering=1)
    def probe(_pad,info,_user):
        buffer=info.get_buffer()
        if not buffer: return Gst.PadProbeReturn.OK
        batch=pyds.gst_buffer_get_nvds_batch_meta(hash(buffer))
        frames=batch.frame_meta_list
        while frames:
            try: frame=pyds.NvDsFrameMeta.cast(frames.data)
            except StopIteration: break
            objects=[]; node=frame.obj_meta_list
            while node:
                try: obj=pyds.NvDsObjectMeta.cast(node.data)
                except StopIteration: break
                rect=obj.rect_params
                # Unknown confidence (-0.1) and untracked IDs are never invented.
                if obj.obj_label.lower()=='person' and 0 <= obj.confidence <= 1 and obj.object_id != 18446744073709551615:
                    objects.append({'object_id':str(obj.object_id),'label':'person','confidence':float(obj.confidence),'rect_params':{'left':float(rect.left),'top':float(rect.top),'width':float(rect.width),'height':float(rect.height)}})
                try: node=node.next
                except StopIteration: break
            payload={'sourceId':f'{source_prefix}-{frame.source_id}','timestamp':int(time.time()*1000),'frame_num':int(frame.frame_num),'frame_width':frame_width,'frame_height':frame_height,'objects':objects}
            output.write(json.dumps(payload,allow_nan=False)+'\n')
            try: frames=frames.next
            except StopIteration: break
        return Gst.PadProbeReturn.OK
    pad.add_probe(Gst.PadProbeType.BUFFER,probe,None)
    return output
