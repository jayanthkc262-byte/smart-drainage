"""Run with python -m unittest discover -s tests -p test_localhost.py -v."""
import hashlib
import json
import threading
import unittest
from http.client import HTTPConnection
from localhost import Handler, LocalServer
from tools.dataset_db import FILES, ROOT, build

class QuietHandler(Handler):
    def log_message(self,*args):
        pass

class LocalhostChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db=build()
        cls.server=LocalServer(('127.0.0.1',0),QuietHandler)
        cls.server.database=cls.db
        cls.worker=threading.Thread(target=cls.server.serve_forever,daemon=True)
        cls.worker.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.worker.join()
        cls.db.close()

    def get(self,path,status=200):
        conn=HTTPConnection('127.0.0.1',self.server.server_port,timeout=10)
        try:
            conn.request('GET',path,headers={'Host':'localhost:'+str(self.server.server_port)})
            response=conn.getresponse()
            body=response.read()
            self.assertEqual(response.status,status,path)
            return body
        finally:
            conn.close()

    def scalar(self,query):
        return self.db.execute(query).fetchone()[0]

    def test_dashboard(self):
        html=self.get('/')
        self.assertIn(b'href="/data/"',html)
        lab=self.get('/demo.html')
        self.assertIn(b'href="./index.html"',lab)
        self.assertIn(b'./manhole.png',lab)
        self.assertNotIn(b'./DrainWatch/',lab)
        self.get('/.env.example',404)
        self.assertIn(b'Dataset explorer',self.get('/data/'))
        for path in ['/data/catalog.js','/data/catalog.css','/datasets/README.md','/mark.svg','/mobile.js','/model.js','/device.html','/monitor.js']:
            self.assertTrue(self.get(path),path)

    def test_downloads(self):
        self.assertEqual(len(json.loads(self.get('/datasets/manifest.json'))['files']),20)
        for name,meta in FILES.items():
            body=self.get('/datasets/'+name)
            self.assertEqual(hashlib.sha256(body).hexdigest(),meta['sha256'],name)
            rows=json.loads(self.get('/data/preview/'+name))
            self.assertEqual(len(rows),min(meta['rows'],12))
            for row in rows:
                self.assertEqual(len(row),len(meta['columns']))

    def test_model(self):
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM ml_train'),8640)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM ml_test'),2880)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM ml_train JOIN ml_test USING(run_seed)'),0)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM ml_predictions WHERE label=1 AND forest_prediction=1'),433)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM ml_samples'),12960)

    def test_geography(self):
        stations=json.loads(self.get('/data/stations'))
        self.assertEqual(len(stations),180)
        self.assertEqual(len({s['district'] for s in stations}),31)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM links'),144)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM routes'),36)
        points=json.loads(self.get('/datasets/stations.geojson'))['features']
        self.assertEqual({s['station_id'] for s in stations},{p['id'] for p in points})

    def test_station_history(self):
        s=json.loads(self.get('/data/series/DN-04'))
        self.assertEqual(len(s['rows']),600)
        alarm=next(e for e in s['events'] if e[3]=='level')
        self.assertEqual((alarm[0],alarm[2]),(125,46.1))
        self.assertEqual(s['rows'][alarm[0]-1][1],alarm[2])
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM telemetry'),108000)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM events'),1326)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM events JOIN telemetry USING(station_id,elapsed_s)'),1326)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM telemetry WHERE abs(depth_cm+gap_cm-50)>0.01'),0)
        self.assertEqual(self.scalar('SELECT COUNT(*) FROM peaks'),180)
        self.db.executescript((ROOT/'docs/queries.sql').read_text(encoding='utf-8'))

    def test_scope(self):
        for path in ['/var/owner.key','/.env','/api/main.py','/datasets/../.env','/data/series/not-a-site','/datasets/unknown.csv','/hardware/DrainNode/Secrets.h','/tools/build_data.py']:
            self.get(path,404)
