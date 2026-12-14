// Déclarations d'accident / blessure (données sensibles, jamais publiques) : libellés, e-mail de déclaration
// généré automatiquement, contrôle d'assurance (Art. 2.10). Fonctions PURES (testées).
import type { Competition, Match, Player, Team, Venue } from '@/types/entities'

export type AccidentMoment = '1H' | '2H' | 'HT' | 'before' | 'after'
export type AccidentType = 'contact' | 'no_contact' | 'fall' | 'malaise' | 'other'
export type AccidentSeverity = 'light' | 'medium' | 'serious'
export type AccidentStatus = 'new' | 'email_ready' | 'sent' | 'follow_up' | 'closed'
export interface AccidentFile { name: string; type: string; at: string; url?: string | null; path?: string }
export interface AccidentDraft {
  match_id: string; season_id?: string; competition_id?: string
  player_id: string; team_id: string
  moment: AccidentMoment; minute?: number | null
  type: AccidentType; type_other?: string
  body_parts: string[]; body_other?: string
  circumstances: string
  severity: AccidentSeverity
  nurse_care: boolean; nurse_details?: string
  ambulance: boolean; ambulance_destination?: 'hospital' | 'clinic' | ''; ambulance_place?: string
  resumed: boolean
  witnesses: string[]; witness_other?: string
  /** identifiant local (déclaration gardée hors ligne puis renvoyée) : évite les doublons */
  client_id?: string
}
export interface Accident extends AccidentDraft {
  id: string; status: AccidentStatus; created_at: string; created_by: string; created_by_name?: string
  history: { at: string; by: string; status: AccidentStatus }[]
  sends: { at: string; by: string; how: 'copy' | 'mailto' | 'site' | 'pdf'; to?: string }[]
  files: AccidentFile[]
  email?: { to: string; subject: string; body: string; cin?: string; edited_at?: string; edited_by?: string }
  updated_at?: string; updated_by?: string
}
export interface AccidentSettings { insurer_email: string; ardentia_email: string; retention_months: number; managers?: string[] }

export const MOMENT_LABEL: Record<AccidentMoment, string> = { '1H': '1re période', '2H': '2e période', HT: 'Mi-temps', before: 'Avant le match', after: 'Après le match' }
export const TYPE_LABEL: Record<AccidentType, string> = { contact: 'Blessure lors d’un contact', no_contact: 'Blessure sans contact', fall: 'Chute', malaise: 'Malaise', other: 'Autre' }
export const SEVERITY_LABEL: Record<AccidentSeverity, string> = { light: 'Légère', medium: 'Moyenne', serious: 'Grave' }
export const STATUS_LABEL: Record<AccidentStatus, string> = { new: 'Nouveau', email_ready: 'E-mail prêt', sent: 'Envoyé', follow_up: 'Suivi en cours', closed: 'Clôturé' }
export const STATUS_ORDER: AccidentStatus[] = ['new', 'email_ready', 'sent', 'follow_up', 'closed']
export const BODY_PARTS = ['Tête', 'Visage', 'Cou', 'Épaule', 'Bras', 'Coude', 'Poignet', 'Main / doigts', 'Dos', 'Thorax / côtes', 'Abdomen', 'Hanche', 'Cuisse', 'Genou', 'Jambe / mollet', 'Cheville', 'Pied / orteils']
export const CIN_BLANK = '( _______________ )'

export const emptyDraft = (match: Pick<Match, 'id' | 'season_id' | 'competition_id' | 'referee_name'>): AccidentDraft => ({
  match_id: match.id, season_id: match.season_id, competition_id: match.competition_id, player_id: '', team_id: '', moment: '1H', minute: null, type: 'contact', body_parts: [], circumstances: '',
  severity: 'light', nurse_care: false, ambulance: false, ambulance_destination: '', resumed: true, witnesses: match.referee_name ? [`Arbitre : ${match.referee_name}`] : [],
})

/** Champs obligatoires manquants (formulaire de fin de match) */
export function missingFields(d: AccidentDraft): string[] {
  const out: string[] = []
  if (!d.player_id) out.push('joueur')
  if (!d.body_parts.length && !d.body_other?.trim()) out.push('partie du corps')
  if (!d.circumstances.trim()) out.push('circonstances')
  if (d.type === 'other' && !d.type_other?.trim()) out.push('type (préciser)')
  if (d.ambulance && !d.ambulance_destination) out.push('destination de l’ambulance')
  return out
}

/**
 * Art. 2.10 : un joueur non inscrit sur la liste de son équipe, ou enregistré hors délai (moins de 48 h avant le match,
 * Art. 2.3), n'est pas assuré. Alerte seulement : la déclaration n'est jamais bloquée.
 */
export function insuranceAlert(player: Pick<Player, 'team_id' | 'season_ids' | 'created_date'> | undefined, match: Pick<Match, 'date' | 'season_id' | 'home_team_id' | 'away_team_id'>): string | null {
  if (!player) return 'Joueur introuvable dans la liste des inscrits : non assuré selon l’Art. 2.10.'
  const listed = (!player.season_ids?.length || player.season_ids.includes(match.season_id)) && [match.home_team_id, match.away_team_id].includes(player.team_id)
  if (!listed) return 'Joueur non inscrit sur la liste de son équipe pour ce match : non assuré selon l’Art. 2.10.'
  if (player.created_date && match.date && Date.parse(match.date) - Date.parse(player.created_date) < 48 * 3600 * 1000) return 'Joueur enregistré moins de 48 h avant le match (hors délai, Art. 2.3) : non assuré selon l’Art. 2.10.'
  return null
}

const fmtDay = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Casablanca' }) : 'date à préciser')
const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' }) : '')
export const matchDay = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Africa/Casablanca' }) : '')

