// Lot 2 : carte flottante « Inscriptions ouvertes · ONE 2027 » — taille, position, lien, fermeture mémorisée,
// captures à 360, 390, 768 et 1440 px sur Accueil, Classement et Joueurs (test-results/annonce/).
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName, isMobile }) => isMobile || browserName !== 'chromium', 'Chromium, largeurs simulées')
test.setTimeout(180_000)
const OUT = 'test-results/annonce'

test('annonce ONE 2027', async ({ page }) => {
  fs.mkdirSync(OUT, { recursive: true })
  const card = page.getByRole('complementary', { name: 'Annonce' })
  for (const w of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width: w, height: w < 768 ? 780 : 900 })
    for (const [path, name] of [['/', 'accueil'], ['/classement', 'classement'], ['/joueurs', 'joueurs']]) {
      await page.goto(path); await expect(card).toBeVisible(); await page.waitForTimeout(800)
      const b = await card.boundingBox()
      const vw = await page.evaluate(() => document.documentElement.getBoundingClientRect().width)
      if (w >= 640) { expect(Math.abs(b.width - 495)).toBeLessThanOrEqual(2); expect(Math.round(b.x)).toBe(16); expect(b.height).toBeGreaterThanOrEqual(72) }
      else { expect(Math.round(b.x)).toBe(12); expect(Math.round(vw - b.x - b.width)).toBe(12) }
      expect(Math.round(await page.evaluate(() => innerHeight) - b.y - b.height)).toBe(16)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= Math.ceil(document.documentElement.getBoundingClientRect().width))).toBe(true)
      await page.screenshot({ path: `${OUT}/${name}-${w}.png` })
    }
  }
  const link = card.getByRole('link', { name: /Visiter le site ONE/ })
  await expect(link).toHaveAttribute('href', 'https://one-entreprises.ma/')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)
  const close = card.getByRole('button', { name: "Fermer l'annonce" })
  const cb = await close.boundingBox(); expect(cb.width).toBeGreaterThanOrEqual(44); expect(cb.height).toBeGreaterThanOrEqual(44)
  // le bas de page reste lisible : le pied de page n'est pas sous la carte
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/bas-de-page-1440.png` })
  await close.click(); await expect(card).toBeHidden()
  await page.reload(); await page.waitForTimeout(1000); await expect(card).toBeHidden()
  // 8 jours plus tard : de nouveau visible
  await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('statfoot:annonce-fermee')); v.at -= 8 * 864e5; localStorage.setItem('statfoot:annonce-fermee', JSON.stringify(v)) })
  await page.reload(); await expect(card).toBeVisible()
})
