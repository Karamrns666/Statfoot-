// Trophées → Statistiques : TOP 10 dans chaque bloc, sur une COPIE des données publiques du site (rien n'est écrit en ligne).
// Compare avec le site en ligne (5 premiers identiques) et recompte des joueurs des rangs 6 à 10 dans les feuilles de match.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium (téléphone et ordinateur)')
test.setTimeout(240_000)
const LIVE = 'https://www.ardentia-foot.com', DIR = 'test-results/captures-top10'
const SKIP = new Set(['Rulebook', 'LiveState', 'MatchTeamStats', 'Draw', 'Page', '__meta'])
const TITLES = ['Buts', 'Passes décisives', 'XP', 'Clean sheets', 'Arrêts', 'Cartons jaunes', 'Matchs joués']
let rows = null
test.beforeAll(async () => { try { const r = await fetch(`${LIVE}/api/data?part=current`); if (r.ok) rows = await r.json() } catch { rows = null } })

/** Blocs affichés : { titre: [[rang, id joueur, nom, valeur], …] } */
const read = (page) => page.evaluate((T) => Object.fromEntries([...document.querySelectorAll('h3')].filter((h) => T.includes(h.textContent)).map((h) => {
  const card = h.parentElement.parentElement
  return [h.textContent, [...card.querySelectorAll('a[href^="/joueurs/"]')].map((a) => { const s = [...a.children]; return [Number(s[0].textContent), a.getAttribute('href').split('/').pop(), s.at(-2).textContent, Number(s.at(-1).textContent)] })]
})), TITLES)
const openStats = async (page, name) => {
  await page.getByRole('tablist', { name: 'Phase de la ligue' }).getByRole('tab', { name, exact: true }).click()
  await page.getByRole('tab', { name: 'Statistiques', exact: true }).click()
  await page.locator('h3', { hasText: 'Matchs joués' }).waitFor()
}

