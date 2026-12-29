// Table 1, Dellaert, Frenk & van Rijsoort (1993), p. 226.
// Indexed from class 1. Columns give percent and next class at 0, 1, 2, 3+ claims.
export const tariff = Object.freeze(
  [
    [120, 2, 1, 1, 1],
    [100, 3, 1, 1, 1],
    [90, 4, 1, 1, 1],
    [80, 5, 1, 1, 1],
    [70, 6, 2, 1, 1],
    [60, 7, 3, 1, 1],
    [55, 8, 4, 1, 1],
    [50, 9, 5, 1, 1],
    [45, 10, 6, 1, 1],
    [40, 11, 7, 2, 1],
    [37.5, 12, 7, 3, 1],
    [35, 13, 8, 4, 1],
    [32.5, 14, 8, 4, 1],
    [30, 14, 9, 5, 1],
  ].map(Object.freeze),
)

function integer(value, low, high, key) {
  if (!Number.isInteger(value) || value < low || value > high)
    throw Error(key + ' must be an integer in ' + low + '…' + high)
}
function validate(x) {
  const fields = {
    level: [1, 14],
    claims: [0, 3],
    left: [0, 3],
    renewals: [0, 6],
    base: [40, 40000],
    excess: [0, 100000],
    damage: [0, 100000],
  }
  if (
    !x ||
    typeof x !== 'object' ||
    Array.isArray(x) ||
    Object.keys(x).length !== 8 ||
    !Object.hasOwn(x, 'losses')
  )
    throw Error('Expected exactly eight input fields')
  for (const [k, lim] of Object.entries(fields)) {
    if (!Object.hasOwn(x, k)) throw Error('Missing ' + k)
    integer(x[k], ...lim, k)
  }
  if (x.base % 40) throw Error('Base must be a multiple of 40')
  if (!Array.isArray(x.losses) || !x.losses.length || x.losses.length > 4)
    throw Error('Use one to four loss rows')
  let prev = -1
  for (const row of x.losses) {
    if (!Array.isArray(row) || row.length !== 2) throw Error('Expected a loss and weight')
    integer(row[0], prev + 1, prev === -1 ? 0 : 100000, 'Loss')
    integer(row[1], 1, 1000, 'Weight')
    prev = row[0]
  }
}
// A state encodes the current level and number of reimbursements this year.
const states = Array.from({ length: 56 }, (_, i) => i)
const level = (s) => 1 + (s >> 2)
const after = (s) => (s % 4 === 3 ? s : s + 1)
const renew = (s) => 4 * (tariff[level(s) - 1][1 + (s % 4)] - 1)
const ratio = (a, b) => Number(a / b) + Number(a % b) / Number(b)

// Reserve exactly 100% for certainty even if a rare counterexample rounds away.
const probability = (a, b) => (a === b ? 1 : Math.min(1 - Number.EPSILON / 2, ratio(a, b)))
function model(x, policy = 'adaptive') {
  validate(x)
  const n = x.left + 4 * x.renewals,
    start = (x.level - 1) * 4 + x.claims
  const premium = states.map((s) => (x.base * tariff[level(s) - 1][0]) / 100)
  const weight = BigInt(x.losses.reduce((a, row) => a + row[1], 0))
  const powers = [1n]
  for (let i = 1; i <= 27; i++) powers.push(weight * powers.at(-1))
  const benefit = (d) => Math.max(0, d - x.excess)
  const options = x.losses.map(([loss, w]) => ({ loss, w: BigInt(w) }))
  // t counts unseen quarters after an incident. V[t] includes all future renewals.
  function build(rule, limit) {
    const V = [states.map(() => 0n)]
    function choose(t, s, d) {
      const b = benefit(d)
      if (!b) return false
      if (rule === 'always') return true
      if (rule === 'myopic') return t < 4 || b > premium[renew(after(s))] - premium[renew(s)]
      return BigInt(b) * powers[t] > V[t][after(s)] - V[t][s]
    }
    function value(t, s, d, claim) {
      return BigInt(claim ? d - benefit(d) : d) * powers[t] + V[t][claim ? after(s) : s]
    }
    for (let t = 1; t <= limit; t++) {
      const row = states.map((old) => {
        const s = t % 4 ? old : renew(old)
        let cost = t % 4 ? 0n : BigInt(premium[s]) * powers[t]
        for (const { loss, w } of options) cost += w * value(t - 1, s, loss, choose(t - 1, s, loss))
        return cost
      })
      V.push(row)
    }
    return { V, choose, value, cost: value(n, start, x.damage, choose(n, start, x.damage)) }
  }
  const adaptive = build(policy, 27)
  return { adaptive, build, n, start, premium, powers, options, benefit }
}

