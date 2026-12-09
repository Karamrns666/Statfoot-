// Banc d'essai local : faux Supabase (REST entity_rows, auth, stockage, temps réel) + serveur du site construit
// (fichiers compressés comme sur Vercel, réécriture SPA, vrais gestionnaires /api/data du dépôt testé).
// Sert aux mesures de consommation (avant / après) et aux tests de bout en bout. Jamais déployé.
//
//   node e2e/mock/server.mjs --dist dist-e2e --api ./api --site 4180 --supa 54321 [--data rows.json] [--match <id>]
//
// Points de contrôle pour les tests : GET /__mock/stats, GET /__mock/rows?entity=&match=, POST /__mock/flaky (n réponses
// perdues après traitement : le navigateur croit à un échec et renvoie), POST /__mock/reset-stats.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d }
const DIST = path.resolve(arg('dist', 'dist-e2e'))
const API = path.resolve(arg('api', 'api'))
const SITE = +arg('site', 4180), SUPA = +arg('supa', 54321)
const DATA = arg('data', '')
const MATCH = arg('match', '')

// ---------------------------------------------------------------------------------------------------------------
//  Données
// ---------------------------------------------------------------------------------------------------------------
let lastUs = 0
/** horodatage croissant au format Postgres (microsecondes), à l'heure réelle */
const stamp = () => { lastUs = Math.max(Date.now() * 1000, lastUs + 1); const ms = Math.floor(lastUs / 1000); return new Date(ms).toISOString().replace('Z', '') + String(lastUs % 1000).padStart(3, '0') + '+00:00' }
const rows = new Map() // `${entity}\0${id}` → { entity, id, data, deleted, updated_at }
const put = (entity, id, data, deleted = false) => rows.set(`${entity}\u0000${id}`, { entity, id, data, deleted, updated_at: stamp() })

function synthetic() {
  put('__meta', 'init', { id: 'init', at: new Date().toISOString() })
  put('__meta', 'migrations', { id: 'migrations', version: 9999 })
  put('Settings', 'settings', { id: 'settings', league_name: 'Ligue test', motm_vote_minutes_after: 15 })
  put('Season', 's26', { id: 's26', name: '2026', is_active: true, start_date: '2026-09-01' })
  put('Season', 's25', { id: 's25', name: '2025', is_active: false, start_date: '2025-09-01' })
  const teams = []
  for (let i = 0; i < 24; i++) { const id = `t${i}`; teams.push(id); put('Team', id, { id, name: `Équipe ${i + 1}`, short_name: `EQ${i + 1}`, season_id: 's26', primary_color: '#224488' }) }
  put('Competition', 'c1', { id: 'c1', name: 'MASTER', season_id: 's26', team_ids: teams.slice(0, 12), phase: 'groups', half_duration_min: 20 })
  put('Competition', 'c2', { id: 'c2', name: 'CHALLENGER', season_id: 's26', team_ids: teams.slice(12), phase: 'groups', half_duration_min: 20 })
  let p = 0
  for (const t of teams) for (let k = 0; k < 14; k++) { const id = `p${p++}`; put('Player', id, { id, team_id: t, first_name: `Prénom${p}`, last_name: `Nom${p}`, number: k + 1, position: k ? 'FW' : 'GK', season_ids: ['s26'], photo_url: `/media/p${p}.jpg`, bio: 'x'.repeat(200) }) }
  let ev = 0
  const kinds = ['shot_on_target', 'shot_off_target', 'corner', 'foul', 'throw_in', 'free_kick', 'save', 'goal', 'yellow_card']
  for (const [ci, list] of [[1, teams.slice(0, 12)], [2, teams.slice(12)]]) {
    for (let r = 1; r <= 11; r++) for (let k = 0; k < 6; k++) {
      const h = list[(k + r) % 12], a = list[(11 - k + r) % 12]; if (h === a) continue
      const id = `m${ci}_${r}_${k}`, done = r <= 8
      put('Match', id, { id, competition_id: `c${ci}`, season_id: 's26', round: r, home_team_id: h, away_team_id: a, date: `2026-1${r > 5 ? 2 : 1}-${String(r * 2).padStart(2, '0')}T20:00:00`, status: done ? 'finished' : 'scheduled', validated: done, home_score: done ? 2 : null, away_score: done ? 1 : null, pitch: 'Terrain 1' })
      if (done) for (let e = 0; e < 90; e++) { const eid = `e${ev++}`; put('MatchEvent', eid, { id: eid, match_id: id, team_id: e % 2 ? a : h, type: kinds[e % kinds.length], period: e < 45 ? '1H' : '2H', minute: 1 + (e % 40), player_id: `p${(e * 7) % 336}`, client_id: `c${eid}`, created_date: '2026-11-01T20:00:00Z' }) }
      if (done) for (const t of [h, a]) put('Lineup', `l_${id}_${t}`, { id: `l_${id}_${t}`, match_id: id, team_id: t, validated: true, present_ids: [], starter_ids: [] })
    }
  }
}

