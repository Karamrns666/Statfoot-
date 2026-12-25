// Types TypeScript miroir des schémas /entities/*.json (format Base44).
// Base44 ajoute automatiquement id, created_date, updated_date, created_by.

export interface BaseEntity {
  id: string
  created_date?: string
  updated_date?: string
  created_by?: string
}

/** 6 contre 6 : pas de postes. GK = gardien, FIELD = joueur de champ. Les seuls rôles affichés sont Gardien et Capitaine. */
export type Position = 'GK' | 'FIELD'
export type MatchStatus = 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled'
export type MatchStage = 'league_phase' | 'league' | 'cup' | 'group' | 'round_of_16' | 'quarter' | 'semi' | 'third_place' | 'final'
export type Period = '1H' | '2H' | 'ET1' | 'ET2' | 'PENS'
export type CompetitionPhase = 'league_phase' | 'gold' | 'silver' | 'knockout' | 'groups' | 'other'
export type AdminRole = 'super_admin' | 'admin' | 'operator'

export interface Season extends BaseEntity {
  name: string
  start_date: string
  end_date?: string
  status?: 'upcoming' | 'active' | 'closed'
  is_active?: boolean
  league_phase_rounds?: number
  cup_rounds?: number
  gold_size?: number
  closed_at?: string
  /** saison masquée sur le site public (ses stats restent dans l'historique des joueurs) */
  hidden?: boolean
  /** version du règlement Ardentia applicable (ex. 'v4') */
  rulebook_version?: string
}

export interface Competition extends BaseEntity {
  season_id: string
  name: string
  phase: CompetitionPhase
  format?: 'swiss' | 'league' | 'groups_knockout' | 'knockout' | 'other'
  status?: 'draft' | 'active' | 'finished' | 'archived'
  team_ids?: string[]
  rounds?: number[]
  default_pitch?: string
  half_duration_min?: number
  extra_time?: { enabled: boolean; period_min: number }
  foul_alert_threshold?: number
  logo_url?: string
  description?: string
  color?: string
  order?: number
  /** phase de sélection : places qui mènent aux deux divisions (renseigné lors de la constitution) */
  split?: { gold_to: number; silver_from: number; gold_name?: string; silver_name?: string }
  /** division issue de la phase de sélection */
  parent_id?: string
  /** championnat aller simple : calendrier généré (graine rejouable, date de départ, décalage) */
  /** barème XP de la compétition (par défaut : v1 pour la pré-saison, v2 pour un championnat MASTER / CHALLENGER) */
  xp_scale?: 'v1' | 'v2'
  calendar?: { seed: number; start: string; offset_weeks: number; created_at: string; created_by?: string; matches: number }
  /** Art. 17.3 : ordre fixé par tirage au sort par Ardentia (égalité parfaite) */
  draw_order?: string[]
  /** pré-saison en système suisse (compétition phase « league_phase », format « swiss ») */
  preseason?: PreseasonData
}

/** Pré-saison : paramètres, tirage de la J1 (graine), repos, journée en préparation, clôture et répartition */
export interface PreseasonData {
  /** paramètres modifiables (journées, points, taille MASTER, ordres de départage) */
  config?: { rounds?: number; masterSize?: number; points?: { win: number; draw: number; loss: number } }
  /** tirage de la J1 : graine (rejouable) et ordre obtenu — ou tirage officiel saisi à la main (`draw_source: 'manual'`) */
  seed?: number
  draw_source?: 'seed' | 'manual'
  /** dernier numéro de match attribué (PS-n) : les numéros ne sont jamais réutilisés */
  number_counter?: number
  draw_order?: string[]
  drawn_at?: string
  drawn_by?: string
  /** révélation du tirage en projection (nombre d'équipes dévoilées) */
  revealed?: number
  /** critère 5 « tirage au sort par Ardentia » : ordre fixé par l'admin (sinon l'ordre du tirage de la J1) */
  tiebreak_order?: string[]
  /** équipe au repos par journée */
  rests?: Record<string, string>
  /** journée générée, en attente de publication (aperçu, modifiable) */
  pending?: { round: number; rest?: string; pairs: { home: string; away: string; reason: string; manual?: { motif: string; by?: string; at: string } }[] }
  /** journées dont les matchs sont créés (« Horaire à définir » tant que date, heure et terrain ne sont pas fixés) */
  created_rounds?: number[]
  published_rounds?: number[]
  closed_at?: string
  /** classement final figé à la clôture */
  final_ranking?: string[]
  split?: { master_size: number; master_id?: string; challenger_id?: string; at?: string }
}

