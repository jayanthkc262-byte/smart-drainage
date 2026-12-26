// Export the same simulation and map used by the dashboard. All times are relative to a test run.
import {readFileSync,writeFileSync,openSync,writeSync,closeSync,mkdirSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const out=resolve(process.argv[2]||join(root,'datasets'))
mkdirSync(out,{recursive:true})
const read=file=>readFileSync(join(root,'DrainWatch',file+'.js'),'utf8')
const {Network,materials,assets,districts,waterModes,mapPosition}=runInNewContext(
 read('hydraulics')+'\n'+read('map-data')+'\n;({Network,materials,assets,districts,waterModes,mapPosition})')
const old=runInNewContext(read('replay/data')+'\nnodes')
const escape=v=>v==null?'':/["\n,\r]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':String(v)
const line=row=>row.map(escape).join(',')+'\n'
function csv(name,keys,records){
 writeFileSync(join(out,name+'.csv'),line(keys.split(' '))+records.map(line).join(''))
}
const seed=251226,net=new Network(seed,0,45)
net.auto=false
const route=n=>'R'+String(n.zoneIndex+1).padStart(2,'0')
const xy=n=>mapPosition(n).map(v=>Number(v.toFixed(6)))
csv('stations','station_id district route_id location asset_type position latitude longitude default_material default_water model_height_cm limit_cm provenance',
 net.nodes.map(n=>[n.id,n.district,route(n),n.name,n.asset.type,n.position+1,...xy(n),n.material,n.water,50,45,'illustrative']))
csv('districts','district route_count station_count',
 districts.map(d=>[d,net.lines.filter(a=>a[0].district===d).length,net.nodes.filter(n=>n.district===d).length]))
csv('routes','route_id district route_name first_station last_station station_count',
 net.lines.map(a=>[route(a[0]),a[0].district,a[0].zone,a[0].id,a.at(-1).id,a.length]))
csv('links','route_id upstream downstream',
 net.nodes.filter(n=>n.down).map(n=>[route(n),n.id,n.down.id]))
csv('assets','asset_type relative_storage display_height_m description',assets.map(a=>[a.type,a.storage,a.design,a.note]))
csv('materials','material name build_points_s clear_points_s exponent description',
 Object.entries(materials).map(([k,m])=>[k,m.label,m.build,m.clear,m.power,m.note]))
csv('water_modes','water_mode name',Object.entries(waterModes))
csv('replay','station_id elapsed_s gap_cm depth_cm flow_lpm gas_adc temp_c humidity_pct',
 old.flatMap(n=>n.rows.map(r=>[n.id,r.t,r.gap,r.depth,r.flow,r.gas,r.temp,r.rh])))
writeFileSync(join(out,'stations.geojson'),JSON.stringify({type:'FeatureCollection',features:net.nodes.map(n=>({
 type:'Feature',id:n.id,geometry:{type:'Point',coordinates:xy(n).reverse()},
 properties:{station_id:n.id,route_id:route(n),district:n.district,location:n.name,asset_type:n.asset.type,provenance:'illustrative'}
}))},null,2)+'\n')
const output=openSync(join(out,'telemetry.csv'),'w')
const emit=s=>{const bytes=Buffer.from(s);let i=0;while(i<bytes.length)i+=writeSync(output,bytes,i,bytes.length-i)}
emit(line('station_id elapsed_s depth_cm gap_cm inflow_lpm flow_lpm discharge_lpm tail_depth_cm rain_mm_h spill_lpm blockage_pct gas_adc temp_c humidity_pct material water_mode link_ok echo_ok alert_block alert_level alert_spill alert_offline alert_echo alert_gas source'.split(' ')))
const events=[],actions=[]
net.notify=net.onRecovery=e=>events.push([e.id,e.t,e.tag,e.name,net.nodes[e.index].last.depth,e.body])
const set=(n,key,val)=>{if(n[key]!==val){actions.push([n.id,net.t+1,key,typeof val==='boolean'?+val:val]);n[key]=val}}
const tags=['block','level','spill','offline','echo','gas']
for(let t=1;t<=600;t++){
 for(const n of net.nodes){
  // One controlled obstruction per station, sequentially along each illustrative route.
  const phase=t-(25+82*n.position+(n.zoneIndex%5)*2)
  const fault=(n.index%4)
  if(phase===0||phase===43){
   const target=phase===0?100:0
   actions.push([n.id,t,'target',target]);net.setBlock(n,target)
  }
  set(n,'rain',phase>=0&&phase<43?95:t>=460&&t<488?65:12)
  set(n,'water',Object.keys(waterModes)[(n.zoneIndex+Math.floor((t-1)/150))%4])
  set(n,'echo',!(fault===0&&t>=510&&t<525))
  set(n,'link',!(fault===1&&t>=510&&t<550))
  set(n,'gasTest',fault===2&&t>=525&&t<544)
 }
 net.step()
 emit(net.nodes.map(n=>{
  const r=n.last
  return line([n.id,t,r.depth,r.gap,r.inflow,r.flow,r.exit,r.tail,r.rain,r.spill,r.block,r.gas,r.temp,r.rh,
   r.material,r.water,+n.link,+(n.echo&&n.link),...tags.map(k=>Number(!!n.cases[k])),'synthetic'])
 }).join(''))
}
closeSync(output)
csv('events','station_id elapsed_s event_type event_name depth_cm evidence',events)
csv('controls','station_id elapsed_s parameter value',actions)
console.log('Exported 180 sites, 600 s, '+events.length+' event transitions.')
