from contextlib import asynccontextmanager
from typing import Literal
import asyncio,time,json,os,logging,threading,collections,re
from fastapi import FastAPI,Request,HTTPException,Depends
from fastapi.responses import FileResponse,JSONResponse,Response,StreamingResponse
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel,Field,ConfigDict
from .store import db,migrate,digest,audit,ROOT
from .rules import Frame,depth,evaluate,recent,level_alarm
from .jobs import tick,transition,allowed_push
from .reports import export
from .insights import analyze,answer,optional_explanation

last_job=None
def scheduler(stop):
    global last_job
    while not stop.is_set():
        try:
            tick()
            last_job=time.time()
        except Exception:
            logging.exception('Background task failed')
        stop.wait(3)

@asynccontextmanager
async def lifecycle(app):
    migrate()
    stop=threading.Event()
    worker=threading.Thread(target=scheduler,args=(stop,),daemon=True)
    worker.start()
    yield
    stop.set()
    worker.join(10)

app=FastAPI(lifespan=lifecycle,docs_url=None,redoc_url=None,openapi_url=None)
buckets=collections.defaultdict(collections.deque)
@app.middleware('http')
async def policy(request:Request,call_next):
    if request.url.scheme!='https' and os.getenv('DW_LOCAL')!='1':
        return JSONResponse({'detail':'HTTPS required'},400)
    client=request.client.host if request.client else 'unknown'
    t=time.monotonic()
    q=buckets[client]
    while q and t-q[0]>60:
        q.popleft()
    if len(q)>=240:
        return JSONResponse({'detail':'Too many requests'},429)
    q.append(t)
    if request.method in ('POST','PUT'):
        size=request.headers.get('content-length','')
        if not size.isdecimal() or int(size)>16384:
            return JSONResponse({'detail':'Supply a bounded Content-Length'},413)
    resp=await call_next(request)
    resp.headers['Cache-Control']='no-store'
    resp.headers['X-Content-Type-Options']='nosniff'
    resp.headers['Content-Security-Policy']="default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
    return resp

@app.exception_handler(RequestValidationError)
async def invalid(request,exc):
    return JSONResponse({'detail':'Invalid fields, units or quality flags'},422)

def token(req):
    value=req.headers.get('Authorization','')
    if not value.startswith('Bearer ') or not 32<=len(value[7:])<=128:
        raise HTTPException(401,'Key required')
    return digest(value[7:])

def owner(req:Request):
    with db() as c:
        r=c.execute('SELECT name FROM owners WHERE digest=?',(token(req),)).fetchone()
        if not r:
            raise HTTPException(401,'Owner key required')
        return r[0]

def owned(c,who,id):
    d=c.execute('SELECT * FROM devices WHERE id=? AND owner=?',(id,who)).fetchone()
    if not d:
        raise HTTPException(404,'Device unavailable')
    return d

@app.get('/')
def index():
    return FileResponse(ROOT/'api'/'ui'/'index.html')

@app.get('/assets/{file}')
def asset(file:Literal['private.js','styles.css']):
    return FileResponse(ROOT/'api'/'ui'/file)

@app.get('/sw.js')
def sw():
    return FileResponse(ROOT/'api'/'ui'/'sw.js',media_type='application/javascript')

@app.get('/health')
def health():
    with db() as c:
        c.execute('SELECT 1')
    return {'db':'ok','scheduler':bool(last_job and time.time()-last_job<60)}

