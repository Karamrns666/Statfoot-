// Contrôle de sécurité du site en ligne, SANS connexion (comme n'importe quel visiteur). N'écrit aucune donnée
// personnelle dans le rapport : seulement des noms de champs, des nombres et des statuts HTTP.
import fs from 'node:fs'
const BASE = process.env.BASE || 'https://www.ardentia-foot.com'
const OUT = 'security-out'; fs.mkdirSync(OUT, { recursive: true })
const out = []; const log = (s) => { out.push(s); console.log(s) }
let fail = 0; const bad = (s) => { fail++; log('❌ ' + s) }; const ok = (s) => log('✅ ' + s)
const EMAIL = /^\s*[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\s*$/
const FORBIDDEN = /^(created_by|updated_by|validated_by|performed_by|operator|approved_by|filled_by|lock_user_name|lock_user_id|lock_user_email|voter_key|manager_signature|referee_signature|seed|revisions|waivers|sheet|birth_date|cin|employment_proof|documents|contact_email|contact_phone|contact_name|phone)$/
function scan(rows, label) {
  const hits = {}
  const walk = (ent, path, v) => {
    if (Array.isArray(v)) return v.forEach((x) => walk(ent, path + '[]', x))
    if (v && typeof v === 'object') return Object.entries(v).forEach(([k, x]) => { const p = path ? `${path}.${k}` : k; if (FORBIDDEN.test(k) && !(ent === 'Settings' && /^contact_(email|phone)$/.test(k))) hits[`${ent}.${p} (champ interne)`] = (hits[`${ent}.${p} (champ interne)`] ?? 0) + 1; walk(ent, p, x) })
    if (typeof v === 'string' && EMAIL.test(v) && !(ent === 'Settings' && path === 'contact_email')) hits[`${ent}.${path} (e-mail)`] = (hits[`${ent}.${path} (e-mail)`] ?? 0) + 1
  }
  for (const r of rows) walk(r.entity, '', r.data)
  const ents = new Set(rows.map((r) => r.entity))
  for (const e of ['__private', 'AdminUser', 'AuditLog', 'DisciplineCase', 'ProcesVerbal', 'RefereeEvaluation', 'Referee', 'ClientError']) if (ents.has(e)) hits[`${e} (entité privée lisible)`] = rows.filter((r) => r.entity === e).length
  const k = Object.keys(hits)
  if (k.length) bad(`${label} : ${k.length} type(s) d'information privée exposés → ${k.map((x) => `${x} ×${hits[x]}`).join(' ; ')}`)
  else ok(`${label} : ${rows.length} lignes, aucune adresse e-mail (hors contact public), signature, verrou, graine ni identifiant interne`)
}

// 1. API publiques
const snap = await fetch(BASE + '/api/snapshot')
const rows = snap.ok ? await snap.json() : []
log(`/api/snapshot : HTTP ${snap.status}, ${rows.length} lignes`)
if (rows.length) scan(rows, '/api/snapshot')
for (const p of ['current', 'history']) {
  const r = await fetch(`${BASE}/api/data?part=${p}`)
  const d = r.ok ? await r.json() : []
  log(`/api/data?part=${p} : HTTP ${r.status}, ${d.length} lignes, ${Math.round(JSON.stringify(d).length / 1024)} Ko (non compressé), ${r.headers.get('content-encoding') ?? 'sans compression'}`)
  if (d.length) scan(d, `/api/data?part=${p}`)
}
for (const p of ['/api/data', '/api/data?part=tout', '/api/inconnue']) { const r = await fetch(BASE + p); (r.status === 404 ? ok : bad)(`${p} → HTTP ${r.status}`) }
// erreur publique sans détail technique
{ const r = await fetch(BASE + '/api/media', { method: 'POST', body: '{}' }); const t = await r.text(); ((/at |Error:|stack|\.js:\d+/.test(t)) ? bad : ok)(`/api/media sans connexion → HTTP ${r.status}, réponse sans trace technique`) }

// 2. Clé publique (anon) trouvée dans le JavaScript du site : contrôle de la base directement
const html = await (await fetch(BASE + '/')).text()
const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1])
let url, key; const roles = new Set()
for (const a of assets) {
  const t = await (await fetch(BASE + a)).text()
  url ??= t.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0]
  for (const j of t.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) ?? []) {
    try { const p = JSON.parse(Buffer.from(j.split('.')[1], 'base64url').toString()); roles.add(p.role); if (p.role === 'anon') key = j } catch { /* */ }
  }
}
if ([...roles].some((r) => r !== 'anon')) bad(`clé(s) non publique(s) dans le JavaScript envoyé au navigateur : rôles ${[...roles].join(', ')}`)
else ok(`JavaScript du site : seule la clé publique « anon » est présente (${assets.length} fichiers lus)`)
if (url && key) {
  const H = { apikey: key, Authorization: `Bearer ${key}` }
  const all = []
  for (let off = 0; ; off += 1000) { const r = await fetch(`${url}/rest/v1/entity_rows?select=entity,id,data&deleted=is.false&order=entity.asc,id.asc&limit=1000&offset=${off}`, { headers: H }); const p = r.ok ? await r.json() : []; all.push(...p); if (p.length < 1000) break }
  scan(all, 'Base Supabase lue avec la clé publique')
  // écriture refusée avec la clé publique
  const w = await fetch(`${url}/rest/v1/entity_rows`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ entity: '__security_probe', id: 'probe', data: { id: 'probe' }, deleted: true }) })
  if (w.ok) bad(`ÉCRITURE ACCEPTÉE avec la clé publique (HTTP ${w.status})`); else ok(`écriture refusée avec la clé publique (HTTP ${w.status})`)
  const u = await fetch(`${url}/rest/v1/entity_rows?entity=eq.__security_probe`, { method: 'PATCH', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ deleted: true }) })
  const ur = u.ok ? await u.json() : []
  if (u.ok && ur.length) bad('modification acceptée avec la clé publique'); else ok(`modification refusée / sans effet avec la clé publique (HTTP ${u.status})`)
  const ap = await fetch(`${url}/rest/v1/admin_profiles?select=id&limit=1`, { headers: H }); const apj = ap.ok ? await ap.json() : []
  if (apj.length) bad('profils administrateurs lisibles avec la clé publique'); else ok(`profils administrateurs non lisibles (HTTP ${ap.status}, 0 ligne)`)
  const st = await fetch(`${url}/storage/v1/object/media/security-probe.txt`, { method: 'POST', headers: { ...H, 'Content-Type': 'text/plain' }, body: 'probe' })
  if (st.ok) bad(`envoi de fichier accepté avec la clé publique (HTTP ${st.status})`); else ok(`envoi de fichier refusé avec la clé publique (HTTP ${st.status})`)
} else bad('clé publique ou adresse Supabase introuvable dans le JavaScript')

