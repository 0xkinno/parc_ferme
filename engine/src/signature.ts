import { canonical, sha256 } from './canonical.js';
import { everyItemDecided } from './impact.js';
import type { AccessGrant, Analysis, Coverage, Independence, Signature, TraceEdge, TraceNode } from './model.js';
import { compareEdges } from './trace.js';
import { checkSigner, type IndependenceContext } from './independence.js';

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The signer's full analysis. Volatile fields (tracedAt, titles) are excluded on purpose. */
export async function snapshotHash(a: Pick<Analysis, 'changeKey' | 'nodes' | 'edges' | 'items' | 'coverage'>): Promise<string> {
  const nodes = a.nodes.map(n => ({ id: n.id, kind: n.kind, visibility: n.visibility, asil: n.asil, hop: n.hop }))
    .sort((x, y) => cmp(x.id, y.id));
  const edges = [...a.edges].sort(compareEdges).map(e => ({ from: e.from, to: e.to, rel: e.rel }));
  const items = a.items.map(i => ({ nodeId: i.nodeId, impact: i.impact, reason: i.reason })).sort((x, y) => cmp(x.nodeId, y.nodeId));
  const c: Coverage = a.coverage;
  const coverage = { seen: c.seen, hiddenFromYou: c.hiddenFromYou, notYetInGraph: c.notYetInGraph, scopeGaps: [...c.scopeGaps].sort() };
  return sha256(canonical({ change: a.changeKey, nodes, edges, items, coverage }));
}

/** The app's own REST reach only. Node ids, kinds and edges found through links. Never compared with snapshotHash. */
export async function reachHash(changeKey: string, nodes: Array<Pick<TraceNode, 'id' | 'kind'>>, edges: Array<Pick<TraceEdge, 'from' | 'to' | 'rel'>>): Promise<string> {
  const n = nodes.map(x => ({ id: x.id, kind: x.kind })).sort((a, b) => cmp(a.id, b.id));
  const e = edges.map(x => ({ from: x.from, to: x.to, rel: x.rel })).sort((a, b) => cmp(a.from, b.from) || cmp(a.to, b.to) || cmp(a.rel, b.rel));
  return sha256(canonical({ change: changeKey, nodes: n, edges: e }));
}

export type RefusalReason =
  | 'COVERAGE_INCOMPLETE' | 'ITEMS_UNDECIDED' | 'NOT_ELIGIBLE' | 'STALE' | 'REST_VIEW_RISK';
export interface SignDecision { ok: boolean; reasons: RefusalReason[]; detail?: string }

export function canSign(a: Analysis, signer: string, ctx: IndependenceContext): SignDecision {
  const reasons: RefusalReason[] = [];
  let detail: string | undefined;
  if (!a.coverage.complete) reasons.push('COVERAGE_INCOMPLETE');
  if (!everyItemDecided(a)) reasons.push('ITEMS_UNDECIDED');
  const e = checkSigner(signer, ctx);
  if (!e.eligible) { reasons.push('NOT_ELIGIBLE'); detail = e.reason; }
  if (a.view === 'REST' && a.coverage.notYetInGraph > 0) reasons.push('REST_VIEW_RISK');
  return { ok: reasons.length === 0, reasons, detail };
}

/** Seals one access grant to the analysis it unlocked. Editing any field, or reusing it on another analysis, changes the seal. */
export async function grantSeal(g: Omit<AccessGrant, 'seal'>, changeKey: string, snapshot: string): Promise<string> {
  return sha256(canonical({ change: changeKey, snapshot, request: g.request, requester: g.requester, approver: g.approver, at: g.at, nodeIds: [...g.nodeIds].sort() }));
}

export async function makeSignature(a: Analysis, signer: string, signedAt: string, reach: string, statement: string): Promise<Signature> {
  return { changeKey: a.changeKey, signedBy: signer, signedAt, snapshotHash: a.snapshotHash, reachHash: reach, independence: a.independenceRequired as Independence, statement, view: a.view };
}

export const isStale = (sig: Pick<Signature, 'snapshotHash'>, fresh: Pick<Analysis, 'snapshotHash'>) => sig.snapshotHash !== fresh.snapshotHash;
export const isReachStale = (sig: Pick<Signature, 'reachHash'>, freshReach: string) => sig.reachHash !== freshReach;

export interface Bundle { analysis: Analysis; signature: Signature }
export interface BundleVerdict { ok: boolean; problems: string[] }

/** Offline verification: recompute the hash from the bundle itself, with no network and no model. */
export async function verifyBundle(b: Bundle): Promise<BundleVerdict> {
  const problems: string[] = [];
  const h = await snapshotHash(b.analysis);
  if (h !== b.analysis.snapshotHash) problems.push('The analysis does not match its own hash.');
  if (b.signature.snapshotHash !== h) problems.push('The signature was made over a different analysis.');
  if (b.signature.changeKey !== b.analysis.changeKey) problems.push('The signature belongs to a different change.');
  if (!b.analysis.coverage.complete) problems.push('The analysis was signed while items were hidden from the signer.');
  if (b.signature.signedBy !== b.analysis.tracedFor) problems.push('The signer is not the person the analysis was traced for.');
  for (const g of b.signature.accessGrants ?? []) {
    if (g.seal !== await grantSeal(g, b.signature.changeKey, b.signature.snapshotHash)) problems.push(`Access grant ${g.request} was altered or belongs to another analysis.`);
    if (g.requester !== b.signature.signedBy) problems.push(`Access grant ${g.request} was made for someone other than the signer.`);
    const missing = g.nodeIds.filter(id => b.analysis.nodes.find(n => n.id === id)?.visibility !== 'SEEN');
    if (missing.length) problems.push(`Access grant ${g.request} names items the signer did not see.`);
  }
  return { ok: problems.length === 0, problems };
}
