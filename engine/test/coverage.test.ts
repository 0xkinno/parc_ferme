import { describe, it, expect } from 'vitest';
import { reconcile, mergeCoverage, summarise, opaque, type ReachNode } from '../src/coverage';
import { n, e } from './fixtures';
import type { NodeKind } from '../src/model';
import { coverageSentence, hiddenSentence } from '../src/copy';

describe('reconcile (id level)', () => {
  const reach = new Map<string, NodeKind>([['a', 'page'], ['b', 'page'], ['c', 'verification']]);
  it('hidden when the signer cannot open it', () => {
    const r = reconcile(new Set(['a']), reach, id => id !== 'b', new Set());
    expect(r.hidden).toEqual(['b']); expect(r.lag).toEqual(['c']); expect(r.complete).toBe(false);
  });
  it('a kind with zero graph results is a scope gap, not hidden', () => {
    const r = reconcile(new Set(), reach, () => false, new Set<NodeKind>(['page']));
    expect(r.scopeGaps).toEqual(['page']);
    expect(r.hidden).toEqual(['c']);
  });
  it('complete only when nothing hidden and no gap', () => {
    expect(reconcile(new Set(['a', 'b', 'c']), reach, () => true, new Set()).complete).toBe(true);
    expect(reconcile(new Set(['a', 'b']), reach, () => true, new Set()).complete).toBe(true);  // lag is not hidden
  });
  it('no gap is reported for a kind the app does not reach', () => {
    expect(reconcile(new Set(['a', 'b', 'c']), reach, () => true, new Set<NodeKind>(['code'])).scopeGaps).toEqual([]);
  });
});

describe('mergeCoverage', () => {
  const signerNodes = [n('SAF-1', 'change'), n('P-1', 'page', { hop: 1 })];
  const appReach: ReachNode[] = [
    { id: 'SAF-1', kind: 'change', hop: 0 }, { id: 'P-1', kind: 'page', hop: 1 },
    { id: 'P-SECRET', kind: 'page', key: 'P-SECRET', title: 'Hazard analysis', hop: 1 },
    { id: 'TC-9', kind: 'verification', key: 'TC-9', title: 'New test', hop: 1 },
  ];
  const run = (open: (id: string) => boolean, zero = new Set<NodeKind>()) => mergeCoverage({
    signerNodes, signerEdges: [e('SAF-1', 'P-1')], appReach,
    appEdges: [e('SAF-1', 'P-SECRET'), e('SAF-1', 'TC-9')], signerCanOpen: open, kindsWithZeroFromGraph: zero,
  });
  it('hides what the signer cannot open and never leaks its title or key', () => {
    const r = run(id => id === 'TC-9');
    const hidden = r.nodes.find(x => x.visibility === 'HIDDEN_FROM_YOU')!;
    expect(hidden.title).toBeUndefined(); expect(hidden.key).toBeUndefined();
    expect(hidden.id).toBe(`hidden:page:${opaque('P-SECRET')}`);
    expect(JSON.stringify(r)).not.toContain('Hazard analysis');
    expect(JSON.stringify(r)).not.toContain('P-SECRET');
    expect(r.coverage).toMatchObject({ seen: 1, hiddenFromYou: 1, notYetInGraph: 1, complete: false });
    expect(r.coverage.hiddenByKind).toEqual({ page: 1 });
  });
  it('marks openable items as not yet in graph', () => {
    const r = run(() => true);
    expect(r.nodes.find(x => x.id === 'TC-9')!.visibility).toBe('NOT_YET_IN_GRAPH');
    expect(r.coverage.complete).toBe(true);
  });
  it('rewrites edges to hidden nodes to the opaque id', () => {
    const r = run(id => id === 'TC-9');
    expect(r.edges.some(x => x.to.startsWith('hidden:page:'))).toBe(true);
  });
  it('reports a scope gap for a kind the graph returned nothing of', () => {
    const r = run(() => true, new Set<NodeKind>(['verification']));
    expect(r.coverage.scopeGaps).toEqual(['verification']);
    expect(r.coverage.complete).toBe(false);
  });
  it('an empty graph answer is not read as nothing connected', () => {
    const r = mergeCoverage({ signerNodes: [n('SAF-1', 'change')], signerEdges: [], appReach, appEdges: [], signerCanOpen: () => false, kindsWithZeroFromGraph: new Set() });
    expect(r.coverage.hiddenFromYou).toBe(3);
  });
});

describe('summarise and copy', () => {
  it('counts and phrases', () => {
    const c = summarise([n('x', 'change'), n('a', 'page'), n('b', 'page', { visibility: 'HIDDEN_FROM_YOU' })], []);
    expect(coverageSentence(c)).toBe('You can see 1 of 2 connected items.');
    expect(hiddenSentence(c)).toContain('1 connected item is hidden from you (1 page)');
  });
  it('is silent when nothing is hidden', () => {
    expect(hiddenSentence(summarise([n('a', 'page')], []))).toBe('');
  });
  it('opaque ids are stable and distinct', () => {
    expect(opaque('x')).toBe(opaque('x')); expect(opaque('x')).not.toBe(opaque('y'));
  });
});
