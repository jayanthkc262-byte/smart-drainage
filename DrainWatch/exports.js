function reportPDF(s){
 const pages=[]
 let stream=''
 function text(x,y,value,size=10,bold=false,color='0.09 0.17 0.25'){
   let v=String(value).replaceAll('−','-').replaceAll('≥','>=').replaceAll('≤','<=').replace(/[^ -~]/g,' ').replace(/[()\\]/g,'\\$&')
   stream+='BT '+color+' rg /'+(bold?'B':'R')+' '+size+' Tf '+x+' '+(842-y)+' Td ('+v+') Tj ET\n'
 }
 function box(x,y,w,h,c){stream+=c+' rg '+x+' '+(842-y-h)+' '+w+' '+h+' re f\n'}
 function header(title,page){
   box(0,0,595,104,'.055 .23 .18');text(38,20,projectName,7.3,true,'1 1 1');text(38,40,'LIVE SIMULATION   /   MAXIMUM LEVEL '+s.limit+' CM',10,true,'.32 .91 .84')
   text(38,72,title,23,true,'1 1 1')
   text(38,131,s.node.id+'   /   '+(s.node.zoneIndex<6?s.node.name:s.node.district+" / "+s.node.name)+'    -    '+stamp(s.now)+' IST    -    '+s.status,13,true)
   box(38,790,520,1,'.75 .83 .86');text(38,810,'Synthetic observations only. Fictional sites. No field validation or safety assessment.',10)
   text(525,810,page+' / 2')
 }
 function graph(key,y,title,color){
   const hi=Math.max(...s.rows.map(r=>r[key]||0),key==='depth'?50:15)
   text(38,y,title+'     /     0 to '+hi,11,true)
   box(38,y+8,520,64,'.94 .97 .98')
   let last=null
   for(let r of s.rows){
      if(r[key]==null){last=null;continue}
      const x=38+(r.t-s.rows[0].t)*520/(s.now-s.rows[0].t||1), v=842-(y+72-r[key]*64/hi)
      if(last&&r.t-last.t<=10)stream+=color+' RG 1.6 w '+last.x+' '+last.v+' m '+x+' '+v+' l S\n'
      box(x-1.6,842-v-1.6,3.2,3.2,color);last={x,v,t:r.t}
   }
   text(38,y+87,stamp(s.rows[0].t),9);text(520,y+87,stamp(s.now),9)
 }
 header('Incident review',1)
 text(38,153,dayIST(s.now)+'  /  '+s.rows.length+' samples   /   '+s.rows.filter(r=>r.gap!=null).length+' valid echoes   /   Last sample '+stamp(s.last.t)+'   /   50 cm mounting height')
 text(38,167,'Scenario at last sample   /   '+waterModes[s.last.water]+'   /   '+materials[s.last.material].label+'   /   '+s.last.block+'% obstructed',9,true)
 graph('depth',185,'Water depth (cm)','.04 .46 .41')
 graph('flow',295,'Instantaneous flow (L/min)','.01 .52 .43')
 text(38,414,'Recent events (IST)',14,true)
 s.events.slice(0,13).reverse().forEach((e,i)=>{
    text(38,432+i*18,stamp(e.t),9);text(88,432+i*18,e.name,9,true);text(209,432+i*18,e.body.slice(0,79),8)
 })
 text(38,696,'Analysis and follow-up',13,true)
 text(38,716,s.start?'Low flow and rising water met the sustained rule. A restriction remains an unconfirmed explanation.':'No sustained blockage warning observed through this point. Continue monitoring.')
 text(38,734,'Experimental model score: '+(s.score==null?'unavailable':Math.round(s.score*100)+'/100')+'    |    10 s depth projection: '+(s.forecast==null?'unknown':s.forecast+' cm')+'    |    Synthetic model only')
 text(38,752,'Check transducer alignment, pulse calibration and network gaps. ADC is raw and uncalibrated.')
 text(38,770,'Missing observations remain blank. Acknowledgement records review. It does not clear an incident.')
 pages.push(stream);stream='';header('Sensor observations',2)
 const cols=[38,110,182,258,345,413,487]
 ;['Time IST','Gap cm','Depth cm','Flow L/min','Gas ADC','Temp C','RH %'].forEach((v,i)=>text(cols[i],163,v,10,true))
 s.rows.slice(-30).forEach((r,i)=>{
   const y=184+15*i
   if(i%2===0)box(35,y-11,520,15,'.94 .97 .98')
   ;[stamp(r.t),r.gap,r.depth,r.flow,r.gas,r.temp,r.rh].forEach((v,j)=>text(cols[j],y,v??'',9))
 })
 text(38,755,'Latest 30 samples. Depth = 50 cm minus air gap. Full rolling history is available as CSV.',9)
 pages.push(stream)
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 2 /Kids [5 0 R 7 0 R] >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>']
 pages.forEach((p,i)=>objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>','<< /Length '+p.length+' >>\nstream\n'+p+'endstream'))
 let pdf='%PDF-1.4\n',offsets=''
 objects.forEach((obj,i)=>{offsets+=String(pdf.length).padStart(10,'0')+' 00000 n \n';pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'})
 return pdf+'xref\n0 9\n0000000000 65535 f \n'+offsets+'trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'
}
function csvData(net,n,type){
 const format=rows=>rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
 if(type==='networkCSV')return format([['source','area','node','opened_ist','event','evidence','ack_ist','closed_ist'],...net.events.map(e=>['synthetic',net.nodes[e.index].district+' / '+net.nodes[e.index].name,e.id,dayIST(e.t)+' '+stamp(e.t),e.name,e.body,e.ack?stamp(e.ack):'',e.closed?stamp(e.closed):''])])
 const events=net.events.filter(e=>e.index===n.index)
 return format([['source','area','node','timestamp_ist','depth_cm','gap_cm','inlet_lpm','outlet_lpm','downstream_depth_cm','discharge_lpm','block_percent','rain_mm_h','spill_lpm','gas_adc','temp_c','humidity_pct','water_scenario','debris_scenario','events'],
 ...n.rows.map(r=>['synthetic',n.zoneIndex<6?n.name:n.district+' / '+n.name,n.id,dayIST(r.t)+' '+stamp(r.t),r.depth,r.gap,r.inflow,r.flow,r.tail,r.exit,r.block,r.rain,r.spill,r.gas,r.temp,r.rh,waterModes[r.water],materials[r.material].label,events.filter(e=>e.t===r.t).map(e=>e.name).join(' | ')])])
}
function snapshot(net,n){
 const events=net.events.filter(e=>e.index===n.index&&e.t>=n.rows[0].t)
 return {...insight(n),events,rows:n.rows,last:n.last,start:n.cases.block||events.some(e=>e.tag==='block'),status:net.status(n)[0],now:net.t,node:n,limit:net.limit}
}
function downloadSimulation(net,n,type){
 const pdf=type==='pdf'
 const blob=new Blob([pdf?reportPDF(snapshot(net,n)):csvData(net,n,type)],{type:pdf?'application/pdf':'text/csv;charset=utf-8'})
 const a=document.createElement('a');a.href=URL.createObjectURL(blob)
 a.download='Simulation-'+(type==='networkCSV'?'events':n.id)+'-'+net.t+(pdf?'.pdf':'.csv')
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
}