@app.post('/v1/frames')
def ingest(f:Frame,req:Request):
    now=time.time()
    with db() as c:
        d=c.execute('SELECT * FROM devices WHERE id=? AND digest=?',(f.device,token(req))).fetchone()
        if not d:
            raise HTTPException(403,'Device key mismatch')
        if d['source']!=f.source:
            raise HTTPException(403,'Device source mismatch')
        if f.ts and f.ts>now+5:
            raise HTTPException(422,'Clock ahead')
        previous=c.execute('SELECT MAX(seq) FROM readings WHERE device=? AND boot=?',(f.device,f.boot)).fetchone()[0]
        retired=previous is not None and d['boot'] is not None and d['boot']!=f.boot and c.execute(
            'SELECT 1 FROM readings WHERE device=? AND boot=? AND current=1',(f.device,f.boot)).fetchone()
        fresh=bool(f.ts and now-f.ts<30 and (d['last'] is None or f.ts>d['last']) and
                   (previous is None or f.seq>previous) and not retired)
        added=c.execute('INSERT OR IGNORE INTO readings VALUES(?,?,?,?,?,?,?)',
            (f.device,f.boot,f.seq,f.ts or now,now,int(fresh),f.model_dump_json())).rowcount
        if not added:
            return {'accepted':True,'duplicate':True}
        if fresh:
            if d['last'] and f.ts-d['last']>=30:
                transition(c,d,'offline','open','Gap between valid observations >=30 seconds',d['last']+30)
            c.execute('UPDATE devices SET last=?,boot=?,seq=? WHERE id=?',(f.ts,f.boot,f.seq,f.device))
            transition(c,d,'offline','close','Timestamped data received',f.ts)
            action,reason=level_alarm(d,f)
            transition(c,d,'maximum level',action,reason,f.ts)
            for kind,(action,evidence) in evaluate(recent(c,f.device),d['low'],d['rise']).items():
                transition(c,d,kind,action,evidence,f.ts)
        else:
            audit(c,f.device,'archived delayed or undated frame')
    return {'accepted':True,'current':fresh}

@app.get('/v1/devices')
def devices(who=Depends(owner)):
    with db() as c:
        return [dict(x) for x in c.execute('SELECT id,source,last FROM devices WHERE owner=? ORDER BY id',(who,))]

def snapshot(c,who,id):
    d=owned(c,who,id)
    rows=recent(c,id,90)
    offline=d['last'] is None or time.time()-d['last']>=30
    cases=[dict(x) for x in c.execute('SELECT * FROM incidents WHERE device=? ORDER BY resolved IS NULL DESC,id DESC LIMIT 100',(id,))]
    logs=[dict(x) for x in c.execute('SELECT * FROM outbox WHERE device=? ORDER BY id DESC LIMIT 30',(id,))]
    reports=[dict(x) for x in c.execute('SELECT period,end FROM reports WHERE device=? ORDER BY end DESC LIMIT 14',(id,))]
    return {'id':id,'source':d['source'],'offline':offline,'last':d['last'],'rows':rows,'cases':cases,'log':logs,
        'settings':{k:d[k] for k in ('low','rise','mount','due','max_cm')},'reports':reports,
        'depth':depth(d['mount'],rows[-1]['gap_cm']) if rows and rows[-1]['q']['gap_cm']=='ok' and not offline else None,
        'analytics':analyze(rows) if not offline else None}

@app.get('/v1/devices/{id}')
def detail(id:str,who=Depends(owner)):
    with db() as c:
        return snapshot(c,who,id)

@app.get('/v1/devices/{id}/events')
def stream(id:str,request:Request,who=Depends(owner)):
    key=token(request)
    with db() as c:
        owned(c,who,id)
    async def generate():
        previous=None
        for i in range(120):
            with db() as c:
                if not c.execute('SELECT 1 FROM owners WHERE name=? AND digest=?',(who,key)).fetchone():
                    return
                record=json.dumps(snapshot(c,who,id))
            if record!=previous:
                yield 'data: '+record+'\n\n'
                previous=record
            elif i%5==0:
                yield ': heartbeat\n\n'
            await asyncio.sleep(2)
    return StreamingResponse(generate(),media_type='text/event-stream',headers={'X-Accel-Buffering':'no'})

@app.post('/v1/devices/{id}/ack/{incident}')
def ack(id:str,incident:int,who=Depends(owner)):
    with db() as c:
        owned(c,who,id)
        if not c.execute('UPDATE incidents SET acknowledged=COALESCE(acknowledged,?) WHERE device=? AND id=? AND resolved IS NULL',(time.time(),id,incident)).rowcount:
            raise HTTPException(404,'No active incident')
        audit(c,who,'ack '+id+' '+str(incident))
    return {'ok':True}

