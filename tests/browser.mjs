import { solve, replay } from '../engine.mjs'
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { examples } from '../examples.mjs'
const path = process.env.CAPTURE
mkdirSync(path, { recursive: true })
const root = process.env.STATIC_ROOT
const types = { html: 'text/html', css: 'text/css', mjs: 'text/javascript' }
const files = ['index.html', 'app.mjs', 'style.css', 'engine.mjs', 'examples.mjs']
const server = createServer((req, res) => {
  const name = req.url === '/claimtandem/' ? 'index.html' : req.url.slice('/claimtandem/'.length)
  if (!req.url.startsWith('/claimtandem/') || !files.includes(name)) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'content-type': types[name.split('.').at(-1)] + '; charset=utf-8' })
  res.end(readFileSync(root + '/' + name))
})
if (!process.argv[2]) await new Promise((done) => server.listen(0, '127.0.0.1', done))
const url = process.argv[2] ?? 'http://127.0.0.1:' + server.address().port + '/claimtandem/'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
})
console.log('Chromium', browser.version(), url)
try {
  for (const width of [1280, 390, 320]) {
    const mobile = width < 500
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      hasTouch: mobile,
      isMobile: mobile,
    })
    page.setDefaultTimeout(15000)
    const errors = [],
      seen = new Set()
    page.on('requestfailed', (r) => errors.push(r.url()))
    page.on('response', (r) => {
      if (r.status() >= 400 || !r.url().startsWith(url)) errors.push(r.url())
      seen.add(r.url().slice(url.length) || 'index.html')
    })
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push(e.message))
    const el = (s) => page.locator(s)
    const txt = (s) => el(s).innerText()
    const hit = (s) => (mobile ? el(s).tap() : el(s).click())
    const snap = async (name) => {
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'overflow ' + width + ' ' + name,
      )
      await page.screenshot({ path: path + '/' + width + '-' + name + '.png', fullPage: true })
    }
    const axe = async () => {
      const violations = await page.evaluate(async () =>
        (await window.axe.run()).violations.map((v) => [v.id, v.impact, v.nodes.map((n) => n.target)]),
      )
      if (violations.length) console.log(width, JSON.stringify(violations))
      assert.deepEqual(violations, [])
    }
    const save = async (name) => {
      const [d] = await Promise.all([page.waitForEvent('download'), hit('#download')])
      const f = path + '/' + width + '-' + name + '.json'
      await d.saveAs(f)
      return JSON.parse(readFileSync(f))
    }
    await page.goto(url)
    await el('#trace tr').first().waitFor()
    assert.deepEqual([...seen].sort(), [...files].sort())
    await page.reload()
    await el('#trace tr').first().waitFor()
    const num = async (s) => Number((await txt(s)).replaceAll(',', ''))
    const choice = async (key) => assert.equal(await el('#decision').getAttribute('data-choice'), key)
    assert.equal(await el('html').getAttribute('lang'), 'en')
    await choice('pay')
    assert.equal(await num('#mean'), 180.68)
    assert.equal(await txt('#cheaper'), '63.47%')
    assert.equal(await el('#trace tr').count(), 24)
    await snap('demo')
    await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') })
    await axe()
    const report = await save('demo')
    assert.deepEqual(report, solve(examples[0]))
    await hit('#points summary')
    await hit('#list button:last-of-type')
    assert.match(await txt('#list'), /2 \/ 63/)
    await hit('#points summary')
    await el('#path').selectOption('tail')
    assert.equal(await num('#delta'), 1190)
    await el('#path').selectOption('median')
    assert.equal(await num('#delta'), -10)
    await el('#gap').focus()
    await page.keyboard.press('Home')
    assert.equal(await num('#delta'), -8250)
    assert.equal(await el('#trail i').count(), 24)
    await el('#path').selectOption('high')
    assert.equal(await num('#delta'), 2080)
    const altered = report.paths.high.with(0, report.paths.high[0] === 0 ? 3000 : 0)
    await el('#q1').selectOption(String(altered[0]))
    assert.equal(await el('#path').inputValue(), 'custom')
    assert.equal(await num('#delta'), replay(report.input, altered).at(-1).delta)
    await hit('#lang')
    assert.equal(await el('html').getAttribute('lang'), 'zh-CN')
    assert.equal(await txt('#decision'), '本次自付')
    await hit('#future summary')
    await hit('footer summary')
    if (mobile) assert(await el('#ledger').evaluate((d) => d.scrollWidth <= d.clientWidth))
    await snap('zh')
    await axe()
    await hit('#curve button:nth-child(4)')
    await choice('claim')
    assert.equal(await num('#mean'), -148.32)
    await el('#renewals').focus()
    await page.keyboard.press('ArrowRight')
    assert(await el('#download').isDisabled())
    await hit('#run')
    await choice('pay')
    assert.equal(await num('#mean'), 41.34)
    await el('#preset').selectOption('2')
    await choice('tie')
    assert.deepEqual(await save('tie'), solve(examples[2]))
    await el('#preset').selectOption('1')
    await choice('claim')
    assert.equal(await num('#mean'), -10)
    if (!(await el('#future').evaluate((d) => d.open))) await hit('#future summary')
    await hit('#add')
    await el('#loss1').fill('0')
    await hit('#run')
    assert(await el('#download').isDisabled())
    assert(await el('#results').isHidden())
    assert((await txt('#error')).length > 0)
    await el('#loss1').fill('600')
    await el('#weight1').fill('9')
    await el('#damage').fill('100')
    await hit('#run')
    await hit('#lang')
    assert.match(await txt('#decision'), /No payout/)
    const changed = await save('custom')
    assert.deepEqual(
      changed,
      solve({
        ...examples[1],
        losses: [
          [0, 1],
          [600, 9],
        ],
        damage: 100,
      }),
    )
    await el('#preset').selectOption('0')
    await snap('restored')
    assert.deepEqual(errors, [])
    console.log(
      width,
      'reload, both languages, 2 axe, histogram, replay, horizon, weights, 3 exports, invalid input, keyboard, clean console',
    )
    await page.close()
  }
} finally {
  await browser.close()
  server.close()
}
