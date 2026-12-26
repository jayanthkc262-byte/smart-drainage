"""Explicitly synthetic. Use a dedicated simulator device only."""
import argparse,os,time,uuid,json
try:
    from .gateway import post,KEYS
except ImportError:
    from gateway import post,KEYS

def frames(device,boot,start):
    samples=[(35,11),(34,10),(27,5),(15,1),(10,.6),(6,.5),(4,.3),(None,.3),(9,4),(20,9),(35,12)]
    for i,(gap,flow) in enumerate(samples):
        q=dict.fromkeys(KEYS,'ok')
        q['gas_adc']='uncalibrated'
        if gap is None:q['gap_cm']='missing'
        yield dict(v=1,source='simulator',device=device,boot=boot,seq=i,ts=start+5*i,uptime_ms=5000*i,
            gap_cm=gap,flow_lpm=flow,temp_c=26,humidity_pct=67,gas_adc=2650 if 6<=i<=7 else 540,q=q)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--send',action='store_true')
    args=parser.parse_args()
    for r in frames('SIM-01',uuid.uuid4().hex,int(time.time())):
        if args.send:
            time.sleep(max(0,r['ts']-time.time()))
            post(os.getenv('DW_URL','http://127.0.0.1:8765'),os.environ['DW_DEVICE_KEY'],json.dumps(r))
        print(json.dumps(r),flush=True)
