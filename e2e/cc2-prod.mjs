import fs from 'node:fs'
import { chromium, webkit, devices } from '@playwright/test'
fs.mkdirSync('load-out/cc3', { recursive: true })
for (const h of ['https://www.ardentia-foot.com', 'https://ardentia-foot.com']) for (const p of ['/', '/challenge-cup-2027/inscription', '/version.json']) {
  const r = await fetch(h + p); const t = await r.text()
  console.log(h + p, r.status, '->', r.url, '| cache', r.headers.get('x-vercel-cache'), 'age', r.headers.get('age'), 'cc', r.headers.get('cache-control'), 'modifié', r.headers.get('last-modified'), p.endsWith('json') ? t : (t.match(/assets\/index-[^"]+\.js/) || [''])[0])
}
for (const [n, e, d] of [['iphone', webkit, devices['iPhone 13']], ['android', chromium, devices['Pixel 7']], ['ordinateur', chromium, { viewport: { width: 1440, height: 900 } }]]) {
  const b = await e.launch(), c = await b.newContext(d), p = await c.newPage(); const er = []; p.on('pageerror', (x) => er.push(x.message))
  await p.goto('https://www.ardentia-foot.com/', { waitUntil: 'load' }); await p.waitForTimeout(4000)
  const card = p.getByRole('region', { name: 'Challenge Cup 2027' }); console.log(n, 'accueil : carte', await card.count(), 'brochure sur la carte', await card.getByText(/brochure/i).count())
  await p.goto('https://www.ardentia-foot.com/challenge-cup-2027/inscription'); await p.waitForTimeout(5000)
  console.log(n, 'inscription : nouveau bloc', await p.locator('.cup .cc-block').count(), 'photos', await p.locator('.mg-tile').count(), 'bouton', await p.getByRole('button', { name: 'Envoyer et accéder à la brochure' }).count(), 'packs', await p.getByRole('radio').count(), er)
  await p.screenshot({ path: `load-out/cc3/${n}.png` }); await b.close()
}