function loadData() {
  if (DATA && fs.existsSync(DATA)) {
    for (const r of JSON.parse(fs.readFileSync(DATA, 'utf8'))) put(r.entity, r.id, r.data, !!r.deleted)
    put('__meta', 'init', { id: 'init', at: new Date().toISOString() })
    put('__meta', 'migrations', { id: 'migrations', version: 9999 })
  } else synthetic()
  // match utilisé pour la saisie : en cours (1re mi-temps lancée), compositions validées
  const all = [...rows.values()]
  const active = all.find((r) => r.entity === 'Season' && r.data?.is_active)?.id
  const pick = MATCH ? all.find((r) => r.entity === 'Match' && r.id === MATCH)
    : all.filter((r) => r.entity === 'Match' && r.data.season_id === active && r.data.status === 'scheduled' && r.data.home_team_id && r.data.away_team_id).sort((a, b) => String(a.data.date).localeCompare(String(b.data.date)))[0]
  if (!pick) throw new Error('aucun match à saisir')
  const m = pick.data
  put('Match', m.id, { ...m, status: 'live', date: new Date().toISOString().slice(0, 19), referee_id: 'ref1', referee_name: 'Arbitre Test' })
  for (const r of all) if (r.entity === 'LiveState' && r.data.match_id === m.id) rows.delete(`LiveState\u0000${r.id}`)
  put('LiveState', `ls_${m.id}`, { id: `ls_${m.id}`, match_id: m.id, period: '1H', running: true, period_started_at: Date.now(), period_elapsed_ms: 0, added_time: {}, possession: { current: 'dead', since: Date.now(), by_period: {} }, version: 1 })
  for (const t of [m.home_team_id, m.away_team_id]) {
    const ps = all.filter((r) => r.entity === 'Player' && r.data.team_id === t && !r.deleted).map((r) => r.id)
    put('Lineup', `lu_${m.id}_${t}`, { id: `lu_${m.id}_${t}`, match_id: m.id, team_id: t, validated: true, present_ids: ps.slice(0, 10), starter_ids: ps.slice(0, 6), goalkeeper_id: ps[0], captain_id: ps[1], numbers: {} })
  }
  return m.id
}
const matchId = loadData()

// ---------------------------------------------------------------------------------------------------------------
//  Statistiques (pour les tests)
// ---------------------------------------------------------------------------------------------------------------
const stats = { rest: [], joins: [], broadcasts: 0, restBroadcasts: 0, sockets: 0, uploads: [], posts: [] }
let flaky = 0

