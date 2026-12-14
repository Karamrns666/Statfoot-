// Fin de match — étape OBLIGATOIRE « Accidents et blessures » (après l'évaluation de l'arbitre).
// Saisie rapide au téléphone (gros boutons) ; hors ligne, la déclaration est gardée puis envoyée au retour du réseau.
// Tout est privé : enregistré par le serveur (chiffré), jamais envoyé au site public.
import { useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, Check, CloudOff, FileUp, HeartPulse, ShieldCheck, X } from 'lucide-react'
import { base44 } from '@/api/base44Client'
import { declareAccident, pendingAccidents } from '@/api/accidentsApi'
import { useData, useLookup } from '@/hooks/useData'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PlayerAvatar, TeamLogo } from '@/components/league/Identity'
import { toast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { BODY_PARTS, MOMENT_LABEL, SEVERITY_LABEL, TYPE_LABEL, emptyDraft, insuranceAlert, missingFields, type AccidentDraft, type AccidentMoment, type AccidentSeverity, type AccidentType } from '@/lib/accidents'
import type { Match, Player } from '@/types/entities'

function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={cn('min-h-12 rounded-xl border px-3 py-2 text-sm font-semibold', value === v ? 'border-neon bg-neon/15 text-white' : 'border-white/15 bg-white/5 text-muted-foreground')}>{l}</button>
      ))}
    </div>
  )
}
const YesNo = ({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) => (
  <Choice label={label} value={value ? 'y' : 'n'} options={[['y', 'Oui'], ['n', 'Non']]} onChange={(v) => onChange(v === 'y')} />
)
const Field = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset className="space-y-2"><legend className="mb-1 text-xs font-bold uppercase text-muted-foreground">{title}</legend>{children}</fieldset>
)

