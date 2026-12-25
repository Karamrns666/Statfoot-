// Paramètres du conseil : poids des groupes, durée du vote, Sifflet d'or, liste des sanctions, exemple chiffré.
// Les dossiers déjà ouverts gardent leurs poids et leur liste.
import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react'
import { base44 } from '@/api/base44Client'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'
import { useData } from '@/hooks/useData'
import { cn } from '@/lib/utils'
import { refereeName } from '@/lib/referee'
import { GROUPS, GROUP_LABEL, councilConfig, councilConfigErrors, matchesLabel, tally, type CouncilSanction, type SanctionKind } from '../../../api/_lib/councilVote.js'
import { SELECT, errorText } from './CouncilCase'
import { ScoreTable } from './CouncilResults'

const KIND_LABEL: Record<SanctionKind, string> = { warning: 'Avertissement', matches: 'Nombre de matchs', competition: 'Fin de la compétition', season: 'Fin de la saison' }
const AUTO = /^\d+ matchs? de suspension$/

export function CouncilSettings({ onClose }: { onClose: () => void }) {
  const { db, settings } = useData()
  const [v, setV] = useState(() => councilConfig(settings.council))
  const [busy, setBusy] = useState(false)
  const errors = councilConfigErrors(v)
  const sum = GROUPS.reduce((a, g) => a + (v.weights[g] || 0), 0)
  const edit = (i: number, p: Partial<CouncilSanction>) => setV({ ...v, sanctions: v.sanctions.map((s, j) => { if (j !== i) return s; const n = { ...s, ...p }; if (n.kind === 'matches') { n.matches ||= 1; if (p.label === undefined && (AUTO.test(s.label) || !s.label)) n.label = matchesLabel(n.matches) } else n.matches = 0; return n }) })
  const move = (i: number, d: number) => { const l = [...v.sanctions]; [l[i], l[i + d]] = [l[i + d], l[i]]; setV({ ...v, sanctions: l }) }
  // exemple : 1 arbitre, Ardentia et 8 capitaines sur les 3 premières sanctions
  const ex = v.sanctions.slice(0, 3), a = ex.at(-1)?.id ?? '', b = ex.at(-2)?.id ?? ''
  const votes = [{ group: 'referees' as const, sanction_id: b }, { group: 'ardentia' as const, sanction_id: a }, ...Array.from({ length: 8 }, (_, i) => ({ group: 'captains' as const, sanction_id: i < 6 ? a : b }))]
  const name = (id: string) => ex.find((s) => s.id === id)?.label
  const save = async () => {
    setBusy(true)
    try { await base44.entities.Settings.update(settings.id, { council: v as unknown as Record<string, unknown> }); toast.success('Paramètres du conseil enregistrés'); onClose() } catch (e) { toast.error(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader><DialogTitle>Paramètres du conseil</DialogTitle><DialogDescription>Ils s’appliquent aux prochains liens de vote. Les dossiers déjà ouverts ne changent pas.</DialogDescription></DialogHeader>
        <fieldset><legend className="mb-1.5 font-bold">Poids des groupes</legend>
          <div className="grid grid-cols-3 gap-3">{GROUPS.map((g) => <label key={g} className="text-sm">{GROUP_LABEL[g]} (%)<Input type="number" min={0} max={100} className="mt-1 h-11" value={v.weights[g]} onChange={(e) => setV({ ...v, weights: { ...v.weights, [g]: e.target.valueAsNumber } })} /></label>)}</div>
          <p className="mt-1.5 text-sm">Total : <b className={sum === 100 ? 'text-win' : 'text-red-300'}>{Number.isFinite(sum) ? sum : '–'} %</b></p></fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-bold">Durée du vote par défaut (heures)<Input type="number" min={1} max={720} className="mt-1 h-11 font-normal" value={v.hours} onChange={(e) => setV({ ...v, hours: e.target.valueAsNumber })} /></label>
          <label className="text-sm font-bold">Arbitre « Sifflet d’or »<select aria-label="Arbitre Sifflet d’or" className={`${SELECT} mt-1 font-normal`} value={v.golden_referee_id} onChange={(e) => setV({ ...v, golden_referee_id: e.target.value })}><option value="">Non désigné</option>{db.Referee.filter((r) => r.active !== false).map((r) => <option key={r.id} value={r.id}>{refereeName(r)}</option>)}</select></label>
        </div>
        <fieldset><legend className="mb-1.5 font-bold">Sanctions, de la plus légère à la plus lourde</legend>
          <ul className="space-y-2">{v.sanctions.map((s, i) => (
            <li key={s.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg bg-white/[.04] p-2 sm:grid-cols-[minmax(0,1fr)_170px_80px_auto]">
              <Input aria-label={`Nom de la sanction ${i + 1}`} className="col-span-2 h-10 sm:col-span-1" maxLength={80} value={s.label} onChange={(e) => edit(i, { label: e.target.value })} />
              <select aria-label={`Type de la sanction ${i + 1}`} className={cn(SELECT, 'h-10')} value={s.kind} onChange={(e) => edit(i, { kind: e.target.value as SanctionKind })}>{(Object.keys(KIND_LABEL) as SanctionKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
              {s.kind === 'matches' ? <Input type="number" min={1} max={50} aria-label={`Nombre de matchs de la sanction ${i + 1}`} className="h-10 w-20" value={s.matches} onChange={(e) => edit(i, { matches: Math.max(1, e.target.valueAsNumber || 1) })} /> : <span className="w-20" />}
              <span className="col-span-2 flex sm:col-span-1"><Button size="icon" variant="ghost" aria-label={`Monter ${s.label}`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp /></Button><Button size="icon" variant="ghost" aria-label={`Descendre ${s.label}`} disabled={i === v.sanctions.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button><Button size="icon" variant="ghost" aria-label={`Retirer ${s.label}`} disabled={v.sanctions.length <= 2} onClick={() => setV({ ...v, sanctions: v.sanctions.filter((_, j) => j !== i) })}><Trash2 /></Button></span>
            </li>
          ))}</ul>
          <Button variant="outline" className="mt-2" onClick={() => setV({ ...v, sanctions: [...v.sanctions, { id: `s${Date.now().toString(36)}`, label: '', kind: 'matches', matches: 1 }] })}><Plus />Ajouter une sanction</Button></fieldset>
        {!errors.length && a && b && <section aria-label="Exemple chiffré" className="rounded-xl border border-white/12 p-3"><h3 className="font-bold">Exemple avec ces réglages</h3>
          <p className="mb-2 mt-1 text-sm text-muted-foreground">L’arbitre vote « {name(b)} ». Ardentia vote « {name(a)} ». Sur 8 capitaines, 6 votent « {name(a)} » et 2 votent « {name(b)} ».</p>
          <ScoreTable result={tally({ sanctions: ex, weights: v.weights, votes })} weights={v.weights} caption="Exemple de calcul" /></section>}
        {errors.length > 0 && <ul role="alert" className="rounded-lg bg-red-500/15 p-3 text-sm font-semibold text-red-100">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        <DialogFooter><Button variant="ghost" onClick={onClose}>Annuler</Button><Button disabled={busy || errors.length > 0} onClick={save}><Save />Enregistrer</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