class Settings(BaseModel):
    model_config=ConfigDict(extra='forbid',allow_inf_nan=False)
    low:float=Field(ge=0,lt=4)
    rise:float=Field(gt=0,le=600)
    mount:float|None=Field(gt=0,le=600)
    max_cm:float|None=Field(default=None,gt=3,le=600)
    due:int|None=Field(gt=0,le=4102444800)

@app.put('/v1/devices/{id}/settings')
def configure(id:str,s:Settings,who=Depends(owner)):
    with db() as c:
        d=owned(c,who,id)
        if s.max_cm and (not s.mount or s.max_cm>s.mount):
            raise HTTPException(422,'Maximum must be at or below the measured mounting height.')
        if (d['mount'],d['max_cm'])!=(s.mount,s.max_cm):
            transition(c,d,'maximum level','close','Settings changed',time.time())
            audit(c,who,'maximum level evaluation reset on configuration change')
        c.execute('UPDATE devices SET low=?,rise=?,mount=?,due=?,max_cm=? WHERE id=?',(s.low,s.rise,s.mount,s.due,s.max_cm,id))
        if not s.due or s.due>time.time():
            transition(c,d,'maintenance','close','Rescheduled',time.time())
        audit(c,who,'settings '+id+' '+s.model_dump_json())
    return {'ok':True}

@app.get('/v1/devices/{id}/report/{fmt}')
def report(id:str,fmt:Literal['pdf','csv'],period:Literal['daily','weekly','recent']='recent',end:int=0,who=Depends(owner)):
    with db() as c:
        d=owned(c,who,id)
        if period!='recent':
            saved=c.execute('SELECT data FROM reports WHERE device=? AND period=? AND end=?',(id,period,end)).fetchone()
            if not saved or fmt!='pdf':
                raise HTTPException(404,'No report')
            data=saved[0]
        else:
            now=time.time()
            data=export(c,d,now-86400,now+1,fmt)
        audit(c,who,'export '+id+' '+fmt)
    return Response(data,media_type='application/pdf' if fmt=='pdf' else 'text/csv')

class Question(BaseModel):
    text:str=Field(min_length=1,max_length=300)
    explain:bool=False

@app.post('/v1/devices/{id}/ask')
def ask(id:str,q:Question,who=Depends(owner)):
    with db() as c:
        d=owned(c,who,id)
        focused=re.search(r'\bDN-\d+\b',q.text,re.I)
        if focused:
            d=owned(c,who,focused.group().upper())
        evidence=answer(c,who,d,q.text,time.time())
    return {'evidence':evidence,'optional_summary':optional_explanation(evidence) if q.explain and os.getenv('DW_ALLOW_LLM')=='1' else None}

class Preference(BaseModel):
    active:bool
    sub:dict|None=None

@app.get('/v1/preferences')
def prefs(who=Depends(owner)):
    with db() as c:
        return {'publicKey':os.getenv('DW_VAPID_PUBLIC',''),'test':os.getenv('DW_DELIVERY')!='enabled',
                'llm':os.getenv('DW_ALLOW_LLM')=='1','enabled':[x[0] for x in c.execute('SELECT channel FROM subscriptions WHERE owner=? AND active=1',(who,))]}

@app.put('/v1/preferences/{channel}')
def preference(channel:Literal['email','push'],p:Preference,who=Depends(owner)):
    if p.active and channel=='push' and os.getenv('DW_DELIVERY')=='enabled':
        try:
            if not p.sub or not allowed_push(p.sub['endpoint']) or not p.sub['keys']['auth'] or not p.sub['keys']['p256dh']:
                raise ValueError()
        except (ValueError,KeyError,TypeError,AttributeError):
            raise HTTPException(422,'Invalid or unsupported push subscription')
    with db() as c:
        if channel=='email' and p.active and os.getenv('DW_DELIVERY')=='enabled' and os.getenv('DW_MAIL_OWNER')!=who:
            raise HTTPException(403,'Configure a dedicated owner mailbox first')
        c.execute('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?)',(who,channel,json.dumps(p.sub if p.active else None),int(p.active)))
        audit(c,who,'preferences '+channel+' '+str(p.active))
    return {'active':p.active}
