import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

// Produce one portable document. A review build can run offline on file://.
const { outputFiles } = await build({
  entryPoints: ['src/main.tsx'], bundle: true, write: false,
  jsx: 'automatic', target: 'es2022', minify: true, legalComments: 'inline',
  define: { 'process.env.NODE_ENV': '"production"' }
})
const style = await readFile('src/style.css','utf8')
const script = outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')
const license = await readFile('THIRD_PARTY.txt','utf8')
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0c0d11"><meta name="color-scheme" content="dark"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'">
<title>BAIOM • Agency overview</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath fill='%23ad90ff' d='M2 27L13 5h7L9 27zm10 0L23 5l4 7-8 15zm11 0 5-10 4 10z'/%3E%3C/svg%3E">
<style>${style}</style></head><body>
<div id="root"></div><noscript>This dashboard needs JavaScript enabled.</noscript>
<!-- ${license.replaceAll('--','—')} -->
<script>${script}</script></body></html>`
await mkdir('dist',{recursive:true})
await writeFile('dist/index.html',html)
await writeFile('dist/INTEGRATION.txt',await readFile('INTEGRATION.txt'))
console.log('Built dist/index.html', Buffer.byteLength(html), 'bytes')
