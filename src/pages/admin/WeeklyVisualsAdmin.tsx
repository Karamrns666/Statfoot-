// Admin — « Visuels de la semaine » : choisir la compétition (PRÉ-SAISON, MASTER, CHALLENGER) et la journée,
// prévisualiser tout (résultats, classement, 3 Top 10, résultat + homme du match de chaque match), télécharger
// tout en ZIP ou un par un, copier le texte de publication. Mode « aperçu des zones » (config src/config/visuals.json).
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Archive, Check, Copy, Download, Loader2, ScanLine } from 'lucide-react'
import { useData } from '@/hooks/useData'
import { useAdminScope } from '@/hooks/useAdminScope'
import { useVisualsConfig } from '@/hooks/useMatchVisuals'
import { useSeniorityMap } from '@/hooks/useSeniority'
import { AdminPage } from '@/components/admin/AdminLayout'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { FilterSelect } from '@/components/league/FilterSelect'
import { EmptyState } from '@/components/league/Bits'
import { toast } from '@/components/ui/toast'
import { downloadBlob, weeklyPlan, type WeeklyVisual } from '@/lib/visuals'
import { canvasToPng } from '@/lib/visuals/render'
import { makeZip } from '@/lib/visuals/zip'
import { competitionTitle, playedRounds, type TopPeriod } from '@/lib/visuals/weekly'
import { monthlyPlan } from '@/lib/visuals/monthly'
import { monthLabel } from '@/lib/monthlyAwards'

export default function WeeklyVisualsAdmin() {
  const { db, league } = useData()
  const { seasonId } = useAdminScope()
  const cfg = useVisualsConfig()
  const seniority = useSeniorityMap()
  const comps = useMemo(() => db.Competition.filter((c) => c.season_id === seasonId && ['league_phase', 'gold', 'silver'].includes(c.phase) && playedRounds(league, c.id).length), [db.Competition, seasonId, league])
  const [compId, setCompId] = useState('')
  const comp = comps.find((c) => c.id === compId) ?? comps[0]
  const rounds = useMemo(() => (comp ? playedRounds(league, comp.id) : []), [league, comp])
  const [roundSel, setRoundSel] = useState('')
  const round = rounds.includes(Number(roundSel)) ? Number(roundSel) : rounds[0]
  const [zones, setZones] = useState(false)
  // Top 10 : journée choisie (défaut) ou cumul depuis le début de la compétition
  const [period, setPeriod] = useState<TopPeriod>('round')
  // classement : 1 image (toutes les équipes) ou 2 images (zone MASTER + zone CHALLENGER, carrousel Instagram)
  const [split, setSplit] = useState(false)
  const [zip, setZip] = useState<string | null>(null)
  const plan = useMemo(() => (comp && round != null ? weeklyPlan(league, comp.id, round, cfg, (id) => seniority.get(id)?.tier, period, split) : []), [league, comp, round, cfg, seniority, period, split])

  const downloadAll = async () => {
    const files: { name: string; data: Uint8Array }[] = []
    let i = 0
    try {
      for (const v of plan) {
        setZip(`Image ${++i} / ${plan.length}…`)
        const b = await canvasToPng(await v.render())
        files.push({ name: v.fileName, data: new Uint8Array(await b.arrayBuffer()) }, { name: v.fileName.replace(/\.png$/, '.txt'), data: new TextEncoder().encode(v.caption) })
      }
      downloadBlob(makeZip(files), `mbl-${competitionTitle(comp).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-j${round}${period === 'cumul' ? '-cumul' : ''}-visuels.zip`)
    } catch (e) { toast.error(`ZIP impossible : ${(e as Error).message}`) } finally { setZip(null) }
  }

  return (
    <AdminPage title="Visuels de la semaine" subtitle="Format 1080 × 1350 pour les visuels de la semaine, 1080 × 1080 pour ceux des matchs. Uniquement la journée et la compétition choisies ; le Match des capitaines n’y figure jamais.">
      {comps.length ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect value={comp?.id ?? ''} onChange={(v) => { setCompId(v); setRoundSel('') }} allLabel="Compétition" options={comps.map((c) => ({ value: c.id, label: competitionTitle(c) }))} />
            <FilterSelect value={String(round ?? '')} onChange={setRoundSel} allLabel="Journée" options={rounds.map((r) => ({ value: String(r), label: `Journée ${r}` }))} />
            <div role="radiogroup" aria-label="Période des Top 10" className="flex rounded-lg border border-white/10 p-0.5 text-sm">
              {([['round', 'Journée'], ['cumul', 'Cumul depuis le début']] as const).map(([k, l]) => (
                <button key={k} role="radio" aria-checked={period === k} onClick={() => setPeriod(k)} className={period === k ? 'rounded-md bg-neon px-2.5 py-1 font-bold text-night-950' : 'rounded-md px-2.5 py-1 text-muted-foreground hover:text-white'}>{l}</button>
              ))}
            </div>
            <Button onClick={downloadAll} disabled={!plan.length || !!zip}>{zip ? <><Loader2 className="animate-spin" />{zip}</> : <><Archive />Télécharger tout (ZIP)</>}</Button>
            <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-muted-foreground"><ScanLine className="size-4" />Aperçu des zones<Switch checked={zones} onCheckedChange={setZones} aria-label="Aperçu des zones" /></label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {plan.map((v) => <VisualTile key={`${v.key}-${zones}`} v={v} zones={zones} extra={v.key.startsWith('classement') ? (
              <div role="radiogroup" aria-label="Format du classement" className="mb-1.5 grid grid-cols-2 gap-1 rounded-lg border border-white/10 p-0.5 text-xs">
                {([[false, '1 image (toutes les équipes)'], [true, '2 images (MASTER + CHALLENGER)']] as const).map(([k, l]) => (
                  <button key={String(k)} role="radio" aria-checked={split === k} onClick={() => setSplit(k)} className={split === k ? 'rounded-md bg-neon px-2 py-1 font-bold text-night-950' : 'rounded-md px-2 py-1 text-muted-foreground hover:text-white'}>{l}</button>
                ))}
              </div>
            ) : undefined} />)}
          </div>
        </div>
      ) : null}
      <MonthlySection seasonId={seasonId} zones={zones} />
      {comps.length ? null : <EmptyState title="Aucune journée jouée">Les visuels de la semaine apparaissent dès qu’une journée de PRÉ-SAISON, MASTER ou CHALLENGER est jouée dans la saison choisie.</EmptyState>}
    </AdminPage>
  )
}

