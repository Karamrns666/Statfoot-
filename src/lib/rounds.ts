// Journées : depuis 2026-2027, chaque championnat (MASTER, CHALLENGER) numérote ses journées J1, J2… dans sa propre
// compétition, comme la pré-saison. Quand plusieurs phases d'une saison sont réunies (accueil, page Matchs, courses
// XP), une journée est donc repérée par sa PHASE puis son numéro : pré-saison (0) → championnats (1) → phase finale (2).
import type { Match } from '@/types/entities'

export type RoundTier = 0 | 1 | 2
const KO = new Set(['round_of_16', 'quarter', 'semi', 'third_place', 'final'])
export const roundTier = (m: Pick<Match, 'stage'>): RoundTier => (!m.stage || m.stage === 'league_phase' ? 0 : KO.has(m.stage) ? 2 : 1)
/** Clé triable d'une journée dans la saison : « 1-007 » = championnats, J7 */
export const roundId = (m: Pick<Match, 'stage' | 'round'>) => `${roundTier(m)}-${String(m.round ?? 0).padStart(3, '0')}`
export const parseRoundId = (id: string) => { const [t, r] = id.split('-'); return { tier: Number(t) as RoundTier, round: Number(r) } }
export const TIER_LABEL: Record<RoundTier, string> = { 0: 'Pré-saison', 1: 'Championnat', 2: 'Phase finale' }