export interface EmailContext {
  accident: Accident | (AccidentDraft & { files?: AccidentFile[]; created_by_name?: string; created_by?: string })
  player?: Pick<Player, 'first_name' | 'last_name' | 'team_id'> & { cin?: string }
  team?: Pick<Team, 'name' | 'company' | 'contact_email'>
  match: Pick<Match, 'date' | 'round' | 'stage' | 'home_team_id' | 'away_team_id' | 'home_score' | 'away_score' | 'pitch' | 'venue_id'>
  home?: Pick<Team, 'name'>; away?: Pick<Team, 'name'>
  competition?: Pick<Competition, 'name'>
  venue?: Pick<Venue, 'name' | 'address'>
  settings: Pick<AccidentSettings, 'insurer_email' | 'ardentia_email'>
  declarant: string
  /** CIN saisie à la main avant l'envoi (si absente de la fiche) */
  cin?: string
}

/** Destinataires : assurance, Ardentia, responsable de l'équipe s'il est renseigné */
export const emailRecipients = (c: Pick<EmailContext, 'settings' | 'team'>) => [c.settings.insurer_email, c.settings.ardentia_email, c.team?.contact_email].map((x) => (x ?? '').trim()).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i)

/** E-mail de déclaration (objet + corps, en français). La ligne CIN reste « ( ____ ) » à compléter si inconnue. */
export function accidentEmail(c: EmailContext): { to: string[]; subject: string; body: string; cinMissing: boolean } {
  const a = c.accident, p = c.player
  const name = p ? `${p.last_name.toUpperCase()} ${p.first_name}` : 'Joueur à préciser'
  const cin = (c.cin || p?.cin || '').trim()
  const yesNo = (b: boolean) => (b ? 'Oui' : 'Non')
  const moment = `${MOMENT_LABEL[a.moment]}${a.minute != null && a.minute !== undefined && (a.moment === '1H' || a.moment === '2H') ? `, ${a.minute}e minute` : ''}`
  const parts = [...a.body_parts, ...(a.body_other?.trim() ? [a.body_other.trim()] : [])].join(', ') || 'à préciser'
  const score = c.match.home_score != null && c.match.away_score != null ? ` (${c.match.home_score}-${c.match.away_score})` : ''
  const lieu = [c.venue?.name, c.venue?.address, c.match.pitch ? `terrain ${c.match.pitch}` : ''].filter(Boolean).join(', ') || 'à préciser'
  const round = c.match.round != null ? `journée ${c.match.round}` : ''
  const files = a.files ?? []
  const witnesses = [...a.witnesses, ...(a.witness_other?.trim() ? [a.witness_other.trim()] : [])]
  const subject = `Déclaration d'accident – MBL – ${p ? `${p.last_name.toUpperCase()} ${p.first_name}` : 'Joueur'} – ${matchDay(c.match.date)}`
  const lines = [
    'Madame, Monsieur,',
    '',
    `Nous vous déclarons l'accident survenu lors d'un match de la Morocco Business League (Ardentia), selon les informations ci-dessous.`,
    '',
    'JOUEUR',
    `Nom et prénom : ${name}`,
    `CIN : ${cin || CIN_BLANK}`,
    `Entreprise / équipe : ${[c.team?.company, c.team?.name].filter((x, i, arr) => x && arr.indexOf(x) === i).join(' / ') || 'à préciser'}`,
    '',
    'MATCH',
    `Date et heure : ${fmtDay(c.match.date)}${fmtTime(c.match.date) ? ` à ${fmtTime(c.match.date)}` : ''}`,
    `Lieu : ${lieu}`,
    `Compétition : ${[c.competition?.name, round].filter(Boolean).join(', ') || 'à préciser'}`,
    `Match : ${c.home?.name ?? '?'} – ${c.away?.name ?? '?'}${score}`,
    '',
    'ACCIDENT',
    `Moment : ${moment}`,
    `Type : ${TYPE_LABEL[a.type]}${a.type === 'other' && a.type_other ? ` (${a.type_other})` : ''}`,
    `Partie du corps touchée : ${parts}`,
    `Circonstances : ${a.circumstances.trim() || 'à préciser'}`,
    `Gravité estimée : ${SEVERITY_LABEL[a.severity]}`,
    `Soins sur place par l'infirmier : ${yesNo(a.nurse_care)}${a.nurse_care && a.nurse_details?.trim() ? ` (${a.nurse_details.trim()})` : ''}`,
    `Transport ambulancier : ${yesNo(a.ambulance)}${a.ambulance ? ` – destination : ${a.ambulance_destination === 'hospital' ? 'hôpital' : a.ambulance_destination === 'clinic' ? 'clinique' : 'à préciser'}${a.ambulance_place?.trim() ? ` (${a.ambulance_place.trim()})` : ''}` : ''}`,
    `Le joueur a repris le match : ${yesNo(a.resumed)}`,
    `Témoins : ${witnesses.join(' ; ') || 'aucun'}`,
    '',
    `Déclaration établie par : ${c.declarant}`,
    ...(files.length ? ['', `Pièces jointes (${files.length}) : ${files.map((f) => f.name).join(', ')}`] : []),
    '',
    'Nous restons à votre disposition pour tout complément.',
    '',
    'Cordialement,',
    'Ardentia – Morocco Business League',
  ]
  return { to: emailRecipients(c), subject, body: lines.join('\n'), cinMissing: !cin }
}

/** Lien « Ouvrir dans ma messagerie » (mailto prérempli) */
export const mailtoLink = (to: string, subject: string, body: string) => `mailto:${to.split(/[,;\s]+/).filter(Boolean).map(encodeURIComponent).join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
