// Temps réel Supabase (canal « broadcast », protocole Phoenix des websockets Realtime) : UN abonnement par match suivi.
//  · Le navigateur qui enregistre une modification d'un match (événement, chrono, composition…) prévient le canal
//    « match-<id> » APRÈS l'écriture en base ; les écrans abonnés (opérateurs, mode TV, page publique) relisent alors
//    les seules lignes changées de ce match. Le message ne transporte aucune donnée : la base reste la seule source.
//  · Une seule connexion par onglet, ouverte seulement s'il y a au moins un match suivi ET que l'onglet est visible ;
//    fermée quand l'onglet est caché (aucun trafic), rouverte au retour.
//  · Si le temps réel est indisponible, le suivi bascule sur une relecture de ce match toutes les 30 s (cloudSync).
import { anonKey, supabaseUrl } from './cloud'

export type RtStatus = 'off' | 'connecting' | 'joined' | 'error'
type Sub = { onChange: (stamp?: string) => void; onJoin: () => void; onStatus?: (s: RtStatus) => void }
interface Topic { name: string; subs: Set<Sub>; joined: boolean; ref?: string }

const topics = new Map<string, Topic>()
let ws: WebSocket | null = null
let refSeq = 0
let heartbeat: ReturnType<typeof setInterval> | undefined
let retry: ReturnType<typeof setTimeout> | undefined
let backoff = 2000
let status: RtStatus = 'off'
const nextRef = () => String(++refSeq)
/** compteurs (tests, diagnostic) */
export const rtStats = { connects: 0, joins: 0, sent: 0, received: 0 }

const visible = () => typeof document === 'undefined' || !document.hidden
const topicOf = (matchId: string) => `match-${matchId}`
const setStatus = (s: RtStatus) => { status = s; for (const t of topics.values()) for (const sub of t.subs) sub.onStatus?.(t.joined ? 'joined' : s) }
export const realtimeStatus = () => status

function send(msg: Record<string, unknown>) {
  if (ws?.readyState !== WebSocket.OPEN) return false
  ws.send(JSON.stringify(msg)); rtStats.sent++
  return true
}
function join(t: Topic) {
  t.ref = nextRef()
  send({ topic: `realtime:${t.name}`, event: 'phx_join', payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false }, access_token: anonKey }, ref: t.ref, join_ref: t.ref })
}

function connect() {
  if (ws || !topics.size || !visible() || !supabaseUrl || typeof WebSocket === 'undefined') return
  clearTimeout(retry)
  setStatus('connecting')
  rtStats.connects++
  let s: WebSocket
  try { s = new WebSocket(`${supabaseUrl.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(anonKey)}&vsn=1.0.0`) } catch { schedule(); return }
  ws = s
  s.onopen = () => {
    backoff = 2000
    for (const t of topics.values()) join(t)
    clearInterval(heartbeat)
    heartbeat = setInterval(() => send({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: nextRef() }), 25_000)
  }
  s.onmessage = (m) => {
    rtStats.received++
    let d: { topic?: string; event?: string; ref?: string; payload?: { status?: string; event?: string; payload?: { v?: string } } }
    try { d = JSON.parse(String(m.data)) } catch { return }
    const t = d.topic?.startsWith('realtime:') ? topics.get(d.topic.slice(9)) : undefined
    if (!t) return
    if (d.event === 'phx_reply' && d.ref === t.ref) {
      if (d.payload?.status === 'ok') { t.joined = true; rtStats.joins++; setStatus('joined'); for (const sub of t.subs) sub.onJoin() }
      else { t.joined = false; setStatus('error') }
    } else if (d.event === 'broadcast' && d.payload?.event === 'chg') {
      for (const sub of t.subs) sub.onChange(d.payload.payload?.v)
    } else if (d.event === 'phx_error' || d.event === 'phx_close') { t.joined = false; setStatus('error') }
  }
  const down = () => {
    if (ws !== s) return
    ws = null; clearInterval(heartbeat)
    for (const t of topics.values()) t.joined = false
    setStatus(topics.size && visible() ? 'error' : 'off')
    schedule()
  }
  s.onclose = down
  s.onerror = () => { try { s.close() } catch { /* déjà fermé */ } down() }
}
function schedule() {
  clearTimeout(retry)
  if (!topics.size || !visible()) return
  retry = setTimeout(connect, backoff)
  backoff = Math.min(backoff * 2, 30_000)
}
function disconnect() {
  clearTimeout(retry); clearInterval(heartbeat)
  const s = ws; ws = null
  for (const t of topics.values()) t.joined = false
  if (s) { s.onclose = null; s.onerror = null; try { s.close() } catch { /* déjà fermé */ } }
  setStatus('off')
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) disconnect(); else { backoff = 2000; connect() } })

/** Suit un match. Retourne la fonction d'arrêt. Plusieurs appels pour le même match = un seul abonnement. */
export function subscribeMatch(matchId: string, sub: Sub): () => void {
  const name = topicOf(matchId)
  let t = topics.get(name)
  if (!t) { t = { name, subs: new Set(), joined: false }; topics.set(name, t); if (ws?.readyState === WebSocket.OPEN) join(t) }
  t.subs.add(sub)
  connect()
  sub.onStatus?.(t.joined ? 'joined' : status)
  return () => {
    const cur = topics.get(name); if (!cur) return
    cur.subs.delete(sub)
    if (cur.subs.size) return
    topics.delete(name)
    if (cur.joined) send({ topic: `realtime:${name}`, event: 'phx_leave', payload: {}, ref: nextRef() })
    if (!topics.size) disconnect()
  }
}
export const isJoined = (matchId: string) => !!topics.get(topicOf(matchId))?.joined
/** matchs actuellement suivis (diagnostic) */
export const subscribedMatches = () => [...topics.keys()].map((k) => k.slice(6))

/** Prévient les écrans qui suivent ces matchs qu'ils ont changé (après l'écriture en base). */
export async function notifyMatches(ids: string[]) {
  const v = Date.now().toString(36)
  const rest: string[] = []
  for (const id of new Set(ids)) {
    const t = topics.get(topicOf(id))
    if (t?.joined && send({ topic: `realtime:${t.name}`, event: 'broadcast', payload: { type: 'broadcast', event: 'chg', payload: { v } }, ref: nextRef(), join_ref: t.ref })) continue
    rest.push(id)
  }
  if (!rest.length || !supabaseUrl) return
  // onglet non abonné à ces matchs (ex. page admin des matchs) : une seule requête HTTP pour tous
  try {
    await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, { method: 'POST', headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: rest.map((id) => ({ topic: topicOf(id), event: 'chg', payload: { v }, private: false })) }) })
  } catch { /* les écrans relisent de toute façon ce match toutes les 30 s s'ils n'ont pas le temps réel */ }
}
