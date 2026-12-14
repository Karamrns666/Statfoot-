// Accès aux déclarations d'accident : toujours par le serveur (/api/accidents : contrôle d'accès, chiffrement, journal).
// Hors ligne : la déclaration est gardée sur le téléphone puis envoyée au retour du réseau (sans doublon : client_id).
// Mode démonstration / tests (sans base en ligne) : même interface, rangée dans le navigateur.
import { accessToken, cloudEnabled } from './cloud'
import type { Accident, AccidentDraft, AccidentSettings, AccidentStatus } from '@/lib/accidents'

export interface ListResult { accidents: Accident[]; settings: AccidentSettings; mail: boolean }
type Body = Record<string, unknown>

async function server<T>(action: string, body: Body = {}): Promise<T> {
  const t = await accessToken()
  const r = await fetch('/api/accidents', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t ?? ''}` }, body: JSON.stringify({ action, ...body }) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(d.error ?? `Erreur ${r.status}`), { status: r.status })
  return d as T
}

// --- démonstration (sans base en ligne) -----------------------------------------------------------------------
const DEMO_KEY = 'statfoot:accidents-demo'
const demoRead = (): { accidents: Accident[]; settings: AccidentSettings; files: Record<string, string> } => { try { return JSON.parse(localStorage.getItem(DEMO_KEY) || '') } catch { return { accidents: [], settings: { insurer_email: '', ardentia_email: '', retention_months: 60, managers: [] }, files: {} } } }
const demoWrite = (s: ReturnType<typeof demoRead>) => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(s)) } catch { /* stockage plein */ } }
async function demo<T>(action: string, body: Body, me: string): Promise<T> {
  const s = demoRead(), now = new Date().toISOString()
  const find = () => s.accidents.find((a) => a.id === body.id)
  switch (action) {
    // démonstration : l'envoi est simulé (rien ne part)
    case 'whoami': return { manager: true, super_admin: true, mail: true } as T
    case 'create': {
      const a = body.accident as AccidentDraft
      const dup = a.client_id && s.accidents.find((x) => x.client_id === a.client_id)
      if (dup) return { id: dup.id, duplicate: true } as T
      const id = `acc_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
      s.accidents.push({ ...a, id, files: [], status: 'new', created_at: now, created_by: me, created_by_name: me, history: [{ at: now, by: me, status: 'new' }], sends: [] })
      demoWrite(s); return { id } as T
    }
    case 'list': return { accidents: s.accidents, settings: s.settings, mail: true } as T
    case 'count': return { new: s.accidents.filter((a) => a.status === 'new').length } as T
    case 'get': { const a = find(); return { accident: a ? { ...a, files: a.files.map((f) => ({ ...f, url: s.files[f.path ?? ''] ?? null })) } : null } as T }
    case 'update': {
      const a = find(); if (!a) throw new Error('Déclaration introuvable.')
      const patch = body.patch as Partial<Accident> & { status?: AccidentStatus }
      Object.assign(a, { ...patch, status: a.status })
      if (patch.email) a.email = { ...patch.email, edited_at: now, edited_by: me }
      if (patch.status && patch.status !== a.status) { a.status = patch.status; a.history.push({ at: now, by: me, status: patch.status }) }
      demoWrite(s); return { accident: a } as T
    }
    case 'log_send': { const a = find()!; a.sends.push({ at: now, by: me, how: body.how as 'copy', to: String(body.to ?? '') }); demoWrite(s); return { accident: a } as T }
    case 'send': { const a = find()!; if (body.confirm !== true) throw new Error('Confirmation requise.'); a.sends.push({ at: now, by: me, how: 'site', to: String(body.to ?? '') }); if (a.status === 'new' || a.status === 'email_ready') { a.status = 'sent'; a.history.push({ at: now, by: me, status: 'sent' }) } demoWrite(s); return { accident: a } as T }
    case 'settings': { s.settings = { ...s.settings, ...(body.settings as AccidentSettings) }; demoWrite(s); return { settings: s.settings } as T }
    case 'upload_demo': { const a = find()!; const path = `${a.id}/${Date.now()}`; a.files.push({ name: String(body.name), type: String(body.type), at: now, path }); s.files[path] = String(body.data); demoWrite(s); return { ok: true } as T }
    default: throw new Error('Action inconnue')
  }
}

let demoUser = 'demo'
export const setAccidentUser = (email?: string | null) => { if (email) demoUser = email }
export const accidentsApi = <T>(action: string, body: Body = {}) => (cloudEnabled ? server<T>(action, body) : demo<T>(action, body, demoUser))

