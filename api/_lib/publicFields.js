// Liste des champs PRIVÉS retirés de toute réponse publique (même liste que src/api/privateFields.ts) — défense en
// profondeur : la base ne les expose déjà plus au public, l'API les retire quand même.
export const GENERIC_PRIVATE = ['created_by', 'updated_by', 'validated_by', 'performed_by', 'operator', 'approved_by', 'filled_by', 'link.approved_by']
export const PRIVATE_FIELDS = {
  Player: ['birth_date', 'email', 'documents', 'employment_verified', 'employment_proof', 'phone', 'cin'],
  Team: ['contact_name', 'contact_email', 'contact_phone'],
  Match: ['sheet', 'internal_notes'],
  MatchEvent: ['revisions'],
  Lineup: ['waivers'],
  LiveState: ['lock_user_name', 'lock_user_id', 'lock_heartbeat_at', 'lock_user_email'],
  Draw: ['seed'],
  Competition: ['preseason.drawn_by', 'preseason.seed'],
  MotmVote: ['voter_key'],
}
/** Entités jamais publiques */
export const PRIVATE_ENTITIES = new Set(['__private', 'AdminUser', 'AuditLog', 'DisciplineCase', 'ProcesVerbal', 'RefereeEvaluation', 'Referee', 'ClientError'])
/** Adresses publiques autorisées (contact de la ligue affiché sur le site) */
const PUBLIC_EMAIL_PATHS = new Set(['Settings.contact_email'])
const EMAIL = /^\s*[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\s*$/

function del(o, path) {
  const parts = path.split('.')
  for (let i = 0; i < parts.length - 1; i++) { if (!o || typeof o !== 'object') return; o = o[parts[i]] }
  if (o && typeof o === 'object') delete o[parts[parts.length - 1]]
}
/** Retire toute valeur qui n'est QU'UNE adresse e-mail (sauf contact public), à toute profondeur */
function scrubEmails(entity, o, path = '') {
  if (Array.isArray(o)) { o.forEach((x) => scrubEmails(entity, x, path)); return }
  if (!o || typeof o !== 'object') return
  for (const [k, v] of Object.entries(o)) {
    const p = path ? `${path}.${k}` : k
    if (typeof v === 'string' && EMAIL.test(v) && !PUBLIC_EMAIL_PATHS.has(`${entity}.${p}`)) delete o[k]
    else if (v && typeof v === 'object') scrubEmails(entity, v, p)
  }
}
/** Copie publique d'une ligne { entity, id, data } ou null si l'entité est privée */
export function publicRow(row) {
  if (!row || PRIVATE_ENTITIES.has(row.entity)) return null
  const data = row.data && typeof row.data === 'object' ? structuredClone(row.data) : row.data
  if (data && typeof data === 'object') {
    for (const f of [...GENERIC_PRIVATE, ...(PRIVATE_FIELDS[row.entity] ?? [])]) del(data, f)
    scrubEmails(row.entity, data)
  }
  return { ...row, data }
}
