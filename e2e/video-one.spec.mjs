// Lot 6 : slide vidéo ONE 2027 (2e panneau du billboard). Preuve réseau : rien de vidéo au chargement ; teaser
// demandé seulement quand la slide est visible ; film seulement au clic, déchargé à la fermeture ; rien avec
// « réduire les animations ». Captures et journal réseau dans test-results/video/.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName, isMobile }) => isMobile || browserName !== 'chromium', 'Chromium')
test.setTimeout(120_000)
const OUT = 'test-results/video'

test('slide vidéo ONE 2027', async ({ page }) => {
  fs.mkdirSync(OUT, { recursive: true })
  const reqs = []
  page.on('request', (r) => { if (/\/media\/one-2027\//.test(r.url())) reqs.push(`${((Date.now() - t0) / 1000).toFixed(1)} s  ${r.url().replace(/^.*\/media/, '/media')}`) })
  let t0 = Date.now()
  await page.emulateMedia({ reducedMotion: 'no-preference' }) // animations permises (la config des tests les coupe)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/'); await page.waitForSelector('.bb-panel'); await page.waitForLoadState('networkidle')
  const log = ['— chargement de la page —', ...reqs.splice(0)]
  expect(log.filter((l) => /\.mp4/.test(l)), 'aucune vidéo au chargement').toEqual([])
  const dots = page.locator('[aria-label="Panneaux"] [role="tab"]')
  expect(await dots.nth(1).getAttribute('aria-label')).toMatch(/ONE 2027/)
  await page.getByRole('button', { name: 'Mettre en pause' }).click() // rotation arrêtée : pause = vidéo arrêtée
  await dots.nth(1).click(); await page.waitForTimeout(1500)
  log.push('— slide 2 affichée, défilement en pause —', ...reqs.splice(0))
  expect(log.filter((l) => /teaser/.test(l)).length, 'pause : teaser non lu').toBe(0)
  await page.getByRole('button', { name: 'Reprendre le défilement' }).click(); await page.waitForTimeout(1500)
  log.push('— lecture reprise sur la slide 2 —', ...reqs.splice(0))
  expect(log.some((l) => /teaser-720\.mp4/.test(l)), 'teaser demandé quand la slide est visible').toBe(true)
  const v = page.locator('.bb-panel video')
  expect(await v.getAttribute('preload')).toBe('none')
  expect(await v.evaluate((el) => el.muted && el.loop && el.playsInline)).toBe(true)
  await page.locator('.bb-stadium').screenshot({ path: `${OUT}/slide-video-1366.png` })
  // billboard hors de l'écran : vidéo en pause
  await page.evaluate(() => scrollTo(0, 2500)); await page.waitForTimeout(800)
  expect(await v.evaluate((el) => el.paused)).toBe(true)
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(500)
  // film : chargé au clic seulement, en plein écran ; Échap ferme et décharge
  expect(reqs.filter((l) => /film/.test(l))).toEqual([])
  await page.getByRole('button', { name: /^Regarder le film · 1 min 10$/ }).click()
  const dlg = page.getByRole('dialog'); await expect(dlg).toBeVisible(); await page.waitForTimeout(1200)
  log.push('— clic « Regarder le film » —', ...reqs.splice(0))
  expect(log.some((l) => /film-720\.mp4/.test(l)), 'film demandé au clic').toBe(true)
  await page.screenshot({ path: `${OUT}/film-plein-ecran-1366.png` })
  await page.keyboard.press('Escape'); await expect(dlg).toBeHidden()
  expect(await page.locator('video[src*="film-720"]').count()).toBe(0)
  // clic à l'extérieur ferme aussi (via l'icône son)
  await page.getByRole('button', { name: /Regarder le film avec le son/ }).click(); await expect(dlg).toBeVisible()
  await dlg.click({ position: { x: 5, y: 300 } }); await expect(dlg).toBeHidden()
  // lien vers le site ONE
  const a = page.locator('.bb-panel a[href="https://one-entreprises.ma/"]')
  await expect(a).toHaveAttribute('target', '_blank'); await expect(a).toHaveAttribute('rel', /noopener/)
  // téléphone
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500)
  await page.locator('.bb-stadium').screenshot({ path: `${OUT}/slide-video-390.png` })
  fs.writeFileSync(`${OUT}/reseau.txt`, log.join('\n'))
})

test('réduire les animations : aucune lecture automatique', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const mp4 = []; page.on('request', (r) => { if (/\.mp4/.test(r.url())) mp4.push(r.url()) })
  await page.goto('/'); await page.waitForSelector('.bb-panel')
  await page.locator('[aria-label="Panneaux"] [role="tab"]').nth(1).click(); await page.waitForTimeout(2000)
  expect(mp4).toEqual([])
})