export interface Division extends BaseEntity { name: string; level: number; promotion_count?: number; relegation_count?: number; color?: string }
export interface Group extends BaseEntity { competition_id: string; name: string; team_ids?: string[]; order?: number }
export interface Venue extends BaseEntity { name: string; address?: string; pitches?: string[] }

/** Lien validé par l'admin entre une équipe (ou un joueur) et sa version d'une saison précédente */
export interface SeasonLink { previous_id: string; approved_by?: string; approved_at: string }

/** Identité permanente d'un club MBL (nom, logo, historique) — une « équipe de saison » par saison y est rattachée */
export interface Club extends BaseEntity {
  name: string
  logo_url?: string
  history?: string
  /** correction manuelle du nombre de saisons MBL (badge d'ancienneté), journalisée */
  seasons_override?: number
  seasons_override_reason?: string
  seasons_override_at?: string
}

export interface Team extends BaseEntity {
  /** saison de cette équipe (une équipe = une saison ; le club fait le lien entre les saisons) */
  season_id?: string
  /** club permanent ; une nouvelle équipe a son propre club tant que le lien n'est pas approuvé */
  club_id?: string
  /** lien approuvé vers l'équipe de la saison précédente */
  link?: SeasonLink
  /** suggestions de lien écartées par l'admin */
  link_dismissed?: string[]
  name: string
  short_name: string
  company?: string
  logo_url?: string
  company_logo_url?: string
  primary_color?: string
  secondary_color?: string
  division_id?: string
  group_id?: string
  captain_player_id?: string
  /** fond derrière le logo (cartes, classements, visuels) — « auto » si absent */
  logo_bg?: 'auto' | 'white' | 'black' | 'transparent' | 'team'
  /** logo pour fond sombre (texte clair) : utilisé automatiquement sur une pastille noire / couleur ou sur le fond du site */
  logo_dark_url?: string
  /** logo carré / icône (version compacte lisible en petit : classements, cartes de match, listes) */
  logo_square_url?: string
  /** « Recadrage du logo en petit » : logo complet (défaut) ou symbole seul */
  logo_small?: 'full' | 'symbol'
  /** nom court affiché quand la place manque (ex. « Parebrise Exp. ») — le code à 3 lettres reste short_name */
  display_short?: string
  /** photos collectives et posters (en-tête de la page équipe) */
  media?: TeamMedia[]
  /** image affichée en en-tête */
  cover_media_id?: string
  contact_name?: string
  contact_email?: string
  contact_phone?: string
  status?: 'active' | 'pending' | 'inactive'
}

/** Image d'équipe ; focus = point de recadrage en % (0–100), séparé pour ordinateur et mobile */
export interface TeamMedia { id: string; url: string; kind: 'team_photo' | 'poster'; focus_x?: number; focus_y?: number; focus_x_mobile?: number; focus_y_mobile?: number; width?: number; height?: number; created_at?: string }

export type DocType = 'id_card' | 'medical' | 'license'
export type DocStatus = 'valid' | 'missing' | 'refused' | 'pending'
export interface PlayerDoc { status: DocStatus; file_url?: string; reason?: string; validated_by?: string }

