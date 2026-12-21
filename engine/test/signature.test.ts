import { describe, it, expect } from 'vitest';
import { snapshotHash, reachHash, canSign, makeSignature, isStale, isReachStale, verifyBundle } from '../src/signature';
import { analysisFrom, RAW, rng, shuffle, n } from './fixtures';
import { canonical, sha256 } from '../src/canonical';
import type { IndependenceContext } from '../src/independence';
import { REFUSAL, INELIGIBLE, GATE } from '../src/copy';

const ctx: IndependenceContext = { required: 'I3', author: 'alice', codeAuthors: [], membership: { alice: ['t1'], bob: ['t2'] }, membershipSource: 'teams', teamToDepartment: {} };

describe('canonical + sha256', () => {
  it('sorts keys and drops undefined', () => expect(canonical({ b: 1, a: [2, { d: undefined, c: 3 }] })).toBe('{"a":[2,{"c":3}],"b":1}'));
  it('matches the SHA-256 test vector', async () => expect(await sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'));
});

describe('snapshotHash', () => {
  it('is deterministic and order independent (200 shuffles)', async () => {
    const a = await analysisFrom();
    const r = rng(11);
    for (let i = 0; i < 200; i++) {
      const h = await snapshotHash({ ...a, nodes: shuffle(a.nodes, r), edges: shuffle(a.edges, r), items: shuffle(a.items, r) });
      expect(h).toBe(a.snapshotHash);
    }
  });
  it('ignores titles and the trace time', async () => {
    const a = await analysisFrom();
    expect(await snapshotHash({ ...a, nodes: a.nodes.map(x => ({ ...x, title: 'renamed' })) })).toBe(a.snapshotHash);
  });
  it('changes when a link is added', async () => {
    const a = await analysisFrom();
    const raw = { nodes: [...RAW.nodes, n('TC-4', 'verification')], edges: [...RAW.edges, { from: 'SR-1', to: 'TC-4', rel: 'verifies', via: 'twg' as const }] };
    expect((await analysisFrom(raw)).snapshotHash).not.toBe(a.snapshotHash);
  });
  it('changes when an item state changes', async () => {
    const a = await analysisFrom();
    const items = a.items.map((i, k) => (k === 0 ? { ...i, impact: 'NOT_AFFECTED' as const } : i));
    expect(await snapshotHash({ ...a, items })).not.toBe(a.snapshotHash);
  });
  it('changes when coverage changes', async () => {
    const a = await analysisFrom();
    expect(await snapshotHash({ ...a, coverage: { ...a.coverage, hiddenFromYou: 1, complete: false } })).not.toBe(a.snapshotHash);
  });
});

describe('reachHash', () => {
  const nodes = [{ id: 'a', kind: 'page' as const }, { id: 'b', kind: 'code' as const }];
  const edges = [{ from: 'a', to: 'b', rel: 'x' }];
  it('is order independent', async () => expect(await reachHash('K', [...nodes].reverse(), edges)).toBe(await reachHash('K', nodes, edges)));
  it('differs when a link is added', async () => expect(await reachHash('K', nodes, [...edges, { from: 'b', to: 'a', rel: 'y' }])).not.toBe(await reachHash('K', nodes, edges)));
  it('graph view and REST reach may differ and still be stable', async () => {
    const a = await analysisFrom();
    const reach1 = await reachHash('SAF-1', [{ id: 'p', kind: 'page' }], []);
    const reach2 = await reachHash('SAF-1', [{ id: 'p', kind: 'page' }], []);
    expect(reach1).toBe(reach2);
    expect(reach1).not.toBe(a.snapshotHash);
    expect(isReachStale({ reachHash: reach1 }, reach2)).toBe(false);
    expect(isReachStale({ reachHash: reach1 }, await reachHash('SAF-1', [{ id: 'p', kind: 'page' }, { id: 'q', kind: 'page' }], []))).toBe(true);
  });
});

describe('canSign', () => {
  it('allows an eligible signer on a complete, decided analysis', async () => {
    expect(canSign(await analysisFrom(), 'bob', ctx)).toEqual({ ok: true, reasons: [], detail: undefined });
  });
  it('refuses while anything is hidden', async () => {
    const a = await analysisFrom();
    const d = canSign({ ...a, coverage: { ...a.coverage, hiddenFromYou: 1, complete: false } }, 'bob', ctx);
    expect(d.ok).toBe(false); expect(d.reasons).toContain('COVERAGE_INCOMPLETE');
  });
  it('refuses the author with the reason', async () => {
    const d = canSign(await analysisFrom(), 'alice', ctx);
    expect(d.reasons).toContain('NOT_ELIGIBLE'); expect(d.detail).toBe('IS_AUTHOR');
  });
  it('refuses undecided items', async () => {
    const a = await analysisFrom();
    expect(canSign({ ...a, items: a.items.slice(1) }, 'bob', ctx).reasons).toContain('ITEMS_UNDECIDED');
  });
  it('refuses a REST view with items not yet in the graph', async () => {
    const a = await analysisFrom();
    expect(canSign({ ...a, view: 'REST', coverage: { ...a.coverage, notYetInGraph: 1 } }, 'bob', ctx).reasons).toContain('REST_VIEW_RISK');
  });
  it('every refusal reason has a sentence without dashes', () => {
    for (const s of [...Object.values(REFUSAL), ...Object.values(INELIGIBLE), ...Object.values(GATE)]) expect(s).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('signature and offline verification', () => {
  it('signs, detects staleness, verifies offline', async () => {
    const a = await analysisFrom();
    const sig = await makeSignature(a, 'bob', '2026-12-21T11:00:00Z', 'reach', 'I have read the trace.');
    expect(isStale(sig, a)).toBe(false);
    expect(await verifyBundle({ analysis: a, signature: sig })).toEqual({ ok: true, problems: [] });
    const changed = { ...a, snapshotHash: 'deadbeef' };
    expect(isStale(sig, changed)).toBe(true);
  });
  it('detects a tampered analysis', async () => {
    const a = await analysisFrom();
    const sig = await makeSignature(a, 'bob', 't', 'r', 's');
    const tampered = { ...a, items: a.items.map((i, k) => (k === 0 ? { ...i, impact: 'NOT_AFFECTED' as const } : i)) };
    const v = await verifyBundle({ analysis: tampered, signature: sig });
    expect(v.ok).toBe(false); expect(v.problems.join(' ')).toMatch(/own hash/);
  });
  it('detects a signature for another change and an incomplete analysis', async () => {
    const a = await analysisFrom();
    const sig = await makeSignature(a, 'bob', 't', 'r', 's');
    expect((await verifyBundle({ analysis: a, signature: { ...sig, changeKey: 'SAF-2' } })).problems.join(' ')).toMatch(/different change/);
    const inc = { ...a, coverage: { ...a.coverage, hiddenFromYou: 1, complete: false } };
    inc.snapshotHash = await snapshotHash(inc);
    expect((await verifyBundle({ analysis: inc, signature: { ...sig, snapshotHash: inc.snapshotHash } })).problems.join(' ')).toMatch(/hidden/);
  });
  it('detects a signature over a different analysis', async () => {
    const a = await analysisFrom();
    const sig = await makeSignature(a, 'bob', 't', 'r', 's');
    expect((await verifyBundle({ analysis: a, signature: { ...sig, snapshotHash: 'x' } })).problems.join(' ')).toMatch(/different analysis/);
  });
});