/** Pièce jointe : envoi direct dans le stockage privé (URL signée), jamais par le site public. */
export async function uploadAccidentFile(id: string, file: Blob, name: string) {
  if (!cloudEnabled) {
    const data = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(file) })
    return demo('upload_demo', { id, name, type: file.type, data }, demoUser)
  }
  const { upload_url } = await server<{ upload_url: string }>('upload', { id, type: file.type, name })
  const r = await fetch(upload_url, { method: 'PUT', headers: { 'Content-Type': file.type, 'x-upsert': 'true' }, body: file })
  if (!r.ok) throw new Error(`Envoi du fichier refusé (${r.status})`)
}

// --- file d'attente hors ligne (téléphone de l'opérateur) ------------------------------------------------------
const QUEUE_KEY = 'statfoot:accident-queue'
interface Queued { draft: AccidentDraft; files: { name: string; type: string; data: string }[]; at: string }
const readQueue = (): Queued[] => { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]') } catch { return [] } }
const writeQueue = (q: Queued[]) => { try { if (q.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); else localStorage.removeItem(QUEUE_KEY) } catch { /* stockage indisponible */ } }
export const pendingAccidents = (matchId?: string) => readQueue().filter((q) => !matchId || q.draft.match_id === matchId).length
const toDataUrl = (f: Blob) => new Promise<string>((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ko(r.error); r.readAsDataURL(f) })
const fromDataUrl = async (d: string) => (await fetch(d)).blob()

async function sendOne(draft: AccidentDraft, files: { name: string; blob: Blob }[]) {
  const { id } = await accidentsApi<{ id: string }>('create', { accident: draft })
  for (const f of files) await uploadAccidentFile(id, f.blob, f.name)
  return id
}

/** Déclare (ou garde sur l'appareil si le réseau est coupé). Renvoie 'sent' ou 'queued'. */
export async function declareAccident(draft: AccidentDraft, files: File[] = []): Promise<'sent' | 'queued'> {
  const d = { ...draft, client_id: draft.client_id ?? `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` }
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('hors ligne')
    await sendOne(d, files.map((f) => ({ name: f.name, blob: f })))
    return 'sent'
  } catch (e) {
    // erreur d'accès (403…) : ce n'est pas le réseau → on remonte l'erreur
    if ((e as { status?: number }).status && (e as { status: number }).status < 500) throw e
    const q = readQueue()
    q.push({ draft: d, files: await Promise.all(files.map(async (f) => ({ name: f.name, type: f.type, data: await toDataUrl(f) }))), at: new Date().toISOString() })
    writeQueue(q)
    return 'queued'
  }
}

let flushing = false
/** Envoie les déclarations gardées hors ligne (au retour du réseau, à l'ouverture de l'admin). */
export async function flushAccidentQueue(): Promise<number> {
  if (flushing) return 0
  flushing = true
  let sent = 0
  try {
    for (const q of readQueue()) {
      try {
        await sendOne(q.draft, await Promise.all(q.files.map(async (f) => ({ name: f.name, blob: await fromDataUrl(f.data) }))))
        writeQueue(readQueue().filter((x) => x.draft.client_id !== q.draft.client_id)); sent++
      } catch { break }
    }
  } finally { flushing = false }
  return sent
}
if (typeof window !== 'undefined') window.addEventListener('online', () => { void flushAccidentQueue() })

// --- accès (menu, badge) ----------------------------------------------------------------------------------------
export interface AccidentAccess { manager: boolean; super_admin: boolean; mail: boolean; fresh: number }
let access: AccidentAccess | null = null
let accessPromise: Promise<AccidentAccess> | null = null
const listeners = new Set<() => void>()
export function loadAccidentAccess(force = false): Promise<AccidentAccess> {
  if (!force && accessPromise) return accessPromise
  accessPromise = (async () => {
    try {
      const w = await accidentsApi<{ manager: boolean; super_admin: boolean; mail: boolean }>('whoami')
      const c = w.manager ? await accidentsApi<{ new: number }>('count').catch(() => ({ new: 0 })) : { new: 0 }
      access = { ...w, fresh: c.new }
    } catch { access = { manager: false, super_admin: false, mail: false, fresh: 0 } }
    listeners.forEach((l) => l())
    return access
  })()
  return accessPromise
}
export const accidentAccess = () => access
export const onAccidentAccess = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
