// Construit une page autonome (un seul fichier HTML) pour la publication sur claude.ai.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, cpSync, rmSync } from 'node:fs'
const dir = 'dist-artifact/assets'
const files = readdirSync(dir)
const js = readFileSync(`${dir}/${files.find((f) => f.endsWith('.js'))}`, 'utf8').replace(/<\/script/gi, '<\\/script')
const css = readFileSync(`${dir}/${files.find((f) => f.endsWith('.css'))}`, 'utf8')
const html = `<meta charset="utf-8">
<title>Parlons</title>
<meta name="description" content="Apprends une langue en explorant un quartier et en parlant librement avec ses habitants.">
<style>${css}</style>
<div id="app"></div>
<script type="module">${js}</script>
`
mkdirSync('artifact', { recursive: true })
// Les ressources (ciel, textures, personnage) sont publiées à côté de la page et chargées en relatif.
rmSync('artifact/media', { recursive: true, force: true })
cpSync('dist-artifact/media', 'artifact/media', { recursive: true })
// Le .glb n'est pas un type servi par les pages publiées : on l'encode en JSON (base64).
const glb = readFileSync('artifact/media/models/gentleman.glb')
writeFileSync('artifact/media/models/gentleman.json', JSON.stringify({ glb: glb.toString('base64') }))
rmSync('artifact/media/models/gentleman.glb')
writeFileSync('artifact/parlons.html', html)
console.log(`artifact/parlons.html — ${(html.length / 1024).toFixed(0)} Ko`)
