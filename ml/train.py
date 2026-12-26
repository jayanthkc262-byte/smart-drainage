"""Window classifier with a run-level split. No demonstration rows are used here."""
import json
import random
from statistics import mean
from pathlib import Path
TRAIN_SEEDS = range(540)
TEST_SEEDS = range(9000,9180)

HERE = Path(__file__).resolve().parent
KINDS = ['normal', 'dry', 'surge', 'bias', 'noisy', 'dropout', 'restriction', 'slow', 'pump_stop']
FEATURES = ['latest_flow', 'mean_flow', 'gap_drop', 'min_gap', 'missing_fraction']

def generate(seed):
    rng = random.Random(seed)
    kind = KINDS[seed % len(KINDS)]
    onset = rng.randint(4, 8)
    start = rng.uniform(24, 44)
    slope = rng.uniform(2, 6)
    low = rng.uniform(.1, 1.4)
    rows = []
    for i in range(18):
        j = i - onset + 1
        gap = start + rng.gauss(0, .8)
        flow = max(0, rng.gauss(9, 1.8))
        if kind == 'dry':
            gap, flow = 49 + rng.random(), 0
        if j > 0:
            if kind in ('surge', 'restriction', 'slow', 'pump_stop'):
                gap = max(2, gap - j * (slope if kind != 'slow' else slope / 3))
            if kind in ('restriction', 'slow','bias','pump_stop'):
                flow = max(0, low + rng.gauss(0,.25))
            if kind == 'pump_stop' and j > 3:
                gap, flow = start, 7
            if kind == 'noisy':
                flow, gap = rng.uniform(0,6), rng.uniform(4,45)
            if rng.random() < (.5 if kind == 'dropout' else .045):
                gap = None
        rows.append((flow, gap))
    return kind, onset, rows

def features(window):
    flows = [r[0] for r in window]
    gaps = [g for _,g in window if g is not None]
    return [flows[-1],mean(flows),gaps[0]-gaps[-1] if gaps else 0,min(gaps,default=50),1-len(gaps)/3]

def examples(seed):
    kind,onset,rows = generate(seed)
    for i in range(2,len(rows)):
        w = rows[i-2:i+1]
        f = features(w)
        rule = f[4] == 0 and max(x[0] for x in w)<=1 and f[2]>=5
        yield f,kind in ('restriction','slow') and i>=onset,rule,(i-onset)*5

def score(trees,f):
    vals=[]
    for tree in trees:
        i=0
        while len(tree[i])>1:
            feature,threshold,left,right=tree[i]
            i=left if f[feature]<=threshold else right
        vals.append(tree[i][0])
    return mean(vals)

def train():
    from sklearn.ensemble import RandomForestClassifier
    train_seeds, test_seeds = TRAIN_SEEDS, TEST_SEEDS
    data=[row for seed in train_seeds for row in examples(seed)]
    clf=RandomForestClassifier(n_estimators=24,max_depth=6,min_samples_leaf=8,random_state=73,n_jobs=1)
    clf.fit([x[0] for x in data],[x[1] for x in data])
    trees=[]
    for estimator in clf.estimators_:
        t=estimator.tree_
        trees.append([[int(t.feature[i]),float(t.threshold[i]),int(t.children_left[i]),int(t.children_right[i])]
                      if t.feature[i]>=0 else [float(t.value[i][0,1]/sum(t.value[i][0]))] for i in range(t.node_count)])
    results={}
    for name in ['forest','three_sample_rule']:
        tp=fp=fn=tn=0
        failures=[]
        delays=[]
        for seed in test_seeds:
            detected=False
            for f,target,rule,elapsed in examples(seed):
                pred=score(trees,f)>=.5 if name=='forest' else rule
                tp+=int(target and pred)
                fp+=int(not target and pred)
                fn+=int(target and not pred)
                tn+=int(not target and not pred)
                if pred and target and not detected:
                    delays.append(elapsed)
                    detected=True
                if pred!=target and len(failures)<6:
                    failures.append(dict(seed=seed,case=generate(seed)[0],elapsed=elapsed,label=target,features=f))
        results[name]=dict(tp=tp,fp=fp,tn=tn,fn=fn,precision=tp/(tp+fp),recall=tp/(tp+fn),
             false_alarm_fraction=fp/(fp+tn),mean_detected_delay_s=mean(delays),detected_runs=len(delays),failures=failures)
    (HERE/'evaluation.json').write_text(json.dumps(results,indent=2))
    (HERE/'forest.json').write_text(json.dumps(trees,separators=(',',':')))
    print({k:{n:round(x,4) for n,x in v.items() if n!='failures'} for k,v in results.items()})
    js='const trees='+(HERE/'forest.json').read_text()+';\n'+(HERE/'predict.js').read_text()
    (HERE.parent/'DrainWatch'/'model.js').write_text(js)

if __name__=='__main__':
    train()