export interface Player extends BaseEntity {
  first_name: string
  last_name: string
  /** Art. 2.3 : salarié de l'entreprise vérifié par Ardentia / justificatif (attestation de travail…) fourni — admin uniquement */
  employment_verified?: boolean
  employment_proof?: boolean
  /** photo originale (gardée en secours, utilisée en rond : avatars, équipe type) */
  photo_url?: string
  /** photo détourée (PNG transparent) pour la carte joueur */
  photo_cutout_url?: string
  photo_cutout_status?: 'ok' | 'failed'
  /** photo d'origine du détourage (si la photo change, le détourage est refait) */
  photo_cutout_source?: string
  /** essais de détourage automatique ratés (3 au plus) */
  photo_cutout_tries?: number
  /** photo affichée sur la carte : version détourée (par défaut) ou photo originale (secours choisi dans l'admin) */
  photo_card_mode?: 'cutout' | 'original'
  position: Position
  number?: number
  team_id: string
  birth_date?: string
  status?: 'active' | 'injured' | 'inactive'
  is_captain?: boolean
  season_ids?: string[]
  /** identité permanente du joueur (commune à ses saisons une fois le lien approuvé) */
  person_id?: string
  link?: SeasonLink
  link_dismissed?: string[]
  /** recrue (1re saison dans la ligue) ; à défaut, déduit du nombre de saisons jouées */
  rookie?: boolean
  email?: string
  /** numéro de CIN (champ privé, jamais publié) */
  cin?: string
  documents?: Partial<Record<DocType, PlayerDoc>>
}

export interface BracketSource { type: 'rank' | 'winner' | 'loser'; ref: string; rank?: number }
export interface SheetState {
  status?: 'draft' | 'filled' | 'signed'
  filled_at?: string
  filled_by?: string
  actions_count?: number
  referee_signature?: string
  manager_signature?: string
  signed_at?: string
  notes?: string
  /** fin de match : « aucun accident » ou nombre de déclarations (le détail est dans les déclarations privées) */
  accidents?: { status: 'none' | 'declared'; count: number; at: string; by?: string }
}

export interface Match extends BaseEntity {
  season_id: string
  competition_id: string
  round?: number
  stage?: MatchStage
  bracket_slot?: string
  home_source?: BracketSource
  away_source?: BracketSource
  date?: string
  pitch?: string
  venue_id?: string
  home_team_id: string
  away_team_id: string
  home_score?: number | null
  away_score?: number | null
  home_ht_score?: number | null
  away_ht_score?: number | null
  extra_time?: boolean
  penalties?: boolean
  home_pens?: number | null
  away_pens?: number | null
  status: MatchStatus
  published?: boolean
  validated?: boolean
  validated_at?: string
  validated_by?: string
  opponent_rank_snapshot?: { home_rank: number | null; away_rank: number | null }
  /** barème XP utilisé (figé à la clôture) : v1 = pré-saison, v2 = MASTER / CHALLENGER */
  xp_scale?: 'v1' | 'v2'
  motm_player_id?: string
  motm_vote_closes_at?: string
  /** match reporté (intempéries…) : date initialement prévue et motif ; `date` = date où il a été joué */
  postponed_from?: string
  postponed_reason?: string
  /** forfait (tapis vert, Art. 14) : équipe forfait — score officiel 3-0 pour l'adversaire */
  forfeit_team_id?: string
  /** arbitre du match (fiche privée Referee) et son nom, affiché sur la fiche publique */
  referee_id?: string
  referee_name?: string
  /** incidents du match (feuille de match, admin) */
  notes?: string
  /** motif officiel du forfait (liste fermée, src/lib/forfeit.ts) et précision libre */
  forfeit_reason?: '14.1' | '14.2' | '18.1' | '2.7' | '2.3_unregistered' | '2.3_not_employee' | 'other'
  forfeit_note?: string
  /** réserve (Art. 17.4) : équipe visée, issue décidée par Ardentia */
  reserve_against_team_id?: string
  reserve_outcome?: 'pending' | 'rejected' | 'confirmed_not_employee' | 'confirmed_unregistered'
  reserve_note?: string
  /** numéro officiel du match (« PS-01 »…), jamais réutilisé */
  number?: string
  /** pré-saison : « Pourquoi ce match ? » (Tirage au sort, Même total de points…) et modification manuelle */
  pairing_reason?: string
  /** championnat : semaine prévue de la journée (date de référence, avant que l'admin fixe l'horaire dans le Planning) */
  planned_date?: string
  pairing_manual?: { motif: string; by?: string; at: string }
  /** modèle du visuel homme du match : variante 1 ou 2 */
  visual_mvp_template?: 'mvp' | 'mvp2'
  /** visuels réseaux sociaux générés (cache, version dans l'URL) */
  visuals?: { hash: string; /** score + homme du match au moment de la génération */ key?: string; version: number; resultat_url?: string; mvp_url?: string; generated_at: string; format?: string }
  referee?: string
  assistant_referees?: string[]
  operator_user_id?: string
  half_duration_min?: number
  source?: 'match_center' | 'quick_entry' | 'manual'
  sheet?: SheetState
}

