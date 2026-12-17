// Builds preview/out/index.html: the real React UI with the browser-storage adapter instead of Supabase.
// Usage: NODE_PATH=<folder containing esbuild, react, react-dom> node preview/build-preview.mjs
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const local = path.join(root, 'preview/api.local.js')

const swapApi = {
  name: 'swap-api',
  setup(b) {
    b.onResolve({ filter: /(^|\/)api\.js$/ }, () => ({ path: local }))
  },
}
const out = await esbuild.build({
  entryPoints: [path.join(root, 'src/main.jsx')],
  bundle: true, minify: true, write: false, outdir: path.join(root, 'preview/out'),
  format: 'iife', target: 'es2019', jsx: 'automatic', loader: { '.css': 'css' },
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.VITE_SUPABASE_URL': '""', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '""' },
  nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
  plugins: [swapApi], logLevel: 'warning',
})
const js = out.outputFiles.find((f) => f.path.endsWith('.js')).text
const css = out.outputFiles.find((f) => f.path.endsWith('.css')).text
const html = `<title>Vendora</title>
<meta name="claude:search" content="Vendora: a food ordering platform for UTM students and food vendors. Students browse stalls and order for pickup; vendors register a business and manage orders, payments, inventory, menu and sales in a dashboard. Warm cream and orange design. Preview uses browser storage.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=IBM+Plex+Mono:wght@400;500&family=Fraunces:opsz,wght@9..144,500;9..144,700&display=swap" rel="stylesheet">
<style>${css}</style>
<div id="root"></div>
<script>${js.replace(/<\/script/g, '<\\/script')}</script>
`
fs.mkdirSync(path.join(root, 'preview/out'), { recursive: true })
fs.writeFileSync(path.join(root, 'preview/out/index.html'), html)
console.log('built', (html.length / 1024).toFixed(0) + ' KB')
