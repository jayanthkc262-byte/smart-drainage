"""Raw TCP/serial diagnostic reader, conservative frame decoder and durable outbox."""
import argparse, json, math, os, re, socket, sqlite3, time, base64, uuid
from pathlib import Path
from urllib.request import Request, urlopen, HTTPRedirectHandler,build_opener
from urllib.error import HTTPError
from urllib.parse import urlsplit

KEYS=('gap_cm','flow_lpm','gas_adc','temp_c','humidity_pct')
NUMBER=r'(-?\d+(?:\.\d+)?|nan)'
START=re.compile(r'(?i)(?:Drainage Monitoring\s*)?Gas(?: Value)?\s*:')
def legacy(text,device,boot,seq,ts):
    fields={}
    for name,pattern in [('gas_adc',r'Gas(?: Value)?'),('gap_cm','Water Level'),('temp_c','Temperature'),
                         ('humidity_pct','Humidity'),('total_l','Water Flow'),('flow_lpm',r'(?<!Water )Flow')]:
        result=re.findall(pattern+r'\s*:\s*'+NUMBER+r'(?![.\d])',text,re.I)
        if len(result)>1:
            raise ValueError('Repeated legacy field')
        value=float(result[0]) if result else None
        fields[name]=value if value is not None and math.isfinite(value) else None
    if fields['gas_adc'] is None or not fields['gas_adc'].is_integer() or not 0<=fields['gas_adc']<=4095:
        raise ValueError('Gas boundary missing')
    fields['gas_adc']=int(fields['gas_adc'])
    if any(fields[k] is not None and fields[k]<0 for k in ('total_l','flow_lpm')):
        raise ValueError('Negative total or flow')
    if not fields['gap_cm'] or fields['gap_cm']<0:
        fields['gap_cm']=None
    q={k:'missing' if fields[k] is None else 'unverified' for k in KEYS}
    q['gas_adc']='uncalibrated'
    return dict(v=1,source='legacy',device=device,boot=boot,seq=seq,ts=ts,uptime_ms=0,q=q,**fields)

class Decoder:
    def __init__(self,device,mode):
        self.device,self.mode=device,mode
        self.buf=''
        self.boot=uuid.uuid4().hex
        self.seq=0
        self.at=None

    def feed(self,chunk,ts=None):
        now=int(time.time()) if ts is None else ts
        self.buf+=chunk.decode('ascii',errors='replace')
        if len(self.buf)>65536:
            self.buf=''
            raise ValueError('Frame too long')
        if self.mode=='json':
            while '\n' in self.buf:
                line,self.buf=self.buf.split('\n',1)
                if not line.strip().startswith('{'):
                    continue
                f=json.loads(line)
                if f.get('device')!=self.device or f.get('v')!=1:
                    raise ValueError('Device or protocol mismatch')
                if f.get('ts') is None:
                    f['ts']=now
                yield f
        else:
            # Wait for the NEXT header. An unterminated tail is deliberately discarded.
            while True:
                markers=list(START.finditer(self.buf))
                if markers and self.at is None:
                    self.at=now
                if len(markers)<2:
                    return
                row,self.buf=self.buf[markers[0].start():markers[1].start()],self.buf[markers[1].start():]
                event_time,self.at=self.at,now
                self.seq+=1
                yield legacy(row,self.device,self.boot,self.seq,event_time)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def post(base,key,payload):
    u=urlsplit(base)
    if u.scheme!='https' and not (u.scheme=='http' and u.hostname in ('127.0.0.1','localhost','::1')):
        raise ValueError('HTTPS required beyond loopback')
    if u.username or u.query or u.fragment or not u.hostname:
        raise ValueError('Invalid endpoint')
    req=Request(base.rstrip('/')+'/v1/frames',data=payload.encode(),
                headers={'Content-Type':'application/json','Authorization':'Bearer '+key})
    with build_opener(NoRedirect).open(req,timeout=4) as r:
        if not json.load(r).get('accepted'):
            raise ValueError('No receipt')

class Queue:
    def __init__(self,path):
        self.c=sqlite3.connect(path)
        self.c.execute('CREATE TABLE IF NOT EXISTS pending(id INTEGER PRIMARY KEY,body TEXT,status TEXT DEFAULT "ready")')
        self.delay=1
        self.next=0
    def put(self,frame):
        with self.c:
            self.c.execute('INSERT INTO pending(body) VALUES(?)',(json.dumps(frame,allow_nan=False),))
    def flush(self,base,key):
        if self.next>time.monotonic():return
        for i,body in self.c.execute("SELECT id,body FROM pending WHERE status='ready' ORDER BY id LIMIT 10").fetchall():
            try:
                post(base,key,body)
            except (OSError,ValueError) as exc:
                if isinstance(exc,HTTPError) and exc.code in (400,413,422):
                    with self.c:self.c.execute("UPDATE pending SET status='rejected' WHERE id=?",(i,))
                    print('Review rejected frame',i)
                    continue
                print('Retry in',self.delay,'seconds',type(exc).__name__)
                self.next=time.monotonic()+self.delay
                self.delay=min(self.delay*2,60)
                break
            else:
                with self.c:self.c.execute('DELETE FROM pending WHERE id=?',(i,))
                self.delay=1

def chunks(a):
    if a.usb:
        import serial
        with serial.Serial(a.usb,a.baud,timeout=1) as port:
            while True:
                yield port.read(1024)
    else:
        with socket.create_connection((a.tcp,a.port),timeout=5) as conn:
            conn.settimeout(2)
            while True:
                try:chunk=conn.recv(2048)
                except socket.timeout:
                    yield b''
                    continue
                if not chunk:return
                yield chunk

def main():
    p=argparse.ArgumentParser(description=__doc__)
    source=p.add_mutually_exclusive_group(required=True)
    source.add_argument('--tcp');source.add_argument('--usb')
    p.add_argument('--port',type=int,default=80)
    p.add_argument('--baud',type=int,default=115200)
    p.add_argument('--device',default='BENCH-01')
    p.add_argument('--mode',choices=['json','legacy'],default='json')
    p.add_argument('--capture',type=Path,help='Private raw JSONL capture. No forwarding.')
    p.add_argument('--send',action='store_true')
    a=p.parse_args()
    if a.capture and a.send:p.error('Capture is local only')
    base=os.getenv('DW_URL','http://127.0.0.1:8765')
    key=os.getenv('DW_DEVICE_KEY')
    if a.send and not key:p.error('Set DW_DEVICE_KEY privately')
    home=Path(os.getenv('DW_GATEWAY_HOME',Path.home()/'.drainage'))
    home.mkdir(exist_ok=True,parents=True,mode=0o700)
    queue=Queue(home/(re.sub('[^A-Za-z0-9_-]','_',a.device)+'.sqlite')) if a.send else None
    while True:
        decoder=Decoder(a.device,a.mode)
        try:
            if queue:queue.flush(base,key)
            for data in chunks(a):
                if a.capture:
                    if data:
                        with a.capture.open('a') as f:
                            f.write(json.dumps({'at':time.time(),'base64':base64.b64encode(data).decode()})+'\n')
                    continue
                try:
                    for frame in decoder.feed(data):
                        if queue:queue.put(frame)
                        else:print(json.dumps(frame,allow_nan=False))
                except (ValueError,AttributeError) as e:
                    print('Skipped malformed record:',e)
                if queue:queue.flush(base,key)
        except OSError as ex:
            print('Source unavailable:',type(ex).__name__)
        time.sleep(3)

if __name__=='__main__':
    main()
