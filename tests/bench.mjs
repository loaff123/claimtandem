import assert from 'node:assert/strict'
import os from 'node:os'
import { solve, evaluate, replay } from '../engine.mjs'
import { examples } from '../examples.mjs'
console.log(process.version, os.platform(), os.arch(), os.cpus()[0].model)
const policies = ['adaptive', 'always', 'myopic']
for (const x of [
  examples[0],
  ...[14, 5].map((level) => ({ ...examples[0], level, renewals: 6, damage: 750 })),
]) {
  const started = performance.now()
  const r = solve(x)
  const elapsed = performance.now() - started
  assert(elapsed < 2000)
  assert.equal(
    r.distribution.reduce((a, b) => a + BigInt(b.weight), 0n),
    BigInt(r.total),
  )
  for (const [name, i] of [
    ['low', 0],
    ['high', -1],
  ])
    assert.equal(replay(x, r.paths[name]).at(-1).delta, r.distribution.at(i).delta)
  console.log(
    'level',
    x.level,
    'quarters',
    r.paths.low.length,
    'bins',
    r.distribution.length,
    'peak states',
    r.peak,
    'edges',
    r.edges,
    'paired solve ms',
    elapsed.toFixed(3),
  )
  const timings = policies.map(() => [])
  for (let i = 0; i < 33; i++)
    for (let j = 0; j < 3; j++) {
      const k = (i + j) % 3,
        key = policies[k]
      const start = performance.now()
      const ev = evaluate(x, key)
      const ms = performance.now() - start
      if (i >= 3) timings[k].push(ms)
      assert.equal(ev.total, r.total)
      assert.equal(ev.numerator, r.numerators[key === 'adaptive' ? r.decision : key])
    }
  for (const [i, key] of policies.entries()) {
    let times = timings[i].sort((a, b) => a - b)
    console.log(
      key,
      evaluate(x, key).expected.toFixed(5),
      'scalar median ms',
      ((times[14] + times[15]) / 2).toFixed(4),
    )
  }
}
console.log('peak RSS KiB', process.resourceUsage().maxRSS)
assert(process.resourceUsage().maxRSS < 524288)
