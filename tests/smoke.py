"""Starts one local server with disposable keys. Sends 11 synthetic samples in real time."""
import json,os,sys,time,subprocess,tempfile
from pathlib import Path
import httpx

with tempfile.TemporaryDirectory() as data:
    env=dict(os.environ,DW_HOME=data,DW_NO_BROWSER='1')
    server=subprocess.Popen([sys.executable,'manage.py','local'],env=env,stdout=subprocess.DEVNULL)
    try:
        with httpx.Client(base_url='http://127.0.0.1:8765',trust_env=False) as client:
            for _ in range(100):
                if server.poll() is not None:raise RuntimeError('Server failed to start')
                try:
                    if client.get('/health').is_success:break
                except httpx.ConnectError:pass
                time.sleep(.2)
            client.headers['Authorization']='Bearer '+(Path(data)/'owner.key').read_text().strip()
            assert client.get('/v1/devices').json()[0]['source']=='simulator'
            subprocess.run([sys.executable,'manage.py','simulate'],env=env,check=True,stdout=subprocess.DEVNULL)
            path='/v1/devices/SIM-01'
            with client.stream('GET',path+'/events') as stream:
                event=next(stream.iter_lines())
                assert event.startswith('data: ')
                d=json.loads(event[6:])
                assert len(d['rows'])==11
                assert {'possible blockage','maximum level','echo','ADC anomaly','overflow risk'}<={x['kind'] for x in d['cases'] if x['resolved']}
            assert client.get(path+'/report/pdf').content.startswith(b'%PDF')
            print('PASS local server, 11 frames, SSE, 5 incident recoveries and PDF')
    finally:
        server.terminate()
        server.wait(timeout=12)
