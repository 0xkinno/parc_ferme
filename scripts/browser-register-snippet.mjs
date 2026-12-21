// Prints a snippet to paste in the browser console on the dev site (the registration endpoint only accepts a browser session).
import { readFileSync } from 'node:fs';
import { QUERIES } from '../core/dist/queries.js';
const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n').filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const appId = `ari:cloud:ecosystem::app/${env.FORGE_APP_ID}`;
const list = Object.entries(QUERIES).map(([id, q]) => ({ id, appId, name: q.name, cypher: q.cypher, paramsSchema: q.paramsSchema }));
console.log(`(async()=>{const out={};for(const q of ${JSON.stringify(list)}){const {id,...body}=q;const r=await fetch('/gateway/api/twg/cypher-queries',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json','X-Atlassian-Token':'no-check'},body:JSON.stringify(body)});const t=await r.text();console.log(id,r.status,t);try{out[id]=JSON.parse(t).queryKey}catch{}}console.log('RESULT '+JSON.stringify(out))})()`);