// ---------------------------------------------------------------------------------------------------------------
//  Filtres PostgREST (sous-ensemble utilisé par le site)
// ---------------------------------------------------------------------------------------------------------------
function splitTop(s) { const out = []; let depth = 0, cur = ''; for (const c of s) { if (c === '(') depth++; if (c === ')') depth--; if (c === ',' && depth === 0) { out.push(cur); cur = '' } else cur += c } if (cur) out.push(cur); return out }
const colVal = (r, col) => { if (col.startsWith('data->>')) { const v = r.data?.[col.slice(7)]; return v == null ? null : String(v) } return r[col] }
function cond(col, expr) {
  let neg = false
  if (expr.startsWith('not.')) { neg = true; expr = expr.slice(4) }
  const dot = expr.indexOf('.'), op = expr.slice(0, dot), val = expr.slice(dot + 1)
  const f = (r) => {
    const v = colVal(r, col)
    switch (op) {
      case 'eq': return String(v) === val
      case 'neq': return String(v) !== val
      case 'gt': return v != null && String(v) > val
      case 'gte': return v != null && String(v) >= val
      case 'lt': return v != null && String(v) < val
      case 'is': return val === 'null' ? v == null : String(v) === val
      case 'in': { const set = new Set(val.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, ''))); return set.has(String(v)) }
      default: return true
    }
  }
  return neg ? (r) => !f(r) : f
}
function orFilter(expr) {
  const parts = splitTop(expr.replace(/^\(|\)$/g, '')).map((p) => { const i = p.indexOf('.'); const col = p.slice(0, i); return cond(col, p.slice(i + 1)) })
  return (r) => parts.some((f) => f(r))
}
function query(qs) {
  const q = new URLSearchParams(qs)
  const filters = []
  for (const [k, v] of q) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue
    filters.push(k === 'or' ? orFilter(v) : cond(k, v))
  }
  let out = [...rows.values()].filter((r) => filters.every((f) => f(r)))
  const order = (q.get('order') ?? '').split(',').filter(Boolean).map((o) => o.split('.'))
  if (order.length) out.sort((a, b) => { for (const [c, dir] of order) { const x = String(colVal(a, c) ?? ''), y = String(colVal(b, c) ?? ''); if (x !== y) return (x < y ? -1 : 1) * (dir === 'desc' ? -1 : 1) } return 0 })
  const off = +(q.get('offset') ?? 0), lim = q.has('limit') ? +q.get('limit') : Infinity
  out = out.slice(off, off + lim)
  const sel = q.get('select')
  if (sel && sel !== '*') { const cols = sel.split(','); out = out.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]]))) }
  return out
}

// en-têtes proches de ceux de Supabase (Cloudflare + Kong) pour un poids réaliste
const SUPA_HEADERS = {
  'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Encoding, Content-Location, Content-Range, Content-Type, Date, Location, Server, Transfer-Encoding, Range-Unit',
  'cf-cache-status': 'DYNAMIC', 'cf-ray': '8f00000000000000-CDG', 'content-profile': 'public', 'sb-gateway-version': '1', 'sb-project-ref': 'abcdefghijklmnopqrst',
  'strict-transport-security': 'max-age=31536000; includeSubDomains; preload', vary: 'Accept-Encoding', via: 'kong/2.8.1', 'x-kong-proxy-latency': '1', 'x-kong-upstream-latency': '4',
  'x-envoy-attempt-count': '1', 'x-envoy-upstream-service-time': '5', server: 'cloudflare', 'alt-svc': 'h3=":443"; ma=86400',
}
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type, prefer, x-client-info, x-upsert, range', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' }

const zcache = new Map()
function send(req, res, status, body, headers = {}) {
  let buf = body == null ? Buffer.alloc(0) : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))
  const h = { ...headers }
  const ae = String(req.headers['accept-encoding'] ?? '')
  const enc = h['x-enc']; delete h['x-enc']
  if (buf.length > 512 && enc) {
    const ck = enc === 'static' ? `${headers['x-file']}|${/\bbr\b/.test(ae)}` : null
    if (ck && zcache.has(ck)) { const z = zcache.get(ck); buf = z.buf; h['content-encoding'] = z.ce }
    else if (/\bbr\b/.test(ae) && enc !== 'gzip') { buf = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: enc === 'static' ? 11 : 4 } }); h['content-encoding'] = 'br' }
    else if (/gzip/.test(ae)) { buf = zlib.gzipSync(buf, { level: 6 }); h['content-encoding'] = 'gzip' }
    if (ck && !zcache.has(ck)) zcache.set(ck, { buf, ce: h['content-encoding'] })
  }
  delete h['x-file']
  h['content-length'] = buf.length
  res.writeHead(status, h); res.end(buf)
}
const readBody = (req) => new Promise((ok) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(Buffer.concat(c))) })

