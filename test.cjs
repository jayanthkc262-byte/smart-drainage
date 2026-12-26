'use strict'
const {execFileSync} = require('node:child_process')
const path = require('node:path')
const suites = ['integrity','legacy','demo','live','map','street','debris','usb','forecast','evaluation']
for (const suite of suites) {
  console.log('\nRunning '+suite)
  execFileSync(process.execPath, ['--unhandled-rejections=strict',path.join(__dirname,'tests',suite+'.cjs')],
    {cwd:__dirname,stdio:'inherit'})
}
console.log('\nAll '+suites.length+' public checks passed.')
