// Vote du conseil de discipline : tout passe par /api/conseil (lien vérifié, un vote par équipe et par arbitre, score
// calculé côté serveur). Sans base en ligne (démonstration, tests) : les MÊMES règles tournent dans le navigateur.
import { councilCore, type CouncilPublicFile, type CouncilRepo, type CouncilSession } from '../../api/_lib/councilVote.js'
import { accessToken, cloudEnabled } from './cloud'
import { refreshAll } from './cloudSync'
import { store } from './localStore'
import { getSessionUser } from './session'
import type { BaseEntity, EntityName } from '@/types/entities'

type Json = Record<string, unknown>
export class CouncilError extends Error { status: number; state?: string; constructor(m: string, status = 0, state?: string) { super(m); this.status = status; this.state = state } }

// ---- démonstration : mêmes règles, rangement dans le navigateur -----------------------------------------------------
const KEY = 'statfoot:conseil-demo'
type Demo = { sessions: Json[]; votes: Json[] }
const read = (): Demo => { try { return JSON.parse(localStorage.getItem(KEY) || '') } catch { return { sessions: [], votes: [] } } }
const write = (d: Demo) => { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* stockage indisponible */ } }
const put = (l: Json[], x: Json) => [...l.filter((y) => y.id !== x.id), x]
const all = (n: string) => store.all(n as EntityName) as unknown as Json[]
const demoRepo: CouncilRepo = {
  session: async (id) => read().sessions.find((s) => s.id === id) ?? null,
  sessionByHash: async (h) => read().sessions.find((s) => s.token_hash === h) ?? null,
  sessions: async () => read().sessions,
  saveSession: async (s) => { const d = read(); write({ ...d, sessions: put(d.sessions, s) }) },
  removeSession: async (id) => { const d = read(); write({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }) },
  votes: async (sid) => read().votes.filter((v) => v.session_id === sid),
  addVote: async (v) => { const d = read(); if (d.votes.some((x) => x.id === v.id)) return false; write({ ...d, votes: [...d.votes, v] }); return true },
  saveVote: async (v) => { const d = read(); write({ ...d, votes: put(d.votes, v) }) },
  removeVote: async (id) => { const d = read(); write({ ...d, votes: d.votes.filter((v) => v.id !== id) }) },
  votesFrom: async () => 0,
  row: async (e, id) => all(e).find((r) => r.id === id) ?? null,
  rows: async (e, season) => all(e).filter((r) => r.season_id === season),
  teamMatches: async (season, team) => all('Match').filter((r) => r.season_id === season && (r.home_team_id === team || r.away_team_id === team)),
  captain: async (team) => {
    const t = all('Team').find((x) => x.id === team)
    const p = all('Player').find((x) => x.id === t?.captain_player_id) ?? all('Player').find((x) => x.team_id === team && x.is_captain)
    return p ? `${String(p.first_name)} ${String(p.last_name)}`.trim() : null
  },
  council: async () => (all('Settings')[0] as { council?: unknown } | undefined)?.council,
  commit: async (rows) => {
    store.batch(() => {
      for (const r of rows) {
        if ('private' in r) { const d = read(); write({ ...d, sessions: put(d.sessions, r.private) }); continue }
        const rest = store.all(r.entity as EntityName).filter((x) => x.id !== r.data.id)
        store.replace(r.entity as EntityName, r.deleted ? rest : [...rest, JSON.parse(JSON.stringify(r.data)) as BaseEntity])
      }
    })
  },
  audit: async () => undefined,
}
const demo = councilCore(demoRepo, {
  now: () => Date.now(),
  nonce: () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join(''),
  token: (n) => n, hash: (t) => t, net: (ip) => ip,
})

async function call<T>(action: string, body: Json, auth: boolean): Promise<T> {
  if (!cloudEnabled) {
    const r = await demo({ ...body, action }, { ip: 'demo', admin: async () => { const u = getSessionUser(); return u ? { email: u.email, full_name: u.full_name, role: u.role } : null } })
    if (r.status !== 200) throw new CouncilError(String(r.body.error), r.status, r.body.state as string | undefined)
    return r.body as T
  }
  let r: Response
  try {
    r = await fetch('/api/conseil', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${(await accessToken()) ?? ''}` } : {}) }, body: JSON.stringify({ ...body, action }) })
  } catch { throw new CouncilError('Pas de connexion. Réessayez dans un instant.') }
  const d = await r.json().catch(() => ({})) as { error?: string; state?: string }
  if (!r.ok) throw new CouncilError(d.error ?? 'L’enregistrement n’a pas fonctionné. Réessayez dans un instant.', r.status, d.state)
  return d as T
}

// ---- page du lien (public) ------------------------------------------------------------------------------------------
export type Ballot = { profile: 'captain'; team_id: string; first_name: string; last_name: string } | { profile: 'referee'; referee_id: string }
export const readVoteFile = (token: string) => call<CouncilPublicFile>('dossier', { token }, false)
export const hasVoted = (token: string, who: { profile: 'captain'; team_id: string } | { profile: 'referee'; referee_id: string }) => call<{ voted: boolean; message?: string }>('check', { token, ...who }, false)
export const sendVote = (token: string, b: Ballot & { sanction_id: string; comment: string; website: string }) => call<{ ok: true }>('vote', { token, ...b }, false)

// ---- admin ----------------------------------------------------------------------------------------------------------
export const listCouncil = async () => (await call<{ sessions: CouncilSession[] }>('list', {}, true)).sessions
const act = async (action: string, body: Json) => (await call<{ session: CouncilSession }>(action, body, true)).session
export interface OpenVote { case_id: string; red_reason: string; council_reason: string; article: string; sanction_ids: string[]; golden: boolean; match_referee: boolean; ends_at: string }
export const openVote = async (b: OpenVote) => { const s = await act('open', { ...b }); await refreshAll(); return s }
export const closeVote = (case_id: string) => act('close', { case_id })
export const ardentiaVote = (case_id: string, sanction_id: string, comment: string) => act('ardentia', { case_id, sanction_id, comment })
export const cancelVote = (case_id: string, vote_id: string, reason: string) => act('cancel', { case_id, vote_id, reason })
export const applySanction = async (case_id: string, sanction_id: string, reason: string) => { const s = await act('apply', { case_id, sanction_id, reason }); await refreshAll(); return s }
export const deleteCase = async (case_id: string) => { await call('delete', { case_id }, true); await refreshAll() }
