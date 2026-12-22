#!/usr/bin/env node
// axe-core (WCAG 2.1 AA) over the built landing at three widths, in both replay views. Fails on any violation.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const root = join(process.cwd(), 'web', 'dist');
if (!existsSync(root)) { console.error('Build first: npm run build && (cd web && npx vite build)'); process.exit(1); }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json' };
const srv = createServer((q, s) => { let p = join(root, q.url.split('?')[0]); if (!existsSync(p) || p === root + '/') p = join(root, 'index.html'); try { s.setHeader('content-type', types[extname(p)] ?? 'application/octet-stream'); s.end(readFileSync(p)); } catch { s.statusCode = 404; s.end(); } }).listen(0);
const url = `http://127.0.0.1:${srv.address().port}/`;
const axe = readFileSync(join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8');
const b = await chromium.launch(); let bad = 0;
for (const w of [390, 768, 1280]) for (const who of ['Vehicle maker', 'Supplier engineer']) {
  const p = await b.newPage({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
  await p.goto(url); await p.waitForTimeout(1500); await p.getByRole('tab', { name: who }).click();
  await p.addScriptTag({ content: axe });
  const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }));
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  console.log(`${w}px, ${who}: ${r.violations.length} violations${overflow ? ', HORIZONTAL OVERFLOW' : ''}`);
  for (const v of r.violations) console.log('  ', v.id, v.nodes.length);
  bad += r.violations.length + (overflow ? 1 : 0); await p.close();
}
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
