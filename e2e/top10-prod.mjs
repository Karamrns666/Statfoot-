// Contrôle en ligne du top 10 (lecture seule)
import { chromium, devices } from 'playwright'
const B = 'https://www.ardentia-foot.com'
for (let i = 0; i < 30; i++) { const v = await (await fetch(`${B}/version.json?x=${Date.now()}`)).json(); if (v.id.startsWith('a5487051')) { console.log('version en ligne', v.id, v.at); break } await new Promise((r) => setTimeout(r, 15000)) }
const br = await chromium.launch()
for (const [n, o] of [['ordinateur', { viewport: { width: 1440, height: 900 } }], ['telephone', devices['Pixel 7']]]) {
  const p = await (await br.newContext(o)).newPage(), err = []; p.on('pageerror', (e) => err.push(e.message.slice(0, 120)))
  await p.goto(B + '/trophees')
  const tabs = p.getByRole('tablist', { name: 'Phase de la ligue' }).getByRole('tab'); await tabs.first().waitFor({ timeout: 60000 })
  for (const name of await tabs.allTextContents()) {
    await tabs.filter({ hasText: name }).click(); await p.getByRole('tab', { name: 'Statistiques', exact: true }).click(); await p.locator('h3', { hasText: 'Matchs joués' }).waitFor()
    console.log(n, name, JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('main h3')].map((h) => `${h.textContent} ${h.parentElement.parentElement.querySelectorAll('a[href^="/joueurs/"]').length}`))), 'débord', await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
  }
  console.log(n, 'erreurs', JSON.stringify(err))
}
await br.close()
