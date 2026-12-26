"""Event time governs evidence. Receive time is retained independently."""
from typing import Literal, Annotated
from pydantic import BaseModel, Field, ConfigDict, model_validator
import json

Quality=Literal['ok','missing','uncalibrated','no_pulses','invalid','estimated','unverified']
Id=Annotated[str,Field(pattern=r'^[A-Za-z0-9_-]{1,32}$')]
class Frame(BaseModel):
    model_config=ConfigDict(extra='forbid',allow_inf_nan=False,strict=True)
    v: Literal[1]
    source: Literal['hardware','legacy','simulator']
    device: Id
    boot: Id
    seq: int=Field(ge=0,le=4294967295)
    ts: int | None=Field(ge=1,le=4102444800)
    uptime_ms: int=Field(ge=0)
    gap_cm: float | None=Field(gt=0,le=600)
    flow_lpm: float | None=Field(ge=0,le=10000)
    total_l: float | None=Field(default=None,ge=0,le=1e12)
    gas_adc: int | None=Field(ge=0,le=4095)
    temp_c: float | None=Field(ge=-50,le=100)
    humidity_pct: float | None=Field(ge=0,le=100)
    pulses: int | None=Field(default=None,ge=0,le=4294967295)
    interval_ms: int | None=Field(default=None,gt=0,le=4294967295)
    q: dict[str,Quality]
    @model_validator(mode='after')
    def flags(self):
        if set(self.q)!=set(('gap_cm','flow_lpm','gas_adc','temp_c','humidity_pct')):
            raise ValueError('Each channel needs one quality flag')
        for k,q in self.q.items():
            if q=='ok' and getattr(self,k) is None:
                raise ValueError('An absent value cannot be OK')
            if q in ('missing','invalid') and getattr(self,k) is not None:
                raise ValueError('Missing or invalid observations must be null')
        return self

def depth(mount,gap):
    if mount is None or gap is None or gap>mount:
        return None
    return round(mount-gap,3)

def recent(c,dev,count=64):
    return [dict(json.loads(r['body']),t=r['t'],received=r['received']) for r in c.execute(
        'SELECT * FROM readings WHERE device=? AND current=1 ORDER BY t DESC LIMIT ?',(dev,count))][::-1]

def channel(r,k):
    return r[k] if r['q'][k]=='ok' else None

def evaluate(rows,low=1,rise=5):
    """Returns kind -> (open/close/hold, explanation). No latch is cleared by missing data."""
    r=rows[-1]
    gap=channel(r,'gap_cm')
    gas=r['gas_adc'] if r['q']['gas_adc'] in ('ok','uncalibrated') else None
    flow=channel(r,'flow_lpm')
    result={'echo':('open' if gap is None else 'close','Echo missing or invalid'),
            'flow quality':('open' if flow is None else 'close','Rate unknown. Check calibration, pulses and wiring.')}
    if gas is not None:
        result['ADC anomaly']=('open' if gas>2500 else 'close' if gas<=2200 else 'hold',f'{gas} raw counts, uncalibrated. Trigger >2500, clear <=2200.')
    if gap is not None:
        result['overflow risk']=('open' if gap<5 else 'close' if gap>=8 else 'hold',f'Air gap {gap:g} cm. Trigger <5 cm, clear >=8 cm.')
    valid=[]
    for x in reversed(rows):
        if x['boot']!=r['boot'] or r['t']-x['t']>15 or channel(x,'gap_cm') is None or channel(x,'flow_lpm') is None:
            break
        if valid and (valid[-1]['t']-x['t']>7 or x['seq']+1!=valid[-1]['seq']):
            break
        valid.append(x)
    low_rows=[]
    for x in valid:
        if x['flow_lpm']>low: break
        low_rows.append(x)
    if len(low_rows)>=3:
        first=low_rows[-1]
        duration=r['t']-first['t']
        change=first['gap_cm']-gap
        if duration>=10 and change>=rise:
            result['possible blockage']=('open',f'{len(low_rows)} valid samples in {duration:g} s. Flow <= {low:g} L/min and water rose {change:g} cm. Cause unverified.')
    for x in valid:
        if x['flow_lpm']<4 or x['gap_cm']<8: break
        if r['t']-x['t']>=5:
            result['possible blockage']=('close','Flow >=4 L/min and gap >=8 cm for at least 5 s')
            break
    return result

def level_alarm(d,f):
    if not d['max_cm'] or f.q['gap_cm']!='ok':
        return 'hold','No verified depth'
    value=depth(d['mount'],f.gap_cm)
    if value is None:
        return 'hold','Invalid geometry'
    action='open' if value>=d['max_cm'] else 'close' if value<=d['max_cm']-3 else 'hold'
    return action,f"Depth {value:g} cm. Limit {d['max_cm']:g} cm. Reset at {d['max_cm']-3:g} cm."
