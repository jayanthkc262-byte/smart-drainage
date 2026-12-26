const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path')
const read=f=>fs.readFileSync(path.resolve(__dirname,'../DrainWatch/',f),'utf8')
let time=0,paintCount=0
const noop=()=>{},context=new Proxy({
 createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
 clearRect:()=>{paintCount++}
},{get:(o,k)=>o[k]??noop})
const env=vm.createContext({pref:noop,matchMedia:()=>({matches:false}),performance:{now:()=>time},document:{hidden:false},
 devicePixelRatio:1,Path2D:class{},canvas:{getContext:()=>context,clientWidth:830},assert,
 $$:()=>[],ico:()=>'',button:()=>'',stage:()=>'<canvas id="flow"></canvas>'})
for(const file of ['hydraulics.js','street.js','project.js'])vm.runInContext(read(file),env)
vm.runInContext(`
const paintStreet=cityTraffic(canvas)
assert.equal(partList.length,6)
const html=projectPage()
assert(html.includes('Components used'))
assert(html.includes('id="projectFlow"'))
for(const [key,name] of partList){assert(html.includes(name));assert(partArt(key).includes('<svg'))}
paintStreet()`,env)
for(let i=0;i<230;i++){time+=100;vm.runInContext('paintStreet()',env)}
assert.equal(paintCount,231)
vm.runInContext('toggleTraffic()',env)
time+=5000
vm.runInContext('paintStreet()',env)
assert.equal(paintCount,231)
vm.runInContext('toggleTraffic()',env)
time+=100
vm.runInContext('paintStreet()',env)
assert.equal(paintCount,232)
console.log('PASS street rendering logic with mocked canvas, two household cycles, motion pause/resume and six illustrated components')
