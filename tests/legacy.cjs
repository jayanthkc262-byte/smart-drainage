'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = fs.readFileSync('demo.html','utf8').match(/<script>([^]*?)<\/script>/)[1]
const elements = {gap:{value:32},flow:{value:9},water:{style:{}},cm:{},rate:{},status:{}}
const document = {getElementById:id=>elements[id], addEventListener:(name,fn)=>{document[name]=fn}}
vm.runInNewContext(source,{document})
assert.equal(elements.status.textContent,'Normal scenario')
for(const [gap,flow,label] of [[10,2,'Low flow alone is inconclusive'], [9,3,'High water level'], [9,2,'Possible restriction'], [10,3,'Normal scenario']]){
  elements.gap.value=gap
  elements.flow.value=flow
  document.input()
  assert.equal(elements.status.textContent,label)
  assert.equal(elements.water.style.height,(100-2*gap)+'%')
}
console.log('PASS retained scenario lab and independent clearance and flow thresholds')
