import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App'
import { DataProvider } from '@/hooks/useData'
import { SeasonProvider } from '@/hooks/useSeason'
import { AuthProvider } from '@/hooks/useAuth'
import { Toaster } from '@/components/ui/toast'
import { purgeLocalFiles, registerFileWorker } from '@/api/fileStore'
import { cloudEnabled } from '@/api/cloud'
import { installVersionWatch } from '@/lib/appVersion'

import { installErrorReport } from '@/lib/errorReport'
installErrorReport()
installVersionWatch()
// images importées gardées dans ce navigateur (mode local, anciens imports d'un admin) : servies depuis IndexedDB.
// Site en ligne : seulement dans l'administration ; les visiteurs n'en ont jamais.
if (!cloudEnabled || location.pathname.startsWith('/admin')) void registerFileWorker()
// ancien stockage permanent des visuels (jusqu'à 300 Mo sur certains téléphones) : nettoyé une fois le site affiché
if (cloudEnabled) setTimeout(() => void purgeLocalFiles(), 8000)
// image introuvable (ex. fichier importé sur un autre appareil) : on la masque plutôt que d'afficher l'icône cassée
addEventListener('error', (e) => { const t = e.target; if (t instanceof HTMLImageElement) t.style.visibility = 'hidden' }, true)
addEventListener('load', (e) => { const t = e.target; if (t instanceof HTMLImageElement && t.style.visibility === 'hidden') t.style.visibility = '' }, true)

// code de la page demandée chargé tout de suite, en parallèle des données (au lieu d'attendre qu'elles soient arrivées)
const PAGE: Record<string, () => Promise<unknown>> = {
  '/': () => import('@/pages/public/Home'), '/classement': () => import('@/pages/public/Standings'), '/joueurs': () => import('@/pages/public/Players'),
  '/matchs': () => import('@/pages/public/Matches'), '/equipes': () => import('@/pages/public/Teams'), '/trophees': () => import('@/pages/public/Awards'),
  '/pre-saison': () => import('@/pages/public/Preseason'),
}
void PAGE[location.pathname.replace(/\/$/, '') || '/']?.().catch(() => undefined)

// Le site remplace la coquille statique d'index.html juste APRÈS qu'elle a été affichée (premier affichage immédiat)
let mounted = false
const mount = () => {
  if (mounted) return
  mounted = true
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <DataProvider>
        <SeasonProvider>
          <AuthProvider>
            <App />
            <Toaster />
          </AuthProvider>
        </SeasonProvider>
      </DataProvider>
    </BrowserRouter>
  </StrictMode>,
)
}
requestAnimationFrame(() => setTimeout(mount, 0))
setTimeout(mount, 120) // onglet en arrière-plan (pas d'image affichée) : on monte quand même

