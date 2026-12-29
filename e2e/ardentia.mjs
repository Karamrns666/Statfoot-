import fs from 'node:fs'
import { chromium } from '@playwright/test'
fs.mkdirSync('load-out/devis', { recursive: true })
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 900 } })
for (const n of ['index', 'contact']) {
  const r = await p.goto(`https://ardentia.ma/${n}.html`, { waitUntil: 'load' }); const h = await r.text(); console.log(n, r.status(), h.includes('Votre projet en 2 minutes'), /votre projet/i.test(h))
  const e = p.locator('section', { has: p.locator('form') }).first()
  if (await e.count()) { await e.scrollIntoViewIfNeeded(); await p.waitForTimeout(1000); await e.screenshot({ path: `load-out/devis/${n}.png` }); fs.writeFileSync(`load-out/devis/${n}.html`, await e.evaluate((x) => x.outerHTML)) }
}
await b.close()
