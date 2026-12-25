// Entirely local vector reports. PDF strings and offsets are ASCII throughout.
function reportCSV(s){
 const records=[['source','node','elapsed_s','gap_cm','depth_cm','flow_lpm','gas_adc','temp_c','humidity_pct','quality','events']]
 const pending=s.events.slice().reverse()
 for(const t of [...new Set([...s.rows.map(r=>r.t),...pending.map(e=>e.t)])].sort((a,b)=>a-b)){
    const r=s.rows.find(x=>x.t===t)
    records.push([t<0?'synthetic baseline':'synthetic',s.node.id,t,r?.gap,r?.depth,r?.flow,r?.gas,r?.temp,r?.rh,!r?'event only':r.gap==null?'missing echo':'observed',pending.filter(e=>e.t===t).map(e=>e.name).join(' | ')])
 }
 return records.map(x=>x.join(',')).join('\r\n')
}
function reportPDF(s){
 const pages=[]
 let stream=''
 function text(x,y,value,size=10,bold=false,color='0.09 0.17 0.25'){
   let v=String(value).replaceAll('−','-').replaceAll('≥','>=').replaceAll('≤','<=').replace(/[^ -~]/g,' ').replace(/[()\\]/g,'\\$&')
   stream+='BT '+color+' rg /'+(bold?'B':'R')+' '+size+' Tf '+x+' '+(842-y)+' Td ('+v+') Tj ET\n'
 }
 function box(x,y,w,h,c){stream+=c+' rg '+x+' '+(842-y-h)+' '+w+' '+h+' re f\n'}
 function header(title,page){
   box(0,0,595,104,'.05 .12 .19');text(38,20,projectName,7.3,true,'1 1 1');text(38,40,'DEMO REPLAY   /   MAXIMUM LEVEL '+maxDepth+' CM',10,true,'.32 .91 .84')
   text(38,72,title,23,true,'1 1 1')
   text(38,131,s.node.id+'   /   '+s.node.name+'    -    '+formatTime(s.now)+' elapsed    -    '+s.status,13,true)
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
      const x=38+(r.t+60)*520/(s.now+60), v=842-(y+72-r[key]*64/hi)
      if(last&&r.t-last.t<=10)stream+=color+' RG 1.6 w '+last.x+' '+last.v+' m '+x+' '+v+' l S\n'
      box(x-1.6,842-v-1.6,3.2,3.2,color);last={x,v,t:r.t}
   }
   text(38,y+87,'-01:00 baseline',9);text(520,y+87,formatTime(s.now),9)
 }
 header('Incident review',1)
 text(38,153,s.rows.length+' samples   /   '+s.rows.filter(r=>r.gap!=null).length+' valid echoes   /   Last sample '+formatTime(s.last.t)+'   /   50 cm mounting height')
 graph('depth',182,'Water depth (cm)','.02 .43 .71')
 graph('flow',295,'Instantaneous flow (L/min)','.01 .52 .43')
 text(38,414,'Incident timeline',14,true)
 s.events.slice().reverse().forEach((e,i)=>{
    text(38,432+i*18,formatTime(e.t),9);text(78,432+i*18,e.name,9,true);text(194,432+i*18,e.body,8.5)
 })
 text(38,696,'Analysis and follow-up',13,true)
 text(38,716,s.start?'Low flow and rising water met the sustained rule. A restriction remains an unconfirmed explanation.':'No sustained blockage warning observed through this point. Continue monitoring.')
 text(38,734,'Experimental model score: '+(s.score==null?'unavailable':Math.round(s.score*100)+'/100')+'    |    10 s depth projection: '+(s.forecast==null?'unknown':s.forecast+' cm')+'    |    Synthetic model only')
 text(38,752,'Check transducer alignment, pulse calibration and network gaps. ADC is raw and uncalibrated.')
 text(38,770,'Missing observations remain blank. Acknowledgement records review. It does not clear an incident.')
 pages.push(stream);stream='';header('Sensor observations',2)
 const cols=[38,110,182,258,345,413,487]
 ;['Elapsed','Gap cm','Depth cm','Flow L/min','Gas ADC','Temp C','RH %'].forEach((v,i)=>text(cols[i],163,v,10,true))
 s.rows.forEach((r,i)=>{
   const y=184+15*i
   if(i%2===0)box(35,y-11,520,15,'.94 .97 .98')
   ;[formatTime(r.t),r.gap,r.depth,r.flow,r.gas,r.temp,r.rh].forEach((v,j)=>text(cols[j],y,v??'',9))
 })
 text(38,755,'Negative times show the simulated baseline. Depth = 50 cm minus air gap. Gaps in charts are intentional.',9)
 pages.push(stream)
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 2 /Kids [5 0 R 7 0 R] >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>']
 pages.forEach((p,i)=>objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>','<< /Length '+p.length+' >>\nstream\n'+p+'endstream'))
 let pdf='%PDF-1.4\n',offsets=''
 objects.forEach((obj,i)=>{offsets+=String(pdf.length).padStart(10,'0')+' 00000 n \n';pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'})
 return pdf+'xref\n0 9\n0000000000 65535 f \n'+offsets+'trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n'
}
function downloadReport(s,type){
 const pdf=type==='pdf',file=new Blob([pdf?reportPDF(s):reportCSV(s)],{type:pdf?'application/pdf':'text/csv'})
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='DrainWatch-'+s.node.id+'-'+s.now+'s.'+type;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
