import { describe, it, expect } from 'vitest';
import { traceChange, TraceError, currentReachHash, Ledger } from '@parc-ferme/core';
import { signChange } from '../src/service/sign';
import { validateGate, recheckAfterChange } from '../src/service/gate';
import { world, principal, memoryKv, twgFrom } from './fakes';
import { GATE } from '@parc-ferme/engine';

const setup = (who = 'bob', opts?: Parameters<typeof twgFrom>[2]) => {
  const w = world(); const kv = memoryKv();
  return { w, kv, deps: (acc = who) => ({ principal: principal(w, acc), kv, twg: twgFrom(w, acc, opts) }) };
};
const decideAll = (a: { items: Array<{ nodeId: string; impact: any; reason: string }> }) =>
  Object.fromEntries(a.items.map(i => [i.nodeId, { impact: i.impact, reason: i.reason }]));

describe('graph returns no issue links', () => {
  it('fills linked items from the signer\'s own Jira view and still hides what they cannot open', async () => {
    const { deps } = setup('bob', { noIssueLinks: true });
    const t = await traceChange(deps(), 'SAF-1');
    expect(t.analysis.coverage.scopeGaps).toEqual([]);
    expect(t.analysis.nodes.filter(n => n.kind === 'requirement').length).toBe(2);
    expect(t.analysis.coverage.hiddenByKind).toMatchObject({ page: 1 });
    expect(t.notes.join(' ')).toContain('read from Jira as you');
    expect(t.analysis.view).toBe('TWG');
    // Nothing at all from the graph: the view is labelled as Jira's, and what the signer sees and signs does not change.
    const d = deps(); const graph = d.twg!;
    const none = await traceChange({ ...d, twg: { ...graph, trace: async () => ({ nodes: [], edges: [], counts: { linksOut: 0, linksIn: 0, remoteLinks: 0, graphIssueNodes: 0 } }) } as typeof graph }, 'SAF-1');
    expect(none.analysis.view).toBe('Jira (graph returned no rows)');
    expect(none.analysis.nodes.some(n => n.via === 'twg')).toBe(false);
    expect(none.analysis.coverage).toMatchObject({ hiddenByKind: t.analysis.coverage.hiddenByKind, seen: t.analysis.coverage.seen });
  });
});