test('Statistiques : top 10 en Pré-saison, MASTER et CHALLENGER', async ({ page }, info) => {
  test.skip(!rows, 'données publiques du site indisponibles')
  fs.mkdirSync(DIR, { recursive: true })
  const calls = []
  page.on('request', (r) => { if (/\/api\/data|\/rest\/v1/.test(r.url())) calls.push(r.url()) })
  await page.goto('/')
  await page.waitForFunction(() => !!localStorage.getItem('statfoot:v1:seeded'))
  const by = {}
  for (const r of rows) if (!SKIP.has(r.entity)) (by[r.entity] ??= []).push({ ...r.data, id: r.id })
  await page.evaluate((by) => { for (const [k, v] of Object.entries(by)) localStorage.setItem(`statfoot:v1:${k}`, JSON.stringify(v)) }, by)
  await page.goto('/trophees')
  await page.getByRole('tablist', { name: 'Phase de la ligue' }).getByRole('tab').first().waitFor({ timeout: 60_000 })
  const labels = await page.getByRole('tablist', { name: 'Phase de la ligue' }).getByRole('tab').allTextContents()
  const now = {}, proof = { sections: {}, controle: [] }
  for (const [i, name] of labels.entries()) {
    await page.getByRole('tablist', { name: 'Phase de la ligue' }).getByRole('tab', { name, exact: true }).click()
    if (!(await page.getByRole('tab', { name: 'Statistiques', exact: true }).isVisible().catch(() => false))) { proof.sections[name] = 'pas encore formée'; await page.screenshot({ path: `${DIR}/${info.project.name}-${i + 1}-${name.toLowerCase()}.png`, fullPage: true }); continue }
    const before = calls.length
    await openStats(page, name)
    const b = (now[name] = await read(page))
    expect(Object.keys(b)).toEqual(TITLES)
    for (const t of TITLES) {
      expect(b[t].length, `${name} ${t}`).toBeLessThanOrEqual(10)
      expect(b[t].map((r) => r[0])).toEqual(b[t].map((_, k) => k + 1))
      expect(b[t].every((r, k) => r[3] > 0 && (!k || b[t][k - 1][3] >= r[3])), `${name} ${t} : ordre et jamais 0`).toBe(true)
    }
    expect(calls.length, 'aucun chargement de plus').toBe(before)
    // même hauteur sur une ligne, rien ne dépasse de l'écran, chiffres du rang 10 sur une ligne
    const box = await page.evaluate((T) => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, cards: [...document.querySelectorAll('h3')].filter((h) => T.includes(h.textContent)).map((h) => { const r = h.parentElement.parentElement.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)] }) }), TITLES)
    expect(box.over).toBeLessThanOrEqual(0)
    for (const [top, h] of box.cards) for (const [t2, h2] of box.cards) if (top === t2) expect(Math.abs(h - h2)).toBeLessThanOrEqual(1)
    // capture : annonce fermée, photos des joueurs toutes chargées
    const close = page.getByRole('button', { name: /Fermer/ }).first()
    if (await close.isVisible().catch(() => false)) await close.click()
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)) } })
    await page.waitForFunction(() => [...document.querySelectorAll('main img')].every((i) => i.complete), null, { timeout: 30_000 }).catch(() => {})
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${DIR}/${info.project.name}-${i + 1}-${name.toLowerCase()}.png`, fullPage: true })
    proof.sections[name] = Object.fromEntries(TITLES.map((t) => [t, b[t].length]))
  }

  expect(labels).toHaveLength(3)
  expect(Object.keys(now).length).toBeGreaterThan(0)
  expect(Object.values(now)[0].Buts.length).toBeGreaterThan(5)

  // site en ligne : les 5 premiers de chaque bloc sont les mêmes
  await page.goto(`${LIVE}/trophees`)
  await page.getByRole('tablist', { name: 'Phase de la ligue' }).waitFor({ timeout: 60_000 })
  for (const name of Object.keys(now)) {
    await openStats(page, name)
    const live = await read(page)
    for (const t of TITLES) expect(now[name][t].slice(0, 5), `${name} ${t} : 5 premiers`).toEqual(live[t].slice(0, 5))
    proof.sections[name].en_ligne = Object.fromEntries(TITLES.map((t) => [t, live[t].length]))
  }

  // recompte direct dans les feuilles de match : joueurs des rangs 6 à 10
  const comp = Object.fromEntries(by.Competition.map((c) => [c.id, c])), team = Object.fromEntries(by.Team.map((t) => [t.id, t.short_name]))
  const TYPE = { Buts: (e, id) => e.type === 'goal' && e.player_id === id, 'Passes décisives': (e, id) => e.type === 'goal' && e.related_player_id === id && e.player_id !== id, 'Cartons jaunes': (e, id) => ['yellow_card', 'second_yellow'].includes(e.type) && e.player_id === id }
  for (const [name, b] of Object.entries(now)) for (const [t, ok] of Object.entries(TYPE)) for (const [rank, id, who, value] of b[t].slice(5)) {
    const ph = { MASTER: 'gold', CHALLENGER: 'silver' }[name.toUpperCase()]
    const ms = by.Match.filter((m) => m.status === 'finished' && typeof m.home_score === 'number' && m.published !== false && (comp[m.competition_id]?.phase === 'league_phase' || (ph && comp[m.competition_id]?.phase === ph)))
    const detail = ms.map((m) => [m, (by.MatchEvent ?? []).filter((e) => e.match_id === m.id && ok(e, id)).length]).filter(([, n]) => n).sort((x, y) => x[0].date.localeCompare(y[0].date)).map(([m, n]) => `${m.date.slice(0, 10)} ${team[m.home_team_id]} ${m.home_score}-${m.away_score} ${team[m.away_team_id]} : ${n}`)
    const sum = detail.reduce((a, d) => a + Number(d.split(' : ').at(-1)), 0)
    proof.controle.push({ section: name, bloc: t, rang: rank, joueur: who, affiche: value, feuilles: sum, detail })
    expect(sum, `${name} ${t} ${who}`).toBe(value)
  }
  fs.writeFileSync(`${DIR}/${info.project.name}-preuve.json`, JSON.stringify({ ...proof, blocs: now }, null, 1))
})