// ---------------------------------------------------------------------------------------------------------------
//  Temps réel (protocole Phoenix des websockets Supabase Realtime, vsn 1.0.0)
// ---------------------------------------------------------------------------------------------------------------
const conns = new Set()
function frame(text) {
  const p = Buffer.from(text); let h
  if (p.length < 126) h = Buffer.from([0x81, p.length])
  else if (p.length < 65536) { h = Buffer.alloc(4); h[0] = 0x81; h[1] = 126; h.writeUInt16BE(p.length, 2) } else { h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(p.length), 2) }
  return Buffer.concat([h, p])
}
function relay(topic, event, payload, except) {
  const msg = JSON.stringify({ topic, event: 'broadcast', payload: { type: 'broadcast', event, payload }, ref: null })
  for (const c of conns) if (c !== except && c.topics.has(topic)) c.socket.write(frame(msg))
}
function onText(c, text) {
  let m; try { m = JSON.parse(text) } catch { return }
  const reply = (payload = { status: 'ok', response: {} }) => c.socket.write(frame(JSON.stringify({ topic: m.topic, event: 'phx_reply', payload, ref: m.ref, join_ref: m.join_ref })))
  if (m.event === 'heartbeat') return reply()
  if (m.event === 'phx_join') { c.topics.add(m.topic); stats.joins.push({ topic: m.topic, at: Date.now(), conn: c.id }); reply({ status: 'ok', response: { postgres_changes: [] } }); c.socket.write(frame(JSON.stringify({ topic: m.topic, event: 'presence_state', payload: {}, ref: null }))); return }
  if (m.event === 'phx_leave') { c.topics.delete(m.topic); return reply() }
  if (m.event === 'broadcast') { stats.broadcasts++; relay(m.topic, m.payload?.event, m.payload?.payload, c); return }
  if (m.event === 'access_token') return
}
let connSeq = 0
function upgrade(req, socket) {
  const key = req.headers['sec-websocket-key']
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
  const c = { id: ++connSeq, socket, topics: new Set() }
  conns.add(c); stats.sockets++
  let buf = Buffer.alloc(0)
  socket.on('data', (d) => {
    buf = Buffer.concat([buf, d])
    for (;;) {
      if (buf.length < 2) return
      const op = buf[0] & 0x0f; let len = buf[1] & 0x7f, off = 2
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4 } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10 }
      const masked = buf[1] & 0x80, mOff = off; if (masked) off += 4
      if (buf.length < off + len) return
      let payload = Buffer.from(buf.subarray(off, off + len))
      if (masked) { const mask = buf.subarray(mOff, mOff + 4); for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4] }
      buf = buf.subarray(off + len)
      if (op === 8) { conns.delete(c); socket.end(); return }
      if (op === 9) { socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload])); continue }
      if (op === 1) onText(c, payload.toString())
    }
  })
  const bye = () => conns.delete(c)
  socket.on('close', bye); socket.on('error', bye)
}

