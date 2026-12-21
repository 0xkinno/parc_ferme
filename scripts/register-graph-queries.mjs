// Registers the persisted Cypher queries for this app on the dev site and writes the returned keys.
import { readFileSync, writeFileSync } from 'node:fs';
import { QUERIES } from '../core/dist/queries.js';

const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const site = env.ATLASSIAN_SITE, auth = 'Basic ' + Buffer.from(`${env.FORGE_EMAIL}:${env.FORGE_API_TOKEN}`).toString('base64');
const appId = env.FORGE_APP_ID;
const out = {}; let failed = 0;
for (const [id, q] of Object.entries(QUERIES)) {
  const res = await fetch(`https://${site}/gateway/api/twg/cypher-queries`, {
    method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ appId: `ari:cloud:ecosystem::app/${appId}`, name: q.name, cypher: q.cypher, paramsSchema: q.paramsSchema }),
  });
  const text = await res.text();
  console.log(id, res.status, text.slice(0, 300));
  try { const j = JSON.parse(text); const k = j.queryKey ?? j.key ?? j.id; if (res.ok && k) out[id] = k; else failed++; } catch { failed++; }
}
if (process.argv.includes('--write') && !failed) writeFileSync(new URL('../app/src/adapters/queryKeys.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(failed ? `${failed} failed` : 'all registered', JSON.stringify(out));
