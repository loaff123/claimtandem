import assert from 'node:assert/strict'
import { solve, replay, evaluate, percentile } from '../engine.mjs'
import { examples } from '../examples.mjs'
const [x, dry, tie] = examples
const r = solve(x)
assert.equal(r.decision, 'pay')
assert.equal(r.mean.toFixed(2), '180.68')
assert.equal(r.cheaper.toFixed(6), '0.634665')
assert.equal(r.extra.toFixed(2), '523.27')
assert.equal(r.saving.toFixed(2), '13.65')
assert(Math.abs(r.dearer * r.extra - r.cheaper * r.saving - r.mean) < 1e-10)
assert.equal(r.distribution.length, 628)
assert(r.pay < r.myopic && r.myopic < r.always)
const noLoss = solve(dry)
assert.equal(noLoss.mean, -10)
assert.equal(noLoss.dearer, 0)
assert.equal(noLoss.extra, 0)
assert.deepEqual(
  replay(dry, noLoss.paths.mode)
    .filter((row) => row.quarter === 1)
    .map((row) => [row.payLevel, row.claimLevel]),
  [
    [9, 9],
    [10, 6],
    [11, 7],
    [12, 8],
    [13, 9],
    [14, 10],
  ],
)
assert.equal(solve(tie).decision, 'tie')
assert.equal(solve({ ...tie, damage: 381 }).decision, 'claim')
assert.equal(solve({ ...tie, damage: 379 }).decision, 'pay')
const zero = solve({ ...x, damage: 200 })
assert.equal(zero.equal, 1)
assert.equal(zero.decision, 'pay')
assert.equal(zero.saving, 0)
assert.equal(solve({ ...x, claims: 3 }).mean, -910)
const high = replay(x, r.paths.high)
assert(high.slice(1).some((v) => v.payAction !== v.claimAction))
assert.equal(high.at(-1).delta, 2080)
for (const row of r.curve) {
  const a = solve({ ...x, renewals: row.renewals })
  assert.equal(a.mean, row.mean)
  assert.equal(a.penalty, row.penalty)
}
const scaled = solve({ ...x, losses: x.losses.map(([d, w]) => [d, w * 10]) })
assert.equal(scaled.decision, r.decision)
assert.deepEqual(
  scaled.distribution.map((v) => BigInt(v.weight)),
  r.distribution.map((v) => BigInt(v.weight) * 10n ** 23n),
)
const bad = [
  null,
  {},
  [],
  { ...x, extra: 1 },
  ...Object.entries({ level: 0, claims: 4, damage: -1, base: 41, left: 4, renewals: 7, excess: NaN }).map(
    ([k, v]) => ({ ...x, [k]: v }),
  ),
  ...[
    [],
    null,
    [[0]],
    [[2, 1]],
    [
      [0, 1],
      [0, 1],
    ],
    [[0, 0]],
    [
      [0, 1],
      [2, 1001],
    ],
    [
      [0, 1],
      [2.5, 1],
    ],
    [
      [0, 1],
      [9, 2],
      [8, 1],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
    ],
  ].map((losses) => ({ ...x, losses })),
]
for (const sample of bad) assert.throws(() => solve(sample))
assert.throws(() => replay(x, []))
assert.throws(() => replay(x, r.paths.high.with(0, 10)))
assert.throws(() => evaluate(x, 'other'))
assert.throws(
  () =>
    solve({
      ...x,
      level: 10,
      renewals: 6,
      base: 1240,
      losses: [
        [0, 90],
        [413, 5],
        [937, 3],
        [3121, 2],
      ],
    }),
  /State limit/,
)
console.log(
  'Default reversal, dry path, tie, saturation, scaling, all horizons, state budget and',
  bad.length,
  'invalid scenarios passed',
)
const rare = solve({
  ...x,
  level: 14,
  renewals: 6,
  damage: 1300,
  losses: [
    [0, 1000],
    [700, 1],
  ],
})
assert(rare.dearer > 0 && rare.dearer < 1e-16 && rare.cheaper < 1)
assert(rare.distribution.every((b) => b.prob < 1))
for (let p = 0; p <= 100; p++) {
  const i = percentile(r, p)
  const prior = r.distribution.slice(0, i).reduce((a, v) => a + BigInt(v.weight), 0n)
  const goal = BigInt(p) * BigInt(r.total)
  assert(i === 0 || prior * 100n < goal)
  assert((prior + BigInt(r.distribution[i].weight)) * 100n >= goal)
}
for (const bin of r.distribution) {
  const path = Array.from(bin.code, (k) => x.losses[k][0])
  assert.equal(replay(x, path).at(-1).delta, bin.delta)
}
console.log('Rare probability, 101 percentile ranks and 628 individual witnesses verified')