/** Récompenses du mois validées (Joueur, But, Équipe du mois) : visuels + textes de publication */
function MonthlySection({ seasonId, zones }: { seasonId: string | null; zones: boolean }) {
  const { db, league } = useData()
  const cfg = useVisualsConfig()
  const divs = db.Competition.filter((c) => c.season_id === seasonId && (c.phase === 'gold' || c.phase === 'silver'))
  const keys = [...new Set(db.MonthlyAward.filter((a) => a.validated_at && divs.some((c) => c.id === a.competition_id)).map((a) => `${a.competition_id}|${a.month}`))].sort((a, b) => b.split('|')[1].localeCompare(a.split('|')[1]))
  const [sel, setSel] = useState('')
  const key = keys.includes(sel) ? sel : keys[0]
  const plan = useMemo(() => { if (!key) return []; const [c, m] = key.split('|'); return monthlyPlan(league, db.MonthlyAward, c, m, cfg) }, [key, league, db.MonthlyAward, cfg])
  if (!keys.length) return null
  return (
    <section className="mt-8 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-2xl font-black">Récompenses du mois</h2>
        <FilterSelect value={key ?? ''} onChange={setSel} allLabel={null} options={keys.map((k) => { const [c, m] = k.split('|'); return { value: k, label: `${divs.find((d) => d.id === c)?.name ?? ''} · ${monthLabel(m)}` } })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{plan.map((v) => <VisualTile key={`${v.key}-${zones}`} v={v} zones={zones} />)}</div>
    </section>
  )
}

function VisualTile({ v, zones, extra }: { v: WeeklyVisual; zones: boolean; extra?: ReactNode }) {
  const [url, setUrl] = useState<string>()
  const [blob, setBlob] = useState<Blob | null>(null)
  const [err, setErr] = useState<string>()
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    let alive = true, u: string | undefined
    v.render({ showZones: zones }).then(canvasToPng).then((b) => { if (!alive) return; u = URL.createObjectURL(b); setBlob(b); setUrl(u) }).catch((e) => alive && setErr((e as Error).message))
    return () => { alive = false; if (u) URL.revokeObjectURL(u) }
  }, [v, zones])
  const copy = async () => { try { await navigator.clipboard.writeText(v.caption); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { toast.error('Copie impossible : sélectionnez le texte') } }
  return (
    <figure className="flex flex-col rounded-xl border border-white/10 bg-night-950/40 p-2">
      <figcaption className="mb-1.5 truncate text-sm font-semibold" title={v.label}>{v.label}</figcaption>
      {extra}
      <div className="relative overflow-hidden rounded-lg bg-white/5" style={{ aspectRatio: v.aspect }}>
        {url && <img src={url} alt={v.label} className="size-full object-contain" />}
        {!url && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-white/80">{err ? `Erreur : ${err}` : <><Loader2 className="size-6 animate-spin text-neon" />Préparation…</>}</div>}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Button disabled={!blob || zones} onClick={() => downloadBlob(blob!, v.fileName)} className="w-full px-2" title={zones ? 'Désactivez l’aperçu des zones pour télécharger' : undefined}><Download />Télécharger</Button>
        <Button variant="contrast" onClick={copy} className="w-full px-2">{copied ? <Check /> : <Copy />}{copied ? 'Copié' : 'Copier le texte'}</Button>
      </div>
      <textarea readOnly value={v.caption} rows={4} className="mt-2 w-full resize-y rounded-lg bg-transparent font-mono text-[11px] leading-relaxed text-muted-foreground outline-none" aria-label={`Texte de publication — ${v.label}`} onFocus={(e) => e.currentTarget.select()} />
    </figure>
  )
}
