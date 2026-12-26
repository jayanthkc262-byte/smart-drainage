import {readFileSync,writeFileSync,cpSync,mkdirSync,existsSync} from 'node:fs'
import vm from 'node:vm'
const src=existsSync('client/index.html')?'client':'../DrainWatch'
const read=s=>readFileSync(s,'utf8')
const names=vm.runInNewContext(read(src+'/hydraulics.js')+'\nnew Network(14,100).nodes.map(n=>n.id+" · "+(n.zoneIndex<6?"":n.district+" · ")+n.name)')
const page=read(src+'/index.html')
const server='const locations='+JSON.stringify(names)+'\nconst homePage='+JSON.stringify(page)+'\n'+read('worker/push.mjs')+'\n'+read('worker/routes.mjs')
mkdirSync('dist/server',{recursive:true})
cpSync(src,'dist/client',{recursive:true})
writeFileSync('dist/server/index.js',server)
if(existsSync('.openai/hosting.json')){
 mkdirSync('dist/.openai',{recursive:true})
 cpSync('.openai/hosting.json','dist/.openai/hosting.json')
}
console.log('Built mobile relay and dashboard for '+names.length+' stations.')
// Offline validation uses the binding name only. No published project ID is included.
if(!existsSync('.openai/hosting.json')){
 mkdirSync('dist/.openai',{recursive:true})
 writeFileSync('dist/.openai/hosting.json',JSON.stringify({d1:'DB',r2:null}))
}
