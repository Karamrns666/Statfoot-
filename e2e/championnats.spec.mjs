// Championnats MASTER / CHALLENGER (mode local, jeu de démonstration) puis Récompenses du mois :
//  1. répartition simulée (11 + 10 équipes de la pré-saison) → générateur aller simple : aperçu, matrice, création ;
//  2. matchs du mois joués (buts, passes, un CSC) → page admin « Récompenses du mois » (liste des buts ouverte, « contre
//     qui ») → validations → section publique, accueil, visuels. Captures téléphone et ordinateur.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium (téléphone et ordinateur)')
test.setTimeout(240_000)

const shot = async (page, info, name) => {
  fs.mkdirSync('test-results/captures-championnats', { recursive: true })
  await page.screenshot({ path: `test-results/captures-championnats/${info.project.name}-${name}.png`, fullPage: true })
}

test('calendriers aller simple puis récompenses du mois', async ({ page }, info) => {
  await page.goto('/')
  await page.waitForFunction(() => !!localStorage.getItem('statfoot:v1:Competition'))
  const setup = await page.evaluate(() => {
    const K = 'statfoot:v1:'
    const get = (n) => JSON.parse(localStorage.getItem(K + n) || '[]')
    const set = (n, v) => localStorage.setItem(K + n, JSON.stringify(v))
    const comps = get('Competition')
    const pre = comps.find((c) => c.season_id === 'season_2026' && c.phase === 'league_phase')
    const teams = [...new Set(pre.team_ids)]
    const now = new Date().toISOString()
    const rest = comps.filter((c) => !(c.season_id === pre.season_id && (c.phase === 'gold' || c.phase === 'silver')))
    rest.push({ id: 'e2e_master', season_id: pre.season_id, name: 'MASTER', phase: 'gold', format: 'league', status: 'active', team_ids: teams.slice(0, 11), color: '#E8B931', order: 2, parent_id: pre.id, created_date: now, updated_date: now })
    rest.push({ id: 'e2e_challenger', season_id: pre.season_id, name: 'CHALLENGER', phase: 'silver', format: 'league', status: 'active', team_ids: teams.slice(11, 21), color: '#7FB2E5', order: 3, parent_id: pre.id, created_date: now, updated_date: now })
    set('Competition', rest)
    set('Match', get('Match').filter((m) => m.competition_id !== 'e2e_master' && m.competition_id !== 'e2e_challenger'))
    return { teams: teams.length }
  })
  expect(setup.teams).toBeGreaterThanOrEqual(21)

  await page.goto('/admin')
  await page.locator('#email').fill('superadmin@mbl.ma')
  await page.locator('#pw').fill('mbl2026')
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL((u) => /\/admin/.test(u.pathname) && !/login/.test(u.pathname))
  await page.waitForLoadState('load')
  for (let i = 0; i < 3; i++) { try { await page.goto('/admin/tirage'); break } catch (e) { if (i === 2 || !/interrupted/.test(e.message)) throw e; await page.waitForTimeout(1000) } }

  // 1. générateur : aperçu et contrôles
  await expect(page.getByText('Calendriers des championnats · aller simple')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('11 équipes · 11 journées de 5 matchs · 10 matchs par équipe · 55 matchs')).toBeVisible()
  await expect(page.getByText('10 équipes · 9 journées de 5 matchs · 9 matchs par équipe · 45 matchs')).toBeVisible()
  await expect(page.getByText('Contrôles OK')).toHaveCount(2)
  await page.getByLabel(/Décaler le début de CHALLENGER/).check()
  await shot(page, info, '1-generateur')
  await page.getByRole('button', { name: 'Qui joue contre qui' }).first().click()
  await expect(page.getByText('MASTER · qui joue contre qui')).toBeVisible()
  expect(await page.locator('td:has-text("✗")').count()).toBe(0)
  await shot(page, info, '2-matrice')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /Créer les calendriers \(100 matchs\)/ }).click()
  await page.getByRole('button', { name: 'Confirmer la création' }).click()
  await expect(page.getByText('0/11 journées publiées')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('0/9 journées publiées')).toBeVisible()
  await shot(page, info, '3-calendriers-crees')

  const check = await page.evaluate(() => {
    const get = (n) => JSON.parse(localStorage.getItem('statfoot:v1:' + n) || '[]')
    const ms = get('Match')
    const M = ms.filter((m) => m.competition_id === 'e2e_master'), C = ms.filter((m) => m.competition_id === 'e2e_challenger')
    const comps = get('Competition'), teams = get('Team')
    const div = (id) => teams.find((t) => t.id === id)?.division_id
    return {
      master: M.length, challenger: C.length, stages: [...new Set([...M, ...C].map((m) => m.stage))], published: [...M, ...C].some((m) => m.published !== false),
      roundsM: [...new Set(M.map((m) => m.round))].length, firstC: C.find((m) => m.round === 1)?.planned_date, firstM: M.find((m) => m.round === 1)?.planned_date,
      divOk: comps.find((c) => c.id === 'e2e_master').team_ids.every((t) => div(t) === 'div_gold') && comps.find((c) => c.id === 'e2e_challenger').team_ids.every((t) => div(t) === 'div_silver'),
    }
  })
  expect(check).toMatchObject({ master: 55, challenger: 45, stages: ['league'], published: false, roundsM: 11, divOk: true })
  // CHALLENGER décalé de 2 semaines
  expect((Date.parse(check.firstC) - Date.parse(check.firstM)) / 86400_000).toBe(14)

  // 2. une journée jouée en janvier dans chaque championnat (dates, scores, buts) → récompenses du mois
  await page.evaluate(() => {
    const K = 'statfoot:v1:'
    const get = (n) => JSON.parse(localStorage.getItem(K + n) || '[]')
    const set = (n, v) => localStorage.setItem(K + n, JSON.stringify(v))
    const now = new Date().toISOString()
    const players = get('Player'), events = get('MatchEvent')
    // effectifs de démonstration : 3 joueurs par équipe s'il n'y en a pas
    for (const c of get('Competition').filter((x) => x.id === 'e2e_master' || x.id === 'e2e_challenger')) for (const t of c.team_ids) {
      if (players.some((p) => p.team_id === t)) continue
      for (const [k, fn] of [['1', 'Yassine'], ['2', 'Karim'], ['3', 'Omar']]) players.push({ id: `e2e_p_${t}_${k}`, first_name: fn, last_name: `Test ${k}`, number: Number(k) + 6, position: k === '1' ? 'FW' : 'MF', team_id: t, season_ids: ['season_2026'], status: 'active', created_date: now, updated_date: now })
    }
    set('Player', players)
    const scorer = (team, k) => players.filter((p) => p.team_id === team)[k % 3]?.id
    const ms = get('Match').map((m) => {
      if ((m.competition_id !== 'e2e_master' && m.competition_id !== 'e2e_challenger') || m.round > 2) return m
      const day = m.round === 1 ? '2027-01-08' : '2027-01-15'
      const i = Number(String(m.number).slice(3))
      const hs = i % 4, as = (i * 3) % 3
      for (let g = 0; g < hs; g++) events.push({ id: `e2e_g_${m.id}_h${g}`, match_id: m.id, team_id: m.home_team_id, type: 'goal', player_id: scorer(m.home_team_id, g), related_player_id: scorer(m.home_team_id, g + 1), minute: 5 + g * 9, period: g < 2 ? '1H' : '2H', created_date: now })
      for (let g = 0; g < as; g++) events.push({ id: `e2e_g_${m.id}_a${g}`, match_id: m.id, team_id: m.away_team_id, type: 'goal', player_id: scorer(m.away_team_id, g), minute: 8 + g * 7, period: '2H', created_date: now })
      if (i === 1) events.push({ id: `e2e_csc_${m.id}`, match_id: m.id, team_id: m.away_team_id, type: 'own_goal', player_id: scorer(m.away_team_id, 2), minute: 38, period: '2H', created_date: now })
      return { ...m, status: 'finished', validated: true, published: true, home_score: hs, away_score: as + (i === 1 ? 0 : 0), date: `${day}T20:00:00.000Z`, pitch: 'Terrain 1' }
    })
    // CSC du match 1 : compté pour l'équipe à domicile
    const m1 = ms.find((m) => m.number === 'MA-01'); if (m1) m1.home_score = (m1.home_score ?? 0) + 1
    set('Match', ms); set('MatchEvent', events)
  })
  await page.reload()
  await page.goto('/admin/recompenses-du-mois')
  await expect(page.getByRole('heading', { name: /But du mois · MASTER/ })).toBeVisible({ timeout: 30_000 })
  const lines = page.locator('ul[aria-label="Buts du mois"] > li')
  expect(await lines.count()).toBeGreaterThan(3)
  await expect(lines.first()).toContainText('contre ')
  await expect(lines.first()).toContainText('score final')
  await expect(page.getByText('Contre son camp', { exact: true })).toHaveCount(0) // CSC non proposés par défaut
  await shot(page, info, '4-admin-buts-du-mois')
  await page.getByText('Afficher les buts contre son camp').click()
  await expect(page.getByText('Contre son camp', { exact: true }).first()).toBeVisible()
  await page.getByText('Afficher les buts contre son camp').click()
  // nommer deux buts, choisir le premier, valider
  await lines.nth(0).getByRole('checkbox').check(); await lines.nth(1).getByRole('checkbox').check()
  await lines.nth(0).getByRole('button', { name: 'Choisir' }).click()
  await page.getByRole('button', { name: 'Valider le But du mois' }).click()
  const players = page.locator('ol[aria-label="Joueurs proposés"] button')
  if (await players.count()) { await players.first().click(); await expect(page.getByText('Joueur du mois validé').first()).toBeVisible() }
  else {
    // pas encore de joueur avec 2 matchs : choix d'un autre joueur avec motif
    await page.getByLabel('Autre joueur').selectOption({ index: 1 }).catch(() => null)
  }
  await page.locator('ol[aria-label="Équipes proposées"] button').first().click() // Équipe du mois n°1
  await expect(page.getByText('Équipe du mois validée').first()).toBeVisible()
  await shot(page, info, '5-admin-valide')

  await page.goto('/trophees?onglet=mois')
  await expect(page.getByText(/MASTER.*Janvier 2027/).first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('But du mois').first()).toBeVisible()
  await expect(page.getByText('Joueur du mois').first()).toBeVisible()
  await expect(page.getByText('Équipe du mois').first()).toBeVisible()
  await shot(page, info, '6-public-trophees')
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Récompenses du mois' })).toBeVisible({ timeout: 20_000 })
  await page.getByRole('heading', { name: 'Récompenses du mois' }).scrollIntoViewIfNeeded()
  await shot(page, info, '7-public-accueil')
  await page.goto('/matchs?competition=e2e_master')
  await expect(page.getByLabel('Équipe au repos')).toBeVisible({ timeout: 20_000 })
  await shot(page, info, '8-public-matchs-repos')
  await page.goto('/admin/visuels-semaine')
  await expect(page.getByRole('heading', { name: 'Récompenses du mois' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(/Joueur du mois · Janvier 2027/)).toBeVisible()
  await page.waitForTimeout(6000)
  await page.getByRole('heading', { name: 'Récompenses du mois' }).scrollIntoViewIfNeeded()
  await shot(page, info, '9-visuels-du-mois')
})
