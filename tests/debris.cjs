const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict')
const read=f=>fs.readFileSync(path.join(__dirname,'../DrainWatch/',f),'utf8')
const noop=()=>{},canvas=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop})
const ctx=vm.createContext({console,assert,Intl,projectName:'Drainage test',Path2D:class{},canvas})
for(const f of ['hydraulics.js','exports.js','debris.js','assistant.js'])vm.runInContext(read(f),ctx)
vm.runInContext(read('monitor.js').split('\n').filter(s=>s.startsWith('const siteName=')||s.startsWith('const chooseLabel=')).join('\n'),ctx)
vm.runInContext(`
const net=new Network(1023,1733788000)
net.auto=false
const base=net.volume
const n=net.nodes[3]
assert.equal(n.material,'plastic')
assert.equal(n.water,'runoff')
assert.equal(net.nodes[0].material,'silt')
assert.equal(net.nodes[1].material,'tyre')
assert.equal(net.nodes[2].material,'rubble')
assert.equal(net.nodes[5].material,'timber')
assert(net.lines.every(route=>new Set(route.map(s=>s.material)).size===5))
assert.equal(new Set(net.lines.map(line=>line.map(s=>s.material).join())).size,36)
assert.equal(new Set(net.nodes.map(s=>s.material)).size,7)
assert(!net.setScenario(n,'material','unknown'))
assert(!net.setScenario(n,'power','silt'))
const draw=createDebris(canvas)
const advance=t=>{for(let j=0;j<t;j++)net.step()}
const record=[]
for(const [k,item] of Object.entries(materials)){
 assert(net.setScenario(n,'material',k))
 for(const [mode,label] of Object.entries(waterModes)){
   assert(net.setScenario(n,'water',mode));advance(1)
   assert.equal(waterPalette(n).length,9)
   assert(csvData(net,n,'csv').includes(label))
   for(const frac of [0,.2,.5,1])draw(495,95,350,frac,n,6,40,false)
 }
 net.setBlock(n,100);let t=0
 while(n.block<100&&t<26){advance(1);t++}
 assert.equal(n.block,100);assert.equal(n.flow,0)
 const closed=t
 advance(40);assert(n.cases.level)
 assert(underTolerance())
 const report=reportPDF(snapshot(net,n))
 assert(report.includes(item.label))
 assert(csvData(net,n,'csv').includes(item.label))
 assert(analyse('What is blocking DN-04?',n).text.includes(item.label))
 net.setBlock(n,0);t=0
 while(n.block>0&&t<20){advance(1);t++}
 assert.equal(n.block,0)
 advance(40)
 assert(n.flow>0&&!n.cases.block&&!n.cases.level)
 assert(underTolerance())
 record.push([k,closed,t])
}
function underTolerance(){return Math.abs(net.volume-(base+net.totalIn-net.totalOut-net.totalSpill))<1e-7}
assert.equal(new Set(record.map(r=>r[1])).size,7)
console.log(record)
console.log('PASS 36 route presets, 7 materials, 4 water palettes, render paths, alert, clearance, water balance, AI and exports')
`,ctx)