export type EventType =
  | 'goal' | 'own_goal' | 'penalty_missed' | 'goal_disallowed' | 'shot_on_target' | 'shot_off_target'
  | 'save' | 'penalty_saved' | 'corner' | 'throw_in' | 'free_kick' | 'foul'
  | 'yellow_card' | 'second_yellow' | 'red_card' | 'substitution' | 'gk_change'
  | 'shootout_scored' | 'shootout_saved' | 'shootout_missed'
export type GoalKind = 'normal' | 'header' | 'penalty' | 'direct_free_kick'

export interface EventRevision { at: string; by?: string; before: Partial<MatchEvent> }
export interface MatchEvent extends BaseEntity {
  match_id: string
  team_id: string
  type: EventType
  goal_kind?: GoalKind
  player_id?: string
  player_name_free?: string
  related_player_id?: string
  period?: Period
  minute?: number
  added_minute?: number
  clock_ms?: number
  auto?: boolean
  parent_event_id?: string
  shootout_order?: number
  /** carton : joueur sur le terrain, remplaçant (banc) ou officiel d'équipe (Art. 2.5) — nom de l'officiel dans player_name_free */
  card_target?: 'player' | 'substitute' | 'official'
  client_id?: string
  client_ts?: string
  operator?: string
  revisions?: EventRevision[]
}

export interface Lineup extends BaseEntity {
  match_id: string
  team_id: string
  present_ids?: string[]
  starter_ids?: string[]
  substitute_ids?: string[]
  goalkeeper_id?: string
  captain_id?: string
  numbers?: Record<string, number>
  validated?: boolean
  validated_by?: string
  validated_at?: string
  waivers?: { player_id: string; reason: 'suspended' | 'documents'; motif?: string; by: string; at: string }[]
}

export type LivePeriod = 'pre' | '1H' | 'HT' | '2H' | 'ET_BREAK' | 'ET1' | 'ET2' | 'PENS' | 'FT'
export interface PossessionSlice { home_ms: number; away_ms: number; dead_ms: number }
export interface LiveState extends BaseEntity {
  match_id: string
  period: LivePeriod
  running: boolean
  period_started_at?: number | null
  period_elapsed_ms: number
  added_time?: Partial<Record<Period, number>>
  possession?: { current: 'home' | 'away' | 'dead'; since?: number | null; by_period: Partial<Record<Period, PossessionSlice>> }
  lock_user_id?: string
  lock_user_name?: string
  lock_heartbeat_at?: number
  version?: number
}

export interface MatchTeamStats extends BaseEntity {
  match_id: string
  team_id: string
  period?: 'full' | '1H' | '2H'
  possession?: number
  shots?: number
  shots_on_target?: number
  corners?: number
  fouls?: number
  passes?: number
  passes_completed?: number
  yellow_cards?: number
  red_cards?: number
  saves?: number
  source?: 'manual' | 'match_center'
}

