import type { Coverage, NodeKind, TraceEdge, TraceNode } from './model.js';

/** Plain reconciliation, the sketch from the build plan. Ids only. */
export function reconcile(
  signerGraph: Set<string>,
  appReach: Map<string, NodeKind>,
  signerCanOpen: (id: string) => boolean,
  kindsWithZeroFromGraph: Set<NodeKind>,
) {
  const hidden: string[] = [];
  const lag: string[] = [];
  for (const [id, kind] of appReach) {
    if (signerGraph.has(id) || kindsWithZeroFromGraph.has(kind)) continue;
    (signerCanOpen(id) ? lag : hidden).push(id);
  }
  const reachKinds = new Set(appReach.values());
  const scopeGaps = [...kindsWithZeroFromGraph].filter(k => reachKinds.has(k)).sort();
  return { hidden: hidden.sort(), lag: lag.sort(), scopeGaps, complete: hidden.length === 0 && scopeGaps.length === 0 };
}

/** Deterministic, non-cryptographic fingerprint used only to give hidden nodes an opaque stable id. */
export function opaque(id: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export interface ReachNode { id: string; kind: NodeKind; key?: string; title?: string; asil?: TraceNode['asil']; owner?: string; hop: number }
export interface ReconcileInput {
  /** Nodes the signer's own graph (or REST) view returned, already traced. */
  signerNodes: TraceNode[];
  signerEdges: TraceEdge[];
  /** Everything the app can reach as itself. */
  appReach: ReachNode[];
  appEdges: TraceEdge[];
  signerCanOpen: (id: string) => boolean;
  /** Kinds the signer's graph returned zero of while the app's reach has some. */
  kindsWithZeroFromGraph: Set<NodeKind>;
}
export interface Reconciled { nodes: TraceNode[]; edges: TraceEdge[]; coverage: Coverage }

export function summarise(nodes: TraceNode[], scopeGaps: NodeKind[]): Coverage {
  const counted = nodes.filter(n => n.kind !== 'change');
  const seen = counted.filter(n => n.visibility === 'SEEN').length;
  const hiddenNodes = counted.filter(n => n.visibility === 'HIDDEN_FROM_YOU');
  const hiddenByKind: Coverage['hiddenByKind'] = {};
  for (const n of hiddenNodes) hiddenByKind[n.kind] = (hiddenByKind[n.kind] ?? 0) + 1;
  const gaps = [...new Set(scopeGaps)].sort();
  const hiddenFromYou = hiddenNodes.length;
  return {
    seen, hiddenFromYou, notYetInGraph: counted.filter(n => n.visibility === 'NOT_YET_IN_GRAPH').length,
    scopeGaps: gaps, hiddenByKind, complete: hiddenFromYou === 0 && gaps.length === 0,
  };
}

/**
 * Merge what the signer saw with what the app can reach. A node the app reaches and the signer's
 * view lacks is HIDDEN_FROM_YOU when the signer cannot open it, NOT_YET_IN_GRAPH when they can.
 * Hidden nodes lose key, title, asil and owner. Only the kind survives.
 */
export function mergeCoverage(i: ReconcileInput): Reconciled {
  const signerIds = new Set(i.signerNodes.map(n => n.id));
  const nodes: TraceNode[] = i.signerNodes.map(n => ({ ...n, visibility: n.visibility === 'SCOPE_GAP' ? 'SCOPE_GAP' : 'SEEN' }));
  const rename = new Map<string, string>();
  for (const r of i.appReach) {
    if (signerIds.has(r.id)) continue;
    if (i.kindsWithZeroFromGraph.has(r.kind)) continue;
    if (i.signerCanOpen(r.id)) {
      nodes.push({ id: r.id, kind: r.kind, key: r.key, title: r.title, asil: r.asil, owner: r.owner, via: 'jira', visibility: 'NOT_YET_IN_GRAPH', hop: r.hop });
    } else {
      const oid = `hidden:${r.kind}:${opaque(r.id)}`;
      rename.set(r.id, oid);
      nodes.push({ id: oid, kind: r.kind, via: 'jira', visibility: 'HIDDEN_FROM_YOU', hop: r.hop });
    }
  }
  const ids = new Set(nodes.map(n => n.id));
  const edges: TraceEdge[] = [...i.signerEdges];
  for (const e of i.appEdges) {
    const from = rename.get(e.from) ?? e.from; const to = rename.get(e.to) ?? e.to;
    if (!ids.has(from) || !ids.has(to)) continue;
    if (!rename.has(e.from) && !rename.has(e.to) && signerIds.has(e.from) && signerIds.has(e.to)) continue;
    edges.push({ ...e, from, to });
  }
  const reachKinds = new Set(i.appReach.map(r => r.kind));
  const scopeGaps = [...i.kindsWithZeroFromGraph].filter(k => reachKinds.has(k));
  for (const k of scopeGaps) for (const n of nodes) if (n.kind === k && n.visibility === 'SEEN') n.visibility = 'SCOPE_GAP';
  return { nodes, edges, coverage: summarise(nodes, scopeGaps) };
}
