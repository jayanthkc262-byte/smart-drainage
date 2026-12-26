import unittest,tempfile,os,json,time,csv,io
from unittest.mock import patch
from fastapi.testclient import TestClient
from pypdf import PdfReader
from api.main import app,buckets
from api.store import provision,db,migrate,home
from api.jobs import tick,dispatch,allowed_push,notify
from api.rules import depth,Frame,evaluate,level_alarm
from api.insights import analyze
from hardware.simulator import frames
from hardware.gateway import Decoder,Queue,post,legacy

def auth(k):
    return {'Authorization':'Bearer '+k}
def mk(i,t,gap=30,rate=1):
    r=next(frames('B','boot',t))
    r.update(seq=i,gap_cm=gap,flow_lpm=rate,t=t)
    if gap is None:r['q']['gap_cm']='missing'
    return r
def window(gaps=(30,28,25),rate=1):
    return [mk(i,i*5+1,gap,rate) for i,gap in enumerate(gaps)]

class Rules(unittest.TestCase):
    def test_depth(self):
        self.assertEqual(depth(45,10),35)
        for args in ((None,10),(20,None),(10,22)):
            self.assertIsNone(depth(*args))
    def test_exact_threshold(self):
        self.assertEqual(evaluate(window())['possible blockage'][0],'open')
        self.assertNotIn('possible blockage',evaluate(window(rate=1.01)))
    def test_noisy(self):
        self.assertNotIn('possible blockage',evaluate(window((30,27,30))))
    def test_dry(self):
        self.assertNotIn('possible blockage',evaluate(window((50,50,50),0)))
    def test_missing(self):
        self.assertNotIn('possible blockage',evaluate(window((30,None,8))))
    def test_gap_break(self):
        h=window();h[2]['t']+=3
        self.assertNotIn('possible blockage',evaluate(h))
    def test_reboot(self):
        h=window();h[-1]['boot']='new'
        self.assertNotIn('possible blockage',evaluate(h))
    def test_hysteresis(self):
        self.assertEqual(evaluate(window((9,9,5)))['overflow risk'][0],'hold')
        self.assertEqual(evaluate(window((9,9,4)))['overflow risk'][0],'open')
        self.assertEqual(evaluate(window((9,9,8)))['overflow risk'][0],'close')
        self.assertEqual(evaluate(window((9,9,8),4))['possible blockage'][0],'close')
    def test_rate_unknown(self):
        h=window();h[-1]['q']['flow_lpm']='no_pulses'
        self.assertNotIn('possible blockage',evaluate(h))
    def test_model(self):
        self.assertTrue(0<=analyze(window())['score']<=1)
        self.assertIsNone(analyze(window((10,None,4))))
        with patch('api.insights.model',side_effect=OSError):
            self.assertIsNone(analyze(window()))
    def test_max(self):
        d={'max_cm':45,'mount':50}
        for gap,expected in [(5,'open'),(None,'hold'),(6,'hold'),(8,'close')]:
            r=next(frames('A','x',1));r['gap_cm']=gap
            if gap is None:r['q']['gap_cm']='missing'
            self.assertEqual(level_alarm(d,Frame(**r))[0],expected)
    def test_json_split(self):
        r=next(frames('A','x',1))
        dec=Decoder('A','json');s=json.dumps(r).encode()
        self.assertFalse(list(dec.feed(s[:25])))
        self.assertEqual(list(dec.feed(s[25:]+b'\n')),[r])
    def test_concat(self):
        dec=Decoder('X','legacy')
        x=b'Drainage MonitoringGas:480Water Level:32Temperature:27.00CHumidity:61.00%Water Flow:1.42'
        self.assertEqual(list(dec.feed(x[:-1])),[])
        r=list(dec.feed(x[-1:]+x))[0]
        self.assertIsNone(r['flow_lpm'])
        self.assertEqual(r['total_l'],1.42)
        Frame(**r)
    def test_report_variant(self):
        r=legacy('Gas:350\nWater Level:0\nFlow:1.5\n','X','b',1,1)
        self.assertEqual(r['flow_lpm'],1.5)
        self.assertIsNone(r['gap_cm'])
    def test_transport(self):
        with self.assertRaises(ValueError):post('http://example.org','x','{}')
    def test_queue(self):
        q=Queue(':memory:');q.put({'a':1})
        with patch('hardware.gateway.post',side_effect=OSError):q.flush('x','x')
        self.assertEqual(q.c.execute('select count(*) from pending').fetchone()[0],1)
        q.next=0
        with patch('hardware.gateway.post'):q.flush('x','x')
        self.assertEqual(q.c.execute('select count(*) from pending').fetchone()[0],0)
        q.c.close()
    def test_push_hosts(self):
        self.assertTrue(allowed_push('https://fcm.googleapis.com/foo'))
        self.assertFalse(allowed_push('https://example.org/'))
