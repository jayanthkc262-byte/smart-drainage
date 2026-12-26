import json,os
from functools import lru_cache
from statistics import mean
from .store import ROOT
from .rules import channel,recent
from .reports import utc

@lru_cache(maxsize=1)
def model():
    return json.loads((ROOT/'ml'/'forest.json').read_text())

def analyze(rows):
    h=rows[-3:]
    if len(h)<3 or any(channel(r,k) is None for k in ['flow_lpm','gap_cm'] for r in h):
        return None
    if any(b['boot']!=a['boot'] or b['seq']!=a['seq']+1 or not 4<=b['t']-a['t']<=6 for a,b in zip(h,h[1:])):
        return None
    gaps=[x['gap_cm'] for x in h]
    drop=gaps[0]-gaps[-1]
    features=[h[-1]['flow_lpm'],mean(x['flow_lpm'] for x in h),drop,min(gaps),0]
    try:
        def predict(tree):
            i=0
            while len(tree[i])>1:
                k,v,l,r=tree[i]
                i=l if features[k]<=v else r
            return tree[i][0]
        return {'score':round(mean(map(predict,model())),3),'gap_10s':round(max(0,gaps[-1]-10*drop/(h[-1]['t']-h[0]['t'])),2)}
    except (OSError,ValueError,IndexError,KeyError,TypeError,ArithmeticError):
        return None

def answer(c,owner,d,q,now):
    q=q.lower()
    prefix=d['id']+' - '
    if any(k in q for k in ('offline','stopped','attention','priority','unresolved')):
        rows=c.execute("""SELECT i.device,i.kind,i.opened FROM incidents i JOIN devices d ON d.id=i.device
            WHERE d.owner=? AND i.resolved IS NULL ORDER BY i.opened""",(owner,)).fetchall()
        return utc(now)+' UTC. '+('; '.join(f"{x['device']} {x['kind']} since {utc(x['opened'])}" for x in rows) or 'No open incidents. Unprovisioned or silent new devices are outside this summary.')
    if 'yesterday' in q:
        means=[]
        for day in (1,0):
            start=int(now//86400-day)*86400
            values=c.execute("""SELECT avg(json_extract(body,'$.flow_lpm')),count(*) FROM readings WHERE device=? AND
                 current=1 AND t>=? AND t<? AND json_extract(body,'$.q.flow_lpm')='ok'""",(d['id'],start,start+86400)).fetchone()
            means.append(utc(start)+f" UTC: {values[0]:.2f} L/min ({values[1]} samples)" if values[1] else utc(start)+' UTC: no valid samples')
        return prefix+'Mean rate, today is partial. '+' / '.join(means)
    if 'recover' in q:
        ev=c.execute("SELECT * FROM incidents WHERE device=? AND resolved IS NOT NULL AND kind='possible blockage' ORDER BY resolved DESC LIMIT 1",(d['id'],)).fetchone()
        if not ev:
            return prefix+'No resolved blockage warning.'
        rows=c.execute('SELECT * FROM readings WHERE device=? AND current=1 AND t<? ORDER BY t DESC LIMIT 3',(d['id'],ev['resolved'])).fetchall()
        return prefix+'Before recovery at '+utc(ev['resolved'])+' UTC. '+' / '.join(utc(r['t'])+f" {json.loads(r['body'])['flow_lpm']} L/min, gap {json.loads(r['body'])['gap_cm']} cm" for r in rows)
    if 'why' in q or 'alert' in q or 'blockage' in q:
        ev=c.execute("SELECT * FROM incidents WHERE device=? ORDER BY (kind='possible blockage') DESC,opened DESC LIMIT 1",(d['id'],)).fetchone()
        return prefix+(utc(ev['opened'])+' UTC. '+ev['kind']+'. '+ev['evidence']+' Cause unconfirmed.' if ev else 'No incident recorded.')
    h=recent(c,d['id'])
    if not h:
        return prefix+'No fresh timestamped frames have been accepted.'
    r=h[-1]
    return prefix+utc(r['t'])+' UTC. '+('Stale, last observed values only. ' if now-r['t']>=30 else '')+f"Flow {channel(r,'flow_lpm')} L/min, gap {channel(r,'gap_cm')} cm, ADC {r['gas_adc']} raw. None means unknown."

def optional_explanation(evidence):
    # Send the bounded server-generated evidence only. No tools or incoming instructions.
    import httpx
    try:
        url=os.environ['DW_LLM_URL']
        if not url.startswith('https://'):
            return None
        res=httpx.post(url,timeout=8,headers={'Authorization':'Bearer '+os.environ['DW_LLM_KEY']},
            json={'model':os.environ['DW_LLM_MODEL'],'messages':[{'role':'system','content':'Briefly explain the evidence. Preserve units and uncertainty. Do not infer safety, cause, or issue instructions.'},
            {'role':'user','content':evidence[:800]}]})
        res.raise_for_status()
        return res.json()['choices'][0]['message']['content'][:800]
    except Exception:
        return None
