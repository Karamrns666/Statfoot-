// Mesures de performance du site en ligne (téléphone simulé, 4G) + planche des 20 premières cartes + vidéo.
// Usage : node e2e/perf-measure.mjs <libellé>   → perf-out/<libellé>/
import fs from 'node:fs'
import { chromium, devices } from '@playwright/test'
const BASE = process.env.BASE || 'https://www.ardentia-foot.com'
const label = process.argv[2] || 'mesure'
const OUT = `perf-out/${label}`; fs.mkdirSync(OUT, { recursive: true })
const b = await chromium.launch()
const lines = []
for (const path of ['/', '/joueurs', '/classement']) {
  const ctx = await b.newContext({ ...devices['Pixel 5'] })
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 9 * 1024 * 1024 / 8, uploadThroughput: 1.5 * 1024 * 1024 / 8 })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const res = new Map()
  cdp.on('Network.responseReceived', (e) => res.set(e.requestId, { url: e.response.url, type: e.type, status: e.response.status }))
  cdp.on('Network.loadingFinished', (e) => { const r = res.get(e.requestId); if (r) r.bytes = e.encodedDataLength })
  cdp.on('Network.loadingFailed', (e) => { const r = res.get(e.requestId) ?? {}; r.failed = e.errorText; res.set(e.requestId, r) })
  await page.addInitScript(() => { window.__lcp = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true }); window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true }) })
  const t0 = Date.now()
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 90_000 }).catch(() => null)
  const load = Date.now() - t0
  await page.waitForTimeout(6000)
  const m = await page.evaluate(() => ({ lcp: Math.round(window.__lcp), cls: Math.round(window.__cls * 1000) / 1000, fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0), long: performance.getEntriesByType('longtask')?.length ?? null }))
  const all = [...res.values()].filter((r) => r.url)
  const sum = (f) => Math.round(all.filter(f).reduce((s, r) => s + (r.bytes ?? 0), 0) / 1024)
  lines.push(`${path} : LCP ${m.lcp} ms · FCP ${m.fcp} ms · CLS ${m.cls} · chargement ${load} ms · ${all.length} requêtes · total ${sum(() => true)} Ko · JS ${sum((r) => r.type === 'Script')} Ko · images ${sum((r) => r.type === 'Image')} Ko · données ${sum((r) => r.type === 'Fetch' || r.type === 'XHR')} Ko · échecs ${all.filter((r) => r.failed).map((r) => r.url.replace(BASE, '')).join(', ') || 'aucun'}`)
  const big = all.filter((r) => r.type === 'Image').sort((x, y) => (y.bytes ?? 0) - (x.bytes ?? 0)).slice(0, 5).map((r) => `   image ${Math.round((r.bytes ?? 0) / 1024)} Ko ${r.url.replace(/^https:\/\/[^/]+/, '').slice(0, 110)}`)
  lines.push(...big)
  await ctx.close()
}
// planche des 20 premières cartes (ordinateur) : contrôle visuel des photos avant / après
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  await page.goto(BASE + '/joueurs', { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => null)
  for (let y = 0; y < 3000; y += 600) { await page.evaluate((v) => scrollTo(0, v), y); await page.waitForTimeout(1200) }
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(1500)
  const grid = page.locator('main .grid').filter({ has: page.locator('[data-photo-state]') }).first()
  const box = await grid.boundingBox().catch(() => null)
  if (box) await page.screenshot({ path: `${OUT}/planche-20-cartes.png`, fullPage: true, clip: { x: box.x, y: box.y, width: box.width, height: Math.min(box.height, 4 * 470) } })
  await ctx.close()
}
// vidéo : téléphone, défilement de la page Joueurs
{
  const ctx = await b.newContext({ ...devices['Pixel 5'], recordVideo: { dir: OUT, size: { width: 393, height: 851 } } })
  const page = await ctx.newPage()
  await page.goto(BASE + '/joueurs', { timeout: 90_000 }).catch(() => null)
  await page.waitForTimeout(2500)
  for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 700); await page.waitForTimeout(450) }
  await ctx.close()
}
await b.close()
fs.writeFileSync(`${OUT}/mesures.txt`, lines.join('\n') + '\n')
console.log(lines.join('\n'))
