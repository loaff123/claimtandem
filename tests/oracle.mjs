import assert from 'node:assert/strict'
import { solve, replay, tariff } from '../engine.mjs'

// Independently transcribed by column, from high class to low.
// Dellaert, Frenk & van Rijsoort (1993), p. 226, Table 1.
// https://repub.eur.nl/pub/11669/Optimal_claim_behaviour_Vehicle.pdf#page=2
const rate = [30, 32.5, 35, 37.5, 40, 45, 50, 55, 60, 70, 80, 90, 100, 120]
const change = [
  [14, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2],
  [9, 8, 8, 7, 7, 6, 5, 4, 3, 2, 1, 1, 1, 1],
  [5, 4, 4, 3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
]
assert.deepEqual(tariff, rate.map((r, i) => [r, ...change.map((col) => col[i])]).reverse())
const next = (level, claims) => change[Math.min(claims, 3)][14 - level]
const premium = (level, base) => (rate[14 - level] * base) / 100

// Keep each shock sequence in lexicographic order. At each decision node,
// build both remaining trees before choosing by their weighted leaf sums.
// No state caching, recombination or use of the production policy table.
function enumerate(input, forced) {
  const { damage, left, renewals, excess, base, losses } = input
  const end = left + 4 * renewals
  function visit(i, level, claims, spent, weight, loss, take) {
    let cost = spent + (take ? excess : loss)
    const count = claims + Number(take)
    if (i === end) return { sum: BigInt(cost) * weight, leaves: [{ weight, cost }] }
    let newLevel = level,
      n = count
    if ((end - i) % 4 === 0) {
      newLevel = next(level, count)
      n = 0
      cost += premium(newLevel, base)
    }
    const leaves = []
    let sum = 0n
    for (const [x, w] of losses) {
      const mass = weight * BigInt(w)
      let branch = visit(i + 1, newLevel, n, cost, mass, x, false)
      if (x > excess) {
        const alt = visit(i + 1, newLevel, n, cost, mass, x, true)
        if (alt.sum < branch.sum) branch = alt
      }
      sum += branch.sum
      leaves.push(...branch.leaves)
    }
    return { sum, leaves }
  }
  return visit(0, input.level, input.claims, 0, 1n, damage, forced && damage > excess)
}

// Run the two fixed rules forward on every sequence, including today's choice.
function rule(input, oneYear) {
  const { damage, left, renewals, excess, base, losses } = input
  let sum = 0n
  function step(i, level, claims, spent, loss, mass) {
    const near = premium(next(level, claims), base)
    const extra = oneYear && i < left + 4 * renewals - 3 ? premium(next(level, claims + 1), base) - near : 0
    const take = loss - excess > extra
    claims += Number(take)
    spent += take ? excess : loss
    if (i === left + 4 * renewals) {
      sum += mass * BigInt(spent)
      return
    }
    if (i % 4 === left) {
      level = next(level, claims)
      spent += premium(level, base)
      claims = 0
    }
    for (const [x, w] of losses) step(i + 1, level, claims, spent, x, mass * BigInt(w))
  }
  step(0, input.level, input.claims, 0, damage, 1n)
  return sum
}

function joint(pay, claim, independent = false) {
  const histogram = new Map()
  for (const [i, a] of pay.leaves.entries()) {
    for (const b of independent ? claim.leaves : [claim.leaves[i]]) {
      if (!independent) assert.equal(a.weight, b.weight)
      const d = b.cost - a.cost
      const mass = independent ? a.weight * b.weight : a.weight
      histogram.set(d, (histogram.get(d) ?? 0n) + mass)
    }
  }
  return [...histogram].sort(([x], [y]) => x - y)
}
function close(a, b, field) {
  assert(
    typeof a === 'number' && Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)),
    field + ' ' + a + ' vs ' + b,
  )
}

const seed = 20261229
let state = seed
function random(n) {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0
  return Math.floor((state * n) / 4294967296)
}
const fixture = {
  level: 14,
  claims: 0,
  left: 1,
  renewals: 0,
  base: 1200,
  excess: 200,
  damage: 300,
  losses: [
    [0, 1],
    [400, 1],
  ],
}
// Different paths have the same marginal means. Independent shocks create
// a spurious chance that the claim arm costs more (1/4 instead of zero).
const p = enumerate(fixture, false),
  c = enumerate(fixture, true)
const broken = joint(p, c, true)
assert.deepEqual(broken, [
  [-300, 1n],
  [-100, 2n],
  [100, 1n],
])
assert.deepEqual(joint(p, c), [[-100, 2n]])
assert.equal(
  broken.reduce((s, [d, w]) => s + BigInt(d) * w, 0n),
  2n * (c.sum - p.sum),
)
const wrong = broken.map(([delta, w]) => [delta, Number(w) / 4])
assert.throws(
  () =>
    assert.deepEqual(
      solve(fixture).distribution.map((r) => [r.delta, r.prob]),
      wrong,
    ),
  assert.AssertionError,
)