export type XPKey =
  | 'goal' | 'assist' | 'mult_top3' | 'mult_4_6' | 'mult_7plus' | 'win' | 'loss' | 'yellow' | 'double_yellow_total'
  | 'red_direct' | 'per_suspension_match' | 'clean_sheet_gk' | 'save' | 'penalty_saved' | 'shootout_saved'
  | 'goal_conceded_gk' | 'player_of_month' | 'team_of_month' | 'goal_of_month' | 'min_matches_awards'
  | 'importance_league_phase' | 'importance_gold' | 'importance_silver' | 'importance_knockout'
  | 'motm'
  /** barème v2 (MASTER, CHALLENGER) : paliers 7e–8e et 9e et + */
  | 'mult_7_8' | 'mult_9plus'
/** `scale: 'v2'` = valeur du barème v2 ; sans `scale` = barème v1 (pré-saison et saisons passées) */
export interface XPRule extends BaseEntity { season_id: string; key: XPKey; value: number; scale?: 'v2' }

/** Art. 19 — affaire du conseil de discipline (seule la décision retenue est publiée, jamais le détail des votes). */
export interface DisciplineCase extends BaseEntity {
  season_id: string
  player_id: string
  team_id: string
  match_id?: string
  /** carton rouge à l'origine de l'affaire (Art. 11.6) */
  event_id?: string
  incident: string
  /** sanctions mises au vote (Art. 19.4) : avertissement, ou suspension de N matchs fixé avant le vote */
  proposed_matches: number
  /** publication du lien de vote dans le groupe WhatsApp du conseil (le vote dure 8 h, Art. 19.5) */
  vote_opened_at?: string
  /** voix du conseil (Art. 19.2, 19.7) — usage interne, JAMAIS publiées (Art. 19.6, 19.9) */
  voices?: { ardentia?: 'warning' | 'suspension'; siffle_or?: 'warning' | 'suspension'; captains_warning?: number; captains_suspension?: number }
  status: 'open' | 'decided'
  decision?: 'warning' | 'suspension'
  decision_matches?: number
  /** pourquoi le joueur passe au conseil (affiché aux votants) */
  council_reason?: string
  /** vote par lien (voir api/_lib/councilVote.js) */
  vote_link?: boolean
  /** nom de la sanction retenue, et portée si elle court jusqu'à la fin de la compétition ou de la saison */
  decision_label?: string
  decision_until?: 'competition' | 'season'
  decided_at?: string
  /** suspension créée par la décision (bloque le joueur sur les feuilles de match) */
  suspension_id?: string
  pv_id?: string
  created_by?: string
}
/** Art. 17.7 — procès-verbal d'une décision (discipline, réclamation, forfait…), texte et / ou PDF. */
export interface ProcesVerbal extends BaseEntity {
  season_id: string
  kind: 'discipline' | 'reclamation' | 'forfait' | 'autre' | 'feuille'
  /** feuille de match complète figée à la fin du match */
  sheet?: Record<string, unknown>
  title: string
  date: string
  text?: string
  pdf_url?: string
  case_id?: string
  match_id?: string
  created_by?: string
}

export interface Suspension extends BaseEntity {
  season_id: string
  player_id: string
  origin_match_id?: string
  origin_event_id?: string
  date?: string
  matches: number
  served_match_ids?: string[]
  created_by?: string
  /** 'extra' = suspension supplémentaire (règlement v4) · 'council' = décision du conseil de discipline (v8, Art. 19) :
   *  les matchs se purgent à partir de la date de la décision (`date`) */
  kind?: 'extra' | 'council'
  case_id?: string
  team_id?: string
  reason?: string
  referee_report?: string
  /** suspension jusqu'à la fin de la compétition ou de la saison (`matches` = matchs prévus au moment de la décision) */
  until?: 'competition' | 'season'
  until_date?: string
  scope_competition_id?: string
  label?: string
  /** date de notification de la décision au capitaine */
  notified_at?: string
}