// 3. En-têtes de sécurité
const h = (await fetch(BASE + '/')).headers
for (const [k, re] of [['strict-transport-security', /max-age=\d{8,}.*includeSubDomains/], ['x-content-type-options', /nosniff/], ['x-frame-options', /DENY/], ['referrer-policy', /strict-origin-when-cross-origin/], ['permissions-policy', /camera=\(\).*microphone=\(\).*geolocation=\(\)/], ['cross-origin-opener-policy', /same-origin/]])
  (re.test(h.get(k) ?? '') ? ok : bad)(`en-tête ${k}: ${h.get(k) ?? 'absent'}`)
const csp = h.get('content-security-policy') ?? h.get('content-security-policy-report-only')
;(csp ? ok : bad)(`Content-Security-Policy${h.get('content-security-policy') ? '' : ' (mode rapport)'} : ${csp ? 'présente' : 'absente'}`)
;(h.get('access-control-allow-origin') === '*' ? bad : ok)(`Access-Control-Allow-Origin sur la page : ${h.get('access-control-allow-origin') ?? 'absent'}`)
// 4. Fichiers inconnus : vrai 404
for (const p of ['/fichier-inconnu.json', '/inconnu.txt', '/x/y.xml']) { const r = await fetch(BASE + p); (r.status === 404 ? ok : bad)(`${p} → HTTP ${r.status}`) }
// 5. Violations de la CSP (mode rapport ou appliquée) en parcourant les pages publiques dans Chromium
try {
  const { chromium } = await import('@playwright/test')
  const b = await chromium.launch(); const pg = await b.newPage()
  const v = new Map()
  await pg.exposeFunction('__cspv', (d) => v.set(d, (v.get(d) ?? 0) + 1))
  await pg.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__cspv(`${e.effectiveDirective} ← ${(e.blockedURI || 'inline').replace(/\?.*/, '').slice(0, 80)}${e.disposition === 'report' ? ' (rapport)' : ''}`)))
  pg.on('console', (m) => { if (/Content Security Policy/i.test(m.text()) && !/ignored when delivered in a report-only/.test(m.text())) v.set('console : ' + m.text().slice(0, 140), 1) })
  for (const p of ['/', '/classement', '/joueurs', '/equipes', '/matchs', '/trophees', '/statistiques', '/reglement', '/badges', '/glossaire', '/confidentialite', '/admin/login']) { await pg.goto(BASE + p, { waitUntil: 'networkidle', timeout: 45_000 }).catch(() => null); await pg.waitForTimeout(1500) }
  await b.close()
  if (v.size) bad(`CSP : ${v.size} type(s) de violation → ${[...v].map(([k, n]) => `${k} ×${n}`).join(' ; ')}`)
  else ok('CSP : aucune violation sur 12 pages publiques')
} catch (e) { bad('CSP : contrôle navigateur impossible (' + e.message.slice(0, 80) + ')') }
fs.writeFileSync(`${OUT}/rapport.txt`, out.join('\n') + `\n\n${fail ? `${fail} PROBLÈME(S)` : 'AUCUN PROBLÈME'}\n`)
