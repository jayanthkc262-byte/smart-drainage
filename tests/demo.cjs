const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path')
const ctx=vm.createContext({assert,console})
for(const f of ['data','model','level','insights','reports']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../DrainWatch/'+(f==='model'?'':'replay/')+f+'.js'),'utf8'),ctx)
}
vm.runInContext(`
const check=(t,ack=null)=>analyze(nodes[3],t,ack)
assert.equal(scenario.length,15)
assert.equal(check(30).active,false)
assert.equal(check(35).active,true)
assert.equal(check(35,35).acknowledged,true)
assert.ok(!check(34,35).acknowledged)
assert.equal(check(40).level.hit.depth,46)
assert.equal(check(45).level.hit.depth,46)
assert.equal(check(45).last.depth,null)
assert.equal(check(50).level.hit,null)
assert.equal(check(55).recovered,55)
assert.equal(check(94).off,false)
assert.equal(check(95).off,true)
assert.equal(check(115).off,false)
assert.equal(check(115).events.filter(e=>e.name==='Communication lost').length,1)
assert.ok(check(35).score>=0&&check(35).score<=1)
assert.equal(check(45).score,null)
assert.ok(answer('why did DN-04 alert?',nodes.map(n=>analyze(n,45)),check(45)).includes('9 cm'))
assert.ok(answer('before recovery',[],check(115)).includes('00:45'))
assert.ok(reportCSV(check(115,35)).includes('Acknowledged'))
assert.ok(reportPDF(check(115,35)).includes('Communication lost'))
maxDepth=46
assert.ok(check(40).level.hit)
maxDepth=47
assert.ok(!check(40).level.hit)
maxDepth=45
`,ctx)
if(process.argv[2]){
 for(const [ext,fn] of [['pdf','reportPDF'],['csv','reportCSV']]){
  fs.writeFileSync(path.join(process.argv[2],'replay.'+ext),vm.runInContext(fn+'(check(115,35))',ctx))
 }
}
vm.runInContext(`
let hint={textContent:''},b={textContent:''}
function pref(){return 'no'}
function $(){return hint}
const location={protocol:'https:'},window={Notification:true},Notification={requestPermission:async()=> 'denied',permission:'denied'}
enableBrowser(b).then(()=>{assert.match(hint.textContent,/blocked/);console.log('PASS replay, threshold, recovery, assistant, reports and denied permission mock')})
`,ctx)
