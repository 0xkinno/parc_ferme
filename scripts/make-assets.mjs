// Builds docs/images from the real landing build: banner, loop.gif, four panel stills, gallery thumbnails.
// Needs: web built (cd web && npx vite build), Playwright Chromium, ffmpeg.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const dist = new URL('../web/dist/', import.meta.url).pathname; const out = new URL('../docs/images/', import.meta.url).pathname;
const tmp = fs.mkdtempSync('/tmp/pf-frames-');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let f = path.join(dist, q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
const base = `http://127.0.0.1:${srv.address().port}/`;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const page = await ctx.newPage(); await page.goto(base); await page.waitForTimeout(1500);

// Banner: the hero, 1600x700 at 2x.
const hero = page.locator('.hero'); await page.addStyleTag({ content: 'main{padding-top:2vh!important}.hero h1{font-size:68px!important}' });
await page.setViewportSize({ width: 1280, height: 760 }); await page.waitForTimeout(900);
await page.screenshot({ path: out + 'banner.png', clip: { x: 0, y: 0, width: 1280, height: 760 } });

// Replay card stills.
const card = page.locator('#try'); await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(900);
const shot = async name => { await page.waitForTimeout(450); await card.screenshot({ path: name }); };
await page.getByRole('tab', { name: 'Owner' }).click(); await shot(out + 'panel-owner.png');
await page.getByRole('tab', { name: 'Second member' }).click(); await shot(out + 'panel-held.png');
const frames = [];
const frame = async (n, hold) => { const f = `${tmp}/f${String(frames.length).padStart(2, '0')}.png`; await shot(f); frames.push([f, hold]); };
await frame(0, 2.2);
await page.getByRole('button', { name: 'Ask for access' }).click(); await frame(1, 2.6); await shot(out + 'panel-asked.png');
await page.getByRole('button', { name: 'Approve as safety lead' }).click(); await frame(2, 2.6);
await page.getByRole('button', { name: 'Sign this impact analysis' }).click(); await frame(3, 3.4); await shot(out + 'panel-signed.png');

// GIF with Pillow: one frame per beat, held for its duration, 760 px wide, adaptive palette.
fs.writeFileSync(`${tmp}/frames.json`, JSON.stringify(frames));
execSync(`python3 -I -c "
import json
from PIL import Image
fr = json.load(open('${tmp}/frames.json'))
ims = []
for f, d in fr:
    im = Image.open(f).convert('RGB'); w = 760; im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    ims.append(im.quantize(colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE))
ims[0].save('${out}loop.gif', save_all=True, append_images=ims[1:], duration=[int(d * 1000) for _, d in fr], loop=0, optimize=True)
"`);

// Gallery thumbnails, 3:2, 1600x1067: one promise in display serif beside the real card.
const t = await ctx.newPage(); await t.setViewportSize({ width: 800, height: 534 });
const shotUrl = 'data:image/png;base64,' + fs.readFileSync(out + 'panel-held.png').toString('base64');
const variants = [
  ['A', 'A car software change leaves parc fermé only after its signer has seen everything it touches.'],
  ['B', 'Shipping an update? Know what it touches before you sign.'],
  ['C', 'The signer sees all 27. Not 26.'],
];
for (const [id, line] of variants) {
  await t.goto(base);
  await t.setContent(`<style>@font-face{font-family:S;src:url(${base}${fs.readdirSync(dist + 'assets').find(f => /instrument-serif.*latin-400-normal.*woff2/.test(f)) ? 'assets/' + fs.readdirSync(dist + 'assets').find(f => /instrument-serif.*latin-400-normal.*woff2/.test(f)) : ''})}
  body{margin:0;width:800px;height:534px;background:#F3F1EB;color:#0B1830;font-family:S,Georgia,serif;display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:20px;padding:0 36px;box-sizing:border-box}
  h1{font-weight:400;font-size:40px;line-height:1.12;margin:0}small{display:block;margin-top:18px;font:600 13px system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#1868DB}
  img{width:100%;align-self:center;border:1px solid #d8d4c8;border-radius:10px;box-shadow:0 10px 30px rgba(11,24,48,.12)}</style>
  <div><h1>${line}</h1><small>Parc Fermé · Jira and Confluence</small></div><img src="${shotUrl}">`);
  await t.waitForTimeout(500); await t.screenshot({ path: `${out}thumb-${id}.png` });
}
await b.close(); srv.close();
console.log(execSync(`ls -la ${out}`).toString());
