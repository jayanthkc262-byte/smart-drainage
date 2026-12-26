from contextlib import contextmanager
from pathlib import Path
import os, sqlite3, threading, time, hashlib, secrets, re

ROOT = Path(__file__).resolve().parents[1]
LOCK = threading.RLock()

def home():
    return Path(os.getenv('DW_HOME', str(ROOT/'var'))).resolve()

@contextmanager
def db():
    with LOCK:
        home().mkdir(parents=True,exist_ok=True,mode=0o700)
        con=sqlite3.connect(home()/'drain.db',timeout=8)
        con.row_factory=sqlite3.Row
        con.execute('PRAGMA foreign_keys=ON')
        try:
            with con:
                yield con
        finally:
            con.close()

def migrate():
    with db() as c:
        c.execute('PRAGMA journal_mode=WAL')
        for script in sorted((ROOT/'migrations').glob('*.sql')):
            version=int(script.name.split('_')[0])
            if c.execute('PRAGMA user_version').fetchone()[0]<version:
                c.executescript('BEGIN IMMEDIATE;\n'+script.read_text()+'\nCOMMIT;')

def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()

def audit(c,who,what):
    c.execute('INSERT INTO audit(actor,action,at) VALUES(?,?,?)',(who,what,time.time()))

def provision(owner,device,source='hardware'):
    if not all(re.fullmatch('[A-Za-z0-9_-]{1,32}',v) for v in (owner,device)):
        raise ValueError('Use a short alphanumeric ID')
    if source not in ('hardware','simulator','legacy'):
        raise ValueError('source')
    migrate()
    with db() as c:
        owner_key=device_key=None
        if not c.execute('SELECT 1 FROM owners WHERE name=?',(owner,)).fetchone():
            owner_key=secrets.token_urlsafe(32)
            c.execute('INSERT INTO owners VALUES(?,?)',(owner,digest(owner_key)))
        device_key=secrets.token_urlsafe(32)
        c.execute('INSERT INTO devices(id,owner,digest,source) VALUES(?,?,?,?)',
                  (device,owner,digest(device_key),source))
        audit(c,owner,'provision '+device)
    return owner_key,device_key

def rotate(kind,name):
    table,col={'owner':('owners','name'),'device':('devices','id')}[kind]
    key=secrets.token_urlsafe(32)
    with db() as c:
        if not c.execute(f'UPDATE {table} SET digest=? WHERE {col}=?',(digest(key),name)).rowcount:
            raise ValueError('Unknown principal')
        audit(c,name,'rotated '+kind)
    return key
