// Rapport de la semaine (page Équipe type) sur une COPIE des vraies données publiques du site (rien n'est écrit en
// ligne) : Pré-saison J4, puis MASTER et CHALLENGER dès qu'une journée y est jouée. Captures téléphone et ordinateur.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium (téléphone et ordinateur)')
test.setTimeout(180_000)

const SKIP = new Set(['Rulebook', 'LiveState', 'MatchTeamStats', 'Draw', 'Page', '__meta'])
let rows = null
test.beforeAll(async () => {
  try {
    const r = await fetch('https://www.ardentia-foot.com/api/data?part=current')
    if (r.ok) rows = await r.json()
  } catch { rows = null }
})

test('Rapport de la semaine : Pré-saison J4 et championnats', async ({ page }, info) => {
  test.skip(!rows, 'données publiques du site indisponibles')
  fs.mkdirSync('test-results/captures-rapport', { recursive: true })
  const shot = (name) => page.screenshot({ path: `test-results/captures-rapport/${info.project.name}-${name}.png`, fullPage: true })
  await page.goto('/')
  await page.waitForFunction(() => !!localStorage.getItem('statfoot:v1:seeded'))
  const by = {}
  for (const r of rows) if (!SKIP.has(r.entity)) (by[r.entity] ??= []).push({ ...r.data, id: r.id })
  await page.evaluate((by) => { for (const [k, v] of Object.entries(by)) localStorage.setItem(`statfoot:v1:${k}`, JSON.stringify(v)) }, by)
  const comps = by.Competition.filter((c) => ['league_phase', 'gold', 'silver'].includes(c.phase))
  const played = (c) => [...new Set(by.Match.filter((m) => m.competition_id === c.id && m.status === 'finished' && m.round != null).map((m) => m.round))].sort((a, b) => a - b)

  for (const c of comps) {
    const rounds = played(c)
    if (!rounds.length) continue
    const round = c.phase === 'league_phase' && rounds.includes(4) ? 4 : rounds.at(-1)
    await page.goto(`/equipe-type?onglet=rapport&competition=${c.id}&journee=${round}`)
    await expect(page.getByRole('heading', { name: new RegExp(`${c.name} · J${round}`) })).toBeVisible({ timeout: 30_000 })
    for (const t of ['Top 10 buteurs', 'Top 10 passeurs', 'Top 10 gardiens']) {
      const sec = page.getByRole('region', { name: t })
      await expect(sec).toBeVisible()
      const n = await sec.getByRole('listitem').count()
      expect(n).toBeLessThanOrEqual(10)
    }
    // aucune ligne « 0 but » / « 0 passe »
    expect(await page.getByRole('region', { name: 'Top 10 buteurs' }).innerText()).not.toMatch(/(^|\n)0\n(but|buts)\b/i)
    await expect(page.getByRole('combobox', { name: 'Choisir la journée' })).toHaveValue(String(round))
    await page.waitForTimeout(500)
    await shot(`${c.name.toLowerCase()}-j${round}`)
    if (c.phase === 'league_phase') {
      // navigation : journée précédente puis retour, choix gardé dans l'adresse
      await page.getByRole('button', { name: 'Journée précédente' }).click()
      await expect(page).toHaveURL(new RegExp(`journee=${rounds[rounds.indexOf(round) - 1]}`))
      await page.getByRole('button', { name: 'Journée suivante' }).click()
      await expect(page).toHaveURL(new RegExp(`journee=${round}`))
      // visuel du Top 10 buteurs (même charte que les visuels de la semaine)
      await page.getByRole('button', { name: 'Télécharger : Top 10 buteurs' }).click()
      await expect(page.getByRole('dialog').locator('img')).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(300)
      await page.getByRole('dialog').screenshot({ path: `test-results/captures-rapport/${info.project.name}-visuel-buteurs.png` })
      await page.keyboard.press('Escape')
    }
  }
  // dernière journée par défaut (sans paramètre)
  await page.goto('/equipe-type?onglet=rapport')
  await expect(page.getByRole('combobox', { name: 'Choisir la journée' })).toBeVisible({ timeout: 30_000 })
})
