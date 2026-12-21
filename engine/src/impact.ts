import type { Analysis, AnalysisItem, Asil, ImpactState, Policy, TraceEdge, TraceNode } from './model.js';
import { ASIL_ORDER, DEFAULT_POLICY } from './model.js';

export const maxAsil = (a: Asil[]): Asil => a.reduce<Asil>((m, x) => (ASIL_ORDER.indexOf(x) > ASIL_ORDER.indexOf(m) ? x : m), 'QM');

export interface PriorDecision { impact: ImpactState; reason: string; decidedBy?: string }

/** Draft impact states. Pure rules from the policy. People may override any item with a reason. */
export function draftItems(
  nodes: TraceNode[], edges: TraceEdge[], policy: Policy = DEFAULT_POLICY,
  prior: Record<string, PriorDecision> = {},
): AnalysisItem[] {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const neighbours = new Map<string, Set<string>>();
  for (const e of edges) {
    (neighbours.get(e.from) ?? neighbours.set(e.from, new Set()).get(e.from)!).add(e.to);
    (neighbours.get(e.to) ?? neighbours.set(e.to, new Set()).get(e.to)!).add(e.from);
  }
  const codeLevel = nodes.some(n => (n.kind === 'code' || n.kind === 'component') && n.visibility === 'SEEN' && n.hop <= policy.reverifyMaxHops);
  const strong = new Set(nodes.filter(n =>
    n.kind === 'requirement' && n.asil && policy.reverifyAsil.includes(n.asil) && n.hop <= policy.reverifyMaxHops && codeLevel).map(n => n.id));

  const items: AnalysisItem[] = [];
  for (const n of nodes) {
    if (n.kind === 'change' || n.kind === 'person' || n.kind === 'team') continue;
    const p = prior[n.id];
    if (p) { items.push({ nodeId: n.id, impact: p.impact, reason: p.reason, decidedBy: p.decidedBy }); continue; }
    let impact: ImpactState = 'REVIEW'; let reason = 'Reached by the change. A person must review it.';
    if (n.visibility === 'HIDDEN_FROM_YOU') reason = 'Hidden from you. It cannot be assessed by you.';
    else if (n.kind === 'verification') {
      const linked = [...(neighbours.get(n.id) ?? [])].filter(id => strong.has(id));
      if (linked.length) {
        impact = 'REVERIFY';
        reason = `Verifies ${linked.map(id => byId.get(id)?.key ?? id).sort().join(', ')}, a requirement of ASIL ${[...new Set(linked.map(id => byId.get(id)?.asil))].sort().join('/')} reached by this change.`;
      } else reason = 'Reached by the change, but not linked to a high ASIL requirement.';
    } else if (n.kind === 'requirement' && strong.has(n.id)) reason = `ASIL ${n.asil} requirement reached within ${policy.reverifyMaxHops} hops of the change.`;
    items.push({ nodeId: n.id, impact, reason });
  }
  return items.sort((a, b) => a.nodeId.localeCompare(b.nodeId));
}

export function asilMaxOf(nodes: TraceNode[]): Asil {
  return maxAsil(nodes.filter(n => n.kind === 'requirement' && n.asil && n.visibility !== 'HIDDEN_FROM_YOU').map(n => n.asil!));
}

export function everyItemDecided(a: Pick<Analysis, 'items' | 'nodes'>): boolean {
  const need = a.nodes.filter(n => !['change', 'person', 'team'].includes(n.kind));
  const have = new Set(a.items.map(i => i.nodeId));
  return need.every(n => have.has(n.id)) && a.items.every(i => !!i.impact && i.reason.trim().length > 0);
}

export function reverifyList(a: Pick<Analysis, 'items' | 'nodes'>): TraceNode[] {
  const ids = new Set(a.items.filter(i => i.impact === 'REVERIFY').map(i => i.nodeId));
  return a.nodes.filter(n => ids.has(n.id));
}
