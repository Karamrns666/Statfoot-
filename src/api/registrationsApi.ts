// Inscriptions Challenge Cup : le public ne peut qu'ENVOYER une inscription ; la lecture et la modification passent par le
// serveur, qui vérifie que la personne est un admin connecté. Sans base en ligne (démonstration, tests) : même
// comportement, rangé dans le navigateur.
import { accessToken, cloudEnabled } from './cloud'
import { store } from './localStore'
import { LOST_REASONS, EVENT_DATE, EVENT_LABEL, PACK_NAMES, cupConfig, estimate, validateRegistration, type Estimate, type PackId, type RegistrationStatus, type LostReason, type Registration } from '@/lib/challengeCup'

export type FormErrors = Partial<Record<string, string>>
export class RegistrationError extends Error { errors?: FormErrors; constructor(m: string, errors?: FormErrors) { super(m); this.errors = errors } }
export interface RegistrationPatch { status?: RegistrationStatus; lost_reason?: LostReason; pack?: PackId; teams?: number; players?: number | null; notes?: string }
type Body = Record<string, unknown>

async function server<T>(action: string, body: Body, auth: boolean): Promise<T> {
  let r: Response
  try {
    r = await fetch('/api/inscription', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${(await accessToken()) ?? ''}` } : {}) }, body: JSON.stringify({ ...body, action }) })
  } catch { throw new RegistrationError('Pas de connexion. Vos réponses sont gardées sur cette page : réessayez dans un instant.') }
  const d = await r.json().catch(() => ({})) as { error?: string; errors?: FormErrors }
  if (!r.ok) throw new RegistrationError(d.error ?? 'L’envoi n’a pas fonctionné. Réessayez ou écrivez-nous sur WhatsApp.', d.errors)
  return d as T
}

const DEMO_KEY = 'statfoot:inscriptions-demo'
const demoRead = (): Registration[] => { try { return JSON.parse(localStorage.getItem(DEMO_KEY) || '[]') } catch { return [] } }
const demoWrite = (l: Registration[]) => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(l)) } catch { /* stockage indisponible */ } }
const demoConfig = () => cupConfig((store.all('Settings')[0] as { challenge_cup?: unknown } | undefined)?.challenge_cup)

export async function submitRegistration(input: Body): Promise<{ estimate?: Estimate }> {
  if (cloudEnabled) return server('create', input, false)
  if (input.website) return {}
  const v = validateRegistration(input)
  if (v.errors) throw new RegistrationError('Vérifiez les champs signalés.', v.errors)
  const list = demoRead(), at = new Date().toISOString(), est = estimate(demoConfig(), v.value.pack, v.value.teams, v.value.players), id = `insc_${String(input.client_id)}`
  if (!list.some((r) => r.id === id)) demoWrite([...list, { id, created_date: at, updated_date: at, event: EVENT_LABEL, event_date: EVENT_DATE, ...v.value, estimate: est, status: 'new', notes: '', history: [{ at, by: 'Formulaire du site', action: 'created', status: 'new' }] }])
  return { estimate: est }
}

export async function listRegistrations(): Promise<{ registrations: Registration[]; mail: boolean }> {
  return cloudEnabled ? server('list', {}, true) : { registrations: demoRead(), mail: false }
}
export async function updateRegistration(id: string, patch: RegistrationPatch, by = 'admin'): Promise<Registration> {
  if (cloudEnabled) return (await server<{ registration: Registration }>('update', { id, patch }, true)).registration
  const list = demoRead(), r = list.find((x) => x.id === id), at = new Date().toISOString()
  if (!r) throw new RegistrationError('Inscription introuvable.')
  if (patch.status) {
    const reason = patch.status === 'lost' && patch.lost_reason && LOST_REASONS.includes(patch.lost_reason) ? patch.lost_reason : undefined
    if (patch.status !== r.status || reason !== r.lost_reason) r.history.push({ at, by, action: 'status', from: r.status, status: patch.status, lost_reason: reason })
    r.status = patch.status; r.lost_reason = reason
  }
  if (patch.pack || patch.teams !== undefined || patch.players !== undefined) {
    const pack = patch.pack ?? r.pack, teams = patch.teams ?? r.teams, players = patch.players === undefined ? r.players : patch.players
    r.history.push({ at, by, action: 'pack', from: `${PACK_NAMES[r.pack]} × ${r.teams}`, to: `${PACK_NAMES[pack]} × ${teams}` })
    Object.assign(r, { pack, teams, players, estimate: estimate(demoConfig(), pack, teams, players) })
  }
  if (patch.notes !== undefined && patch.notes !== r.notes) { r.notes = patch.notes; r.history.push({ at, by, action: 'notes' }) }
  r.updated_date = at
  demoWrite(list)
  return structuredClone(r)
}
export async function deleteRegistration(id: string) {
  if (cloudEnabled) { await server('delete', { id }, true); return }
  demoWrite(demoRead().filter((r) => r.id !== id))
}

// --- badge du menu admin --------------------------------------------------------------------------------------------
let fresh = 0
const listeners = new Set<() => void>()
export const freshRegistrations = () => fresh
export const onFreshRegistrations = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const setFreshRegistrations = (n: number) => { if (n !== fresh) { fresh = n; listeners.forEach((l) => l()) } }
/** Relit le nombre de nouvelles inscriptions ; renvoie combien sont arrivées depuis la dernière lecture */
export async function refreshFreshRegistrations(): Promise<number> {
  try {
    const n = cloudEnabled ? (await server<{ new: number }>('count', {}, true)).new : demoRead().filter((r) => r.status === 'new').length
    const added = Math.max(0, n - fresh)
    setFreshRegistrations(n)
    return added
  } catch { return 0 }
}
