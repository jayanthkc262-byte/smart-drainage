// Reduce only observations which were available at the selected second.
// Thresholds are demonstration assumptions for a fictional 50 cm channel.
function analyze(node,now,ack=null){
 const rows=node.rows.filter(r=>r.t<=now),last=rows.at(-1),events=[]
 let start=null,recovered=null,off=false,gas=false,high=false,unknown=false,low=[],clear=[]
 function push(t,name,body,kind='ok'){events.push({t,name,body,kind})}
 function silent(t){off=true;low=[];clear=[];push(t,'Communication lost','No packets for 30 seconds. Current values are unknown.','dim')}
 for(const r of rows){
   const prev=rows[rows.indexOf(r)-1]
   if(prev && r.t-prev.t>=30){silent(prev.t+30);push(r.t,'Connection restored','Telemetry received after '+(r.t-prev.t)+' seconds.');off=false}
   if(r.t<0)continue
   if(r.t===0)push(0,'Monitoring started',node.name+' · reference readings received.')
   if(r.gap==null&&!unknown)push(r.t,'Missing echo','Depth unavailable. Prior incidents stay open.','warn')
   if(unknown&&r.gap!=null)push(r.t,'Echo restored','Air gap measured at '+r.gap+' cm.')
   unknown=r.gap==null
   if(!unknown&&r.gap<5&&!high){high=true;push(r.t,'Possible overflow','Air gap '+r.gap+' cm, below the 5 cm demo threshold.','bad')}
   if(!unknown&&r.gap>=8&&high){high=false;push(r.t,'Water level receding','Air gap back above the recovery mark.')}
   if(r.gas>2500&&!gas){gas=true;push(r.t,'Gas ADC excursion',r.gas+' raw counts. Uncalibrated sensor.','warn')}
   if(r.gas<=2200&&gas){gas=false;push(r.t,'ADC returned to baseline',r.gas+' raw counts.')}
   if(!unknown&&r.flow!=null&&r.flow<=1){low.push(r);low=low.filter(v=>r.t-v.t<=15)}else low=[]
   if(!start&&low.length>=3&&r.t-low[0].t>=10&&low[0].gap-r.gap>=5){
      start=r.t;push(r.t,'Possible blockage','Flow stayed at or below 1 L/min for '+(r.t-low[0].t)+' s. Water rose '+(low[0].gap-r.gap)+' cm ('+low[0].depth+' to '+r.depth+' cm).','bad')
   }
   if(start&&!recovered){
      if(!unknown&&r.flow>=4&&r.gap>=8)clear.push(r);else clear=[]
      if(clear.length>=2&&r.t-clear[0].t>=5){recovered=r.t;push(r.t,'Flow recovered','Two readings at least 5 s apart with flow ≥ 4 L/min and gap ≥ 8 cm.')}
   }
 }
 if(now-last.t>=30)silent(last.t+30)
 const acknowledged=start&&ack!=null&&ack<=now
 if(acknowledged)push(ack,'Acknowledged','Operator reviewed the blockage evidence in this replay.')
 const active=!!start&&!recovered
 const [status,kind]=off?['Offline','dim']:unknown?['Echo missing','warn']:high?['Overflow risk','bad']:active?['Possible blockage','bad']:gas?['ADC anomaly','warn']:low.length?['Low flow','warn']:['Normal','ok']
 const h=rows.slice(-3),valid=!off&&h.length===3&&h.every(r=>r.gap!=null)&&last.t-h[0].t===10
 const delta=valid?last.depth-h[0].depth:null
 const forecast=valid?Math.min(50,Math.max(0,last.depth+delta)):null
 const score=valid&&typeof predict==='function'?predict(h):null
 const level=levelEvents(rows,node);events.push(...level.events);return {level,node,rows,last,now,off,kind,status,high,active,start,recovered,acknowledged,events:events.sort((a,b)=>b.t-a.t),forecast,delta,score}
}
function answer(question,all,selected){
 const q=question.toLowerCase(), id=q.match(/dn-?0?(\d+)/)?.[1]
 const s=id?all[+id-1]:selected
 if(!s)return 'That node is outside this fictional network.'
 const r=s.last,stamp=s.node.id+' · '+formatTime(s.now)+' — '
 const describe=a=>a.node.id+' '+a.status+' ('+formatTime(a.last.t)+')'
 if(/yesterday|last week|today|daily/.test(q))return 'Only a 115-second replay and a short synthetic baseline are available. Use Report to export the current window.'
 if(/stopped|offline|disconnect|respond|missing/.test(q))return 'At '+formatTime(s.now)+', '+(all.filter(a=>a.off||a.last.gap==null).map(describe).join(', ')||'all eight nodes are reporting, with valid echoes.')+' A missing echo alone does not establish a failed sensor.'
 if(/before|recover/.test(q))return stamp+(s.recovered?'Recovery at '+formatTime(s.recovered)+'. '+s.rows.filter(x=>x.t<s.recovered).slice(-3).map(x=>formatTime(x.t)+' · '+num(x.depth)+' cm depth, '+num(x.flow)+' L/min').join(' / '):'No blockage recovery recorded yet.')
 if(/overflow|highest/.test(q)){const a=all.filter(a=>!a.off&&a.last.gap!=null).sort((a,b)=>a.last.gap-b.last.gap)[0];return 'Smallest available air gap at '+formatTime(s.now)+': '+a.node.id+', '+a.last.gap+' cm at '+formatTime(a.last.t)+'. Demo trigger below 5 cm. Missing signals excluded.'}
 if(/attention|priorit|unresolved|maintenance|inspect/.test(q))return 'At '+formatTime(s.now)+' — '+(all.filter(a=>a.active||a.kind!=='ok').map(describe).join(', ')||'no active issues.')+' Review unresolved hydraulic warnings first, then check missing signals.'
 if(/maximum|limit/.test(q))return stamp+'Limit '+maxDepth+' cm. '+(s.level.events.map(e=>formatTime(e.t)+' '+e.body).join(' ')||'No crossing observed.');
 if(/why|block|alert|cause|incident/.test(q)){const ev=s.events.find(e=>e.name==='Possible blockage');return stamp+(ev?formatTime(ev.t)+' · '+ev.body+' This suggests a restriction. The cause is unconfirmed. '+(s.recovered?'Recovered at '+formatTime(s.recovered)+'.':'Review both sensors.'):'No sustained blockage warning so far. Require low flow and rising water together.')}
 if(/flow|level|reading|gas|humidity|temperature/.test(q))return stamp+(s.off?'No current measurements. Last packet '+formatTime(r.t):'Sample '+formatTime(r.t)+' · '+num(r.flow)+' L/min, '+num(r.depth)+' cm depth, '+r.gas+' raw ADC, '+r.temp+' °C, '+r.rh+'% RH. Gas is uncalibrated.')
 return 'I can read this replay only. Ask about flow, highest water level, missing sensors, blockage evidence or maintenance priorities.'
}