const cases = [
  fixture,
  { ...fixture, left: 0, renewals: 1, damage: 380 },
  {
    ...fixture,
    renewals: 1,
    damage: 0,
    losses: [
      [0, 1],
      [380, 1],
    ],
  },
  { ...fixture, left: 3, renewals: 1, level: 1, damage: 5000 },
  { ...fixture, claims: 3, renewals: 2, damage: 5000 },
  { ...fixture, left: 3, renewals: 6, base: 40000, damage: 100000, losses: [[0, 1000]] },
]
for (let i = 0; i < 180; i++) {
  const renewals = i % 3
  const left = random(renewals === 2 ? 2 : 4)
  const count = renewals === 2 ? 2 : 2 + random(renewals === 1 ? 2 : 3)
  const losses = Array.from({ length: count }, (_, j) => [j ? j * 500 - random(450) : 0, 1 + random(1000)])
  cases.push({
    level: 1 + random(14),
    claims: random(4),
    left,
    renewals,
    base: 40 * (1 + random(80)),
    excess: random(301),
    damage: random(2001),
    losses,
  })
}

let sequences = 0,
  ties = 0,
  alwaysTies = 0,
  myopicTies = 0
function check(input) {
  const pay = enumerate(input, false),
    claim = enumerate(input, true)
  sequences += pay.leaves.length
  const bins = joint(pay, claim)
  const total = pay.leaves.reduce((s, l) => s + l.weight, 0n)
  const average = (x) => Number(x) / Number(total)
  const report = solve(input)
  assert.equal(report.total, String(total))
  assert.deepEqual(
    report.distribution.map((r) => [r.delta, r.weight]),
    bins.map(([d, w]) => [d, String(w)]),
  )
  const prob = [0n, 0n, 0n]
  bins.forEach(([d, w], i) => {
    prob[Math.sign(d) + 1] += w
    close(report.distribution[i].prob, average(w), 'bin')
  })
  const benefit = Math.max(0, input.damage - input.excess)
  const decision = !benefit || pay.sum < claim.sum ? 'pay' : claim.sum < pay.sum ? 'claim' : 'tie'
  assert.equal(report.decision, decision)
  ties += Number(decision === 'tie')
  const optimal = pay.sum < claim.sum ? pay.sum : claim.sum
  const always = rule(input, false),
    myopic = rule(input, true)
  assert.deepEqual(report.numerators, {
    pay: String(pay.sum),
    claim: String(claim.sum),
    always: String(always),
    myopic: String(myopic),
  })
  for (const bin of report.distribution) {
    const idx = Array.from(bin.code).reduce((n, d) => n * input.losses.length + Number(d), 0)
    assert.equal(bin.code.length, input.left + 4 * input.renewals)
    assert.equal(claim.leaves[idx].cost - pay.leaves[idx].cost, bin.delta)
  }
  assert(always >= optimal && myopic >= optimal)
  alwaysTies += Number(always === optimal)
  myopicTies += Number(myopic === optimal)
  const expected = {
    cheaper: prob[0],
    equal: prob[1],
    dearer: prob[2],
    always,
    myopic,
    pay: pay.sum,
    claim: claim.sum,
    mean: claim.sum - pay.sum,
    penalty: claim.sum - pay.sum + total * BigInt(benefit),
  }
  for (const [key, value] of Object.entries(expected)) close(report[key], average(value), key)
  assert.equal(report.benefit, benefit)
  for (const key of ['low', 'high', 'mode']) {
    const path = report.paths[key]
    assert.equal(path.length, input.left + 4 * input.renewals)
    let index = 0
    for (const x of path) {
      const j = input.losses.findIndex(([y]) => x === y)
      assert(j >= 0)
      index = index * input.losses.length + j
    }
    const a = pay.leaves[index].cost,
      b = claim.leaves[index].cost
    const last = replay(input, path).at(-1)
    assert.equal(last.payCost, a)
    assert.equal(last.claimCost, b)
    assert.equal(last.delta, b - a)
    if (key === 'mode') {
      const mass = bins.find(([d]) => d === b - a)[1]
      assert(bins.every(([, w]) => w <= mass))
    } else assert.equal(b - a, bins.at(key === 'low' ? 0 : -1)[0])
  }
}
for (const [i, x] of cases.entries()) {
  try {
    check(x)
  } catch (e) {
    console.error('Oracle case', i, JSON.stringify(x))
    throw e
  }
}
assert(ties > 0)
console.log({
  seed,
  cases: cases.length,
  sequences,
  ties,
  alwaysTies,
  myopicTies,
  spuriousLossProbability: 0.25,
})
