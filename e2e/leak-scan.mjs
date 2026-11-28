// Analyse de ce qu'expose l'API publique (/api/snapshot) : par entité, champs présents et champs contenant des
// e-mails / signatures — AUCUNE valeur n'est écrite, seulement des noms de champs et des nombres.
import fs from 'node:fs'
const BASE = process.env.BASE || 'https://www.ardentia-foot.com'
const OUT = 'leak-out'; fs.mkdirSync(OUT, { recursive: true })
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const r = await fetch(BASE + '/api/snapshot'); const rows = await r.json()
const hdr = {}; for (const [k, v] of r.headers) hdr[k] = v
const page = await fetch(BASE + '/'); const ph = {}; for (const [k, v] of page.headers) ph[k] = v
const stat = {}
const walk = (ent, path, v) => {
  const s = (stat[ent] ??= { rows: 0, keys: {} })
  if (v && typeof v === 'object') { if (Array.isArray(v)) v.forEach((x) => walk(ent, path + '[]', x)); else for (const [k, x] of Object.entries(v)) walk(ent, path ? `${path}.${k}` : k, x); return }
  const e = (s.keys[path] ??= { n: 0, email: 0, long: 0 }); e.n++
  if (typeof v === 'string') { if (EMAIL.test(v)) e.email++; if (v.startsWith('data:image') || v.length > 2000) e.long++ }
}
for (const row of rows) { (stat[row.entity] ??= { rows: 0, keys: {} }).rows++; walk(row.entity, '', row.data) }
const lines = [`snapshot ${rows.length} lignes, ${JSON.stringify(rows).length} octets JSON`, `en-têtes API : ${JSON.stringify(hdr)}`, `en-têtes page : ${JSON.stringify(ph)}`]
for (const [ent, s] of Object.entries(stat).sort()) {
  lines.push(`\n## ${ent} (${s.rows})`)
  for (const [k, e] of Object.entries(s.keys).sort()) lines.push(`  ${k}: ${e.n}${e.email ? ` · EMAIL ${e.email}` : ''}${e.long ? ` · long ${e.long}` : ''}`)
}
fs.writeFileSync(`${OUT}/rapport.txt`, lines.join('\n'))
console.log(lines.slice(0, 3).join('\n'))
