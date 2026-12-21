#!/usr/bin/env node
// Measures real latency of the deployed app through the ops trigger. Writes docs/TIMINGS.md. Needs PF_OPS_URL and PF_OPS_KEY in .env.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const env = {}; if (existsSync('.env')) for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = /^([A-Z_]+)=(.*)$/.exec(l); if (m) env[m[1]] = m[2]; }
const url = process.env.PF_OPS_URL ?? env.PF_OPS_URL, key = process.env.PF_OPS_KEY ?? env.PF_OPS_KEY, site = process.env.ATLASSIAN_SITE ?? env.ATLASSIAN_SITE, cloudId = process.env.ATLASSIAN_CLOUD_ID ?? env.ATLASSIAN_CLOUD_ID;
if (!url || !key) { console.error('PF_OPS_URL and PF_OPS_KEY are required'); process.exit(1); }
const call = async (body) => { const t = performance.now(); const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-pf-key': key }, body: JSON.stringify({ cloudId, siteUrl: `https://${site}`, ...body }) }); const j = await r.json().catch(() => ({})); return { ms: Math.round(performance.now() - t), j }; };
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const runs = 5, rows = [];
for (const [name, body] of [['Trace PFD-111 (27 items)', { action: 'trace', key: 'PFD-111' }], ['Trace PFD-138 (63 items)', { action: 'trace', key: 'PFD-138' }], ['Gate check PFD-111', { action: 'gate', key: 'PFD-111' }]]) {
  const t = []; for (let i = 0; i < runs; i++) t.push((await call(body)).ms);
  rows.push(`| ${name} | ${med(t)} | ${Math.min(...t)} | ${Math.max(...t)} |`);
  console.log(rows.at(-1));
}
writeFileSync('docs/TIMINGS.md', `# Timings\n\nMeasured ${new Date().toISOString().slice(0, 10)} against the deployed development app through the operations trigger, ${runs} runs each, wall clock from this machine in milliseconds. The Jira resolver limit is 25 s.\n\n| Action | Median | Min | Max |\n| --- | --- | --- | --- |\n${rows.join('\n')}\n\nRun it again with \`npm run timings\`.\n`);
