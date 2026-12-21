import { describe, expect, it } from 'vitest';
import { DEFAULT_POLICY, buildTrace, mergeCoverage, snapshotHash } from '@parc-ferme/engine';
import rec from '../src/recorded.json';

const HIDDEN = 'page/3178501';

function run(visible: (id: string) => boolean) {
  const changeId = rec.nodes.find(n => n.key === rec.changeKey)!.id;
  const raw = rec.nodes.filter(n => visible(n.id)).map(n => ({ ...n, via: 'jira', visibility: 'SEEN' })) as any[];
  const ids = new Set(raw.map(n => n.id));
  const edges = rec.edges.filter(e => ids.has(e.from) && ids.has(e.to)).map(e => ({ ...e, via: 'jira' })) as any[];
  const signer = buildTrace(changeId, { nodes: raw, edges }, DEFAULT_POLICY);
  const appReach = rec.nodes.filter(n => n.kind !== 'component').map(n => ({ id: n.id, kind: n.kind, key: n.key, title: n.title, asil: n.asil, hop: n.hop })) as any[];
  const appEdges = rec.edges.map(e => ({ ...e, via: 'jira' })) as any[];
  const m = mergeCoverage({ signerNodes: signer.nodes, signerEdges: signer.edges, appReach, appEdges, signerCanOpen: visible, kindsWithZeroFromGraph: new Set() });
  const t = buildTrace(changeId, { nodes: m.nodes, edges: m.edges }, DEFAULT_POLICY);
  return { t, coverage: m.coverage };
}

describe('recorded replay data', () => {
  it('carries no account ids or emails', () => {
    expect(JSON.stringify(rec)).not.toMatch(/712020:|@[a-z0-9-]+\.[a-z]{2,}/i);
  });
  it('the owner sees everything and a second member sees one page hidden', () => {
    expect(HIDDEN).toBeTruthy();
    const owner = run(() => true);
    const second = run(id => id !== HIDDEN);
    expect(owner.coverage.complete).toBe(true);
    expect(second.coverage.complete).toBe(false);
    expect(second.coverage.hiddenFromYou).toBe(1);
  });
  it('the snapshot hash is stable and differs between the two views', async () => {
    const h = async (v: ReturnType<typeof run>) => snapshotHash({ changeKey: rec.changeKey, nodes: v.t.nodes, edges: v.t.edges, items: [], coverage: v.coverage });
    const a = await h(run(() => true)), b = await h(run(() => true)), c = await h(run(id => id !== HIDDEN));
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(c).not.toBe(a);
  });
});