/** Version du règlement officiel Ardentia (texte intégral, rattaché à une saison) */
export interface Rulebook extends BaseEntity {
  version: string
  title: string
  date: string
  season_id?: string
  content: string
  pdf_url?: string
  /** version Word téléchargeable (.docx) */
  docx_url?: string
  status: 'current' | 'archived'
  changes?: string
}

export interface MonthlyAward extends BaseEntity {
  season_id: string
  month: string // YYYY-MM
  type: 'player' | 'team' | 'goal'
  player_id?: string
  team_id?: string
  event_id?: string
  designated_by?: string
  /** championnat concerné (MASTER / CHALLENGER) — récompenses séparées par division ; absent sur les anciennes fiches */
  competition_id?: string
  /** But du mois : buts nommés (présélection) et vidéo de chacun (lien ou fichier, facultatif) */
  nominees?: string[]
  videos?: Record<string, string>
  /** vote du public parmi les buts nommés (l'admin valide ensuite le vainqueur) */
  vote?: { open_at?: string; close_at?: string }
  /** l'admin a choisi un autre que la proposition automatique : motif */
  reason?: string
  /** proposition automatique au moment de la validation (id joueur / équipe) */
  proposed_id?: string
  /** désignation validée (sinon : présélection en cours, rien d'affiché sur le site) */
  validated_at?: string
}

export type AwardCategory =
  | 'ballon_or' | 'golden_glove' | 'top_scorer' | 'top_assist' | 'best_team' | 'player_of_tournament'
  | 'best_defense' | 'best_attack'
export interface Award extends BaseEntity {
  season_id: string
  scope?: 'season' | 'league_phase' | 'gold' | 'silver' | 'tournament'
  category: AwardCategory
  player_id?: string
  team_id?: string
  value?: number
  snapshot?: Record<string, unknown>
  not_awarded?: boolean
  status?: 'generated' | 'verified' | 'published'
  locked?: boolean
  poster_url?: string
}

export interface DrawPick { team_id: string; pot: number; group_id: string; at: string }
export interface DrawFixture { round: number; home_team_id: string; away_team_id: string; revealed?: boolean }
export interface Draw extends BaseEntity {
  season_id: string
  competition_id?: string
  type: 'swiss_pots' | 'groups' | 'selection'
  matches_per_team?: number
  pots?: { pot: number; team_ids: string[] }[]
  fixtures?: DrawFixture[]
  groups?: { group_id: string; name?: string; team_ids: string[] }[]
  picks?: DrawPick[]
  one_team_per_pot_per_group?: boolean
  revealed_count?: number
  status?: 'draft' | 'revealing' | 'locked' | 'published'
  performed_by?: string
  seed?: number
}

export interface Media extends BaseEntity {
  title: string
  type: 'photo' | 'video' | 'article' | 'generated_visual'
  url: string
  thumbnail_url?: string
  body?: string
  match_id?: string
  season_id?: string
  team_ids?: string[]
  round?: number
  date?: string
  source?: 'upload' | 'url' | 'google_drive' | 'generated'
  published?: boolean
}

/** Équipe type d'une journée choisie à la main dans l'admin (sinon : sélection automatique) */
export interface TeamOfWeek extends BaseEntity {
  season_id: string
  round: number
  competition_id?: string | null
  /** sans compétition : phase de la journée (0 pré-saison, 1 championnats) — les championnats renumérotent à J1 */
  tier?: number
  slots: { position: Position; player_id: string }[]
  note?: string
  chosen_by?: string
}

export interface MotmVote extends BaseEntity { match_id: string; player_id: string; voter_key: string }