// ---------------------------------------------------------------------------------------------------------------
//  Faux Supabase
// ---------------------------------------------------------------------------------------------------------------
const media = new Map()
const supa = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x')
  if (req.method === 'OPTIONS') return send(req, res, 204, null, CORS)
  const H = { ...SUPA_HEADERS, 'content-type': 'application/json; charset=utf-8', 'x-enc': 'gzip' }
  const p = u.pathname
  stats.rest.push({ at: Date.now(), method: req.method, path: p, qs: u.search.slice(0, 400), auth: (req.headers.authorization ?? '').slice(7, 15) })
  if (p === '/rest/v1/entity_rows' && req.method === 'GET') return send(req, res, 200, query(u.search.slice(1)), { ...H, 'content-range': '0-*/*' })
  if (p === '/rest/v1/entity_rows' && req.method === 'POST') {
    const body = JSON.parse((await readBody(req)).toString() || '[]')
    const list = Array.isArray(body) ? body : [body]
    const out = []
    for (const r of list) { put(r.entity, r.id, r.data, !!r.deleted); out.push(rows.get(`${r.entity}\u0000${r.id}`)) }
    stats.posts.push({ at: Date.now(), n: list.length, entities: list.map((r) => r.entity), ids: list.map((r) => r.id) })
    if (flaky > 0) { flaky--; req.socket.destroy(); return } // réponse perdue (le traitement a eu lieu)
    return /return=representation/.test(String(req.headers.prefer)) ? send(req, res, 201, out, H) : send(req, res, 201, null, H)
  }
  if (p.startsWith('/rest/v1/admin_profiles')) return send(req, res, 200, [{ id: 'u-op', email: 'operateur@test.local', full_name: 'Opérateur Test', role: 'super_admin', status: 'active', must_change_password: false }], H)
  if (p.startsWith('/rest/v1/rpc/')) return send(req, res, 204, null, H)
  if (p.startsWith('/rest/v1/')) return send(req, res, 200, [], H)
  if (p === '/auth/v1/user') return send(req, res, 200, { id: 'u-op', email: 'operateur@test.local', factors: [] }, H)
  if (p === '/auth/v1/token') return send(req, res, 200, { access_token: 'tok-op-' + Date.now(), refresh_token: 'r', expires_in: 3600, user: { id: 'u-op', email: 'operateur@test.local' } }, H)
  if (p.startsWith('/auth/v1/')) return send(req, res, 204, null, H)
  if (p === '/realtime/v1/api/broadcast' && req.method === 'POST') {
    const body = JSON.parse((await readBody(req)).toString() || '{}')
    for (const m of body.messages ?? []) { stats.restBroadcasts++; relay(`realtime:${m.topic}`, m.event, m.payload, null) }
    return send(req, res, 202, null, H)
  }
  if (p.startsWith('/storage/v1/object/upload/')) { const b = await readBody(req); media.set(p.replace('/storage/v1/object/upload/', ''), { b, type: req.headers['content-type'] }); stats.uploads.push({ at: Date.now(), bytes: b.length, type: req.headers['content-type'] }); return send(req, res, 200, { Key: p }, H) }
  if (p.startsWith('/storage/v1/object/public/')) { const f = media.get(p.replace('/storage/v1/object/public/', '')); return f ? send(req, res, 200, f.b, { 'content-type': f.type, 'access-control-allow-origin': '*' }) : send(req, res, 404, 'introuvable', CORS) }
  return send(req, res, 404, { message: 'introuvable' }, H)
})
supa.on('upgrade', (req, socket) => { if (req.url.startsWith('/realtime/v1/websocket')) upgrade(req, socket); else socket.destroy() })

