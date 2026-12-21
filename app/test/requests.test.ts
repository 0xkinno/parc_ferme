import { describe, it, expect } from 'vitest';
import { traceChange, Ledger } from '@parc-ferme/core';
import { verifyBundle, grantSeal } from '@parc-ferme/engine';
import { world, principal, memoryKv, twgFrom } from './fakes';
import { createRequest, approveRequest, hiddenPages, listRequests, cosignCandidates } from '../src/service/requests';
import { signChange } from '../src/service/sign';
import { actRequests } from '../src/service/actions';

const setup = () => {
  const w = world(); w.admins = ['alice'];
  w.pages.find(p => p.id === '1002')!.readers = ['alice', 'carol', 'dave', 'app-account'];
  const kv = memoryKv();
  const deps = (who: string) => ({ principal: principal(w, who), kv, twg: twgFrom(w, who) });
  return { w, kv, deps };
};
const decideAll = (a: { items: Array<{ nodeId: string; impact: any; reason: string }> }) => Object.fromEntries(a.items.map(i => [i.nodeId, { impact: i.impact, reason: i.reason }]));

describe('access requests', () => {
  it('finds the hidden page ids and nothing else', async () => {
    const { deps } = setup();
    const h = await hiddenPages(deps('bob'), 'SAF-1');
    expect(h.pageIds).toEqual(['1002']);
  });
  it('a request says how many items, never what they are called', async () => {
    const { w, deps, kv } = setup();
    const h = await hiddenPages(deps('bob'), 'SAF-1');
    await createRequest(deps('bob').principal, kv, { changeKey: 'SAF-1', pageIds: h.pageIds, requester: 'bob', requesterName: 'Bob' });
    const made = w.calls.filter(c => c.method === 'POST' && c.path === '/rest/api/3/issue');
    expect(made.length).toBe(1);
    const text = JSON.stringify(made[0]!.body);
    expect(text).toContain('1 Confluence page'); expect(text).not.toMatch(/Hazard|lateral/i);
    expect((made[0]!.body as any).fields.labels).toContain('pf-access-request');
  });
  it('asking twice returns the open request instead of filing another', async () => {
    const { w, deps, kv } = setup();
    const a = await createRequest(deps('bob').principal, kv, { changeKey: 'SAF-1', pageIds: ['1002'], requester: 'bob' });
    const b = await createRequest(deps('bob').principal, kv, { changeKey: 'SAF-1', pageIds: ['1002'], requester: 'bob' });
    expect(b.existing).toBe(true); expect(b.key).toBe(a.key);
    expect(w.calls.filter(c => c.method === 'POST' && c.path === '/rest/api/3/issue').length).toBe(1);
  });
  it('a person who is not an admin cannot approve', async () => {
    const { deps, kv } = setup();
    const r = await createRequest(deps('bob').principal, kv, { changeKey: 'SAF-1', pageIds: ['1002'], requester: 'bob' });
    const res = await approveRequest(deps('carol'), r.key);
    expect(res.ok).toBe(false); if (!res.ok) expect(res.error).toBe('NOT_ALLOWED');
  });
  it('approval adds exactly the requester, and the next trace sees everything', async () => {
    const { w, deps, kv } = setup();
    const before = await traceChange(deps('bob'), 'SAF-1');
    expect(before.analysis.coverage.hiddenFromYou).toBe(1);
    const r = await createRequest(deps('bob').principal, kv, { changeKey: 'SAF-1', pageIds: ['1002'], requester: 'bob' });
    const res = await approveRequest(deps('alice'), r.key, 'Alice');
    expect(res.ok).toBe(true);
    expect(w.pages.find(p => p.id === '1002')!.readers!.sort()).toEqual(['alice', 'app-account', 'bob', 'carol', 'dave']);
    const after = await traceChange(deps('bob'), 'SAF-1');
    expect(after.analysis.coverage.complete).toBe(true);
    expect(after.analysis.snapshotHash).not.toBe(before.analysis.snapshotHash);
    expect(w.comments?.some(c => c.key === r.key)).toBe(true);
  });
  it('approving twice is refused and records nothing new', async () => {
    const { deps, kv } = setup();
    const r = await createRequest(deps('bob').principal, kv, { changeKey: 'SAF-1', pageIds: ['1002'], requester: 'bob' });
    await approveRequest(deps('alice'), r.key);
    const again = await approveRequest(deps('alice'), r.key);
    expect(again.ok).toBe(false);
    expect((await new Ledger(kv).grants('SAF-1')).length).toBe(1);
  });
  it('an unknown request is not found', async () => {
    const { deps } = setup();
    const res = await approveRequest(deps('alice'), 'NOPE-1'); expect(res.ok).toBe(false);
  });
  it('the signature cites the grant, sealed, and a forged grant fails verification', async () => {
    const { deps, kv } = setup();
    const r = await createRequest(deps('bob').principal, kv, { changeKey: 'SAF-1', pageIds: ['1002'], requester: 'bob' });
    await approveRequest(deps('alice'), r.key);
    const t = await traceChange(deps('bob'), 'SAF-1');
    const res = await signChange(deps('bob'), 'SAF-1', t.analysis.snapshotHash, decideAll(t.analysis));
    if (!res.ok) throw new Error(JSON.stringify(res));
    const g = res.signature.accessGrants!;
    expect(g.length).toBe(1); expect(g[0]!.nodeIds).toEqual(['page/1002']); expect(g[0]!.approver).toBe('alice');
    const bundle = { analysis: (await new Ledger(kv).getSignedAnalysis('SAF-1'))! as any, signature: res.signature };
    expect((await verifyBundle(bundle)).ok).toBe(true);
    const forged = { ...bundle, signature: { ...res.signature, accessGrants: [{ ...g[0]!, approver: 'carol' }] } };
    expect((await verifyBundle(forged)).ok).toBe(false);
    expect(g[0]!.seal).toBe(await grantSeal(g[0]!, 'SAF-1', res.signature.snapshotHash));
  });
  it('a grant for someone else is not cited in the signature', async () => {
    const { deps, kv } = setup();
    const r = await createRequest(deps('bob').principal, kv, { changeKey: 'SAF-1', pageIds: ['1002'], requester: 'dave' });
    await approveRequest(deps('alice'), r.key);
    const t = await traceChange(deps('alice'), 'SAF-1');
    const res = await signChange(deps('alice'), 'SAF-1', t.analysis.snapshotHash, decideAll(t.analysis));
    if (res.ok) expect(res.signature.accessGrants).toBeUndefined();
  });
  it('lists only the asking person\'s own requests to Steward, with counts and no titles', async () => {
    const { deps, kv } = setup();
    await createRequest(deps('bob').principal, kv, { changeKey: 'SAF-1', pageIds: ['1002'], requester: 'bob' });
    await createRequest(deps('carol').principal, kv, { changeKey: 'SAF-1', pageIds: ['1002'], requester: 'carol' });
    const mine = await actRequests(deps('bob'));
    expect(mine.count).toBe(1); expect(mine.requests[0]).toMatchObject({ change: 'SAF-1', items: 1, status: 'OPEN' });
    expect(JSON.stringify(mine)).not.toMatch(/Hazard/);
    expect((await listRequests(kv)).length).toBe(2);
  });
  it('co-sign candidates are only people who can open every hidden item', async () => {
    const { deps } = setup();
    const c = await cosignCandidates(deps('bob'), 'SAF-1');
    const names = c.people.map(p => p.accountId);
    expect(names).not.toContain('bob'); expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(['alice', 'carol', 'dave']).toContain(n);
  });
});
