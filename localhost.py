"""Run the dashboard and its dataset explorer on the local machine only."""
import argparse
import json
import mimetypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote
import webbrowser
from tools.dataset_db import ROOT, DATA, MANIFEST, FILES, build, ident

HOME = ROOT/'DrainWatch'
SITE = ROOT/'tools/catalog'

def catalog_preview(db,name):
    if name.endswith('.csv'):
        rows=db.execute('SELECT * FROM '+ident(name[:-4])+' LIMIT 12')
        return [list(row) for row in rows]
    if name.endswith('.jsonl'):
        return [list(json.loads(line).values()) for line in (DATA/name).read_text().splitlines()[:12]]
    return [[row['geometry'],*row['properties'].values()] for row in json.loads((DATA/name).read_text())['features'][:12]]

def static_file(folder,name):
    path=(folder/name).resolve()
    if folder.resolve() not in path.parents or not path.is_file() or path.suffix not in {
        '.html','.css','.js','.svg','.png','.ttf','.webmanifest','.txt','.jpg','.webp'}:
        return None
    return path

class LocalServer(ThreadingHTTPServer):
    daemon_threads=True

class Handler(BaseHTTPRequestHandler):
    def output(self, payload, content_type, attachment=None):
        self.send_response(200)
        self.send_header('Content-Type',content_type)
        self.send_header('Content-Length',str(len(payload)))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store')
        if attachment:
            self.send_header('Content-Disposition','attachment; filename="'+attachment+'"')
        self.end_headers()
        if self.command!='HEAD':
            self.wfile.write(payload)

    def as_json(self,value):
        self.output(json.dumps(value,allow_nan=False).encode(),'application/json; charset=utf-8')

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        host=self.headers.get('Host','').lower().split(':')[0]
        if host not in ('localhost','127.0.0.1'):
            return self.send_error(403)
        name=unquote(urlsplit(self.path).path).lstrip('/')
        if '\x00' in name or '..' in name.split('/') or '\\' in name or ':' in name:
            return self.send_error(404)
        if name=='demo.html':
            # This one public page lives beside the dashboard, outside its asset root.
            body=(ROOT/'demo.html').read_bytes().replace(b'./DrainWatch/',b'./')
            return self.output(body,'text/html; charset=utf-8')
        db=self.server.database
        if name=='datasets/manifest.json':
            return self.as_json(MANIFEST)
        if name=='data/stations':
            return self.as_json([dict(r) for r in db.execute('SELECT station_id, district, location, asset_type,limit_cm FROM stations ORDER BY rowid')])
        if name.startswith('data/series/'):
            station=name[len('data/series/'):]
            rows=db.execute('SELECT elapsed_s,depth_cm,flow_lpm,rain_mm_h,blockage_pct FROM telemetry WHERE station_id=? ORDER BY elapsed_s',(station,)).fetchall()
            if not rows:
                return self.send_error(404)
            events=db.execute('SELECT elapsed_s,event_name,depth_cm,event_type FROM events WHERE station_id=? ORDER BY elapsed_s',(station,))
            return self.as_json(dict(rows=[list(r) for r in rows],events=[list(r) for r in events]))
        if name.startswith('data/preview/') and name[len('data/preview/'):] in FILES:
            return self.as_json(catalog_preview(db,name[len('data/preview/'):]))
        if name.startswith('datasets/'):
            file=name[len('datasets/'):]
            if file in FILES or file=='README.md':
                return self.output((DATA/file).read_bytes(),'application/octet-stream',file)
            return self.send_error(404)
        if name in ('data','data/'):
            name='data/index.html'
        if not name or name.endswith('/'):
            name+='index.html'
        path=static_file(SITE,name[5:]) if name.startswith('data/') else static_file(HOME,name)
        if path is None:
            return self.send_error(404)
        body=path.read_bytes()
        if path==HOME/'index.html':
            # Keep the published site independent of the local data server.
            body=body.replace(b'<button class="flat" data-act="report"',b'<a href="/data/" target="_blank" rel="noopener" data-symbol="file">Datasets</a><button class="flat" data-act="report"')
            body=body.replace(b'<head>',b'<head><meta name="drainwatch-local" content="1">',1)
        kind={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8',
              '.webmanifest':'application/manifest+json'}.get(path.suffix,mimetypes.guess_type(path.name)[0] or 'application/octet-stream')
        self.output(body,kind)

def serve(port,open_browser=True):
    try:
        server=LocalServer(('127.0.0.1',port),Handler)
    except OSError:
        raise SystemExit('Cannot start localhost on this port. Try python localhost.py --port 8001')
    with server:
        print('Checking the data and preparing the local explorer...',flush=True)
        server.database=build()
        address='http://localhost:'+str(server.server_port)+'/'
        print('Dashboard',address,'\nScenario lab',address+'demo.html','\nDatasets ',address+'data/','\nLeave this window open. Press Ctrl+C to stop.',flush=True)
        if open_browser:
            webbrowser.open(address)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.database.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8000)
    parser.add_argument('--no-browser',action='store_true')
    args=parser.parse_args()
    serve(args.port,not args.no_browser)
