import { describe, it, expect } from 'vitest';
import { buildTrace } from '../src/trace';
import { DEFAULT_POLICY } from '../src/model';
import { RAW, n, e, rng, shuffle } from './fixtures';

describe('trace', () => {
  it('walks from the change and stops at people', () => {
    const t = buildTrace('SAF-1', RAW);
    const ids = t.nodes.map(x => x.id);
    expect(ids).toContain('TC-1');
    expect(ids).toContain('U-1');
    expect(ids).not.toContain('SR-9');      // beyond a person, never followed
  });
  it('assigns hops and orders by hop, kind, key', () => {
    const t = buildTrace('SAF-1', RAW);
    expect(t.nodes[0]!.id).toBe('SAF-1');
    expect(t.nodes.find(x => x.id === 'TC-1')!.hop).toBe(3);
    for (let i = 1; i < t.nodes.length; i++) expect(t.nodes[i - 1]!.hop).toBeLessThanOrEqual(t.nodes[i]!.hop);
  });
  it('respects the hop limit', () => {
    const t = buildTrace('SAF-1', RAW, { ...DEFAULT_POLICY, hopLimit: 1 });
    expect(t.nodes.every(x => x.hop <= 1)).toBe(true);
    expect(t.nodes.map(x => x.id)).not.toContain('TC-1');
  });
  it('respects the node limit and reports truncation', () => {
    const t = buildTrace('SAF-1', RAW, { ...DEFAULT_POLICY, nodeLimit: 4 });
    expect(t.nodes.length).toBe(4);
    expect(t.truncated).toBe(true);
  });
  it('dedupes nodes and edges', () => {
    const raw = { nodes: [...RAW.nodes, RAW.nodes[1]!], edges: [...RAW.edges, RAW.edges[0]!] };
    const t = buildTrace('SAF-1', raw);
    expect(new Set(t.nodes.map(x => x.id)).size).toBe(t.nodes.length);
    expect(t.edges.length).toBe(RAW.edges.filter(x => x.from !== 'U-1' || x.to !== 'SR-9').length);
  });
  it('is independent of input order (property, 200 shuffles)', () => {
    const base = JSON.stringify(buildTrace('SAF-1', RAW));
    const r = rng(7);
    for (let i = 0; i < 200; i++) {
      const t = buildTrace('SAF-1', { nodes: shuffle(RAW.nodes, r), edges: shuffle(RAW.edges, r) });
      expect(JSON.stringify(t)).toBe(base);
    }
  });
  it('returns empty when the change is unknown', () => {
    expect(buildTrace('NOPE-1', RAW).nodes).toEqual([]);
  });
  it('does not follow edges to unknown nodes', () => {
    const t = buildTrace('SAF-1', { nodes: [n('SAF-1', 'change')], edges: [e('SAF-1', 'GHOST')] });
    expect(t.nodes.length).toBe(1);
    expect(t.edges.length).toBe(0);
  });
});
