// Admin › Annonces : carte flottante du site public (inscriptions ONE 2027 par défaut).
import { useState } from 'react'
import { Save } from 'lucide-react'
import { base44 } from '@/api/base44Client'
import { useData } from '@/hooks/useData'
import { AdminPage } from '@/components/admin/AdminLayout'
import { EntityForm, type Field } from '@/components/admin/EntityCrud'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { toast } from '@/components/ui/toast'
import { ANNOUNCE_DEFAULTS, announcement } from '@/components/layout/OneAnnouncement'

const KEYS = ['announce_hidden', 'announce_title', 'announce_text', 'announce_cta', 'announce_url', 'announce_end'] as const

export default function Announcements() {
  const { settings } = useData()
  const [v, setV] = useState<Record<string, unknown>>(() => Object.fromEntries(KEYS.map((k) => [k, (settings as unknown as Record<string, unknown>)[k] ?? (k === 'announce_hidden' ? false : ANNOUNCE_DEFAULTS[k])])))
  const fields: Field[] = [
    { key: 'announce_title', label: 'Titre', placeholder: ANNOUNCE_DEFAULTS.announce_title },
    { key: 'announce_text', label: 'Texte', placeholder: ANNOUNCE_DEFAULTS.announce_text },
    { key: 'announce_cta', label: 'Texte du bouton', placeholder: ANNOUNCE_DEFAULTS.announce_cta },
    { key: 'announce_url', label: 'Lien du bouton (nouvel onglet)', placeholder: ANNOUNCE_DEFAULTS.announce_url },
    { key: 'announce_end', label: 'Dernier jour d’affichage', type: 'date', help: 'L’annonce disparaît automatiquement le lendemain.' },
    { key: 'announce_hidden', label: 'Masquer l’annonce dès maintenant', type: 'boolean' },
  ]
  const preview = announcement({ ...settings, ...v } as typeof settings)
  const save = async () => {
    const url = String(v.announce_url ?? '').trim()
    if (url && !/^https:\/\//.test(url)) { toast.error('Le lien doit commencer par https://'); return }
    await base44.entities.Settings.update(settings.id, Object.fromEntries(KEYS.map((k) => [k, typeof v[k] === 'string' ? (v[k] as string).trim() : v[k]])))
    toast.success('Annonce enregistrée')
  }
  return (
    <AdminPage title="Annonces" subtitle="Carte flottante en bas à gauche du site public. Un visiteur qui la ferme ne la revoit pas pendant 7 jours (sauf si le texte ou le lien change)." actions={<Button onClick={save}><Save />Enregistrer</Button>}>
      <Card><CardContent className="pt-5"><EntityForm fields={fields} value={v} onChange={setV} /></CardContent></Card>
      <p className="mt-3 text-sm text-muted-foreground">État : {preview.active ? <b className="text-emerald-300">affichée</b> : <b className="text-red-300">masquée</b>} — jusqu’au {preview.end}.</p>
    </AdminPage>
  )
}
