// Informations PRIVÉES (jamais lisibles par le public) : séparées des lignes publiques avant l'envoi à Supabase et
// rangées dans des lignes « __private » que seule une session admin peut lire (règle de sécurité côté base).
// Au retour, elles sont réassemblées dans les fiches pour l'admin. Le site public ne les reçoit jamais.
// Un champ peut être un chemin (« link.approved_by ») : seule la valeur imbriquée est retirée.
export const PRIVATE_ENTITY = '__private'

/** Champs privés sur TOUTES les entités : identités des admins / opérateurs (e-mails) */
export const GENERIC_PRIVATE = ['created_by', 'updated_by', 'validated_by', 'performed_by', 'operator', 'approved_by', 'filled_by', 'link.approved_by']

/** Champs privés propres à une entité */
export const PRIVATE_FIELDS: Record<string, string[]> = {
  Player: ['birth_date', 'email', 'documents', 'employment_verified', 'employment_proof', 'phone', 'cin'],
  Team: ['contact_name', 'contact_email', 'contact_phone'],
  // feuille de match (notes internes, signatures du manager et de l'arbitre, rédacteur)
  Match: ['sheet', 'internal_notes'],
  // historique des corrections (auteur) et chronomètre interne de saisie
  MatchEvent: ['revisions'],
  // compositions forcées (motif, auteur)
  Lineup: ['waivers'],
  // verrou de saisie en direct (qui saisit)
  LiveState: ['lock_user_name', 'lock_user_id', 'lock_heartbeat_at', 'lock_user_email'],
  // tirages au sort : graine et auteur
  Draw: ['seed'],
  Competition: ['preseason.drawn_by', 'preseason.seed'],
  // vote de l'homme du match : identifiant du votant
  MotmVote: ['voter_key'],
}
/** Entités dont la partie privée est toujours réécrite (un champ retiré ne doit pas réapparaître) */
const ALWAYS = new Set(Object.keys(PRIVATE_FIELDS))

export const privateFieldsOf = (entity: string) => [...GENERIC_PRIVATE, ...(PRIVATE_FIELDS[entity] ?? [])]
export const privateId = (entity: string, id: string) => `${entity}:${id}`
/** Une ligne privée doit-elle être écrite pour cette entité ? (toujours pour les entités listées, sinon si non vide) */
export const writesPrivate = (entity: string, priv: Record<string, unknown> | null) => ALWAYS.has(entity) || (!!priv && Object.keys(priv).length > 0)

const getPath = (o: Record<string, unknown>, p: string) => p.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), o)

export function hasPrivate(entity: string, data: unknown) {
  if (!data || typeof data !== 'object') return false
  return privateFieldsOf(entity).some((k) => getPath(data as Record<string, unknown>, k) !== undefined)
}

/** Sépare une fiche en partie publique et partie privée (chemins imbriqués : objets copiés, jamais modifiés) */
export function splitPrivate(entity: string, data: Record<string, unknown>): { pub: Record<string, unknown>; priv: Record<string, unknown> | null } {
  const fields = privateFieldsOf(entity).filter((k) => getPath(data, k) !== undefined)
  if (!fields.length) return { pub: data, priv: ALWAYS.has(entity) ? {} : null }
  const pub: Record<string, unknown> = { ...data }, priv: Record<string, unknown> = {}
  for (const f of fields) {
    priv[f] = getPath(data, f)
    const parts = f.split('.')
    let o = pub
    for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = { ...(o[parts[i]] as Record<string, unknown>) }; o = o[parts[i]] as Record<string, unknown> }
    delete o[parts[parts.length - 1]]
  }
  return { pub, priv }
}

/** Réassemble la partie privée (clés simples ou chemins) dans une fiche publique */
export function mergePrivate(pub: Record<string, unknown>, priv?: Record<string, unknown> | null) {
  if (!priv) return pub
  const out: Record<string, unknown> = { ...pub }
  for (const [f, v] of Object.entries(priv)) {
    if (v === undefined) continue
    const parts = f.split('.')
    let o = out
    for (let i = 0; i < parts.length - 1; i++) {
      const cur = o[parts[i]]
      if (!cur || typeof cur !== 'object') break
      o[parts[i]] = { ...(cur as Record<string, unknown>) }; o = o[parts[i]] as Record<string, unknown>
      if (i === parts.length - 2) o[parts[parts.length - 1]] = v
    }
    if (parts.length === 1) out[f] = v
  }
  return out
}

/** Reprend les champs privés d'une ancienne version (la ligne publique reçue ne les contient pas) */
export function keepPrivate(entity: string, fresh: Record<string, unknown>, old?: Record<string, unknown>) {
  if (!old) return fresh
  const keep: Record<string, unknown> = {}
  for (const k of privateFieldsOf(entity)) if (getPath(fresh, k) === undefined && getPath(old, k) !== undefined) keep[k] = getPath(old, k)
  return Object.keys(keep).length ? mergePrivate(fresh, keep) : fresh
}

/** Copie publique d'une ligne : retire tous les champs privés (utilisé aussi par l'API publique, en défense) */
export const publicOnly = (entity: string, data: Record<string, unknown>) => splitPrivate(entity, data).pub
