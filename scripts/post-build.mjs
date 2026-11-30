// Après la compilation : sur Vercel, la page du site devient dist/app.html, pour que l'adresse « / » soit servie par
// /api/home (accueil pré-affiché) et non par le fichier statique. Ailleurs (tests), dist/index.html reste en place.
import fs from 'node:fs'
fs.copyFileSync('dist/index.html', 'dist/app.html')
if (process.env.VERCEL) fs.rmSync('dist/index.html')
console.log('post-build : dist/app.html' + (process.env.VERCEL ? ' (index.html retiré : « / » servi par /api/home)' : ''))
