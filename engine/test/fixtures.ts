import type { Analysis, TraceEdge, TraceNode } from '../src/model';
import { buildTrace } from '../src/trace';
import { draftItems, asilMaxOf } from '../src/impact';
import { summarise } from '../src/coverage';
import { snapshotHash } from '../src/signature';

export const n = (id: string, kind: TraceNode['kind'], extra: Partial<TraceNode> = {}): TraceNode =>
  ({ id, kind, key: id, title: `Title ${id}`, via: 'twg', visibility: 'SEEN', hop: 0, ...extra });
export const e = (from: string, to: string, rel = 'links'): TraceEdge => ({ from, to, rel, via: 'twg' });

export const RAW = {
  nodes: [
    n('SAF-1', 'change'),
    n('SR-1', 'requirement', { asil: 'D' }), n('SR-2', 'requirement', { asil: 'B' }),
    n('TC-1', 'verification'), n('TC-2', 'verification'), n('TC-3', 'verification'),
    n('C-1', 'code'), n('P-1', 'page'), n('D-1', 'decision'),
    n('U-1', 'person'), n('SR-9', 'requirement', { asil: 'D' }),
  ],
  edges: [
    e('SAF-1', 'C-1', 'touches'), e('C-1', 'SR-1', 'implements'), e('SAF-1', 'SR-2', 'implements'),
    e('SR-1', 'TC-1', 'verifies'), e('SR-1', 'TC-2', 'verifies'), e('SR-2', 'TC-3', 'verifies'),
    e('SAF-1', 'P-1', 'documents'), e('SAF-1', 'D-1', 'decided'), e('SAF-1', 'U-1', 'author'),
    e('U-1', 'SR-9', 'owns'),
  ],
};

export async function analysisFrom(raw = RAW, tracedFor = 'bob'): Promise<Analysis> {
  const t = buildTrace('SAF-1', raw);
  const items = draftItems(t.nodes, t.edges).map(i => ({ ...i }));
  const coverage = summarise(t.nodes, []);
  const base = { changeKey: 'SAF-1', nodes: t.nodes, edges: t.edges, items, coverage };
  return {
    ...base, tracedAt: '2026-12-21T10:00:00Z', tracedFor, asilMax: asilMaxOf(t.nodes),
    independenceRequired: 'I3', eligibleSigners: [], snapshotHash: await snapshotHash(base), view: 'TWG',
  };
}

/** Small deterministic PRNG so shuffles are reproducible. */
export function rng(seed: number) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }
export function shuffle<T>(a: T[], r: () => number): T[] { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j]!, o[i]!]; } return o; }