// Couple the policies by loss. Merge only identical states AND identical accumulated gaps.
// A compact string of option indices preserves one feasible history per bucket.
function paired(m, b) {
  const { adaptive, n, start, premium, options, powers } = m
  let current = new Map(),
    peak = 1,
    edges = 0
  function add(map, a, c, delta, w, path) {
    const key = (delta * 56 + a) * 56 + c
    const old = map.get(key)
    if (old) old.w += w
    else {
      if (map.size >= 60000) throw Error('State limit exceeded. Reduce renewals or loss rows.')
      map.set(key, { a, c, delta, w, path })
    }
  }
  add(current, start, b ? after(start) : start, -b, 1n, '')
  for (let t = n; t > 0; t--) {
    const next = new Map()
    const moves = states.map((old) => {
      const s = t % 4 ? old : renew(old)
      return options.map(({ loss }) => {
        const claim = adaptive.choose(t - 1, s, loss)
        return {
          s: claim ? after(s) : s,
          cost: (t % 4 ? 0 : premium[s]) + loss - (claim ? m.benefit(loss) : 0),
        }
      })
    })
    for (const v of current.values()) {
      for (const [i, { w }] of options.entries()) {
        if (++edges > 3000000) throw Error('Transition limit exceeded. Reduce renewals or loss rows.')
        const p = moves[v.a][i],
          q = moves[v.c][i]
        add(next, p.s, q.s, v.delta + q.cost - p.cost, v.w * w, v.path + i)
      }
    }
    current = next
    peak = Math.max(peak, current.size)
  }
  const bins = new Map()
  for (const { delta, w, path } of current.values()) {
    const bin = bins.get(delta)
    if (bin) bin.w += w
    else bins.set(delta, { delta, w, path })
  }
  if (bins.size > 20000) throw Error('Distribution limit exceeded. Reduce renewals or loss rows.')
  const sorted = [...bins.values()].sort((a, b) => a.delta - b.delta)
  const mode = sorted.reduce((a, c) => (a.w >= c.w ? a : c))
  const decode = (bin) => Array.from(bin.path, (i) => options[Number(i)].loss)
  const counts = [0n, 0n, 0n],
    total = powers[n]
  let moment = 0n,
    saved = 0n,
    extra = 0n
  const distribution = sorted.map(({ delta, w, path }) => {
    counts[1 + Math.sign(delta)] += w
    moment += BigInt(delta) * w
    if (delta < 0) saved -= BigInt(delta) * w
    else extra += BigInt(delta) * w
    return { delta, weight: String(w), prob: probability(w, total), code: path }
  })
  if (counts.reduce((a, c) => a + c) !== total) throw Error('Probability mass mismatch')
  return {
    moment,
    summary: {
      saving: counts[0] ? ratio(saved, counts[0]) : 0,
      extra: counts[2] ? ratio(extra, counts[2]) : 0,
      total: String(total),
      cheaper: probability(counts[0], total),
      equal: probability(counts[1], total),
      dearer: probability(counts[2], total),
      distribution,
      paths: { low: decode(sorted[0]), high: decode(sorted.at(-1)), mode: decode(mode) },
      peak,
      edges,
    },
  }
}
export function solve(input) {
  const m = model(input)
  const { adaptive, build, n, start, powers } = m
  const benefit = m.benefit(input.damage)
  function compare(t) {
    const pay = adaptive.value(t, start, input.damage, false)
    const claim = adaptive.value(t, start, input.damage, benefit > 0)
    const gap = claim - pay,
      den = powers[t]
    return { penalty: ratio(gap + BigInt(benefit) * den, den), mean: ratio(gap, den), pay, claim, gap }
  }
  const { penalty, mean, pay, claim, gap } = compare(n)
  const { moment, summary } = paired(m, benefit)
  const always = build('always', n).cost,
    myopic = build('myopic', n).cost
  if (moment !== gap || adaptive.cost > always || adaptive.cost > myopic)
    throw Error('Cost consistency failure')
  const curve = Array.from({ length: 7 }, (_, renewals) => {
    const { penalty, mean } = compare(renewals * 4 + input.left)
    return { renewals, penalty, mean }
  })
  const amount = (v) => ratio(v, powers[n])
  return {
    input: structuredClone(input),
    benefit,
    penalty,
    mean,
    decision: !benefit || gap > 0n ? 'pay' : gap < 0n ? 'claim' : 'tie',
    pay: amount(pay),
    claim: amount(claim),
    always: amount(always),
    myopic: amount(myopic),
    numerators: { pay: String(pay), claim: String(claim), always: String(always), myopic: String(myopic) },
    curve,
    ...summary,
  }
}

export function replay(input, path) {
  const { adaptive, n, start, premium, benefit, options } = model(input)
  if (!Array.isArray(path) || path.length !== n) throw Error('Wrong number of future losses')
  const arms = [
    { s: start, cost: 0 },
    { s: start, cost: 0 },
  ]
  const rows = []
  for (let t = n; t >= 0; t--) {
    const loss = t === n ? input.damage : path[n - t - 1]
    if (t !== n && !options.some((o) => o.loss === loss)) throw Error('Unknown future loss')
    const actions = arms.map((arm, i) => {
      if (t !== n && (t + 1) % 4 === 0) {
        arm.s = renew(arm.s)
        arm.cost += premium[arm.s]
      }
      const claim = t === n ? i === 1 && benefit(loss) > 0 : adaptive.choose(t, arm.s, loss)
      if (claim) arm.s = after(arm.s)
      arm.cost += loss - (claim ? benefit(loss) : 0)
      return claim ? 'claim' : 'pay'
    })
    const [pay, claim] = arms
    rows.push({
      year: input.renewals - Math.floor(t / 4),
      quarter: 4 - (t % 4),
      loss,
      payLevel: level(pay.s),
      claimLevel: level(claim.s),
      payAction: actions[0],
      claimAction: actions[1],
      payCost: pay.cost,
      claimCost: claim.cost,
      delta: claim.cost - pay.cost,
    })
  }
  return rows
}

// Identical evaluation budget for scalar expected-cost comparisons, no path expansion.
export function evaluate(input, policy) {
  if (!['adaptive', 'always', 'myopic'].includes(policy)) throw Error('Unknown policy')
  const { adaptive: result, powers, n } = model(input, policy)
  return { numerator: String(result.cost), total: String(powers[n]), expected: ratio(result.cost, powers[n]) }
}

// Left inverse of the discrete CDF. Compare integer masses before rounding.
export function percentile(report, p) {
  integer(p, 0, 100, 'Percentile')
  const target = BigInt(report.total) * BigInt(p)
  let c = 0n
  for (const [i, bin] of report.distribution.entries()) {
    c += BigInt(bin.weight)
    if (c * 100n >= target) return i
  }
  throw Error('Missing distribution mass')
}
