// Réglage du billboard de l'accueil : ordre et activation de chaque panneau (enregistré dans Settings.billboard_slides).
import { useState } from 'react'
import { ArrowDown, ArrowUp, Loader2, Save, Upload } from 'lucide-react'
import { cloudEnabled, uploadMedia } from '@/api/cloud'
import { base44 } from '@/api/base44Client'
import { useData } from '@/hooks/useData'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from '@/components/ui/toast'
import { BILLBOARD_SLIDES, billboardLayout, oneVideo, VIDEO_LIMITS, type BillboardLayout } from '@/lib/billboard'
import { cn } from '@/lib/utils'

export function BillboardSlidesCard() {
  const { settings } = useData()
  const [rows, setRows] = useState<BillboardLayout>(() => billboardLayout(settings.billboard_slides))
  const move = (i: number, d: -1 | 1) => setRows((r) => { const x = [...r]; const j = i + d; if (j < 0 || j >= x.length) return r; [x[i], x[j]] = [x[j], x[i]]; return x })
  const toggle = (i: number) => setRows((r) => r.map((x, k) => (k === i ? { ...x, enabled: !x.enabled } : x)))
  const save = async () => { await base44.entities.Settings.update(settings.id, { billboard_slides: rows }); toast.success('Billboard de l’accueil mis à jour') }
  return (
    <Card>
      <CardHeader><CardTitle>Billboard de l’accueil</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        <p className="text-xs text-muted-foreground">Ordre et activation des panneaux. Les panneaux de statistiques n’apparaissent que lorsque la donnée existe (saison en cours).</p>
        <ol className="space-y-1">
          {rows.map((r, i) => {
            const d = BILLBOARD_SLIDES.find((s) => s.key === r.key)
            return (
              <li key={r.key} className={cn('flex items-center gap-2 rounded-lg bg-white/5 px-2 py-1 text-sm', !r.enabled && 'opacity-55')}>
                <label className="flex min-h-10 flex-1 cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={r.enabled} onChange={() => toggle(i)} className="size-4 accent-[#F26B1D]" />
                  <span><b>{d?.label}</b>{d?.help && <span className="block text-xs text-muted-foreground">{d.help}</span>}</span>
                </label>
                <Button variant="ghost" size="icon" aria-label="Monter" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button variant="ghost" size="icon" aria-label="Descendre" disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
              </li>
            )
          })}
        </ol>
        <Button className="w-full" onClick={save}><Save />Enregistrer l’ordre des panneaux</Button>
      </CardContent>
    </Card>
  )
}

/** Slide vidéo (ONE 2027) : remplacement de l'affiche, du teaser et du film, ou masquage */
export function BillboardVideoCard() {
  const { settings } = useData()
  const [busy, setBusy] = useState('')
  const v = oneVideo({ ...settings, billboard_video_hidden: false })!
  const kinds = [
    { key: 'billboard_video_poster', label: 'Affiche (WebP / JPEG, 400 Ko max)', accept: 'image/webp,image/jpeg', max: VIDEO_LIMITS.poster, cur: v.poster },
    { key: 'billboard_video_teaser', label: 'Teaser muet en boucle (MP4, 3 Mo max)', accept: 'video/mp4', max: VIDEO_LIMITS.teaser, cur: v.teaser },
    { key: 'billboard_video_film', label: 'Film complet (MP4, 20 Mo max)', accept: 'video/mp4', max: VIDEO_LIMITS.film, cur: v.film },
  ] as const
  const upload = async (key: string, f: File, max: number) => {
    if (f.size > max) { toast.error(`Fichier trop lourd : ${(f.size / 1048576).toFixed(1)} Mo (maximum ${(max / 1048576).toFixed(max < 1048576 ? 1 : 0)} Mo)`); return }
    // contrôle du contenu réel (pas seulement l'extension) : signature MP4 « ftyp », WebP « RIFF…WEBP », JPEG FF D8
    const head = new Uint8Array(await f.slice(0, 12).arrayBuffer())
    const txt = String.fromCharCode(...head)
    const ok = f.type === 'video/mp4' ? txt.slice(4, 8) === 'ftyp' : f.type === 'image/webp' ? txt.startsWith('RIFF') && txt.slice(8, 12) === 'WEBP' : head[0] === 0xff && head[1] === 0xd8
    if (!ok) { toast.error('Le contenu du fichier ne correspond pas à son type.'); return }
    if (!cloudEnabled) { toast.error('Envoi de fichiers disponible sur le site en ligne uniquement.'); return }
    setBusy(key)
    try { const url = await uploadMedia(f, 'billboard-video'); await base44.entities.Settings.update(settings.id, { [key]: url } as Partial<typeof settings>); toast.success('Fichier remplacé') } catch (e) { toast.error((e as Error).message) } finally { setBusy('') }
  }
  return (
    <Card>
      <CardHeader><CardTitle>Slide vidéo ONE 2027</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">2e panneau du billboard. Au chargement, seule l’affiche est téléchargée ; le teaser ne se charge et ne joue (muet, en boucle) que lorsque la slide est visible ; le film ne se charge qu’au clic.</p>
        {kinds.map((k) => (
          <div key={k.key} className="rounded-lg bg-white/5 p-2">
            <div className="font-semibold">{k.label}</div>
            <div className="truncate text-xs text-muted-foreground">{k.cur}</div>
            <label className="mt-1 inline-flex min-h-10 cursor-pointer items-center gap-2 text-neon">
              <input type="file" accept={k.accept} className="sr-only" disabled={!!busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(k.key, f, k.max) }} />
              {busy === k.key ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}Remplacer
            </label>
            {(settings as unknown as Record<string, unknown>)[k.key] ? <button type="button" className="ml-3 text-xs text-muted-foreground underline" onClick={() => base44.entities.Settings.update(settings.id, { [k.key]: '' } as Partial<typeof settings>)}>Revenir au fichier d’origine</button> : null}
          </div>
        ))}
        <label className="flex min-h-10 items-center gap-2"><input type="checkbox" className="size-4 accent-[#F26B1D]" checked={!!settings.billboard_video_hidden} onChange={(e) => base44.entities.Settings.update(settings.id, { billboard_video_hidden: e.target.checked })} />Masquer la slide vidéo</label>
      </CardContent>
    </Card>
  )
}
