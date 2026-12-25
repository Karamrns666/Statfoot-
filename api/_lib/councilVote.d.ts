export type VoteGroup = 'referees' | 'ardentia' | 'captains'
export type SanctionKind = 'warning' | 'matches' | 'competition' | 'season'
export interface CouncilSanction { id: string; label: string; kind: SanctionKind; matches: number }
export interface CouncilConfig { golden_referee_id: string; sanctions: CouncilSanction[] }
export interface CouncilArticle { ref: string; title: string }
export interface CouncilFile {
  player_id: string; player_name: string; team_id: string; team_name: string; competition: string
  match: { home_id: string; away_id: string; home: string; away: string; date: string; round: number | null; score: string } | null
  red_reason: string; council_reason: string; article: CouncilArticle
}
export type RefereeRole = 'golden' | 'match'
export interface CouncilVote {
  id: string; session_id: string; case_id: string; group: VoteGroup; team_id?: string; team_name?: string; referee_id?: string; name?: string
  sanction_id: string; comment?: string; at: string; verify?: boolean; expected_name?: string
  cancelled?: { at: string; by: string; reason: string }
  changes?: { at: string; name?: string; sanction_id: string; comment?: string }[]
}
/** `votes` : votes reçus par groupe ; `voices` : voix obtenues (0 à 3) */
export interface TallyRow { id: string; label: string; votes: Record<VoteGroup, number>; voices: number }
/** `split` : groupes à égalité interne ; `tie` : égalité entre les voix */
export interface TallyResult { rows: TallyRow[]; voices: Record<VoteGroup, string | null>; counts: Record<VoteGroup, number>; split: VoteGroup[]; tie: boolean; winner: string }
export interface CouncilHistory { at: string; by: string; action: string; from?: string; to?: string; team?: string; name?: string; reason?: string }
export interface CouncilSessionBase {
  id: string; case_id: string; season_id: string; season_name: string; opened_at: string; ends_at: string; closed_at?: string
  sanctions: CouncilSanction[]; teams: { id: string; name: string }[]; referees: { id: string; name: string; roles: RefereeRole[] }[]
  voters: 'MASTER' | 'CHALLENGER' | null; file: CouncilFile; history: CouncilHistory[]
  applied?: { at: string; by: string; sanction_id: string }
}
/** Dossier de vote vu par un admin connecté */
export interface CouncilSession extends CouncilSessionBase { token: string; closed: boolean; votes: CouncilVote[]; result: TallyResult }
/** Dossier vu par un votant (page du lien) : aucun vote */
export interface CouncilPublicFile { file: CouncilFile; sanctions: { id: string; label: string }[]; voters: 'MASTER' | 'CHALLENGER' | null; teams: { id: string; name: string }[]; referees: { id: string; name: string; roles: RefereeRole[] }[]; ends_at: string }

export const GROUPS: VoteGroup[]
export const GROUP_LABEL: Record<VoteGroup, string>
export const SANCTION_KINDS: SanctionKind[]
export const DEFAULT_COUNCIL: CouncilConfig
export const COUNCIL_ARTICLES: CouncilArticle[]
export const VOTE_HOURS: number
export const COMMENT_MAX: number
export const TEXT_MAX: number
export function matchesLabel(n: number): string
export function councilConfigErrors(c: unknown): string[]
export function councilConfig(raw?: unknown): CouncilConfig
export function tally(x: { sanctions: { id: string; label: string; kind: SanctionKind }[]; votes: Pick<CouncilVote, 'group' | 'sanction_id' | 'cancelled'>[] }): TallyResult
export function resultNotes(r: TallyResult): string[]
export function votingSide(teamId: string, comps: { season_id: string; phase: string; team_ids?: string[] }[], seasonId: string): { division: 'master' | 'challenger' | null; voters: 'master' | 'challenger' | null; teams: string[]; error?: undefined } | { error: string; division?: undefined; voters?: undefined; teams?: undefined }
export function sameName(a: string, b: string): boolean
export function privateDataIn(t: string): string
export function fmtDay(iso?: string): string
export function fmtMoment(iso?: string): string
export function councilVotePv(x: { session: CouncilSessionBase; sanction: CouncilSanction; at: string; season: string }): string
export function isClosed(s: Pick<CouncilSessionBase, 'closed_at' | 'ends_at'>, now?: number): boolean

type Json = Record<string, unknown>
export interface CouncilAdmin { email: string; full_name?: string | null; role: string }
export interface CouncilRepo {
  session(id: string): Promise<Json | null>
  sessionByHash(h: string): Promise<Json | null>
  sessions(): Promise<Json[]>
  saveSession(s: Json): Promise<unknown>
  removeSession(id: string): Promise<unknown>
  votes(sid: string): Promise<Json[]>
  addVote(v: Json): Promise<boolean>
  saveVote(v: Json): Promise<unknown>
  removeVote(id: string): Promise<unknown>
  votesFrom(net: string, since: string): Promise<number>
  row(entity: string, id?: string): Promise<Json | null>
  rows(entity: string, season: string): Promise<Json[]>
  teamMatches(season: string, team: string): Promise<Json[]>
  captain(team: string): Promise<string | null>
  council(): Promise<unknown>
  commit(rows: ({ private: Json } | { entity: string; data: Json; deleted?: boolean })[]): Promise<unknown>
  audit(me: CouncilAdmin, action: string, id: string, details: Json): Promise<unknown>
}
export interface CouncilEnv { now(): number; nonce(): string; token(nonce: string, id: string): string | Promise<string>; hash(t: string): string | Promise<string>; net(ip: string): string | Promise<string>; hits?: Map<string, number[]> }
export function councilCore(repo: CouncilRepo, env: CouncilEnv): (b: Json, ctx: { ip: string; admin(): Promise<CouncilAdmin | null> }) => Promise<{ status: number; body: Json }>
