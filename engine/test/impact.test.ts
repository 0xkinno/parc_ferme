import { describe, it, expect } from 'vitest';
import { draftItems, asilMaxOf, maxAsil, everyItemDecided, reverifyList } from '../src/impact';
import { buildTrace } from '../src/trace';
import { DEFAULT_POLICY } from '../src/model';
import { RAW, n, e } from './fixtures';
import { tagsFor, releaseEffect } from '../src/regulation';

const t = buildTrace('SAF-1', RAW);

describe('impact rules', () => {
  const items = draftItems(t.nodes, t.edges);
  const of = (id: string) => items.find(i => i.nodeId === id)!;
  it('tests of an ASIL D requirement within 2 hops are REVERIFY', () => {
    expect(of('TC-1').impact).toBe('REVERIFY'); expect(of('TC-2').impact).toBe('REVERIFY');
  });
  it('tests of a low ASIL requirement are REVIEW', () => expect(of('TC-3').impact).toBe('REVIEW'));
  it('does not mark REVERIFY without a code or component change', () => {
    const raw = { nodes: RAW.nodes.filter(x => x.id !== 'C-1'), edges: RAW.edges.filter(x => x.from !== 'C-1' && x.to !== 'C-1') };
    const tt = buildTrace('SAF-1', { nodes: raw.nodes, edges: [...raw.edges, e('SAF-1', 'SR-1', 'implements')] });
    expect(draftItems(tt.nodes, tt.edges).some(i => i.impact === 'REVERIFY')).toBe(false);
  });
  it('a person decision wins and keeps its reason', () => {
    const p = draftItems(t.nodes, t.edges, DEFAULT_POLICY, { 'TC-1': { impact: 'NOT_AFFECTED', reason: 'Different brand', decidedBy: 'bob' } });
    expect(p.find(i => i.nodeId === 'TC-1')).toMatchObject({ impact: 'NOT_AFFECTED', reason: 'Different brand', decidedBy: 'bob' });
  });
  it('people and the change are not items', () => {
    expect(items.some(i => i.nodeId === 'U-1' || i.nodeId === 'SAF-1')).toBe(false);
  });
  it('hidden nodes carry a hidden reason', () => {
    const nodes = [...t.nodes, n('hidden:page:1', 'page', { visibility: 'HIDDEN_FROM_YOU', key: undefined, title: undefined, hop: 1 })];
    expect(draftItems(nodes, t.edges).find(i => i.nodeId === 'hidden:page:1')!.reason).toMatch(/Hidden/);
  });
  it('asil max ignores hidden nodes and defaults to QM', () => {
    expect(asilMaxOf(t.nodes)).toBe('D');
    expect(asilMaxOf([])).toBe('QM');
    expect(asilMaxOf([n('h', 'requirement', { asil: 'D', visibility: 'HIDDEN_FROM_YOU' })])).toBe('QM');
    expect(maxAsil(['A', 'C', 'B'])).toBe('C');
  });
  it('everyItemDecided needs a reason on each item', () => {
    expect(everyItemDecided({ nodes: t.nodes, items })).toBe(true);
    expect(everyItemDecided({ nodes: t.nodes, items: items.slice(1) })).toBe(false);
    expect(everyItemDecided({ nodes: t.nodes, items: items.map(i => ({ ...i, reason: ' ' })) })).toBe(false);
  });
  it('lists REVERIFY nodes', () => expect(reverifyList({ nodes: t.nodes, items }).map(x => x.id).sort()).toEqual(['SR-1', 'TC-1', 'TC-2'].filter(i => items.find(x => x.nodeId === i)!.impact === 'REVERIFY').sort()));
});

describe('regulation tags', () => {
  const policy = { ...DEFAULT_POLICY, componentTags: { steering: ['UN R79'], brakes: ['UN R13H'] } };
  it('tags components from policy', () => expect(tagsFor({ key: 'steering' }, policy)).toEqual(['UN R79']));
  it('gives no tag to others', () => expect(tagsFor({ key: 'body' }, policy)).toEqual([]));
  it('summarises a release by tag and flags unsigned changes', () => {
    const rows = releaseEffect([
      { key: 'SAF-2', state: 'SIGNED', components: ['steering'] },
      { key: 'SAF-3', state: 'UNSIGNED', components: ['steering', 'brakes'] },
      { key: 'SAF-4', state: 'STALE', components: ['body'] },
    ], policy);
    expect(rows).toEqual([
      { tag: 'UN R13H', changes: ['SAF-3'], unsigned: ['SAF-3'] },
      { tag: 'UN R79', changes: ['SAF-2', 'SAF-3'], unsigned: ['SAF-3'] },
    ]);
  });
});
