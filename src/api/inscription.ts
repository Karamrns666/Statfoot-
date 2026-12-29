// Appels à /api/inscription. Sans base en ligne (démonstration, tests), les MÊMES règles (api/_lib/cupCore.js) tournent dans
// le navigateur ; ce module de démonstration n'existe pas dans le site en ligne (retiré à la construction).
import { accessToken } from './cloud'

export type FormErrors = Partial<Record<string, string>>
export class RegistrationError extends Error { errors?: FormErrors; status: number; constructor(m: string, errors?: FormErrors, status = 0) { super(m); this.errors = errors; this.status = status } }
type Body = Record<string, unknown>
type Reply = { error?: string; errors?: FormErrors }

export async function inscription<T>(action: string, body: Body, auth = false): Promise<T> {
  if (!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)) {
    const { demo } = await import('./inscriptionDemo')
    const r = await demo({ ...body, action })
    if (r.status !== 200) { const e = r.body as Reply; throw new RegistrationError(e.error ?? 'Action impossible', e.errors, r.status) }
    return r.body as T
  }
  let r: Response
  try {
    r = await fetch('/api/inscription', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${(await accessToken()) ?? ''}` } : {}) }, body: JSON.stringify({ ...body, action }) })
  } catch { throw new RegistrationError('Pas de connexion. Vos réponses sont gardées sur cette page : réessayez dans un instant.') }
  const d = await r.json().catch(() => ({})) as Reply
  if (!r.ok) throw new RegistrationError(d.error ?? 'L’envoi n’a pas fonctionné. Réessayez ou écrivez-nous sur WhatsApp.', d.errors, r.status)
  return d as T
}
