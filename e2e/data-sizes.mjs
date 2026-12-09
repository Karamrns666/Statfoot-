// Poids des données publiques par entité (nombre de lignes, Ko bruts, Ko compressés) — aucun contenu affiché.
// Écrit aussi /tmp/rows.json (lignes pour le banc local).
import fs from 'node:fs'
import zlib from 'node:zlib'
const rows = process.argv.slice(2).flatMap((f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return [] } })
fs.writeFileSync('/tmp/rows.json', JSON.stringify(rows))
const by = new Map()
for (const r of rows) { const l = by.get(r.entity) ?? []; l.push(r); by.set(r.entity, l) }
const kb = (n) => (n / 1024).toFixed(1)
let tot = 0
for (const [e, l] of [...by].sort((a, b) => JSON.stringify(b[1]).length - JSON.stringify(a[1]).length)) {
  const s = JSON.stringify(l); tot += s.length
  console.log(`${e.padEnd(20)} ${String(l.length).padStart(6)} lignes ${kb(s.length).padStart(8)} Ko bruts ${kb(zlib.brotliCompressSync(s).length).padStart(7)} Ko br`)
}
const all = JSON.stringify(rows)
console.log(`TOTAL ${rows.length} lignes ${kb(tot)} Ko bruts · ${kb(zlib.gzipSync(all).length)} Ko gzip · ${kb(zlib.brotliCompressSync(all).length)} Ko br`)
const fin = new Set(rows.filter((r) => r.entity === 'Match' && r.data?.status === 'finished').map((r) => r.id))
const ev = rows.filter((r) => r.entity === 'MatchEvent' && fin.has(r.data?.match_id))
console.log(`matchs terminés ${fin.size} · événements par match (moyenne) ${(ev.length / Math.max(1, fin.size)).toFixed(1)} · taille moyenne d'un événement ${Math.round(JSON.stringify(ev).length / Math.max(1, ev.length))} o`)
