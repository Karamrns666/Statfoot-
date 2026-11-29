// Capture de la page Joueurs sur iPhone simulé (WebKit) : photos des cartes sans fond noir
import { webkit, devices } from '@playwright/test'
import fs from 'node:fs'
fs.mkdirSync('proofs-out', { recursive: true })
const b = await webkit.launch(); const p = await b.newPage({ ...devices['iPhone 13'] })
await p.goto('https://www.ardentia-foot.com/joueurs', { timeout: 90_000 }).catch(() => null)
await p.waitForTimeout(9000)
await p.screenshot({ path: 'proofs-out/iphone-joueurs.png' })
await p.evaluate(() => scrollTo(0, 700)); await p.waitForTimeout(4000)
await p.screenshot({ path: 'proofs-out/iphone-joueurs-2.png' })
await b.close()
