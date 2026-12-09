// Le temps réel Supabase (diffusion « broadcast ») fonctionne-t-il sur le projet du site ?
// Adresse et clé publique lues dans le code du site en ligne (jamais affichées). Résultat : OK / KO + délais.
const site = 'https://www.ardentia-foot.com'
const html = await (await fetch(`${site}/app.html`)).text().catch(() => '')
const core = [...html.matchAll(/\/assets\/[^"']+\.js/g)].map((m) => m[0])
let url = '', key = ''
for (const f of core) { const js = await (await fetch(site + f)).text(); url ||= js.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/)?.[0] ?? ''; key ||= js.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/)?.[0] ?? ''; if (url && key) break }
if (!url || !key) { console.log('KO : adresse ou clé introuvable dans le code du site'); process.exit(0) }
const topic = `sonde-${Math.random().toString(36).slice(2, 8)}`
const ws = (n) => new Promise((ok, ko) => {
  const s = new WebSocket(`${url.replace('https', 'wss')}/realtime/v1/websocket?apikey=${key}&vsn=1.0.0`)
  s.onopen = () => s.send(JSON.stringify({ topic: `realtime:${topic}`, event: 'phx_join', payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false }, access_token: key }, ref: '1', join_ref: '1' }))
  s.onmessage = (m) => { const d = JSON.parse(m.data); if (d.event === 'phx_reply' && d.ref === '1') d.payload.status === 'ok' ? ok(s) : ko(new Error(`${n} : adhésion refusée (${JSON.stringify(d.payload).slice(0, 200)})`)) }
  s.onerror = () => ko(new Error(`${n} : connexion impossible`))
  setTimeout(() => ko(new Error(`${n} : délai dépassé`)), 10000)
})
try {
  const t0 = Date.now()
  const [a, b] = await Promise.all([ws('A'), ws('B')])
  console.log(`connexion + adhésion : ${Date.now() - t0} ms`)
  const got = (s) => new Promise((ok) => { s.onmessage = (m) => { const d = JSON.parse(m.data); if (d.event === 'broadcast') ok(d.payload) }; setTimeout(() => ok(null), 8000) })
  let t = Date.now(); let p = got(b)
  a.send(JSON.stringify({ topic: `realtime:${topic}`, event: 'broadcast', payload: { type: 'broadcast', event: 'chg', payload: { x: 1 } }, ref: '2', join_ref: '1' }))
  console.log(`diffusion par websocket : ${(await p) ? `OK en ${Date.now() - t} ms` : 'KO (rien reçu)'}`)
  t = Date.now(); p = got(b)
  const r = await fetch(`${url}/realtime/v1/api/broadcast`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ topic, event: 'chg', payload: { x: 2 }, private: false }] }) })
  console.log(`diffusion par requête HTTP : statut ${r.status} · ${(await p) ? `OK reçue en ${Date.now() - t} ms` : 'KO (rien reçu)'}`)
  a.close(); b.close()
} catch (e) { console.log('KO', e.message) }
process.exit(0)
