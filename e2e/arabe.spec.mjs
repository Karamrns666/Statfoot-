// Lot 5 : accroche arabe « الدوري الوطني للشركات لكرة القدم » — bon caractère ي (U+064A), police Cairo chargée,
// dir="rtl", lang="ar", une seule ligne ; captures agrandies dans test-results/arabe/.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium')
const OUT = 'test-results/arabe'

test('accroche arabe', async ({ page }, info) => {
  fs.mkdirSync(OUT, { recursive: true })
  await page.goto('/'); await page.waitForSelector('.tagline-ar')
  await page.evaluate(() => document.fonts.ready)
  const ar = page.locator('.tagline-ar').first()
  await expect(ar).toHaveAttribute('dir', 'rtl'); await expect(ar).toHaveAttribute('lang', 'ar')
  const t = await ar.textContent()
  expect(t).toBe('الدوري الوطني للشركات لكرة القدم')
  expect([...t].filter((c) => c.codePointAt(0) === 0x64a).length).toBe(2) // الدوري, الوطني
  expect([...t].some((c) => c.codePointAt(0) === 0x649)).toBe(false) // jamais ى (alif maqsura)
  expect(await page.evaluate(() => document.fonts.check('700 24px "Cairo MBL"', 'ي'))).toBe(true)
  const one = await ar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getClientRects().length === 1 && el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).fontSize) * 2)
  expect(one).toBe(true)
  // la ligne ne coupe pas le bas des lettres (points du ي) : rien n'est masqué verticalement
  expect(await ar.evaluate((el) => getComputedStyle(el).overflowY)).toBe('visible')
  await ar.screenshot({ path: `${OUT}/accroche-${info.project.name}.png`, scale: 'device' })
  // agrandissement ×3 pour vérifier les points du ي
  await page.evaluate(() => { const el = document.querySelector('.tagline-ar'); el.style.transform = 'scale(3)'; el.style.transformOrigin = 'center top' })
  await page.locator('.tagline').first().screenshot({ path: `${OUT}/accroche-zoom-${info.project.name}.png` }).catch(() => null)
})
