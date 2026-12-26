'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const read = file => fs.readFileSync(file,'utf8')
const app = 'DrainWatch'
function local(file, ref) {
  if (/^(#|https?:|mailto:|data:)/.test(ref)) return
  const target = path.resolve(path.dirname(file),ref.split(/[?#]/)[0])
  assert(target.startsWith(process.cwd()+path.sep), 'Reference leaves repository')
  assert(fs.statSync(target).isFile() || fs.statSync(target).isDirectory(),ref)
}
for (const file of ['index.html','demo.html',app+'/index.html',app+'/replay/index.html',app+'/device.html']) {
  for (const [,ref] of read(file).matchAll(/(?:href|src)="([^"]+)"/g)) local(file,ref)
}
assert(read('index.html').includes('./DrainWatch/'))
for (const file of fs.globSync('**/*.md', {exclude:['**/node_modules/**','**/.venv/**','**/venv/**','**/.pio/**','**/dist/**','**/var/**']})) {
  for (const [,ref] of read(file).matchAll(/\]\(([^)]+)\)/g)) local(file,ref)
}
for (const file of fs.readdirSync(app,{recursive:true})) {
  const full = path.join(app,file)
  if (file.endsWith('.js')) new vm.Script(read(full),{filename:full})
  if (file.endsWith('.css')) {
    for (const [,ref] of read(full).matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) local(full,ref)
  }
}
for (const icon of JSON.parse(read(app+'/app.webmanifest')).icons) local(app+'/index.html', icon.src)
const context = vm.createContext({})
for (const file of ['hydraulics','map-data']) vm.runInContext(read(app+'/'+file+'.js'),context)
const {stations, catalog} = vm.runInContext(`({
 stations:new Network(33,1733802763).nodes.map(n=>[
   n.id,n.district,'R'+String(n.zoneIndex+1).padStart(2,'0'),n.name,n.asset.type,n.position+1,
   ...mapPosition(n),n.material,n.water,50,45,'illustrative'
 ]), catalog:Object.entries(materials).map(([k,v])=>[k,v.label,v.build,v.clear,v.power,v.note])
})`,context)
const rows = file => read('datasets/'+file+'.csv').trim().split(/\r?\n/).slice(1).map(s=>s.split(','))
const exported = rows('stations')
assert.equal(exported.length,180)
stations.forEach((fields,i)=>{
  assert.equal(exported[i].length,fields.length)
  fields.forEach((v,j)=>{
    if (j===6 || j===7) assert(Math.abs(Number(exported[i][j])-v)<0.00001,fields[0])
    else assert.equal(exported[i][j],String(v),fields[0]+' column '+j)
  })
})
const debris = rows('materials')
assert.equal(debris.length,7)
catalog.forEach((fields,i)=>assert.equal(debris[i].join(','),fields.join(',')))
console.log('PASS source syntax, relative links, icons, station register and debris parameters')
