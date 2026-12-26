// Time the unmodified JavaScript predictor, excluding CSV parsing and window assembly.
'use strict'
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const assert = require('node:assert/strict')
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8')
const predict = vm.runInNewContext(read('DrainWatch/model.js')+'\npredict')
const runs = new Map()
for (const row of read('datasets/ml_samples.csv').trim().split(/\r?\n/).slice(1)) {
  const [split, seed, , sec, , flow, gap] = row.split(',')
  if (split !== 'test') continue
  if (!runs.has(seed)) runs.set(seed, [])
  const samples = runs.get(seed)
  assert.equal(Number(sec), samples.length * 5)
  samples.push({ flow: Number(flow), gap: gap === '' ? null : Number(gap) })
}
const windows = [...runs.values()].flatMap(samples =>
  samples.slice(2).map((_, i) => samples.slice(i, i+3)))
assert.equal(windows.length, 2880)
function scoreAll() {
  let sum = 0
  for (const window of windows) sum += predict(window)
  return sum
}
const expected = scoreAll()
assert(Number.isFinite(expected) && expected > 0 && expected <= windows.length)
const timings = []
for (let pass=0; pass<21; pass++) {
  const start = process.hrtime.bigint()
  const result = scoreAll()
  const nanos = Number(process.hrtime.bigint() - start)
  assert.equal(result, expected)
  timings.push(nanos / windows.length / 1000)
}
timings.sort((a,b) => a-b)
console.log('Node',process.version,process.platform,process.arch)
console.log('Median of 21 batch means (2,880 predictions per batch):', timings[10].toFixed(3), 'microseconds/prediction')