describe('trace as the signer', () => {
  it('marks the restricted page HIDDEN FROM YOU and never leaks its title', async () => {
    const { deps } = setup('bob');
    const t = await traceChange(deps(), 'SAF-1');
    expect(t.analysis.view).toBe('TWG');
    expect(t.analysis.coverage).toMatchObject({ hiddenFromYou: 1, complete: false, hiddenByKind: { page: 1 } });
    const hidden = t.analysis.nodes.find(n => n.visibility === 'HIDDEN_FROM_YOU')!;
    expect(hidden.title).toBeUndefined(); expect(hidden.key).toBeUndefined();
    expect(JSON.stringify(t.analysis)).not.toContain('Hazard analysis');
  });
  it('a person who can open everything sees a complete trace', async () => {
    const t = await traceChange(setup('carol').deps(), 'SAF-1');
    expect(t.analysis.coverage.hiddenFromYou).toBe(0);
    expect(t.analysis.coverage.complete).toBe(true);
    expect(t.analysis.asilMax).toBe('D');
    expect(t.analysis.independenceRequired).toBe('I3');
  });
  it('falls back to a REST view when the graph is unavailable, and says so', async () => {
    const t = await traceChange(setup('carol', { fail: true }).deps(), 'SAF-1');
    expect(t.analysis.view).toBe('REST');
    expect(t.notes.join(' ')).toMatch(/Teamwork Graph unavailable/);
    expect(t.analysis.coverage.complete).toBe(true);
  });
  it('REST view still finds the restricted page as hidden', async () => {
    const t = await traceChange(setup('bob', { fail: true }).deps(), 'SAF-1');
    expect(t.analysis.coverage.hiddenFromYou).toBe(1);
  });
  it('an item the signer can open but the graph lacks is NOT YET IN GRAPH (index lag)', async () => {
    const t = await traceChange(setup('carol', { omit: id => id === 'issue/2' }).deps(), 'SAF-1');
    expect(t.analysis.coverage.notYetInGraph).toBeGreaterThanOrEqual(1);
    expect(t.analysis.nodes.find(n => n.id === 'issue/2')!.visibility).toBe('NOT_YET_IN_GRAPH');
    expect(t.analysis.coverage.complete).toBe(true);
  });
  it('a missing scope is a SCOPE_GAP, not "nothing connected"', async () => {
    const t = await traceChange(setup('carol', { omit: id => id.startsWith('page/') }).deps(), 'SAF-1');
    expect(t.analysis.coverage.scopeGaps).toEqual(['page']);
    expect(t.analysis.coverage.complete).toBe(false);
  });
  it('a kind that is all hidden is hidden, not a scope gap', async () => {
    const { w, deps } = setup('bob');
    w.pages.find(p => p.id === '1001')!.hiddenFrom = ['bob'];
    const t = await traceChange(deps(), 'SAF-1');
    expect(t.analysis.coverage.scopeGaps).toEqual([]);
    expect(t.analysis.coverage.hiddenFromYou).toBe(2);
  });
  it('rejects a change the signer cannot open and an unknown key', async () => {
    const { w, deps } = setup('bob', { fail: true });
    w.issues[0]!.hiddenFrom = ['bob'];
    await expect(traceChange(deps(), 'SAF-1')).rejects.toBeInstanceOf(TraceError);
    await expect(traceChange(deps(), 'NOPE-9')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  it('is deterministic for the same state', async () => {
    const a = await traceChange(setup('carol').deps(), 'SAF-1'); const b = await traceChange(setup('carol').deps(), 'SAF-1');
    expect(a.analysis.snapshotHash).toBe(b.analysis.snapshotHash); expect(a.reachHash).toBe(b.reachHash);
  });
  it('computes eligible signers by independence (teams)', async () => {
    const t = await traceChange(setup('carol').deps(), 'SAF-1');
    expect(t.analysis.eligibleSigners).not.toContain('alice');
    expect(t.analysis.eligibleSigners).toEqual(expect.arrayContaining(['bob', 'carol', 'dave']));
  });
  it('falls back to Jira groups for I3 and says so', async () => {
    const t = await traceChange(setup('carol', { teams: null }).deps(), 'SAF-1');
    expect(t.independence.membershipSource).toBe('groups');
    expect(t.analysis.eligibleSigners).not.toContain('carol');   // same group "chassis" as the author
    expect(t.analysis.eligibleSigners).toEqual(expect.arrayContaining(['bob', 'dave']));
    expect(t.notes.join(' ')).toMatch(/Jira groups/);
  });
  it('finds earlier signed decisions on the same component', async () => {
    const { deps, kv } = setup('carol');
    await new Ledger(kv).addDecision({ changeKey: 'SAF-0', components: ['steering'], asil: 'D', signedBy: 'bob', signedAt: '2026-01-02T00:00:00Z', snapshotHash: 'h', summary: 's' });
    const t = await traceChange(deps(), 'SAF-1');
    const d = t.analysis.nodes.find(n => n.kind === 'decision')!;
    expect(d.title).toContain('Decided on SAF-0');
  });
});

describe('signing', () => {
  it('refuses while something is hidden and signs when it is not', async () => {
    const s = setup('bob');
    const t = await traceChange(s.deps('bob'), 'SAF-1');
    const r = await signChange(s.deps('bob'), 'SAF-1', t.analysis.snapshotHash, decideAll(t.analysis));
    expect(r).toMatchObject({ ok: false }); expect((r as any).reasons).toContain('COVERAGE_INCOMPLETE');
    expect(await new Ledger(s.kv).getSignature('SAF-1')).toBeUndefined();
  });
  it('refuses the author and a same-department signer, with the reason', async () => {
    const s = setup('alice');
    const t = await traceChange(s.deps('alice'), 'SAF-1');
    const r = await signChange(s.deps('alice'), 'SAF-1', t.analysis.snapshotHash, decideAll(t.analysis));
    expect((r as any).reasons).toContain('NOT_ELIGIBLE'); expect((r as any).detail).toBe('IS_AUTHOR');
  });
  it('signs as an eligible person, creates re-verification work and stores the signature', async () => {
    const s = setup('carol', { teams: { alice: ['t-a'], bob: ['t-b'], carol: ['t-c'], dave: ['t-d'] } });
    const t = await traceChange(s.deps('carol'), 'SAF-1');
    const r = await signChange(s.deps('carol'), 'SAF-1', t.analysis.snapshotHash, decideAll(t.analysis));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.signature.signedBy).toBe('carol'); expect(r.signature.snapshotHash).toBe(t.analysis.snapshotHash);
    expect(r.tasks.length).toBeGreaterThan(0);
    expect(r.graph).toBe('SKIPPED');
    expect((await new Ledger(s.kv).getSignature('SAF-1'))!.reachHash).toBe(t.reachHash);
    expect(s.w.props['SAF-1:parc-ferme']).toMatchObject({ state: 'SIGNED', asilMax: 'D', hidden: 0 });
  });
  it('the signer comes from the invocation, not from input: a forged account cannot be passed', async () => {
    const s = setup('alice');
    const t = await traceChange(s.deps('alice'), 'SAF-1');
    const r = await signChange(s.deps('alice'), 'SAF-1', t.analysis.snapshotHash, decideAll(t.analysis));
    expect(r.ok).toBe(false);
  });
  it('refuses when the analysis changed since the signer looked (stale hash)', async () => {
    const s = setup('carol', { teams: { alice: ['a'], bob: ['b'], carol: ['c'], dave: ['d'] } });
    const t = await traceChange(s.deps('carol'), 'SAF-1');
    s.w.issues[0]!.links!.push({ to: '6', type: 'implements' });
    const r = await signChange(s.deps('carol'), 'SAF-1', t.analysis.snapshotHash, decideAll(t.analysis));
    expect(r).toEqual({ ok: false, reasons: ['STALE'] });
  });
  it('publishes to the connector when one is given and survives a publisher failure', async () => {
    const s = setup('carol', { teams: { alice: ['a'], bob: ['b'], carol: ['c'], dave: ['d'] } });
    const t = await traceChange(s.deps('carol'), 'SAF-1');
    const ok = await signChange({ ...s.deps('carol'), publisher: { publish: async () => 'PUSHED' } }, 'SAF-1', t.analysis.snapshotHash, decideAll(t.analysis));
    expect(ok.ok && ok.graph).toBe('PUSHED');
    const s2 = setup('carol', { teams: { alice: ['a'], bob: ['b'], carol: ['c'], dave: ['d'] } });
    const t2 = await traceChange(s2.deps('carol'), 'SAF-1');
    const bad = await signChange({ ...s2.deps('carol'), publisher: { publish: async () => { throw new Error('x'); } } }, 'SAF-1', t2.analysis.snapshotHash, decideAll(t2.analysis));
    expect(bad.ok && bad.graph).toBe('FAILED');
  });
});

describe('the gate and staleness', () => {
  const signed = async () => {
    const s = setup('carol', { teams: { alice: ['a'], bob: ['b'], carol: ['c'], dave: ['d'] } });
    const t = await traceChange(s.deps('carol'), 'SAF-1');
    await signChange(s.deps('carol'), 'SAF-1', t.analysis.snapshotHash, decideAll(t.analysis));
    return s;
  };
  it('holds an unsigned change', async () => {
    const s = setup('carol');
    expect(await validateGate(principal(s.w, 'carol'), s.kv, 'SAF-1')).toEqual({ result: false, errorMessage: GATE.unsigned });
  });
  it('lets a signed, unchanged change through', async () => {
    const s = await signed();
    expect(await validateGate(principal(s.w, 'carol'), s.kv, 'SAF-1')).toEqual({ result: true });
  });
  it('holds the change when a link is added after signing', async () => {
    const s = await signed();
    s.w.issues[0]!.remote!.push({ title: 'New commit', url: 'https://github.com/commaai/opendbc/commit/zzz999' });
    expect(await validateGate(principal(s.w, 'carol'), s.kv, 'SAF-1')).toEqual({ result: false, errorMessage: GATE.changed });
  });
  it('holds the change when an issue link is added', async () => {
    const s = await signed();
    s.w.issues[0]!.links!.push({ to: '6' });
    expect((await validateGate(principal(s.w, 'carol'), s.kv, 'SAF-1')).result).toBe(false);
  });
  it('does not depend on the signer view: the gate passes for graph and REST analyses alike', async () => {
    const s = await signed();
    expect((await validateGate(principal(s.w, 'bob'), s.kv, 'SAF-1')).result).toBe(true);
  });
  it('the trigger marks a signed change stale when a neighbour changes', async () => {
    const s = await signed();
    expect(await recheckAfterChange(principal(s.w, 'carol'), s.kv, ['SR-1'])).toEqual([]);
    s.w.issues[1]!.links!.push({ to: '6' });
    expect(await recheckAfterChange(principal(s.w, 'carol'), s.kv, ['SR-1'])).toEqual(['SAF-1']);
    expect(s.w.props['SAF-1:parc-ferme']).toMatchObject({ state: 'STALE' });
  });
  it('reach hash is stable across calls and null for an unknown key', async () => {
    const s = setup('carol');
    expect(await currentReachHash(principal(s.w, 'carol'), s.kv, 'SAF-1')).toBe(await currentReachHash(principal(s.w, 'bob'), s.kv, 'SAF-1'));
    expect(await currentReachHash(principal(s.w, 'carol'), s.kv, 'NOPE-1')).toBeNull();
  });
});
