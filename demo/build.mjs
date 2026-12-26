// Puts the page and its script into one file, demo/index.html, that opens without a server.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = name => new URL(name, import.meta.url);
const result = await build({ entryPoints: [fileURLToPath(here('app.ts'))], bundle: true, format: 'iife', target: 'es2020', write: false });
const script = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
writeFileSync(here('index.html'), readFileSync(here('page.html'), 'utf8')
  .replace('<script src="app.js"></script>', () => `<script>\n${script}</script>`));
