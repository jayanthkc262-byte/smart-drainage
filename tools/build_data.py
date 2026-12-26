"""Recreate all synthetic CSVs from the project sources. Python 3.9+ and Node 24."""
import csv
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from ml import train as model

CATALOG = {
    'telemetry.csv': ('Network', 'One row per station per second during the ten-minute simulation.'),
    'events.csv': ('Network', 'Alarm and recovery transitions, linked by station and elapsed second.'),
    'controls.csv': ('Network', 'Interventions applied before each indicated sample.'),
    'stations.csv': ('Geography', 'All 180 illustrative sites with coordinates, model limits and presets.'),
    'stations.geojson': ('Geography', 'Fictional points in longitude, latitude order for GIS software.'),
    'districts.csv': ('Geography', 'Route and station totals by district scenario.'),
    'routes.csv': ('Geography', 'The 36 illustrative drainage routes, each with five stations.'),
    'links.csv': ('Geography', 'Direction of flow between consecutive sites.'),
    'assets.csv': ('Scenarios', 'Asset types, display heights and relative storage factors.'),
    'materials.csv': ('Scenarios', 'Debris obstruction and clearance settings.'),
    'water_modes.csv': ('Scenarios', 'Visual water presets.'),
    'ml_train.csv': ('Machine learning', 'Training windows from 540 independent runs.'),
    'ml_test.csv': ('Machine learning', 'Held-out windows from 180 additional runs.'),
    'ml_samples.csv': ('Machine learning', 'All five-second generator samples before feature extraction.'),
    'ml_predictions.csv': ('Machine learning', 'Held-out labels and outputs for the saved forest and rule.'),
    'ml_metrics.csv': ('Machine learning', 'Counts and evaluation statistics on the synthetic test partition.'),
    'replay.csv': ('Examples', 'Eight-station historical teaching scenario, including warm-up.'),
    'incident_example.csv': ('Examples', 'Earlier synthetic Koramangala incident export with IST timestamps.'),
    'esp32_simulator.jsonl': ('Examples', 'Eleven synthetic frames for the private service.'),
    'esp32_template.csv': ('Examples', 'Empty header matching the USB export. Keep future captures outside this folder.'),
}

def write_csv(dest, name, header, rows):
    with (dest / name).open('w', encoding='utf-8', newline='') as stream:
        w = csv.writer(stream, lineterminator='\n')
        w.writerow(header)
        w.writerows(rows)

def export_model(dest):
    trees = json.loads((ROOT/'ml/forest.json').read_text())
    raw, results = [], []
    for split, seeds in [('train',model.TRAIN_SEEDS), ('test',model.TEST_SEEDS)]:
        windows = []
        for seed in seeds:
            scenario, onset, rows = model.generate(seed)
            for i, (flow, gap) in enumerate(rows):
                raw.append([split,seed,scenario,i*5,5*onset,flow,gap])
            for i, (x,target,rule,elapsed) in enumerate(model.examples(seed),start=2):
                windows.append([seed,scenario,5*i,*x,int(target)])
                if split == 'test':
                    pred = model.score(trees,x)
                    results.append([seed,5*i,int(target),pred,int(pred>=.5),int(rule)])
        write_csv(dest,'ml_'+split+'.csv',['run_seed','scenario','end_s',*model.FEATURES,'label'], windows)
    write_csv(dest,'ml_samples.csv','split run_seed scenario sample_s onset_s flow_lpm gap_cm'.split(),raw)
    write_csv(dest,'ml_predictions.csv','run_seed end_s label forest_score forest_prediction rule_prediction'.split(),results)
    expected = json.loads((ROOT/'ml/evaluation.json').read_text())
    stats = []
    for j, name in enumerate(['forest','three_sample_rule'],4):
        counts = [sum(r[2]==a and r[j]==b for r in results) for a,b in [(1,1),(0,1),(0,0),(1,0)]]
        if counts != [expected[name][k] for k in ('tp','fp','tn','fn')]:
            raise RuntimeError('Saved model and evaluation do not match. Check ml/ before rebuilding.')
        tp,fp,tn,fn = counts
        stats.append([name,*counts, tp/(tp+fp),tp/(tp+fn),fp/(fp+tn)])
    write_csv(dest,'ml_metrics.csv','method tp fp tn fn precision recall false_alarm_fraction'.split(),stats)

def index_data(dest):
    catalog = []
    for name,(group,note) in CATALOG.items():
        path = dest / name
        with path.open(encoding='utf-8',newline='') as f:
            if path.suffix=='.csv':
                reader=csv.reader(f)
                fields=next(reader)
                count=sum(1 for row in reader)
            elif name.endswith('.jsonl'):
                data=[json.loads(line) for line in f]
                count=len(data)
                fields=list(data[0])
            else:
                points=json.load(f)['features']
                fields=['geometry',*points[0]['properties']]
                count=len(points)
        catalog.append(dict(name=name,group=group,description=note,rows=count,columns=fields,
                       bytes=path.stat().st_size,sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
    (dest/'manifest.json').write_bytes((json.dumps(dict(provenance='Synthetic educational samples and illustrative map layouts only.',
        network_seed=251226,sample_seconds=1,files=catalog),indent=2)+'\n').encode())

def make(dest):
    dest.mkdir(exist_ok=True,parents=True)
    subprocess.run(['node',str(ROOT/'tools/network_data.mjs'),str(dest)],check=True,cwd=ROOT)
    export_model(dest)
    for src,name in [('datasets/esp32_simulator.jsonl','esp32_simulator.jsonl'),('datasets/incident_example.csv','incident_example.csv')]:
        (dest/name).write_bytes((ROOT/src).read_bytes().replace(b'\r\n',b'\n'))
    write_csv(dest,'esp32_template.csv','source device boot seq sample_ist received_ist depth gap_cm flow_lpm total_l gas_adc temp_c humidity_pct pulses echo_quality flow_quality'.split(),[])
    index_data(dest)

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as storage:
        folder = Path(storage)
        make(folder)
        out = ROOT/'datasets'
        out.mkdir(exist_ok=True)
        for file in (*CATALOG,'manifest.json'):
            shutil.copyfile(folder/file,out/file)
        print('Built',len(CATALOG),'datasets in',out)
