import type { NodeKind, Policy, TraceEdge, TraceNode } from './model.js';
import { DEFAULT_POLICY } from './model.js';

const KIND_ORDER: NodeKind[] = ['change', 'requirement', 'verification', 'code', 'component', 'page', 'decision', 'person', 'team'];
const rank = (k: NodeKind) => KIND_ORDER.indexOf(k);

export interface RawGraph { nodes: TraceNode[]; edges: TraceEdge[] }
export interface TraceResult { nodes: TraceNode[]; edges: TraceEdge[]; truncated: boolean }

export function compareNodes(a: TraceNode, b: TraceNode): number {
  return a.hop - b.hop || rank(a.kind) - rank(b.kind) || (a.key ?? a.id).localeCompare(b.key ?? b.id) || a.id.localeCompare(b.id);
}
export function compareEdges(a: TraceEdge, b: TraceEdge): number {
  return a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.rel.localeCompare(b.rel);
}

/** Breadth first walk from the change. Edges are treated as undirected for reach. */
export function buildTrace(changeId: string, raw: RawGraph, policy: Policy = DEFAULT_POLICY): TraceResult {
  const byId = new Map<string, TraceNode>();
  for (const n of raw.nodes) if (!byId.has(n.id)) byId.set(n.id, n);
  const adj = new Map<string, TraceEdge[]>();
  const add = (id: string, e: TraceEdge) => { const l = adj.get(id); if (l) l.push(e); else adj.set(id, [e]); };
  for (const e of raw.edges) { add(e.from, e); add(e.to, e); }

  const start = byId.get(changeId);
  if (!start) return { nodes: [], edges: [], truncated: false };

  const hopOf = new Map<string, number>([[changeId, 0]]);
  const queue: string[] = [changeId];
  let truncated = false;
  while (queue.length) {
    const id = queue.shift()!;
    const hop = hopOf.get(id)!;
    const node = byId.get(id)!;
    if (hop >= policy.hopLimit) continue;
    if (id !== changeId && (node.kind === 'person' || node.kind === 'team')) continue;
    const next = (adj.get(id) ?? []).slice().sort(compareEdges);
    for (const e of next) {
      const other = e.from === id ? e.to : e.from;
      if (hopOf.has(other) || !byId.has(other)) continue;
      if (hopOf.size >= policy.nodeLimit) { truncated = true; continue; }
      hopOf.set(other, hop + 1);
      queue.push(other);
    }
  }

  const nodes = [...hopOf.entries()].map(([id, hop]) => ({ ...byId.get(id)!, hop })).sort(compareNodes);
  const kept = new Set(nodes.map(n => n.id));
  const seenEdge = new Set<string>();
  const edges: TraceEdge[] = [];
  for (const e of [...raw.edges].sort(compareEdges)) {
    if (!kept.has(e.from) || !kept.has(e.to)) continue;
    const k = `${e.from}|${e.to}|${e.rel}`;
    if (seenEdge.has(k)) continue;
    seenEdge.add(k); edges.push(e);
  }
  return { nodes, edges, truncated };
}