// ---------------------------------------------------------------------------------------------------------------
//  Site (comme Vercel : fichiers compressés, /assets immuables, réécriture SPA hors fichiers, fonctions /api)
// ---------------------------------------------------------------------------------------------------------------
process.env.SUPABASE_URL = `http://localhost:${SUPA}`
process.env.SUPABASE_ANON_KEY = 'e2e-anon-key'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'e2e-service-key'
const handlers = {}
async function handler(name) {
  if (!(name in handlers)) { const f = path.join(API, `${name}.js`); handlers[name] = fs.existsSync(f) ? (await import(pathToFileURL(f).href)).default : null }
  return handlers[name]
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf', '.mp4': 'video/mp4' }
const shell = fs.existsSync(path.join(DIST, 'app.html')) ? 'app.html' : 'index.html'
const site = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x')
  const p = decodeURIComponent(u.pathname)
  if (p.startsWith('/__mock/')) {
    if (p === '/__mock/stats') return send(req, res, 200, { ...stats, matchId, sockets: conns.size, topics: [...conns].map((c) => [...c.topics]) }, { 'content-type': 'application/json' })
    if (p === '/__mock/rows') return send(req, res, 200, [...rows.values()].filter((r) => (!u.searchParams.get('entity') || r.entity === u.searchParams.get('entity')) && (!u.searchParams.get('match') || r.data?.match_id === u.searchParams.get('match') || r.id === u.searchParams.get('match'))), { 'content-type': 'application/json' })
    if (p === '/__mock/flaky') { flaky = +(u.searchParams.get('n') ?? 1); return send(req, res, 204, null) }
    if (p === '/__mock/reset-stats') { stats.rest = []; stats.joins = []; stats.posts = []; stats.uploads = []; stats.broadcasts = 0; stats.restBroadcasts = 0; return send(req, res, 204, null) }
    if (p === '/__mock/write' && req.method === 'POST') { const b = JSON.parse((await readBody(req)).toString()); put(b.entity, b.id, b.data, !!b.deleted); return send(req, res, 204, null) }
  }
  if (p.startsWith('/api/')) {
    const name = p.slice(5).replace(/\/$/, '')
    if (name === 'client-error') { await readBody(req); return send(req, res, 204, null) }
    if (name === 'media') {
      const b = JSON.parse((await readBody(req)).toString() || '{}'); const f = `${b.hint ?? 'f'}-${Date.now().toString(36)}.${(b.type ?? '').split('/')[1] ?? 'bin'}`
      return send(req, res, 200, { upload_url: `http://localhost:${SUPA}/storage/v1/object/upload/media/${f}`, public_url: `http://localhost:${SUPA}/storage/v1/object/public/media/${f}` }, { 'content-type': 'application/json' })
    }
    const h = await handler(name)
    if (!h) return send(req, res, 404, { error: 'introuvable' }, { 'content-type': 'application/json' })
    const body = req.method === 'POST' ? (await readBody(req)).toString() : ''
    const headers = {}
    let status = 200
    const r = {
      setHeader: (k, v) => { headers[k.toLowerCase()] = v; return r }, status: (s) => { status = s; return r },
      json: (o) => { headers['content-type'] ??= 'application/json; charset=utf-8'; send(req, res, status, JSON.stringify(o), { ...headers, 'x-enc': 'dyn' }) },
      send: (s) => send(req, res, status, s, { ...headers, 'x-enc': 'dyn' }), end: (s) => send(req, res, status, s ?? null, headers),
    }
    try { await h({ method: req.method, url: req.url, query: Object.fromEntries(u.searchParams), headers: req.headers, body }, r) } catch (e) { if (!res.headersSent) send(req, res, 500, String(e)) }
    return
  }
  let f = path.join(DIST, p)
  if (!f.startsWith(DIST)) return send(req, res, 403, 'interdit')
  const exists = fs.existsSync(f) && fs.statSync(f).isFile()
  if (!exists) {
    // comme vercel.json : tout chemin sans extension (hors /api, /assets…) → la page du site ; un fichier absent → 404 texte
    if (/^\/(api|assets|fonts|logos|brand)\//.test(p) || /\.[A-Za-z0-9]{2,5}$/.test(p)) return send(req, res, 404, 'The page could not be found\n\nNOT_FOUND\n', { 'content-type': 'text/plain; charset=utf-8' })
    f = path.join(DIST, shell)
  }
  const ext = path.extname(f)
  const immutable = p.startsWith('/assets/') || p.startsWith('/fonts/')
  // comme Vercel : fichiers statiques avec ETag (rechargement → 304 sans contenu)
  const st = fs.statSync(f), etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, { etag }); return res.end() }
  return send(req, res, 200, fs.readFileSync(f), { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate', etag, 'x-enc': /\.(js|mjs|css|html|json|svg|txt|wasm)$/.test(ext) ? 'static' : undefined, 'x-file': f })
})

supa.listen(SUPA, () => site.listen(SITE, () => console.log(`banc prêt : site :${SITE} · supabase :${SUPA} · match ${matchId} · ${rows.size} lignes`)))