// ---------------------------------------------------------------------------
//  Match des capitaines : mini-tournoi mensuel ORANGE vs BLEUE, SANS AUCUN LIEN avec la ligue.
//  Entités séparées (CaptainTeam / CaptainMatch) : jamais lues par les calculs de la ligue
//  (classements, XP, IPG, stats joueurs, cartons / suspensions, bandeau de saison).
// ---------------------------------------------------------------------------
export type CaptainSide = 'orange' | 'bleue'
export interface CaptainTeam extends BaseEntity {
  side: CaptainSide
  name: string
  logo_url?: string
  color?: string
  /** joueurs inscrits à la ligue choisis pour l'effectif */
  player_ids: string[]
  captain_id?: string
}
/** ligne de feuille de match d'un joueur (même saisie qu'un match normal, 6 contre 6) */
export interface CaptainLine {
  side: CaptainSide
  player_id: string
  played: boolean
  goals: number
  /** buts contre son camp */
  og: number
  assists: number
  yc: number
  rc: number
  saves: number
  gk?: boolean
}
export interface CaptainMatch extends BaseEntity {
  date: string
  pitch?: string
  status: 'scheduled' | 'finished' | 'cancelled'
  lines: CaptainLine[]
  /** tirs au but (si égalité) */
  orange_pens?: number | null
  bleue_pens?: number | null
  motm_player_id?: string
  notes?: string
}

export interface Settings extends BaseEntity {
  /** carte flottante « annonce » (ONE 2027) : textes, lien, date de fin (incluse), masquage */
  announce_hidden?: boolean
  /** slide vidéo du billboard (ONE 2027) : fichiers remplacés dans l'admin, ou masquée */
  billboard_video_hidden?: boolean
  billboard_video_poster?: string
  billboard_video_teaser?: string
  billboard_video_film?: string
  announce_title?: string
  /** Challenge Cup 2027 : prix des packs, compteur de places, ouverture (voir api/_lib/challengeCup.js) */
  challenge_cup?: Record<string, unknown>
  /** conseil de discipline : poids des groupes, durée du vote, Sifflet d'or, sanctions (voir api/_lib/councilVote.js) */
  council?: Record<string, unknown>
  announce_text?: string
  announce_cta?: string
  announce_url?: string
  announce_end?: string
  league_name?: string
  short_name?: string
  tagline?: string
  /** accroche en arabe (accueil) */
  tagline_ar?: string
  /** affiche de la saison (2e panneau du billboard) ; vide = affiche fournie avec le site */
  billboard_poster_url?: string
  billboard_poster_alt?: string
  billboard_poster_hidden?: boolean
  /** billboard de l'accueil : ordre et activation des panneaux (voir lib/billboard) */
  billboard_slides?: { key: string; enabled: boolean }[]
  /** rareté des badges corrigée dans l'admin (id du badge → common | rare | epic | legendary) */
  badge_rarity?: Record<string, 'common' | 'rare' | 'epic' | 'legendary'>
  /** noms des compétitions : gold → MASTER, silver → CHALLENGER (modifiable dans l'admin) */
  competition_names?: { gold?: string; silver?: string; league_phase?: string }
  organizer?: string
  logo_url?: string
  contact_email?: string
  contact_phone?: string
  address?: string
  website?: string
  /** instagram = compte MBL ; organizer_instagram / linkedin = Ardentia */
  socials?: { instagram?: string; organizer_instagram?: string; facebook?: string; linkedin?: string; youtube?: string; tiktok?: string }
  motm_vote_minutes_after?: number
  /** surcharge de la mise en page des visuels réseaux sociaux (JSON partiel, voir src/config/visuals.json) */
  visuals_config?: Record<string, unknown>
}

export interface Page extends BaseEntity { slug: string; title: string; content?: string; published?: boolean }

export interface AuditLog extends BaseEntity {
  action: string
  entity?: string
  entity_id?: string
  entity_label?: string
  details?: Record<string, unknown>
  author_email?: string
  author_name?: string
}

export interface AdminUser extends BaseEntity {
  email: string
  full_name?: string
  role: AdminRole
  status?: 'invited' | 'active' | 'disabled'
  invited_by?: string
  activated_at?: string
  last_login?: string
  /** mock local uniquement — avec Supabase, les mots de passe sont hachés et gérés par Supabase Auth */
  password?: string
  /** changement de mot de passe obligatoire à la prochaine connexion (Supabase) */
  must_change_password?: boolean
  /** session validée par double authentification (Supabase) */
  mfa?: boolean
  /** super-admin sans double authentification : activation obligatoire */
  mfa_required?: boolean
}

