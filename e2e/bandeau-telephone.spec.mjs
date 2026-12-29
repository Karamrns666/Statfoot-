// Bandeau « Mesure d'audience » à la première visite sur téléphone : aucun vide au-dessus du menu, le pied de page reste
// lisible au-dessus du bandeau, et le bouton « Inscrire mon équipe » n'est pas caché dessous.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ isMobile }) => !isMobile, 'téléphone et tablette')

test.beforeEach(async ({ page }) => { await page.addInitScript(() => { window.__mblAnalyticsTest = 'G-TEST000' }) })
const banner = (page) => page.getByRole('dialog', { name: 'Mesure d’audience' })
/** haut du premier élément visible du site (résultats défilants ou menu) */
const top = (page) => page.evaluate(() => document.querySelector('header').parentElement.getBoundingClientRect().top + window.scrollY)

for (const p of ['/', '/classement', '/challenge-cup-2027/inscription']) test(`aucun vide au-dessus du menu : ${p}`, async ({ page }, info) => {
  fs.mkdirSync('test-results/bandeau', { recursive: true })
  await page.goto(p); await expect(banner(page)).toBeVisible(); await page.waitForTimeout(500)
  expect(await top(page)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: `test-results/bandeau/${info.project.name}${p.replaceAll('/', '_')}.png` })
  // tout en bas : la dernière ligne du pied de page passe au-dessus du bandeau
  if (page.viewportSize().width < 1024) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(400)
    const [f, b] = [await page.locator('footer').last().boundingBox(), await banner(page).boundingBox()]
    expect(f.y + f.height).toBeLessThanOrEqual(b.y + 6)
  }
  await banner(page).getByRole('button', { name: 'Refuser' }).click()
  await expect(banner(page)).toBeHidden()
  expect(await page.getByTestId('reserve-bandeau').evaluate((e) => e.offsetHeight)).toBe(0)
})

test('« Inscrire mon équipe » reste cliquable au-dessus du bandeau', async ({ page }) => {
  test.skip(page.viewportSize().width > 600, 'bouton fixe : téléphone seulement')
  await page.goto('/challenge-cup-2027/inscription'); await expect(banner(page)).toBeVisible()
  const cta = page.locator('.cta-bar a')
  const [c, b] = [await cta.boundingBox(), await banner(page).boundingBox()]
  expect(c.y + c.height).toBeLessThanOrEqual(b.y)
  await cta.click() // échoue si le bandeau le recouvre
  await expect(page.getByRole('heading', { name: 'Inscrivez votre équipe' })).toBeInViewport()
})
