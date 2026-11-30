// Accueil rendu par le serveur (vraies données) : visible SANS JavaScript — billboard, chiffres, résultats, classement.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium')
test.use({ javaScriptEnabled: false })

test('accueil pré-affiché sans JavaScript', async ({ page }, info) => {
  test.skip(!fs.existsSync('dist/ssr-accueil.html') && !fs.existsSync('../dist/ssr-accueil.html'), 'rendu serveur non produit')
  await page.goto('/ssr-accueil.html')
  await expect(page.locator('.bb-stadium')).toBeVisible()
  await expect(page.locator('main table').first()).toBeVisible()
  fs.mkdirSync('test-results/ssr', { recursive: true })
  await page.screenshot({ path: `test-results/ssr/accueil-sans-js-${info.project.name}.png`, fullPage: false })
})
