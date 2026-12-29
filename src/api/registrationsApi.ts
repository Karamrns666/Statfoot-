// Admin → Inscriptions : lecture et modification par le serveur, qui vérifie que la personne est un admin connecté.
import { inscription } from './inscription'
import type { LostReason, RegistrationStatus } from '../../api/_lib/challengeCup.js'
import type { CupOffer, PackId, Registration } from '@/lib/registrations'

export interface RegistrationPatch { status?: RegistrationStatus; lost_reason?: LostReason; pack?: PackId; teams?: number; players?: number | null; notes?: string }
export const listRegistrations = () => inscription<{ registrations: Registration[]; mail: boolean; offer: CupOffer }>('list', {}, true)
export const updateRegistration = async (id: string, patch: RegistrationPatch) => (await inscription<{ registration: Registration }>('update', { id, patch }, true)).registration
export const deleteRegistration = (id: string) => inscription('delete', { id }, true)
export const saveOffer = async (offer: CupOffer) => (await inscription<{ offer: CupOffer }>('offer', { offer }, true)).offer

// --- badge du menu admin --------------------------------------------------------------------------------------------
let fresh = 0
const listeners = new Set<() => void>()
export const freshRegistrations = () => fresh
export const onFreshRegistrations = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const setFreshRegistrations = (n: number) => { if (n !== fresh) { fresh = n; listeners.forEach((l) => l()) } }
/** Relit le nombre de nouvelles inscriptions ; renvoie combien sont arrivées depuis la dernière lecture */
export async function refreshFreshRegistrations(): Promise<number> {
  try {
    const n = (await inscription<{ new: number }>('count', {}, true)).new
    const added = Math.max(0, n - fresh)
    setFreshRegistrations(n)
    return added
  } catch { return 0 }
}
