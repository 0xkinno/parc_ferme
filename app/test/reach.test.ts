import { describe, it, expect } from 'vitest';
import { reachFrom, getIssues, getIssue, getPageTitle, Ledger } from '@parc-ferme/core';
import { DEFAULT_POLICY } from '@parc-ferme/engine';
import { world, httpFor, memoryKv } from './fakes';

const apisFor = (w: ReturnType<typeof world>, who: 'app' | string) => ({ jira: httpFor(w, who), confluence: httpFor(w, who) });

describe('reach from the change', () => {
  it('finds requirements, tests, pages, code and the component, with the hop of each', async () => {
    const r = (await reachFrom(apisFor(world(), 'app'), 'SAF-1'))!;
    const kinds = (k: string) => r.nodes.filter(n => n.kind === k).length;
    expect(kinds('requirement')).toBe(2);
    expect(kinds('verification')).toBe(3);
    expect(kinds('page')).toBe(2);
    expect(kinds('code')).toBe(1);
    expect(r.nodes.find(n => n.key === 'TC-3')!.hop).toBe(2);
    expect(r.components).toContain('steering');
  });
  it('returns null for a change that does not exist', async () => {
    expect(await reachFrom(apisFor(world(), 'app'), 'NOPE-9')).toBeNull();
  });
  it('is deterministic: two runs give the same nodes and edges in the same order', async () => {
    const a = (await reachFrom(apisFor(world(), 'app'), 'SAF-1'))!, b = (await reachFrom(apisFor(world(), 'app'), 'SAF-1'))!;
    expect(JSON.stringify(a.nodes)).toBe(JSON.stringify(b.nodes));
    expect(JSON.stringify(a.edges)).toBe(JSON.stringify(b.edges));
  });
  it('a person without access to a page does not reach it, the app does', async () => {
    const w = world();
    const bob = (await reachFrom(apisFor(w, 'bob'), 'SAF-1'))!, app = (await reachFrom(apisFor(w, 'app'), 'SAF-1'))!;
    expect(app.nodes.some(n => n.id === 'page/1002')).toBe(true);
    expect(bob.nodes.some(n => n.id === 'page/1002')).toBe(false);
  });
  it('stops at the hop limit', async () => {
    const r = (await reachFrom(apisFor(world(), 'app'), 'SAF-1', { ...DEFAULT_POLICY, hopLimit: 1 }))!;
    expect(r.nodes.some(n => n.key === 'TC-1')).toBe(false);
    expect(r.nodes.some(n => n.key === 'SR-1')).toBe(true);
  });
  it('leaves out re-verification tasks the app created itself', async () => {
    const w = world();
    w.issues.push({ id: '9', key: 'RV-1', summary: 'Re-verify', type: 'Task', labels: ['pf-reverify'] });
    w.issues.find(i => i.key === 'SAF-1')!.links!.push({ to: '9', type: 'relates' });
    const r = (await reachFrom(apisFor(w, 'app'), 'SAF-1'))!;
    expect(r.nodes.some(n => n.key === 'RV-1')).toBe(false);
  });
  it('shares one remote-link cache between callers so the second pass makes fewer calls', async () => {
    const w = world(); const cache = new Map();
    const shared = { cache, apis: apisFor(w, 'app') };
    await reachFrom(apisFor(w, 'app'), 'SAF-1', DEFAULT_POLICY, shared);
    const before = w.calls.length;
    await reachFrom(apisFor(w, 'bob'), 'SAF-1', DEFAULT_POLICY, shared);
    const remoteCalls = w.calls.slice(before).filter(c => /remotelink/.test(c.path)).length;
    expect(remoteCalls).toBe(0);
  });
});

describe('issue and page reads', () => {
  it('reads many issues in one batch and marks missing ones null', async () => {
    const m = await getIssues(apisFor(world(), 'app'), ['1', '2', '4040']);
    expect(m.get('1')?.key).toBe('SAF-1');
    expect(m.get('4040')).toBeNull();
  });
  it('returns nothing for an empty list without calling Jira', async () => {
    const w = world(); expect((await getIssues(apisFor(w, 'app'), [])).size).toBe(0);
    expect(w.calls.length).toBe(0);
  });
  it('reads an issue by key and by id', async () => {
    const a = apisFor(world(), 'app');
    expect((await getIssue(a, 'SAF-1'))?.id).toBe('1');
    expect((await getIssue(a, '1'))?.key).toBe('SAF-1');
  });
  it('page titles are visible to the app and refused to a person who cannot open the page', async () => {
    const w = world();
    expect(await getPageTitle(apisFor(w, 'app'), '1002')).toMatch(/Hazard/);
    expect(await getPageTitle(apisFor(w, 'bob'), '1002')).toBeNull();
  });
});

describe('ledger', () => {
  const sig = (key: string) => ({ changeKey: key, signer: 's', signedAt: 't', snapshotHash: 'h', reachHash: 'r', decisions: {}, independence: 'I1' as const, state: 'SIGNED' as const }) as any;
  it('saves and clears a signature', async () => {
    const l = new Ledger(memoryKv());
    await l.saveSignature(sig('SAF-1'));
    expect((await l.getSignature('SAF-1'))?.snapshotHash).toBe('h');
    await l.clearSignature('SAF-1');
    expect(await l.getSignature('SAF-1')).toBeFalsy();
  });
  it('keeps signatures of different changes apart', async () => {
    const l = new Ledger(memoryKv());
    await l.saveSignature(sig('A-1')); await l.saveSignature({ ...sig('B-1'), snapshotHash: 'other' });
    expect((await l.getSignature('A-1'))?.snapshotHash).toBe('h');
    expect((await l.getSignature('B-1'))?.snapshotHash).toBe('other');
  });
});
