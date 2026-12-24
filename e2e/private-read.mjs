// Lecture seule, comme un visiteur : la base refuse-t-elle les lignes « __private » (où sont rangées les inscriptions) ?
// Aucune valeur ni clé écrite dans le rapport : seulement des statuts et des nombres.
import fs from 'node:fs'
const BASE = 'https://www.ardentia-foot.com', out = []
const log = (s) => { out.push(s); console.log(s) }
const html = await (await fetch(BASE + '/')).text()
let url, key
for (const a of [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1])) {
  const t = await (await fetch(BASE + a)).text()
  url ??= t.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0]
  for (const j of t.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? []) { try { if (JSON.parse(Buffer.from(j.split('.')[1], 'base64url').toString()).role === 'anon') key = j } catch { /* */ } }
}
log(`base trouvée : ${!!url}, clé publique trouvée : ${!!key}`)
const H = { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact' }
for (const [n, q] of [['toutes les lignes lisibles', 'select=id&limit=1'], ['lignes __private', 'select=id&entity=eq.__private&limit=1'], ['inscriptions', 'select=id&entity=eq.__private&data->>ref_entity=eq.Registration&limit=1']]) {
  const r = await fetch(`${url}/rest/v1/entity_rows?${q}`, { headers: H })
  log(`${n} : HTTP ${r.status}, total ${r.headers.get('content-range')?.split('/')[1] ?? '?'}`)
}
const d = await (await fetch(BASE + '/api/data?part=current')).json()
log(`/api/data : ${d.length} lignes, dont privées ${d.filter((r) => r.entity === '__private').length}`)
fs.mkdirSync('load-out', { recursive: true }); fs.writeFileSync('load-out/prive.txt', out.join('\n'))
