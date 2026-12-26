// Re-run the public browser scorer directly on the held-out synthetic runs.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8')
const score = vm.runInNewContext(read('DrainWatch/model.js') + '\npredict')
const lines = read('datasets/ml_samples.csv').trimEnd().split(/\r?\n/)
assert.equal(lines.shift(), 'split,run_seed,scenario,sample_s,onset_s,flow_lpm,gap_cm')
const kinds = ['normal','dry','surge','bias','noisy','dropout','restriction','slow','pump_stop']
const runs = new Map()
for (const line of lines) {
  const cells = line.split(',')
  assert.equal(cells.length, 7)
  const [split, id, kind, time, onset, rate, distance] = cells
  if (split === 'train') continue
  assert.equal(split, 'test')
  assert.match(id, /^9\d\d\d$/)
  const seed = Number(id)
  assert(seed >= 9000 && seed <= 9179)
  assert.equal(kind, kinds[seed % 9])
  assert(['20','25','30','35','40'].includes(onset))
  if (!runs.has(seed)) runs.set(seed, {kind, start:Number(onset), rows:[]})
  const run = runs.get(seed)
  assert.equal(run.start, Number(onset))
  assert.equal(time, String(5 * run.rows.length))
  const flow = Number(rate), gap = distance === '' ? null : Number(distance)
  assert(rate.trim() && Number.isFinite(flow) && flow >= 0)
  assert(gap === null || (Number.isFinite(gap) && gap > 0 && gap <= 50))
  run.rows.push({flow, gap})
}
assert.equal(runs.size, 180)

const counts = () => ({tp:0, fp:0, tn:0, fn:0, delays:[]})
function classify(c, actual, predicted, delay, seen) {
  c[actual ? (predicted ? 'tp' : 'fn') : (predicted ? 'fp' : 'tn')]++
  if (!seen && actual && predicted) c.delays.push(delay)
  return seen || (actual && predicted)
}
function summary(c) {
  const pct = (n,d) => d ? (100*n/d).toFixed(2)+'%' : 'n/a'
  return {
    TP:c.tp, FP:c.fp, TN:c.tn, FN:c.fn,
    precision:pct(c.tp, c.tp+c.fp), recall:pct(c.tp, c.tp+c.fn),
    detectedRuns:c.delays.length,
    delaySeconds:c.delays.length ? (c.delays.reduce((a,b)=>a+b,0)/c.delays.length).toFixed(3) : 'n/a'
  }
}
const forest = counts(), baseline = counts(), byKind = Object.fromEntries(kinds.map(k=>[k,counts()]))
for (const {rows, kind, start} of runs.values()) {
  assert.equal(rows.length, 18)
  let detected = false, matched = false
  for (let i=2; i<rows.length; i++) {
    const w = rows.slice(i-2,i+1), delay = 5*i-start
    const actual = (kind==='restriction' || kind==='slow') && delay >= 0
    const risk = score(w)
    assert(Number.isFinite(risk) && risk>=0 && risk<=1)
    const simple = w.every(r=>r.gap!==null && r.flow<=1) && w[0].gap-w[2].gap>=5
    classify(byKind[kind],actual,risk>=0.5,delay,detected)
    detected = classify(forest,actual,risk>=0.5,delay,detected)
    matched = classify(baseline,actual,simple,delay,matched)
  }
}
const report = {forest:summary(forest), baseline:summary(baseline)}
if (require.main===module) {
  console.log('Held-out simulation | 180 runs | 2,880 overlapping windows')
  console.table(report)
  console.log('Forest by scenario')
  console.table(Object.fromEntries(kinds.map(k=>[k,summary(byKind[k])])))
}
module.exports = report
