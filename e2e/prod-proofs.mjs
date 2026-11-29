// Preuves sur le site EN LIGNE : tri par badges (10 premiers), carte d'annonce, billboard à 1366 px (toutes slides),
// slide vidéo (réseau), accroche arabe. Sortie : proofs-out/
import fs from 'node:fs'
import { chromium, devices } from '@playwright/test'
const BASE = 'https://www.ardentia-foot.com', OUT = 'proofs-out'; fs.mkdirSync(OUT, { recursive: true })
const b = await chromium.launch(); const log = []
// 1. tri par badges
{
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
  await p.goto(BASE + '/joueurs', { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => null); await p.waitForTimeout(2000)
  await p.getByRole('combobox', { name: 'Trier par' }).click(); await p.getByRole('option', { name: 'Badges : progression' }).click(); await p.waitForTimeout(2500)
  const top = await p.evaluate(() => [...document.querySelectorAll('.pcard[role="button"]')].slice(0, 10).map((c, i) => {
    const name = (c.getAttribute('aria-label') || '').split(' — ')[0]
    const cnt = (c.querySelector('.pcard-back')?.textContent.match(/(\d+)(?: \/ (\d+))? badges/) || [])
    const tips = [...c.querySelectorAll('.pcard-back [title]')].map((x) => x.getAttribute('title'))
    const rar = ['Légendaire', 'Épique', 'Rare', 'Commun'].find((r) => tips.some((t) => t.includes(`· ${r}`))) || '—'
    return `${i + 1}. ${name} — ${cnt[1] ?? 0} badge(s) — le plus rare : ${rar}`
  }))
  fs.writeFileSync(`${OUT}/badges-top10.txt`, top.join('\n')); log.push('Tri « Badges : progression » :', ...top)
  for (let y = 0; y < 1600; y += 400) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(700) }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(1500)
  const g = await p.locator('main .grid').filter({ has: p.locator('.pcard') }).first().boundingBox()
  if (g) await p.screenshot({ path: `${OUT}/badges-top10.png`, fullPage: true, clip: { x: g.x, y: g.y, width: g.width, height: Math.min(g.height, 2 * 470) } })
  await p.close()
}
// 2. carte d'annonce
for (const w of [360, 390, 768, 1440]) for (const path of ['/', '/classement', '/joueurs']) {
  const p = await b.newPage({ viewport: { width: w, height: w < 768 ? 780 : 900 } })
  await p.goto(BASE + path, { timeout: 90_000 }).catch(() => null); await p.waitForTimeout(3500)
  await p.screenshot({ path: `${OUT}/annonce-${path === '/' ? 'accueil' : path.slice(1)}-${w}.png` }); await p.close()
}
// 3. billboard 1366 px + vidéo
{
  const p = await b.newPage({ viewport: { width: 1366, height: 657 } })
  const net = []; const t0 = Date.now(); p.on('request', (r) => { if (/one-2027|\.mp4/.test(r.url())) net.push(`${((Date.now() - t0) / 1000).toFixed(1)} s ${r.url().replace(BASE, '')}`) })
  await p.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 90_000 }).catch(() => null)
  net.push('— page chargée —')
  const dots = p.locator('[aria-label="Panneaux"] [role="tab"]'); const n = await dots.count()
  for (let k = 0; k < n; k++) { await dots.nth(k).click(); await p.waitForTimeout(k === 1 ? 3000 : 1300); if (k === 1) net.push('— slide vidéo affichée —'); await p.locator('.bb-stadium').screenshot({ path: `${OUT}/billboard-1366-slide${k + 1}.png` }) }
  net.push('— autre slide —')
  await dots.nth(1).click(); await p.waitForTimeout(800)
  await p.getByRole('button', { name: /^Regarder le film/ }).click().catch(() => null); await p.waitForTimeout(2500); net.push('— clic « Regarder le film » —')
  await p.screenshot({ path: `${OUT}/film-1366.png` }); await p.keyboard.press('Escape')
  const ar = p.locator('.tagline-ar').first(); await ar.evaluate((el) => { el.style.transform = 'scale(2.5)'; el.style.transformOrigin = 'center top' })
  await p.locator('.tagline').first().screenshot({ path: `${OUT}/arabe-zoom.png` })
  fs.writeFileSync(`${OUT}/video-reseau.txt`, net.join('\n')); log.push('Réseau vidéo :', ...net)
  await p.close()
}
await b.close()
fs.writeFileSync(`${OUT}/journal.txt`, log.join('\n')); console.log(log.join('\n'))
