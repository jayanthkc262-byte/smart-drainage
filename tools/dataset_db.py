"""Build a read-only local copy of the generated data. Uses Python's built-in SQLite."""
import csv
import hashlib
import json
from pathlib import Path
import re
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT/'datasets'
MANIFEST = json.loads((DATA/'manifest.json').read_text(encoding='utf-8'))
FILES = {f['name']:f for f in MANIFEST['files']}
FIELDS = {'seq','elapsed_s','alert_level','alert_spill','alert_block','alert_offline','alert_gas','alert_echo',
          'link_ok','echo_ok','position','route_count','station_count','run_seed','sample_s','end_s','onset_s',
          'label','forest_prediction','rule_prediction','tp','fp','tn','fn','gas_adc'}
NUMERIC = {'latest_flow','mean_flow','gap_drop','min_gap','missing_fraction','forest_score',
           'latitude','longitude','relative_storage','display_height_m','build_points_s','clear_points_s','exponent',
           'precision','recall','false_alarm_fraction','pulses','total_l','depth','rain_mm_h','temp_c'}

def ident(value):
    if not re.fullmatch('[a-z][a-z_0-9]*',value):
        raise ValueError('Invalid identifier')
    return '"'+value+'"'

def column_type(field):
    if field in FIELDS:
        return 'INTEGER'
    if field.endswith(('_cm','_lpm','_pct')) or field in NUMERIC:
        return 'REAL'
    return 'TEXT'

def validate():
    if len(FILES)!=20:
        raise ValueError('Unexpected dataset count')
    for name,meta in FILES.items():
        if not re.fullmatch('[a-z0-9_]+[.](csv|geojson|jsonl)',name):
            raise ValueError('Unexpected name')
        file=DATA/name
        if file.is_symlink() or hashlib.sha256(file.read_bytes()).hexdigest()!=meta['sha256']:
            raise ValueError('File differs from manifest. Restore the original '+name)

def build(path=':memory:'):
    validate()
    db=sqlite3.connect(path,check_same_thread=False)
    db.row_factory=sqlite3.Row
    with db:
        for name,meta in FILES.items():
            if not name.endswith('.csv'):
                continue
            table=ident(name[:-4])
            with (DATA/name).open(encoding='utf-8',newline='') as f:
                reader=csv.reader(f)
                fields=next(reader)
                if fields!=meta['columns']:
                    raise ValueError('Header mismatch in '+name)
                schema=','.join(ident(c)+' '+column_type(c) for c in fields)
                db.execute('CREATE TABLE '+table+' ('+schema+')')
                slots=','.join('?' for _ in fields)
                db.executemany('INSERT INTO '+table+' VALUES ('+slots+')',
                               ([None if cell=='' else cell for cell in row] for row in reader))
                count=db.execute('SELECT count(*) FROM '+table).fetchone()[0]
                if count!=meta['rows']:
                    raise ValueError('Unexpected record count in '+name)
        db.execute('CREATE UNIQUE INDEX by_sample ON telemetry(station_id,elapsed_s)')
        db.execute('CREATE UNIQUE INDEX by_site ON stations(station_id)')
        db.execute('CREATE INDEX by_alarm ON events(station_id,elapsed_s)')
        db.execute('CREATE VIEW peaks AS SELECT station_id, MAX(depth_cm) peak_cm, MIN(CASE WHEN alert_level=1 THEN elapsed_s END) first_limit_s, SUM(1-link_ok) missing_s FROM telemetry GROUP BY station_id')
    db.execute('PRAGMA query_only=ON')
    return db

if __name__=='__main__':
    folder=ROOT/'var'
    folder.mkdir(exist_ok=True)
    dbpath=folder/'drainage-datasets.sqlite'
    if dbpath.exists():
        raise SystemExit('Database already exists. Rename your current copy before rebuilding.')
    db=build()
    with sqlite3.connect(dbpath) as output:
        db.backup(output)
    print('Created',dbpath)
