import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import path from 'node:path'

// CSS principal intégré dans la page (au lieu d'un fichier à télécharger avant le premier affichage)
function inlineEntryCss(): Plugin {
  return {
    name: 'inline-entry-css', apply: 'build', enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle
        if (!bundle) return html
        return html.replace(/<link rel="stylesheet"(?: crossorigin)? href="\/(assets\/[^"]+\.css)">/g, (tag, file: string) => {
          const a = bundle[file]
          return a && a.type === 'asset' ? `<style>${String(a.source).replace(/<\/style/gi, '<\\/style')}</style>` : tag
        })
      },
    },
  }
}

// JavaScript regroupé en quelques fichiers au lieu d'une centaine (plus de cascade de requêtes au démarrage) :
//  · core : React, routeur, icônes, données, calculs, composants partagés et page d'accueil ;
//  · le reste (autres pages, administration) : fichiers chargés à la demande.
// Les outils lourds (export PNG / PDF, détourage, graphiques, données de départ) restent à part, chargés à la demande.
const CORE_DEPS = /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|lucide-react|clsx|tailwind-merge|class-variance-authority|@radix-ui|@floating-ui|date-fns)\//
const CORE_SRC = /\/src\/(main\.tsx|App\.tsx|hooks\/|config\/|types\/|api\/(cloud|cloudSync|realtime|localCache|matchScope|localStore|fileStore|base44Client|session|auth|privateFields|integrations|matchOps)\.ts|lib\/(?!visuals\/|exportImage|pdf|zip|ics|simulation|drawSwiss|cardShare)|components\/(ui|league|layout|players|match|home|teamweek|badges|standings|cards|awards|preseason)\/|pages\/public\/Home\.tsx)/
export function chunkOf(id: string): string | undefined {
  const f = id.replace(/\\/g, '/')
  // un seul groupe forcé : un groupe « admin » ou « pages » entraînerait avec lui les modules partagés, et le noyau
  // les chargerait au démarrage ; le reste est découpé automatiquement et chargé à la demande
  if (CORE_DEPS.test(f) || CORE_SRC.test(f)) return 'core'
  return undefined
}

// Google Analytics 4 : identifiant de mesure lu dans VITE_GA_MEASUREMENT_ID (Vercel › Environment Variables, Production).
// Tant que la variable n'existe pas, le build de PRODUCTION Vercel (VERCEL_ENV=production) utilise l'identifiant du flux
// « Site MBL » ; prévisualisations, tests et développement local n'ont aucun identifiant → aucune mesure.
// Version du site (commit) : comparée à /version.json pour proposer « Nouvelle version disponible – Recharger »
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 12) || Date.now().toString(36)
function versionFile(): Plugin {
  return { name: 'version-file', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID, at: new Date().toISOString() }) }) } }
}
const GA_MEASUREMENT_ID = process.env.VITE_GA_MEASUREMENT_ID ?? (process.env.VERCEL_ENV === 'production' ? 'G-E9J5E0SBM4' : '')

export default defineConfig({
  define: { 'import.meta.env.VITE_GA_MEASUREMENT_ID': JSON.stringify(GA_MEASUREMENT_ID), 'import.meta.env.VITE_BUILD_ID': JSON.stringify(BUILD_ID) },
  build: { rollupOptions: { output: { manualChunks: chunkOf } } },
  // rendu serveur de l'accueil (/api/home) : un seul paquet autonome, sans dépendance à installer
  ssr: { noExternal: true },
  plugins: [react(), tailwindcss(), inlineEntryCss(), versionFile()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  server: { host: true, port: 5173 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as any)
