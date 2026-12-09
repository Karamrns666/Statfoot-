// Un fichier de code absent (ancienne version) doit recevoir une vraie erreur 404, jamais la page du site en HTML
// (sinon : « 'text/html' is not a valid JavaScript MIME type »). Vérifie la réécriture de vercel.json.
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'

const cfg = JSON.parse(fs.readFileSync('vercel.json', 'utf8')) as { rewrites: { source: string; destination: string }[]; headers: { source: string; headers: { key: string; value: string }[] }[] }
// motif Vercel (path-to-regexp) → expression régulière (les sources utilisées ici sont des groupes « (…) » simples)
const toRe = (src: string) => new RegExp(`^${src}$`)
const spa = cfg.rewrites.find((r) => r.destination === '/app.html')!
const rewritten = (p: string) => toRe(spa.source).test(p)

describe('vercel.json : réécriture de la page du site', () => {
  it('les pages sans extension vont vers la page du site', () => {
    for (const p of ['/matchs', '/admin/match-center/abc123', '/joueurs/xyz', '/tv']) expect(rewritten(p), p).toBe(true)
  })
  it('les fichiers absents ne sont jamais remplacés par la page (404 réel)', () => {
    for (const p of ['/assets/core-ABCDEFGH.js', '/assets/MatchCenter-x1y2z3w4.js', '/assets/core-ABCDEFGH.css', '/version.json', '/files-sw.js', '/fonts/x.woff2', '/manquant.js']) expect(rewritten(p), p).toBe(false)
  })
  it('version.json et la liste des fichiers gardés ne sont jamais mis en cache', () => {
    const h = cfg.headers.find((x) => toRe(x.source.replace(/\\\./g, '\\.')).test('/version.json'))
    expect(h?.headers.find((x) => x.key === 'Cache-Control')?.value).toMatch(/no-store/)
  })
})
