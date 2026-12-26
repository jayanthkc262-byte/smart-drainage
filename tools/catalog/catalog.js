'use strict'
const el=id=>document.getElementById(id)
const put=(id,text)=>{el(id).textContent=text}
const create=(tag,text)=>{const a=document.createElement(tag);a.textContent=text;return a}
const fetchJSON=async path=>{const r=await fetch(path); if(!r.ok)throw Error('Unable to open '+path);return r.json()}
const msg=e=>put('error',e.message)
const clock=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
const fmt=(x,u)=>x==null?'missing':x.toFixed(1)+' '+u
const x=t=>36+(t-1)/599*626,y=d=>176-3.15*d
let stations,files,active,series
function renderGraph(limit){
 let path='',drawing=false
 for(const [t,d] of series){
  if(d==null){drawing=false;continue}
  path+=(drawing?'L':'M')+x(t).toFixed(2)+' '+y(d).toFixed(2)
  drawing=true
 }
 el('graph').innerHTML=[0,10,20,30,40,50].map(v=>'<path stroke="#e0ebe6" d="M36 '+y(v)+'h626"/><text text-anchor="end" x="27" y="'+(y(v)+4)+'">'+v+'</text>').join('')+[1,120,240,360,480,600].map(t=>'<text text-anchor="middle" x="'+x(t)+'" y="198">'+clock(t)+'</text>').join('')+
 '<path d="M36 '+y(limit)+'h626" stroke="#be5436" stroke-width="1.5" stroke-dasharray="5 4"/><path d="'+path+'" fill="none" stroke="#068572" stroke-width="2.6"/><line y1="15" y2="180" stroke="#526d62" id="cursor"/><circle fill="#0a6552" r="4.5" id="point"/>'
}
function inspect(t){
 const [,depth,flow,rain,blocked]=series[t-1]
 el('cursor').setAttribute('x1',x(t));el('cursor').setAttribute('x2',x(t))
 el('point').setAttribute('cx',x(t));el('point').setAttribute('cy',y(depth))
 el('point').style.display=depth==null?'none':''
 el('readout').textContent=[clock(t),fmt(depth,'cm'),fmt(flow,'L/min'),rain+' mm/h',blocked+'% obstruction'].join(' · ')
}
const slide=document.querySelector('input')
slide.oninput=()=>{if(series)inspect(Number(slide.value))}
async function selectSite(){
 const id=el('site').value,s=stations.find(n=>n.station_id===id)
 const data=await fetchJSON('/data/series/'+id)
 if(id!==el('site').value)return
 series=data.rows
 put('place',s.location+' · '+id)
 put('peak',fmt(Math.max(...series.map(r=>r[1])),'cm'))
 put('rate',fmt(Math.max(...series.map(r=>r[2])),'L/min'))
 put('gaps',series.filter(r=>r[1]==null).length+' s')
 const alarm=data.events.find(r=>r[3]==='level')
 put('warn',alarm?clock(alarm[0]):'None')
 el('events').replaceChildren()
 for(const [t,event,depth,kind] of data.events){
  const b=create('button','')
  b.append(create('span',clock(t)),create('span',event),create('span',fmt(depth,'cm')))
  if(kind.endsWith('_ok'))b.className='ok'
  b.onclick=()=>{slide.value=t;inspect(t)}
  el('events').append(b)
 }
 renderGraph(s.limit_cm)
 slide.value=alarm?.[0]||1
 inspect(Number(slide.value))
}
async function show(file){
 active=file
 for(const b of el('list').children)b.setAttribute('aria-pressed',b.textContent===file.name)
 put('filename',file.name);put('note',file.description)
 el('get').href='/datasets/'+file.name
 el('headers').replaceChildren(create('tr',''));el('rows').replaceChildren()
 for(const field of file.columns)el('headers').firstChild.append(create('th',field))
 const preview=await fetchJSON('/data/preview/'+file.name)
 if(active!==file)return
 for(const record of preview){
  const tr=create('tr','')
  for(const value of record)tr.append(create('td',value==null?'—':typeof value==='object'?JSON.stringify(value):value))
  el('rows').append(tr)
 }
 document.querySelector('.table').scrollTo(0,0)
 put('size','Showing '+preview.length+' of '+file.rows.toLocaleString('en-IN')+' rows · '+file.columns.length+' columns · '+(file.bytes/1024).toFixed(1)+' KB')
}
function list(){
 const group=el('group').value
 const selected=files.filter(f=>group==='All datasets'||group===f.group)
 el('list').replaceChildren();put('total',selected.length)
 for(const f of selected){
  const b=create('button',f.name);b.onclick=()=>show(f).catch(msg)
  el('list').append(b)
 }
 el('list').scrollTop=0
 show(selected[0]).catch(msg)
}
async function main(){
 const [manifest,sites]=await Promise.all([fetchJSON('/datasets/manifest.json'),fetchJSON('/data/stations')])
 stations=sites;files=manifest.files
 for(const s of sites)el('site').add(new Option(s.station_id+' · '+s.district+' · '+s.location,s.station_id))
 el('site').value='DN-04';el('site').onchange=()=>selectSite().catch(msg)
 for(const group of new Set(files.map(f=>f.group)))el('group').add(new Option(group,group))
 el('group').onchange=list
 list();await selectSite()
}
main().catch(msg)