export function AccidentStep({ match, onDone }: { match: Match; onDone: () => void }) {
  const { db } = useData()
  const L = useLookup()
  const { user } = useAuth()
  const [mode, setMode] = useState<'choose' | 'form'>('choose')
  const [declared, setDeclared] = useState(0)
  const [queued, setQueued] = useState(0)
  const [draft, setDraft] = useState<AccidentDraft>(() => emptyDraft(match))
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const set = (p: Partial<AccidentDraft>) => setDraft((d) => ({ ...d, ...p }))
  const fresh = db.Match.find((m) => m.id === match.id) ?? match

  // joueurs de la feuille de match des deux équipes
  const roster = useMemo(() => [fresh.home_team_id, fresh.away_team_id].map((tid) => {
    const lu = db.Lineup.find((l) => l.match_id === fresh.id && l.team_id === tid)
    const ids = new Set([...(lu?.present_ids ?? []), ...(lu?.starter_ids ?? []), ...(lu?.substitute_ids ?? [])])
    const list: (Player | undefined)[] = ids.size ? [...ids].map((id) => L.player.get(id)).filter(Boolean) : db.Player.filter((p) => p.team_id === tid && p.status !== 'inactive')
    return { tid, captain: lu?.captain_id, players: list.sort((a, b) => a!.last_name.localeCompare(b!.last_name, 'fr')) }
  }), [db.Lineup, db.Player, fresh, L.player])
  const captains = roster.map((r) => (r.captain ? L.player.get(r.captain) : undefined)).filter(Boolean)
  const player = draft.player_id ? L.player.get(draft.player_id) : undefined
  const alert = draft.player_id ? insuranceAlert(player, fresh) : null
  const missing = missingFields(draft)

  const record = async (status: 'none' | 'declared', count: number) => {
    await base44.entities.Match.update(fresh.id, { sheet: { ...(fresh.sheet ?? {}), accidents: { status, count, at: new Date().toISOString(), by: user?.email } } })
  }
  const none = async () => {
    setBusy(true)
    try { await record('none', 0); toast.success('Aucun accident ni blessure : enregistré dans la feuille de match'); onDone() } finally { setBusy(false) }
  }
  const submit = async () => {
    if (missing.length) { toast.error(`À compléter : ${missing.join(', ')}`); return }
    setBusy(true)
    try {
      const r = await declareAccident({ ...draft, team_id: player?.team_id ?? draft.team_id }, files)
      if (r === 'queued') { setQueued((q) => q + 1); toast.success('Réseau coupé : déclaration gardée sur ce téléphone, envoyée au retour du réseau') }
      else toast.success('Déclaration enregistrée')
      const n = declared + 1
      setDeclared(n)
      await record('declared', n).catch(() => null)
      setDraft(emptyDraft(fresh)); setFiles([]); setMode('choose')
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Déclaration impossible') } finally { setBusy(false) }
  }

  if (mode === 'choose') return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Étape obligatoire avant de quitter le match. Ces informations restent privées (jamais affichées sur le site).</p>
      {declared > 0 && <p className="flex items-center gap-2 rounded-lg bg-win/10 px-3 py-2 text-sm"><Check className="size-4 text-win" />{declared} déclaration{declared > 1 ? 's' : ''} enregistrée{declared > 1 ? 's' : ''} pour ce match</p>}
      {(queued > 0 || pendingAccidents(fresh.id) > 0) && <p className="flex items-center gap-2 rounded-lg bg-amber-400/10 px-3 py-2 text-sm"><CloudOff className="size-4 text-amber-300" />{pendingAccidents(fresh.id) || queued} en attente du réseau (gardée{queued > 1 ? 's' : ''} sur ce téléphone)</p>}
      {declared === 0 && <Button size="xl" variant="secondary" className="w-full" disabled={busy} onClick={none}><ShieldCheck />Aucun accident ni blessure</Button>}
      <Button size="xl" className="w-full" disabled={busy} onClick={() => setMode('form')}><HeartPulse />{declared ? 'Déclarer un autre accident / une autre blessure' : 'Déclarer un accident / une blessure'}</Button>
      {declared > 0 && <Button size="xl" variant="outline" className="w-full" onClick={onDone}><Check />Terminer</Button>}
    </div>
  )

  return (
    <form className="max-h-[70vh] space-y-4 overflow-y-auto pr-1" onSubmit={(e) => { e.preventDefault(); void submit() }} aria-label="Déclaration d’accident">
      <Field title="Joueur concerné">
        {roster.map((r) => (
          <div key={r.tid}>
            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground"><TeamLogo team={L.team.get(r.tid)} size="xs" />{L.team.get(r.tid)?.name}</div>
            <div className="grid grid-cols-2 gap-2">
              {r.players.map((p) => (
                <button key={p!.id} type="button" aria-pressed={draft.player_id === p!.id} onClick={() => set({ player_id: p!.id, team_id: r.tid })}
                  className={cn('flex min-h-12 items-center gap-2 rounded-xl border px-2 py-1.5 text-left text-sm', draft.player_id === p!.id ? 'border-neon bg-neon/15' : 'border-white/10 bg-white/5')}>
                  <PlayerAvatar player={p} team={L.team.get(r.tid)} size={32} /><span className="min-w-0 truncate">{p!.first_name} {p!.last_name}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
        {alert && <p role="alert" className="flex gap-2 rounded-lg bg-amber-400/10 px-3 py-2 text-xs text-amber-200"><AlertTriangle className="size-4 shrink-0" />{alert} La déclaration reste possible.</p>}
      </Field>
      <Field title="Moment">
        <Choice label="Moment" value={draft.moment} onChange={(v: AccidentMoment) => set({ moment: v })} options={Object.entries(MOMENT_LABEL) as [AccidentMoment, string][]} />
        {(draft.moment === '1H' || draft.moment === '2H') && <Input type="number" inputMode="numeric" min={0} max={120} placeholder="Minute (facultatif)" aria-label="Minute" value={draft.minute ?? ''} onChange={(e) => set({ minute: e.target.value === '' ? null : Number(e.target.value) })} className="h-12 text-base" />}
      </Field>
      <Field title="Type">
        <Choice label="Type" value={draft.type} onChange={(v: AccidentType) => set({ type: v })} options={Object.entries(TYPE_LABEL) as [AccidentType, string][]} />
        {draft.type === 'other' && <Input placeholder="Préciser" aria-label="Type : préciser" value={draft.type_other ?? ''} onChange={(e) => set({ type_other: e.target.value })} className="h-12 text-base" />}
      </Field>
      <Field title="Partie du corps touchée">
        <div className="flex flex-wrap gap-2">
          {BODY_PARTS.map((b) => { const on = draft.body_parts.includes(b); return (
            <button key={b} type="button" aria-pressed={on} onClick={() => set({ body_parts: on ? draft.body_parts.filter((x) => x !== b) : [...draft.body_parts, b] })}
              className={cn('min-h-11 rounded-full border px-3 text-sm', on ? 'border-neon bg-neon/15 text-white' : 'border-white/15 bg-white/5 text-muted-foreground')}>{b}</button>) })}
        </div>
        <Input placeholder="Autre / précision (ex. genou gauche)" aria-label="Partie du corps : précision" value={draft.body_other ?? ''} onChange={(e) => set({ body_other: e.target.value })} className="h-12 text-base" />
      </Field>
      <Field title="Circonstances">
        <textarea required rows={3} aria-label="Circonstances" placeholder="Ce qui s’est passé" value={draft.circumstances} onChange={(e) => set({ circumstances: e.target.value })} className="w-full rounded-xl border border-white/15 bg-white/5 p-3 text-base" />
      </Field>
      <Field title="Gravité estimée"><Choice label="Gravité" value={draft.severity} onChange={(v: AccidentSeverity) => set({ severity: v })} options={Object.entries(SEVERITY_LABEL) as [AccidentSeverity, string][]} /></Field>
      <Field title="Soins sur place par l’infirmier">
        <YesNo label="Soins sur place" value={draft.nurse_care} onChange={(v) => set({ nurse_care: v })} />
        {draft.nurse_care && <Input placeholder="Détails des soins" aria-label="Détails des soins" value={draft.nurse_details ?? ''} onChange={(e) => set({ nurse_details: e.target.value })} className="h-12 text-base" />}
      </Field>
      <Field title="Transport ambulancier">
        <YesNo label="Transport ambulancier" value={draft.ambulance} onChange={(v) => set({ ambulance: v })} />
        {draft.ambulance && <>
          <Choice label="Destination" value={(draft.ambulance_destination || '') as 'hospital' | 'clinic' | ''} onChange={(v) => set({ ambulance_destination: v })} options={[['hospital', 'Hôpital'], ['clinic', 'Clinique']]} />
          <Input placeholder="Nom de l’établissement (facultatif)" aria-label="Établissement" value={draft.ambulance_place ?? ''} onChange={(e) => set({ ambulance_place: e.target.value })} className="h-12 text-base" />
        </>}
      </Field>
      <Field title="Le joueur a-t-il pu reprendre le match ?"><YesNo label="Reprise du match" value={draft.resumed} onChange={(v) => set({ resumed: v })} /></Field>
      <Field title="Témoins">
        <div className="flex flex-wrap gap-2">
          {[...(fresh.referee_name ? [`Arbitre : ${fresh.referee_name}`] : []), ...captains.map((c) => `Capitaine : ${c!.first_name} ${c!.last_name} (${L.team.get(c!.team_id)?.short_name ?? ''})`)].map((w) => { const on = draft.witnesses.includes(w); return (
            <button key={w} type="button" aria-pressed={on} onClick={() => set({ witnesses: on ? draft.witnesses.filter((x) => x !== w) : [...draft.witnesses, w] })}
              className={cn('min-h-11 rounded-full border px-3 text-sm', on ? 'border-neon bg-neon/15 text-white' : 'border-white/15 bg-white/5 text-muted-foreground')}>{w}</button>) })}
        </div>
        <Input placeholder="Autre témoin (nom, rôle)" aria-label="Autre témoin" value={draft.witness_other ?? ''} onChange={(e) => set({ witness_other: e.target.value })} className="h-12 text-base" />
      </Field>
      <Field title="Photos ou documents (facultatif)">
        <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 text-sm"><FileUp className="size-4" />Ajouter (photo, certificat médical…)
          <input type="file" accept="image/*,application/pdf" multiple className="sr-only" onChange={(e) => { const add = [...(e.target.files ?? [])].filter((f) => f.size <= 10 * 1024 * 1024); setFiles((f) => [...f, ...add].slice(0, 5)); e.target.value = '' }} />
        </label>
        {files.map((f, i) => <div key={i} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-1.5 text-xs"><span className="truncate">{f.name}</span><button type="button" aria-label={`Retirer ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="size-4" /></button></div>)}
      </Field>
      <div className="sticky bottom-0 grid grid-cols-2 gap-2 bg-night-900 pt-2">
        <Button type="button" size="xl" variant="outline" onClick={() => setMode('choose')}>Retour</Button>
        <Button type="submit" size="xl" disabled={busy}>{busy ? 'Envoi…' : 'Enregistrer'}</Button>
      </div>
    </form>
  )
}
