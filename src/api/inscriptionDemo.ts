// Démonstration et tests SEULEMENT (aucune base en ligne) : inscriptions rangées dans le navigateur, e-mails gardés dans
// « statfoot:inscriptions-demo-mails » au lieu d'être envoyés, brochure d'une page vide.
import { cupCore, type CupRepo } from '../../api/_lib/cupCore.js'
import { store } from './localStore'
import { getSessionUser } from './session'

type Row = Record<string, unknown>
const KEY = 'statfoot:inscriptions-demo'
const read = <T,>(k: string, d: T): T => { try { return (JSON.parse(localStorage.getItem(k) || 'null') as T) ?? d } catch { return d } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* stockage indisponible */ } }
const all = () => read<Row[]>(KEY, [])
const cup = () => (store.all('Settings')[0] as { challenge_cup?: unknown } | undefined)?.challenge_cup
const repo: CupRepo = {
  one: async (id) => all().find((r) => r.id === id) ?? null,
  byHash: async (h) => all().find((r) => r.token_hash === h) ?? null,
  list: async () => all(),
  countNew: async () => all().filter((r) => r.status === 'new').length,
  countFrom: async () => 0,
  insert: async (r) => write(KEY, [...all(), r]),
  save: async (r) => write(KEY, all().map((x) => (x.id === r.id ? r : x))),
  remove: async (id) => write(KEY, all().filter((r) => r.id !== id)),
  settings: async () => cup(),
  offer: async () => read(`${KEY}-offre`, null) ?? cup(),
  saveOffer: async (o) => write(`${KEY}-offre`, o),
  audit: async () => undefined,
}
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 720 405]>>endobj\ntrailer<</Root 1 0 R>>'
const run = cupCore(repo, {
  site: location.origin, mailReady: true, hits: new Map(),
  now: () => Date.now(), nonce: () => hex(crypto.getRandomValues(new Uint8Array(32))),
  token: (n, id) => sha(`demo|${id}|${n}`), hash: sha, net: (ip) => ip,
  mail: async (m) => { write(`${KEY}-mails`, [...read<unknown[]>(`${KEY}-mails`, []), m]); return true },
  brochure: async () => URL.createObjectURL(new Blob([PDF], { type: 'application/pdf' })),
})
/** la limite d'envois par minute ne sert pas en démonstration (une adresse différente à chaque appel) */
let n = 0
export const demo = (body: Row) => run(body, { ip: `demo-${n++}`, admin: async () => { const u = getSessionUser(); return u ? { email: u.email, full_name: u.full_name, role: u.role } : null } })