class Service(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.env=patch.dict(os.environ,DW_HOME=self.tmp.name,DW_LOCAL='1',DW_DELIVERY='test')
        self.env.start()
        buckets.clear()
        self.a,self.k=provision('alice','SIM-01','simulator')
        self.b,self.k2=provision('bob','BENCH')
        self.c=TestClient(app)
        self.path='/v1/devices/SIM-01'
        self.now=int(time.time())
        self.rows=list(frames('SIM-01','abc',self.now-24))
    def tearDown(self):
        self.c.close();self.env.stop();self.tmp.cleanup()
    def send(self,r):
        return self.c.post('/v1/frames',headers=auth(self.k),json=r)
    def get(self,suffix=''):
        return self.c.get(self.path+suffix,headers=auth(self.a))
    def test_unauth(self):
        self.assertEqual(self.c.get('/v1/devices').status_code,401)
        self.assertEqual(self.c.get('/v1/devices',headers=auth(self.k)).status_code,401)
    def test_isolation(self):
        for path in ['', '/events','/report/csv','/report/pdf']:
            self.assertEqual(self.c.get(self.path+path,headers=auth(self.b)).status_code,404)
        self.assertEqual(self.c.post('/v1/frames',json=self.rows[0],headers=auth(self.k2)).status_code,403)
        self.assertEqual(self.c.post(self.path+'/ask',headers=auth(self.b),json={'text':'why'}).status_code,404)
        self.assertEqual(self.c.post(self.path+'/ack/1',headers=auth(self.b),json={}).status_code,404)
    def test_source_boundary(self):
        self.assertEqual(self.send(dict(self.rows[0],source='hardware')).status_code,403)
    def test_validation(self):
        for data in [dict(temp_c=500),dict(humidity_pct=-1),dict(q={}),dict(flow_lpm=-.1),dict(gap_cm=0),dict(extra=1)]:
            self.assertEqual(self.send(dict(self.rows[0],**data)).status_code,422)
    def test_duplicates(self):
        self.assertTrue(self.send(self.rows[0]).json()['current'])
        self.assertTrue(self.send(self.rows[0]).json()['duplicate'])
        self.assertEqual(len(self.get().json()['rows']),1)
    def test_delay(self):
        self.send(self.rows[1])
        self.assertFalse(self.send(self.rows[0]).json()['current'])
        self.assertFalse(self.send(dict(self.rows[2],ts=None)).json()['current'])
        self.assertEqual(self.get().json()['rows'][-1]['seq'],1)
    def test_retired_boot(self):
        self.send(self.rows[0]);self.send(dict(self.rows[1],boot='xyz',seq=0))
        self.assertFalse(self.send(self.rows[2]).json()['current'])
    def test_storage(self):
        self.send(self.rows[0]);migrate()
        with db() as c:
            self.assertEqual(c.execute('SELECT count(*) FROM readings').fetchone()[0],1)
            self.assertEqual(c.execute('PRAGMA user_version').fetchone()[0],2)
    def test_stale_and_jobs(self):
        self.send(self.rows[0]);tick(self.now+35);tick(self.now+36)
        self.assertEqual([x['kind'] for x in self.get().json()['cases']],['offline'])
        self.assertTrue(list((home()/'backups').glob('*.db')))
        self.assertEqual(len(self.get().json()['reports']),2)
        self.send(dict(self.rows[1],ts=self.now))
        self.assertIsNotNone(self.get().json()['cases'][0]['resolved'])
    def test_private_max(self):
        setting={'mount':50,'max_cm':45,'low':1,'rise':5,'due':None}
        self.assertEqual(self.c.put(self.path+'/settings',headers=auth(self.a),json=setting).status_code,200)
        for i,g in enumerate([5,5,None,8]):
            r=self.rows[i];r['gap_cm']=g
            if not g:r['q']['gap_cm']='missing'
            self.send(r)
            case=next(x for x in self.get().json()['cases'] if x['kind']=='maximum level')
            self.assertEqual(case['resolved'] is not None,i==3)
        self.assertEqual(sum(e['kind']=='maximum level' for e in self.get().json()['cases']),1)
    def test_ack_recovery(self):
        for r in self.rows[3:6]:self.send(r)
        case=self.get().json()['cases'][0]
        self.assertEqual(case['kind'],'possible blockage')
        self.assertEqual(self.c.post(self.path+'/ack/'+str(case['id']),headers=auth(self.a),json={}).status_code,200)
        self.assertIsNotNone(self.get().json()['cases'][0]['acknowledged'])
        self.assertIn('rose',self.c.post(self.path+'/ask',headers=auth(self.a),json={'text':'why'}).json()['evidence'])
    def test_export(self):
        self.send(self.rows[0])
        pdf=PdfReader(io.BytesIO(self.get('/report/pdf').content))
        self.assertIn('SIM-01',pdf.pages[0].extract_text())
        self.assertEqual(list(csv.DictReader(io.StringIO(self.get('/report/csv').text)))[0]['flow_lpm'],'11.0')
    def test_notifications(self):
        self.c.put('/v1/preferences/email',headers=auth(self.a),json={'active':True})
        with db() as c:
            d=c.execute("SELECT * FROM devices WHERE id='SIM-01'").fetchone()
            for _ in range(2):notify(c,d,'test',self.now)
        dispatch(self.now)
        states={x['state'] for x in self.get().json()['log']}
        self.assertTrue({'test-only','cooldown','simulated'}<=states)
    def test_retry(self):
        self.c.put('/v1/preferences/push',headers=auth(self.a),json={'active':True})
        self.send(dict(self.rows[0],gap_cm=3))
        with patch('api.jobs.deliver',side_effect=OSError):dispatch(self.now)
        self.assertTrue(any(x['attempts']==1 and 'OSError' in x['log'] for x in self.get().json()['log']))
    def test_static_files(self):
        for p in ['/','/assets/private.js','/assets/styles.css','/sw.js','/health']:
            self.assertEqual(self.c.get(p).status_code,200)
    def test_tls_required(self):
        with patch.dict(os.environ,DW_LOCAL='0'):
            self.assertEqual(self.c.get('/health').status_code,400)
    def test_rate_limit(self):
        buckets['testclient'].extend([time.monotonic()]*240)
        self.assertEqual(self.c.get('/health').status_code,429)
