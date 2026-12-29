import fs from 'node:fs'
import { chromium, webkit, devices } from '@playwright/test'
fs.mkdirSync('load-out/bandeau', { recursive: true })
const W = 'https://www.ardentia-foot.com'
let v
for (let i = 0; i < 45; i++) { v = await (await fetch(W + '/version.json?' + Date.now())).json(); if (v.id.startsWith('f8c344f')) break; await new Promise((r) => setTimeout(r, 10000)) }
console.log('version', JSON.stringify(v))
for (const [n, e, d] of [['iphone', webkit, devices['iPhone 13']], ['android', chromium, devices['Pixel 7']], ['ordinateur', chromium, { viewport: { width: 1440, height: 900 } }]]) {
  const b = await e.launch(), c = await b.newContext(d), p = await c.newPage(), er = []; p.on('pageerror', (x) => er.push(x.message))
  for (const u of ['/', '/classement', '/challenge-cup-2027/inscription']) {
    await p.goto(W + u, { waitUntil: 'load' }); await p.waitForTimeout(4000)
    const k = p.getByRole('dialog', { name: 'Mesure d’audience' })
    const top = await p.evaluate(() => document.querySelector('header').parentElement.getBoundingClientRect().top + scrollY)
    let cta = ''
    if (u.includes('inscription') && n !== 'ordinateur') { const [x, y] = [await p.locator('.cta-bar a').boundingBox(), await k.boundingBox()]; cta = `bouton au-dessus du bandeau : ${x.y + x.height <= y.y}` }
    console.log(n, u, '| bandeau', await k.count(), '| vide en haut', Math.round(top), 'px', cta, er)
    if (u.includes('inscription')) await p.screenshot({ path: `load-out/bandeau/${n}.png` })
  }
  await b.close()
}
