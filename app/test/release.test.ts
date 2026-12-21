import { describe, it, expect } from 'vitest';
import { releaseView, evidenceBundle, listChanges } from '../src/service/release';
import { actTrace, actFind, actExplain, actSigners, actRelease } from '../src/service/actions';
import { traceChange } from '../src/service/tracer';
import { signChange } from '../src/service/sign';
import { recheckAfterChange } from '../src/service/gate';
import { Ledger } from '../src/service/ledger';
import { world, principal, memoryKv, twgFrom } from './fakes';
import { DEFAULT_POLICY, verifyBundle } from '@parc-ferme/engine';

const teams = { alice: ['a'], bob: ['b'], carol: ['c'], dave: ['d'] };
async function signedWorld() {
  const w = world(); const kv = memoryKv();
  w.issues[0]!.labels = ['pf-kind-change']; (w.issues[0] as any).versions = ['OTA 2027.1'];
  const d = { principal: principal(w, 'carol'), kv, twg: twgFrom(w, 'carol', { teams }) };
  const t = await traceChange(d, 'SAF-1');
  const r = await signChange(d, 'SAF-1', t.analysis.snapshotHash, Object.fromEntries(t.analysis.items.map(i => [i.nodeId, { impact: i.impact, reason: i.reason }])));
  return { w, kv, d, r };
}

describe('release room', () => {
  it('lists changes by version with their state and the regulation tags they touch', async () => {
    const { w, kv } = await signedWorld();
    await new Ledger(kv).setPolicy({ ...DEFAULT_POLICY, componentTags: { steering: ['UN R79'] } });
    const v = await releaseView(principal(w, 'carol'), kv);
    expect(v.total).toBe(1);
    expect(v.versions[0]).toMatchObject({ name: 'OTA 2027.1', unsigned: 0 });
    expect(v.versions[0]!.changes[0]).toMatchObject({ key: 'SAF-1', state: 'SIGNED', signedBy: 'carol' });
    expect(v.versions[0]!.effect).toEqual([{ tag: 'UN R79', changes: ['SAF-1'], unsigned: [] }]);
  });
  it('shows an unsigned change under "No version" and a stale one as stale', async () => {
    const { w, kv } = await signedWorld();
    (w.issues[0] as any).versions = [];
    w.issues[0]!.remote!.push({ title: 'x', url: 'https://github.com/a/b/commit/zzz' });
    await recheckAfterChange(principal(w, 'carol'), kv, ['SAF-1']);
    const v = await releaseView(principal(w, 'carol'), kv);
    expect(v.versions[0]).toMatchObject({ name: 'No version', unsigned: 1 });
    expect(v.versions[0]!.changes[0]!.state).toBe('STALE');
  });
  it('builds an evidence bundle that verifies offline, and skips what has no signed analysis', async () => {
    const { w, kv } = await signedWorld();
    const b = await evidenceBundle(principal(w, 'carol'), kv, 'OTA 2027.1', () => '2026-12-21T12:00:00Z');
    expect(b.bundles.length).toBe(1); expect(b.skipped).toEqual([]);
    expect((await verifyBundle(b.bundles[0]!)).ok).toBe(true);
    const none = await evidenceBundle(principal(w, 'carol'), memoryKv(), 'OTA 2027.1');
    expect(none.bundles).toEqual([]); expect(none.skipped).toEqual(['SAF-1']);
  });
  it('pages through search results', async () => { const { w } = await signedWorld(); expect((await listChanges(principal(w, 'carol'))).length).toBe(1); });
});

describe('rovo and mcp actions', () => {
  it('pf-trace tells counts and never names a hidden item', async () => {
    const w = world(); const kv = memoryKv();
    const out = await actTrace({ principal: principal(w, 'bob'), kv, twg: twgFrom(w, 'bob') }, 'SAF-1');
    expect(out.coverage).toMatchObject({ hiddenFromYou: 1, complete: false });
    expect(out.coverage.hidden).toContain('hidden from you (1 page)');
    expect(out.canBeSigned).toBe(false);
    expect(JSON.stringify(out)).not.toContain('Hazard analysis');
    expect(out.impact.REVERIFY).toBeGreaterThan(0);
  });
  it('pf-find, pf-explain, pf-signers, pf-release', async () => {
    const { w, kv, d } = await signedWorld();
    expect(await actFind(d, 'steering')).toMatchObject({ count: 1, changes: [{ key: 'SAF-1', state: 'SIGNED' }] });
    expect((await actFind(d, 'zzz')).count).toBe(0);
    expect(await actExplain(d, 'SAF-1')).toMatchObject({ signed: true, signedBy: 'carol', changedSinceSigned: false });
    w.issues[0]!.remote!.push({ title: 'n', url: 'https://github.com/a/b/commit/new' });
    expect((await actExplain(d, 'SAF-1')).changedSinceSigned).toBe(true);
    expect(await actExplain(d, 'NOPE-1')).toMatchObject({ signed: false });
    const s = await actSigners(d, 'SAF-1');
    expect(s.eligible).toEqual(expect.arrayContaining(['Bob'])); expect(s.notEligible.find(n => n.name === 'Alice')!.reason).toBe('You authored this change.');
    expect((await actRelease(d, 'OTA 2027.1')).versions[0]).toMatchObject({ name: 'OTA 2027.1', changes: 1 });
    expect((await actRelease(d)).versions.length).toBe(1);
  });
});
