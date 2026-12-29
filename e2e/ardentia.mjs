import fs from 'node:fs'
import { chromium } from '@playwright/test'
fs.mkdirSync('load-out/ard', { recursive: true })
const U = 'https://ardentia.ma/competitions.html'
const b = await chromium.launch()
const res = {}
for (const [n, w, h] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }), p = await c.newPage()
  if (n === 'desktop') p.on('response', async (r) => { const t = r.headers()['content-type'] ?? ''; res[r.url()] = { s: r.status(), t }; if (/css|javascript|html/.test(t) && r.url().includes('ardentia.ma')) try { fs.writeFileSync('load-out/ard/' + (new URL(r.url()).pathname.split('/').pop() || 'index.html'), await r.text()) } catch {} })
  await p.goto(U, { waitUntil: 'load' }); await p.waitForTimeout(1500)
  const H = await p.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < H; y += 500) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(120) }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(500)
  await p.screenshot({ path: `load-out/ard/page-${n}.png`, fullPage: true })
  if (n === 'desktop') {
    const imgs = await p.evaluate(() => [...document.images].map((i) => ({ src: i.currentSrc || i.src, alt: i.alt, w: i.naturalWidth, h: i.naturalHeight, cap: i.closest('figure,article,li,div')?.innerText?.slice(0, 80) })))
    fs.writeFileSync('load-out/ard/images.json', JSON.stringify(imgs, null, 1))
    fs.mkdirSync('load-out/ard/img', { recursive: true })
    for (const i of imgs) try { const r = await c.request.get(i.src); fs.writeFileSync('load-out/ard/img/' + decodeURIComponent(new URL(i.src).pathname.split('/').pop()), await r.body()) } catch (e) { console.log(i.src, e.message) }
  }
}
fs.writeFileSync('load-out/ard/resources.json', JSON.stringify(res, null, 1)); await b.close()