/** Ajustement manuel de classement (super-admin) : couche séparée, réversible, qui ne modifie jamais le calcul automatique */
export interface StandingAdjustment extends BaseEntity {
  competition_id: string
  team_id: string
  /** points ajoutés (+) ou retirés (−) */
  points?: number
  /** buts pour / contre ajoutés ou retirés */
  gf?: number
  ga?: number
  /** ordre imposé parmi les équipes à égalité de points (1 = devant) */
  forced_order?: number
  /** motif obligatoire, affiché au public */
  reason: string
  /** date de la décision Ardentia (AAAA-MM-JJ) */
  decision_date: string
  /** false = annulé (« Réinitialiser au calcul automatique ») — l'historique reste */
  active: boolean
  created_by?: string
  cancelled_at?: string
  cancelled_by?: string
  /** rang / points de l'équipe avant et après l'ajustement (journal) */
  before?: { rank: number; points: number; gf: number; ga: number }
  after?: { rank: number; points: number; gf: number; ga: number }
}

/** Erreur JavaScript remontée par le site en ligne (lecture réservée aux admins) */
export interface ClientError extends BaseEntity { message: string; stack?: string; url: string; ua: string; kind?: string; release?: string }

/** Arbitre (fiche PRIVÉE : téléphone) */
export interface Referee extends BaseEntity { first_name: string; last_name: string; phone?: string; association?: string; active?: boolean }
/** Évaluation de l'arbitre après un match — PRIVÉE (admin uniquement), modifiable 24 h puis verrouillée */
export interface RefereeEvaluation extends BaseEntity {
  match_id: string
  referee_id?: string
  referee_name?: string
  /** notes de 1 à 5 */
  scores: Record<'game' | 'discipline' | 'rules' | 'communication' | 'punctuality', number>
  overall: number
  comment?: string
  author_email?: string
  submitted_at: string
  updated_by?: string
}

export interface EntityMap {
  Referee: Referee
  RefereeEvaluation: RefereeEvaluation
  ClientError: ClientError
  StandingAdjustment: StandingAdjustment
  DisciplineCase: DisciplineCase
  ProcesVerbal: ProcesVerbal
  CaptainTeam: CaptainTeam
  CaptainMatch: CaptainMatch
  Season: Season
  Competition: Competition
  Division: Division
  Group: Group
  Venue: Venue
  Team: Team
  Player: Player
  Match: Match
  MatchEvent: MatchEvent
  Lineup: Lineup
  LiveState: LiveState
  MatchTeamStats: MatchTeamStats
  XPRule: XPRule
  Suspension: Suspension
  MonthlyAward: MonthlyAward
  Award: Award
  Draw: Draw
  Media: Media
  MotmVote: MotmVote
  TeamOfWeek: TeamOfWeek
  Settings: Settings
  Page: Page
  AuditLog: AuditLog
  AdminUser: AdminUser
  Rulebook: Rulebook
  Club: Club
}
export type EntityName = keyof EntityMap
export const ENTITY_NAMES: EntityName[] = [
  'Season', 'Competition', 'Division', 'Group', 'Venue', 'Team', 'Player', 'Match', 'MatchEvent', 'Lineup', 'LiveState',
  'MatchTeamStats', 'XPRule', 'Suspension', 'MonthlyAward', 'Award', 'Draw', 'Media', 'MotmVote', 'TeamOfWeek', 'Settings', 'Page', 'AuditLog', 'AdminUser', 'Rulebook', 'Club', 'CaptainTeam', 'CaptainMatch', 'DisciplineCase', 'ProcesVerbal', 'StandingAdjustment', 'ClientError', 'Referee', 'RefereeEvaluation',
]
