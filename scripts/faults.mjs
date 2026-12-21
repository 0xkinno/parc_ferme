// Fault campaign against the live site. Each run hides 1 to 3 of the pages a change reaches by restricting them to the app,
// then reads the change the way a signer does (owner REST view, the real core reader) and asks the engine to reconcile it
// against the app's own reach. Expected: exactly that many HIDDEN, and signing refused. Clean runs must show none.
// Needs .env: PF_OPS_URL, PF_OPS_KEY, FORGE_EMAIL, FORGE_API_TOKEN, ATLASSIAN_SITE, ATLASSIAN_CLOUD_ID.
import fs from 'node:fs';
import { reachFrom } from '../core/dist/index.js';
import { mergeCoverage, buildTrace, DEFAULT_POLICY, canSign } from '../engine/dist/index.js';

const env = Object.fromEntries(fs.readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n').filter(l => /^[A-Z_0-9]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]));
const RUNS = Number(process.env.RUNS ?? 20); const KEY = process.env.CHANGE ?? 'PFD-111';
const site = `https://${env.ATLASSIAN_SITE}`; const auth = 'Basic ' + Buffer.from(`${env.FORGE_EMAIL}:${env.FORGE_API_TOKEN}`).toString('base64');
const OWNER = '712020:276de781-4ed5-44d7-bfd1-251ffa5d4c27';
const ops = async body => (await (await fetch(env.PF_OPS_URL, { method: 'POST', headers: { 'x-pf-key': env.PF_OPS_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ ...body, cloudId: env.ATLASSIAN_CLOUD_ID, siteUrl: site }) })).json());
const owner = async (path, init = {}) => { const r = await fetch(site + path, { method: init.method ?? 'GET', headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' }, body: init.body ? JSON.stringify(init.body) : undefined }); let body = null; try { body = await r.json(); } catch {} return { status: r.status, body }; };
const ownerApis = { jira: owner, confluence: owner };
let seed = 20261221; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const pick = (a, n) => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o.slice(0, n); };

const app = await ops({ action: 'reach', key: KEY });
const pages = app.nodes.filter(n => n.kind === 'page').map(n => n.id.replace('page/', ''));
const baseline = {}; for (const p of pages) baseline[p] = (await ops({ action: 'page.access', mode: 'readers', pageId: p })).readers ?? [];
console.log(`${KEY} reaches ${app.nodes.length} items, ${pages.length} of them pages: ${pages.join(', ')}`);

async function observe() {
  const u = await reachFrom(ownerApis, KEY, DEFAULT_POLICY);
  const mine = new Set(u.nodes.map(n => n.id));
  const toNode = n => ({ id: n.id, kind: n.kind, key: n.key, title: n.title, asil: n.asil, via: n.kind === 'page' ? 'confluence' : 'jira', visibility: 'SEEN', hop: n.hop });
  const signer = buildTrace(app.nodes.find(n => n.kind === 'change' && n.key === KEY)?.id ?? u.changeId, { nodes: u.nodes.map(toNode), edges: u.edges }, DEFAULT_POLICY);
  const missing = app.nodes.filter(n => !mine.has(n.id) && n.kind !== 'component');
  const open = new Map();
  for (const n of missing) { const [k, id] = n.id.split('/'); const r = k === 'page' ? await owner(`/wiki/api/v2/pages/${id}`) : await owner(`/rest/api/3/issue/${id}?fields=summary`); open.set(n.id, r.status === 200); }
  const m = mergeCoverage({ signerNodes: signer.nodes, signerEdges: signer.edges, appReach: app.nodes.filter(n => n.kind !== 'component').map(n => ({ id: n.id, kind: n.kind, key: n.key, title: n.title, asil: n.asil, owner: n.owner, hop: n.hop })), appEdges: app.edges, signerCanOpen: id => open.get(id) ?? false, kindsWithZeroFromGraph: new Set() });
  return m.coverage;
}
const setHidden = async set => { for (const p of pages) { if (set.includes(p)) await ops({ action: 'page.access', mode: 'restrict', pageId: p, accountIds: [] }); else await ops({ action: 'page.access', mode: 'restrict', pageId: p, accountIds: [OWNER] }); } };
const restore = async () => { for (const p of pages) { const b = baseline[p].filter(a => a !== OWNER || baseline[p].length > 0); if (b.length) await ops({ action: 'page.access', mode: 'restrict', pageId: p, accountIds: b.filter(a => a !== 'app') }); else await ops({ action: 'page.access', mode: 'open', pageId: p }); } };

const rows = []; let caught = 0, injected = 0, refused = 0, falseAlarms = 0;
try {
  for (let i = 0; i < RUNS; i++) {
    const k = 1 + Math.floor(rnd() * Math.min(3, pages.length)); const hide = pick(pages, k);
    await setHidden(hide); const c = await observe();
    const ok = c.hiddenFromYou === k; injected += k; caught += Math.min(c.hiddenFromYou, k); if (!c.complete) refused++;
    rows.push({ run: i + 1, kind: 'fault', injected: k, hidden: c.hiddenFromYou, signingRefused: !c.complete, exact: ok });
    console.log(`fault ${i + 1}/${RUNS}: hid ${k}, found ${c.hiddenFromYou}, signing ${c.complete ? 'ALLOWED' : 'refused'}`);
  }
  for (let i = 0; i < RUNS; i++) {
    await setHidden([]); const c = await observe(); const bad = c.hiddenFromYou !== 0 || !c.complete; if (bad) falseAlarms++;
    rows.push({ run: i + 1, kind: 'clean', injected: 0, hidden: c.hiddenFromYou, signingRefused: !c.complete, exact: !bad });
    console.log(`clean ${i + 1}/${RUNS}: found ${c.hiddenFromYou}, signing ${c.complete ? 'allowed' : 'REFUSED'}`);
  }
} finally { await restore(); }
const out = { change: KEY, site: 'dev', at: new Date().toISOString(), faultRuns: RUNS, cleanRuns: RUNS, hiddenInjected: injected, hiddenCaught: caught, signingRefusedOnFaults: refused, falseAlarms, exactRuns: rows.filter(r => r.exact).length, rows };
fs.mkdirSync(new URL('../measure/out/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../measure/out/faults.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(`\nHidden items caught: ${caught} of ${injected}. Signing refused on ${refused} of ${RUNS} fault runs. False alarms: ${falseAlarms} of ${RUNS}.`);
process.exit(caught === injected && refused === RUNS && falseAlarms === 0 ? 0 : 1);
