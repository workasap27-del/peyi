// Construit une page autonome (un seul fichier HTML) pour la publication sur claude.ai.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
const dir = 'dist-artifact/assets'
const files = readdirSync(dir)
const js = readFileSync(`${dir}/${files.find((f) => f.endsWith('.js'))}`, 'utf8').replace(/<\/script/gi, '<\\/script')
const css = readFileSync(`${dir}/${files.find((f) => f.endsWith('.css'))}`, 'utf8')
const html = `<title>Parlons</title>
<meta name="description" content="Apprends une langue en explorant un quartier et en parlant librement avec ses habitants.">
<style>${css}</style>
<div id="app"></div>
<script type="module">${js}</script>
`
mkdirSync('artifact', { recursive: true })
writeFileSync('artifact/parlons.html', html)
console.log(`artifact/parlons.html — ${(html.length / 1024).toFixed(0)} Ko`)
