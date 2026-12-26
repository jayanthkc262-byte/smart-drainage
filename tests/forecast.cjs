'use strict'
const vm = require('node:vm')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const context = vm.createContext({assert, paths:{}})
for (const module of ['model','hydraulics','operations']) {
  vm.runInContext(fs.readFileSync('DrainWatch/'+module+'.js','utf8'), context)
}
vm.runInContext(`
const net=new Network(234,1733802763)
net.auto=false
const site=net.nodes[3]
assert.equal(riskClass(site,estimate(site,45)),'ok')
net.setBlock(site,40)
for (let i=0;i<8;i++) net.step()
assert.equal(site.block,40)
assert(site.flow>0 && !site.cases.block)
net.setBlock(site,100)
for (let i=0;i<20;i++) net.step()
assert.equal(site.flow,0)
assert(site.cases.block)
for (let i=0;i<65;i++) net.step()
assert(site.cases.spill && site.cases.level)
assert.equal(riskClass(site,estimate(site,45)),'bad')
function series(start,delta) {
 const rows=Array.from({length:11},(_,i)=>({t:i,depth:start+i*delta,gap:50-start-i*delta,flow:1,inflow:9}))
 return {rows,last:rows.at(-1),cases:{},echo:true,link:true}
}
const n=series(30,0.5)
assert.equal(estimate(n,45).limit,20)
assert.equal(estimate(n,45).full,30)
assert.equal(riskClass(n,estimate(n,45)),'warn')
assert.equal(estimate(series(10,0.1),45).limit,null)
assert.equal(estimate(series(30,-0.5),45).limit,null)
n.rows[2].t=1
assert.equal(estimate(n,45).limit,null)
n.rows[2].t=2
n.last.depth=null
assert.equal(estimate(n,45).score,null)
assert.equal(riskClass(n,estimate(n,45)),'dim')
`, context)
console.log('PASS partial and severe obstruction, overflow, risk classes and forecast suppression')
