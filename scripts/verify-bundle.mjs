#!/usr/bin/env node
// Offline verification of an evidence bundle. No network, no model. Usage: node scripts/verify-bundle.mjs bundle.json
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function snapshotHash(a) {
  const nodes = a.nodes.map(n => ({ id: n.id, kind: n.kind, visibility: n.visibility, asil: n.asil, hop: n.hop })).sort((x, y) => cmp(x.id, y.id));
  const edges = a.edges.map(e => ({ from: e.from, to: e.to, rel: e.rel })).sort((x, y) => cmp(x.from, y.from) || cmp(x.to, y.to) || cmp(x.rel, y.rel));
  const items = a.items.map(i => ({ nodeId: i.nodeId, impact: i.impact, reason: i.reason })).sort((x, y) => cmp(x.nodeId, y.nodeId));
  const c = a.coverage;
  const coverage = { seen: c.seen, hiddenFromYou: c.hiddenFromYou, notYetInGraph: c.notYetInGraph, scopeGaps: [...c.scopeGaps].sort() };
  return createHash('sha256').update(canonical({ change: a.changeKey, nodes, edges, items, coverage })).digest('hex');
}

function grantSeal(g, changeKey, snapshot) {
  return createHash('sha256').update(canonical({ change: changeKey, snapshot, request: g.request, requester: g.requester, approver: g.approver, at: g.at, nodeIds: [...g.nodeIds].sort() })).digest('hex');
}

const file = process.argv[2];
if (!file) { console.error('usage: verify-bundle <bundle.json>'); process.exit(2); }
const b = JSON.parse(readFileSync(file, 'utf8'));
const bundles = Array.isArray(b) ? b : b.bundles ?? [b];
let failed = 0;
for (const { analysis, signature } of bundles) {
  const problems = [];
  const h = snapshotHash(analysis);
  if (h !== analysis.snapshotHash) problems.push('analysis does not match its own hash');
  if (signature.snapshotHash !== h) problems.push('signature was made over a different analysis');
  if (signature.changeKey !== analysis.changeKey) problems.push('signature belongs to a different change');
  const order = ['QM', 'A', 'B', 'C', 'D'];
  const top = analysis.nodes.filter(n => n.kind === 'requirement' && n.asil && n.visibility !== 'HIDDEN_FROM_YOU').map(n => n.asil).sort((x, y) => order.indexOf(y) - order.indexOf(x))[0] ?? 'QM';
  if (top !== analysis.asilMax) problems.push(`highest ASIL is ${top}, the record says ${analysis.asilMax}`);
  const need = { QM: 'I0', A: 'I1', B: 'I1', C: 'I2', D: 'I3' }[top];
  if (analysis.independenceRequired !== need) problems.push(`independence required is ${need}, the record says ${analysis.independenceRequired}`);
  if (!analysis.coverage.complete) problems.push('signed while items were hidden from the signer');
  if (signature.signedBy !== analysis.tracedFor) problems.push('signer is not the person the analysis was traced for');
  for (const g of signature.accessGrants ?? []) {
    if (g.seal !== grantSeal(g, signature.changeKey, signature.snapshotHash)) problems.push(`access grant ${g.request} was altered or belongs to another analysis`);
    if (g.requester !== signature.signedBy) problems.push(`access grant ${g.request} was made for someone other than the signer`);
    if (g.nodeIds.some(id => analysis.nodes.find(n => n.id === id)?.visibility !== 'SEEN')) problems.push(`access grant ${g.request} names items the signer did not see`);
  }
  console.log(`${problems.length ? 'FAIL' : 'OK  '} ${analysis.changeKey} ${h.slice(0, 12)}${problems.length ? '  ' + problems.join('; ') : ''}`);
  if (problems.length) failed++;
}
process.exit(failed ? 1 : 0);
