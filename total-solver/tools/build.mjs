// Bundle everything into one HTML file that opens by double-click: dist/total-solver.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const r = await build({ entryPoints: [root + 'js/app.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false, charset: 'utf8' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script'), css = readFileSync(root + 'css/app.css', 'utf8');
const html = readFileSync(root + 'index.html', 'utf8')
  .replace('<link rel="stylesheet" href="css/app.css">', () => `<style>\n${css}</style>`)
  .replace('<script type="module" src="js/app.js"></script>', () => `<script>${js}</script>`);
mkdirSync(root + 'dist', { recursive: true });
writeFileSync(root + 'dist/total-solver.html', html);
console.log(`dist/total-solver.html  ${(html.length / 1024).toFixed(0)} KB`);
