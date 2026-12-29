import { solve, replay, tariff, percentile } from './engine.mjs'
import { examples } from './examples.mjs'
const $ = (id) => document.getElementById(id)
const put = (id, x) => ($(id).textContent = x)
let zh = false,
  report,
  path,
  count = 0,
  dirty = false,
  page = 0
const t = (en, cn) => (zh ? cn : en)
const num = (x) =>
  Math.abs(x) > 0 && Math.abs(x) < 0.005
    ? x.toExponential(2)
    : x.toLocaleString('en-US', { maximumFractionDigits: 2 })
const sign = (x) => (x > 0 ? '+' : '') + num(x)
const pct = (x) => (x === 1 ? '100%' : x >= 0.99995 ? '>99.99%' : num(100 * x) + '%')
const names = ['damage', 'base', 'excess', 'claims', 'level', 'renewals', 'left']
const translate = document.querySelectorAll('[data-zh]')
for (const el of translate) el.dataset.en = el.textContent
function labels() {
  put('years', $('renewals').value)
  const rate = tariff[$('level').valueAsNumber - 1]?.[0]
  put('rate', rate ? rate + '% ' + t('of base', '基础费率') : '1 – 14')
  for (let i = 0; i < count; i++) {
    put('l' + i, t('Loss ', '损失 ') + (i + 1))
    put('w' + i, t('Weight ', '权重 ') + (i + 1))
  }
  $('add').disabled = count >= 4
  $('remove').disabled = count <= 1
}
function row(a, w) {
  const i = count++
  $('rows').insertAdjacentHTML(
    'beforeend',
    `<div class="fields"><label><span id="l${i}"></span><input id="loss${i}" type="number" required min="0" max="100000" ${i ? '' : 'readonly'}></label><label><span id="w${i}"></span><input id="weight${i}" required type="number" min="1" max="1000"></label></div>`,
  )
  $('loss' + i).value = a
  $('weight' + i).value = w
}
function pending() {
  labels()
  dirty = true
  $('preset').value = 'custom'
  $('download').disabled = true
  $('results').hidden = $('more').hidden = true
  put('error', t('Compare to update the results.', '请重新计算。'))
}
$('settings').oninput = pending
$('add').onclick = () => {
  row(Math.min(100000, $('loss' + (count - 1)).valueAsNumber + 100), 1)
  pending()
}
$('remove').onclick = () => {
  $('rows').lastElementChild.remove()
  count--
  pending()
}
function run() {
  labels()
  const invalid = $('settings').querySelector(':invalid')
  if (invalid) {
    if ($('future').contains(invalid)) $('future').open = true
    pending()
    put('error', t('Check the highlighted field.', '请检查所选输入。'))
    invalid.reportValidity()
    return
  }
  const input = Object.fromEntries(names.map((k) => [k, $(k).valueAsNumber]))
  input.losses = Array.from({ length: count }, (_, i) => [
    $('loss' + i).valueAsNumber,
    $('weight' + i).valueAsNumber,
  ])
  try {
    report = solve(input)
  } catch (e) {
    pending()
    $('future').open = true
    put(
      'error',
      t(
        e.message,
        /limit/i.test(e.message)
          ? '超过计算上限，请减少年数或损失行数。'
          : '请检查各项输入及损失金额的递增顺序。',
      ),
    )
    return
  }
  dirty = false
  put('error', '')
  $('download').disabled = $('results').hidden = $('more').hidden = false
  $('path').value = 'mode'
  path = [...report.paths.mode]
  page = 0
  render()
}
$('settings').onsubmit = (e) => {
  e.preventDefault()
  run()
  if (!dirty && innerWidth <= 760) $('results').scrollIntoView()
}
function load() {
  const input = examples[$('preset').value]
  for (const k of names) $(k).value = input[k]
  count = 0
  $('rows').replaceChildren()
  input.losses.forEach(([a, w]) => row(a, w))
  run()
}
$('preset').onchange = load
$('lang').onclick = () => {
  zh = !zh
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  $('lang').lang = zh ? 'en' : 'zh-CN'
  put('lang', zh ? 'English' : '简体中文')
  document.title = t('ClaimTandem · Motor insurance lab', 'ClaimTandem · 车险实验室')
  for (const el of translate) el.textContent = zh ? el.dataset.zh : el.dataset.en
  $('ledger').ariaLabel = t('Quarterly replay', '逐季重放')
  $('tariff').ariaLabel = t('Tariff', '费率表')
  labels()
  if (!dirty) render()
  else put('error', t('Check inputs and compare again.', '请检查输入并重新计算。'))
}
function inspect() {
  const d = report.distribution
  $('list').innerHTML =
    '<dl>' +
    d
      .slice(page, page + 10)
      .map((r) => '<dt>' + sign(r.delta) + '</dt><dd>' + pct(r.prob) + '</dd>')
      .join('') +
    '</dl>'
  if (d.length > 10) {
    for (const [delta, label] of [
      [-10, t('Previous', '上一页')],
      [10, t('Next', '下一页')],
    ]) {
      const b = document.createElement('button')
      b.textContent = label
      b.disabled = page + delta < 0 || page + delta >= d.length
      b.onclick = () => {
        page += delta
        inspect()
        $('points').querySelector('summary').focus()
      }
      $('list').append(b)
    }
    $('list').append(' ' + (page / 10 + 1) + ' / ' + Math.ceil(d.length / 10))
  }
}
function render() {
  const r = report
  const available = r.benefit > 0
  $('decision').dataset.choice = r.decision
  put(
    'decision',
    !available
      ? t('No payout available', '本次无法获赔')
      : r.decision === 'claim'
        ? t('Claim today', '本次申请赔付')
        : r.decision === 'pay'
          ? t('Pay out of pocket', '本次自付')
          : t('Equal expected cost', '期望成本相同'),
  )
  put(
    'summary',
    available
      ? t('Claim today ', '本次申请赔付 ') +
          num(r.claim) +
          t('   /   Pay today ', '   /   本次自付 ') +
          num(r.pay) +
          t(' in expected total costs', '（期望总成本）')
      : t('Loss within the excess. Both paths show self-payment.', '损失在免赔额以内，两条路径都显示自付。'),
  )
  put('benefit', num(r.benefit))
  put('penalty', num(r.penalty))
  put('mean', sign(r.mean))
  for (const key of ['cheaper', 'dearer', 'equal']) put(key, pct(r[key]))
  $('bars').innerHTML = [r.cheaper, r.equal, r.dearer]
    .map((p) => '<i style="width:' + 100 * p + '%"></i>')
    .join('')
  const reverse = (r.decision === 'pay' && r.cheaper > 0.5) || (r.decision === 'claim' && r.dearer > 0.5)
  put(
    'insight',
    reverse
      ? t(
          'The option with the lower average cost is more expensive in most cases. A few large gaps can outweigh many small ones.',
          '平均成本较低的一方在多数情况下反而更贵。差额的大小和出现概率都很重要。',
        )
      : t('Range of final gaps  ', '最终成本差范围  ') +
          sign(r.distribution[0].delta) +
          ' … ' +
          sign(r.distribution.at(-1).delta),
  )
  put(
    'conditional',
    [
      r.cheaper
        ? t('When cheaper, claiming saves ', '赔付更便宜时，平均节省 ') +
          num(r.saving) +
          t(' on average.', '。')
        : '',
      r.dearer
        ? t('When dearer, it adds ', '赔付更贵时，平均多付 ') + num(r.extra) + t(' on average.', '。')
        : '',
    ].join(' '),
  )
  inspect()
  put('best', num(Math.min(r.pay, r.claim)))
  put('always', num(r.always))
  put('myopic', num(r.myopic))
  $('curve').replaceChildren()
  for (const c of r.curve) {
    const b = document.createElement('button')
    b.setAttribute('aria-pressed', c.renewals === r.input.renewals)
    b.textContent = c.renewals + t(c.renewals === 1 ? ' year' : ' years', ' 年')
    const strong = document.createElement('b')
    strong.textContent = sign(c.mean)
    b.append(strong)
    b.onclick = () => {
      $('renewals').value = c.renewals
      $('preset').value = 'custom'
      run()
      if (!dirty) $('results').scrollIntoView()
      else $('error').scrollIntoView()
    }
    $('curve').append(b)
  }
  trace()
}
function trace() {
  const rows = replay(report.input, path)
  const arm = (row, key) =>
    '<td>' +
    num(row[key + 'Cost']) +
    '<small>' +
    t('Class ', '等级 ') +
    row[key + 'Level'] +
    ' · ' +
    (row.loss === 0 ? '—' : row[key + 'Action'] === 'pay' ? t('Pay', '自付') : t('Claim', '赔付')) +
    '</small></td>'
  $('trace').innerHTML = rows
    .map((r, i) => {
      const period = zh ? '第 ' + r.year + ' 年 Q' + r.quarter : 'Y' + r.year + ' Q' + r.quarter
      const choices = report.input.losses
        .map(
          ([v]) =>
            '<option value="' + v + '" ' + (r.loss === v ? 'selected' : '') + '>' + num(v) + '</option>',
        )
        .join('')
      return (
        '<tr><th scope="row">' +
        period +
        '</th><td>' +
        (i
          ? '<select id="q' +
            i +
            '" aria-label="' +
            period +
            t(' loss', ' 损失') +
            '">' +
            choices +
            '</select>'
          : num(r.loss)) +
        '</td>' +
        arm(r, 'pay') +
        arm(r, 'claim') +
        '<td>' +
        sign(r.delta) +
        '</td></tr>'
      )
    })
    .join('')
  const headers = $('ledger').querySelectorAll('thead th')
  for (const cell of $('trace').querySelectorAll('td'))
    cell.dataset.label = headers[cell.cellIndex].textContent.trim()
  const gap = rows.at(-1).delta
  put('delta', sign(gap))
  const bins = report.distribution
  const index = bins.findIndex((b) => b.delta === gap)
  $('gap').max = bins.length - 1
  $('gap').disabled = bins.length === 1
  $('gap').value = index
  $('gap').setAttribute('aria-valuetext', sign(gap))
  put('mass', pct(bins[index].prob))
  const peak = Math.max(1, ...rows.map((r) => Math.abs(r.delta)))
  $('trail').innerHTML = rows
    .map((r) => {
      const h = (48 * Math.abs(r.delta)) / peak
      return (
        '<i style="height:' +
        h +
        '%;top:' +
        (r.delta > 0 ? 50 - h : 50) +
        '%;background:var(--' +
        (r.delta > 0 ? 'clay' : 'teal') +
        ')" title="Y' +
        r.year +
        ' Q' +
        r.quarter +
        ' · ' +
        sign(r.delta) +
        '"></i>'
      )
    })
    .join('')
}
function showBin(i) {
  path = Array.from(report.distribution[i].code, (k) => report.input.losses[k][0])
  trace()
}
$('gap').oninput = () => {
  $('path').value = 'selected'
  showBin(Number($('gap').value))
}
$('path').onchange = () => {
  const key = $('path').value
  if (key === 'median' || key === 'tail') return showBin(percentile(report, key === 'median' ? 50 : 95))
  path = [...report.paths[key]]
  trace()
}
$('trace').onchange = (e) => {
  const id = e.target.id
  path[Number(id.slice(1)) - 1] = Number(e.target.value)
  $('path').value = 'custom'
  trace()
  $(id).focus({ preventScroll: true })
}
$('download').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
  a.download = 'claimtandem.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
$('rates').innerHTML = tariff
  .map(
    ([rate, ...levels], i) =>
      '<tr><th scope="row">' +
      (i + 1) +
      '</th><td>' +
      rate +
      '%</td>' +
      levels.map((n) => '<td>' + n + '</td>').join('') +
      '</tr>',
  )
  .join('')
$('preset').value = '0'
load()
