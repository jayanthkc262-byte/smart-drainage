'use strict'
const assert = require('node:assert/strict')
const result = require('../research/evaluate.cjs')
assert.deepEqual(result.forest, {
  TP:433, FP:78, TN:2311, FN:58, precision:'84.74%', recall:'88.19%', detectedRuns:40, delaySeconds:'2.125'
})
assert.deepEqual(result.baseline, {
  TP:48, FP:6, TN:2383, FN:443, precision:'88.89%', recall:'9.78%', detectedRuns:17, delaySeconds:'21.765'
})
console.log('PASS held-out model and baseline counts, detection delays and window metrics')
