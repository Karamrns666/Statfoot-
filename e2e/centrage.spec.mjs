// Lot 4 : billboard et blocs de page centrés à toutes les largeurs d'ordinateur (zoom 100 %, échelle Windows 125 / 150 %,
// zoom navigateur 80 à 125 %), sans défilement horizontal. Captures du billboard dans test-results/centrage/.
import { expect, test } from '@playwright/test'
import fs from 'node:fs'

test.skip(({ browserName, isMobile }) => isMobile || browserName !== 'chromium', 'Chromium, tailles simulées')
test.setTimeout(300_000)
const OUT = 'test-results/centrage'
// [largeur, hauteur utile de la fenêtre, libellé]
const SIZES = [[1280, 680, '1280'], [1366, 657, '1366'], [1440, 760, '1440'], [1536, 730, '1536'], [1600, 780, '1600'], [1920, 950, '1920'],
  [1229, 600, 'win-125-1536'], [1097, 520, 'win-125-1366'], [1024, 490, 'win-150-1536'],
  [1707, 821, 'zoom-80'], [1518, 730, 'zoom-90'], [1242, 597, 'zoom-110'], [1093, 526, 'zoom-125'], [820, 1180, 'tablette'], [390, 844, 'telephone']]

const measure = (page) => page.evaluate(() => {
  const st = document.querySelector('.bb-stadium').getBoundingClientRect(), pn = document.querySelector('.bb-panel').getBoundingClientRect()
  const sl = [...document.querySelectorAll('.bb-panel .bb-slide')].filter((e) => e.getAttribute('aria-hidden') !== 'true').at(-1)?.getBoundingClientRect()
  const vw = document.documentElement.getBoundingClientRect().width // largeur de mise en page (hors barre de défilement)
  return { vw, stadium: [st.left, vw - st.right], panel: [pn.left - st.left, st.right - pn.right], slide: sl ? [sl.left - st.left, st.right - sl.right] : null, panelW: pn.width, stadiumW: st.width, scroll: Math.round(document.documentElement.scrollWidth - vw) }
})

test('billboard centré, toutes slides, toutes largeurs', async ({ page }) => {
  fs.mkdirSync(OUT, { recursive: true })
  const lines = []
  for (const [w, h, label] of SIZES) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto('/'); await page.waitForSelector('.bb-panel')
    await page.emulateMedia({ reducedMotion: 'reduce' }) // changements de panneau instantanés
    const dots = page.locator('[aria-label="Panneaux"] [role="tab"]')
    const n = await dots.count()
    const visible = await dots.first().isVisible() // téléphone : compteur à la place des points
    for (let k = 0; k < n; k++) {
      if (visible) await dots.nth(k).click(); else if (k > 0) await page.getByRole('button', { name: 'Panneau suivant' }).click()
      await page.waitForTimeout(350)
      const m = await measure(page)
      lines.push(`${label} slide ${k + 1}/${n} : billboard ${Math.round(m.stadiumW)} px (marges ${m.stadium.map(Math.round).join(' / ')}), panneau ${Math.round(m.panelW)} px (écart ${m.panel.map(Math.round).join(' / ')})${m.slide ? `, contenu ${m.slide.map(Math.round).join(' / ')}` : ''}, défilement horizontal ${m.scroll}`)
      expect.soft(Math.abs(m.stadium[0] - m.stadium[1]), `${label} billboard`).toBeLessThanOrEqual(8)
      expect.soft(Math.abs(m.panelW - m.stadiumW), `${label} slide ${k + 1} : panneau pleine largeur`).toBeLessThanOrEqual(2)
      expect.soft(m.scroll, `${label} défilement horizontal`).toBeLessThanOrEqual(0)
      if (['1366', '1920', 'telephone', 'zoom-125'].includes(label)) await page.locator('.bb-stadium').screenshot({ path: `${OUT}/billboard-${label}-slide${k + 1}.png` })
    }
  }
  fs.writeFileSync(`${OUT}/mesures-billboard.txt`, lines.join('\n'))
})

test('pages principales : blocs centrés, pas de défilement horizontal', async ({ page }) => {
  fs.mkdirSync(OUT, { recursive: true })
  const lines = []
  await page.goto('/'); await page.waitForTimeout(800)
  const team = await page.evaluate(() => JSON.parse(localStorage.getItem('statfoot:v1:Team') || '[]')[0]?.id)
  const player = await page.evaluate(() => JSON.parse(localStorage.getItem('statfoot:v1:Player') || '[]')[0]?.id)
  const pages = ['/', '/matchs', '/pre-saison', '/classement', '/equipes', `/equipes/${team}`, '/joueurs', `/joueurs/${player}`, '/trophees', '/reglement', '/match-des-capitaines', '/tv']
  for (const [w, h, label] of [[1366, 657, '1366'], [1920, 950, '1920'], [1280, 680, '1280'], [390, 844, 'telephone']]) {
    await page.setViewportSize({ width: w, height: h })
    for (const p of pages) {
      await page.goto(p); await page.waitForTimeout(900)
      const r = await page.evaluate(() => {
        const vw = document.documentElement.getBoundingClientRect().width
        const blocks = [...document.querySelectorAll('header > div, main, main > *, footer > div')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 200 && b.height > 20 && getComputedStyle(e).position !== 'fixed' && !/\bm[lr]-auto\b/.test(String(e.className)) })
        const bad = blocks.map((e) => { const b = e.getBoundingClientRect(); return { tag: e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ').slice(0, 2).join('.') : ''), l: Math.round(b.left), r: Math.round(vw - b.right) } }).filter((x) => Math.abs(x.l - x.r) > 8)
        return { scroll: Math.round(document.documentElement.scrollWidth - vw), bad }
      })
      lines.push(`${label} ${p} : défilement ${r.scroll}${r.bad.length ? ' · blocs décentrés : ' + r.bad.map((b) => `${b.tag} (${b.l} / ${b.r})`).join(', ') : ''}`)
      expect.soft(r.scroll, `${label} ${p} défilement horizontal`).toBeLessThanOrEqual(0)
      expect.soft(r.bad, `${label} ${p} blocs décentrés`).toEqual([])
    }
  }
  fs.writeFileSync(`${OUT}/mesures-pages.txt`, lines.join('\n'))
})
