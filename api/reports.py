from io import StringIO,BytesIO
import json,csv
from datetime import datetime,timezone
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from .rules import depth

def utc(t):
    return datetime.fromtimestamp(t,timezone.utc).strftime('%Y-%m-%d %H:%M:%S') if t else '-'

def export(c,d,start,end,fmt='pdf'):
    rows=[dict(json.loads(r['body']),seen=r['received'],time=r['t'],current=r['current']) for r in c.execute(
        'SELECT * FROM readings WHERE device=? AND t>=? AND t<? ORDER BY t',(d['id'],start,end))]
    events=c.execute('SELECT * FROM incidents WHERE device=? AND opened<? AND (resolved IS NULL OR resolved>=?) ORDER BY opened',(d['id'],end,start)).fetchall()
    if fmt=='csv':
        file=StringIO(newline='')
        out=csv.writer(file)
        keys='device boot seq ts uptime_ms gap_cm flow_lpm total_l gas_adc temp_c humidity_pct'.split()
        out.writerow(keys+['source','received_utc','current_at_ingest','derived_depth_cm','quality','events_in_window'])
        for i,r in enumerate(rows):
            out.writerow([r[k] for k in keys]+[d['source'],utc(r['seen']),r['current'],depth(d['mount'],r['gap_cm']),json.dumps(r['q']),json.dumps([dict(e) for e in events]) if not i else ''])
        return file.getvalue().encode()
    file=BytesIO()
    page=canvas.Canvas(file,pagesize=(595,842))
    def put(y,txt,size=10,weight=False,x=36):
        page.setFillColor(HexColor('#10263a'))
        page.setFont('Helvetica-Bold' if weight else 'Helvetica',size)
        page.drawString(x,842-y,str(txt))
    def title(name):
        put(24,'Smart City Drainage Monitoring System with Real-Time Blockage Detection Using IoT and Multi-Sensor Fusion',7.5,True)
        put(42,'PRIVATE     /     '+d['source'].upper(),11,True)
        put(76,d['id']+'    '+name,21,True)
        put(99,utc(start)+'  to  '+utc(end)+' UTC     |    '+str(len(rows))+' records')
        put(816,'Unverified bench telemetry. ADC is uncalibrated. No determination of cause or safety.     '+str(page.getPageNumber()),9)
    title('Monitoring report')
    valid=[x for x in rows if x['current']]
    put(121,f'{len(valid)} current on receipt. {sum(x["gap_cm"] is not None for x in rows)} echoes. Review gaps before interpreting trends.')
    for i,(key,label) in enumerate([('gap_cm','Air gap (cm, smaller means higher water)'),('flow_lpm','Instantaneous flow (L/min)')]):
        y=158+137*i
        peak=max([x[key] or 0 for x in valid]+[1])
        put(y,f'{label}   /   0 - {peak:g}',11,True)
        if valid:
            prev=None
            for r in valid:
                if r[key] is None:
                    prev=None
                    continue
                x=39+515*(r['time']-valid[0]['time'])/max(1,valid[-1]['time']-valid[0]['time'])
                value=842-y-95+80*r[key]/peak
                page.setStrokeColor(HexColor('#007b85'))
                if prev and r['time']-prev[2]<=7:
                    page.line(prev[0],prev[1],x,value)
                page.circle(x,value,1)
                prev=x,value,r['time']
            put(y+112,utc(valid[0]['time'])+' UTC',9)
            put(y+112,utc(valid[-1]['time'])+' UTC',9,x=437)
    put(440,'Incident timeline   /   UTC',14,True)
    y=465
    for ev in events:
        if y>735:
            page.showPage()
            title('Incident timeline')
            y=140
        put(y,utc(ev['opened'])+'    '+ev['kind'],10,True)
        put(y+14,ev['evidence'][:104],9)
        put(y+28,'Acknowledged '+utc(ev['acknowledged'])+'   /   Resolved '+utc(ev['resolved']),9)
        y+=50
    if not events:
        put(y,'No incidents in this window.')
    put(789,'Review pulse calibration and echo alignment. Check transport if samples are stale.',10,True)
    page.showPage()
    title('Latest observations')
    put(132,'UTC                                 Gap cm       L/min        Total L         ADC           C              RH %',10,True)
    for i,r in enumerate(rows[-36:]):
        put(154+i*17,utc(r['time']),9)
        for j,key in enumerate(['gap_cm','flow_lpm','total_l','gas_adc','temp_c','humidity_pct']):
            put(154+i*17,'-' if r[key] is None else f'{r[key]:.5g}',9,x=176+62*j)
    put(783,'Last 36 records. Full readings, boot IDs and quality flags are in CSV. Unknown device time uses receipt UTC.',9)
    page.save()
    return file.getvalue()
