import { describe, it, expect } from 'vitest';
import { decisionDocument, createPublisher, onConnectionChange, CONNECTION_KEY } from '../src/connector/publisher';
import { memoryKv } from './fakes';
import type { Analysis, Signature } from '@parc-ferme/engine';

const sig = { changeKey: 'SAF-41', signedBy: 'bob', signedAt: '2026-12-21T10:00:00.000Z', snapshotHash: 'abc', reachHash: 'r', independence: 'I3', statement: 's', view: 'TWG' } as Signature;
const a = { asilMax: 'D', items: [{ impact: 'REVERIFY' }, { impact: 'REVIEW' }], coverage: { seen: 5, hiddenFromYou: 0 } } as unknown as Analysis;

describe('connector', () => {
  it('builds an atlassian:document associated with the work item', () => {
    const d: any = decisionDocument(sig, a, 'https://x.atlassian.net', 42);
    expect(d).toMatchObject({ schemaVersion: '1.0', id: 'pf-SAF-41', updateSequenceNumber: 42, url: 'https://x.atlassian.net/browse/SAF-41' });
    expect(d.associations.set[0]).toEqual({ associationType: 'issueIdOrKeys', values: ['SAF-41'] });
    expect(d['atlassian:document'].content.text).toContain('1 to re-verify');
    expect(d['atlassian:document'].content.text).toContain('Snapshot abc');
  });
  it('reports NO_CONNECTION, PUSHED and FAILED', async () => {
    const kv = memoryKv(); const calls: any[] = [];
    const none = createPublisher(kv, 'https://x', async r => { calls.push(r); return { success: true }; });
    expect(await none.publish(sig, a)).toBe('NO_CONNECTION'); expect(calls.length).toBe(0);
    await onConnectionChange(kv, { action: 'CREATED', connectionId: 'c-1' });
    expect(await none.publish(sig, a)).toBe('PUSHED'); expect(calls[0].connectionId).toBe('c-1');
    expect(await createPublisher(kv, 'https://x', async () => ({ success: false, error: 'x' })).publish(sig, a)).toBe('FAILED');
  });
  it('stores, updates and removes the connection id', async () => {
    const kv = memoryKv();
    await onConnectionChange(kv, { action: 'CREATED', connectionId: 'c-1' }); expect(await kv.get(CONNECTION_KEY)).toBe('c-1');
    await onConnectionChange(kv, { action: 'UPDATED', connectionId: 'c-2' }); expect(await kv.get(CONNECTION_KEY)).toBe('c-2');
    expect((await onConnectionChange(kv, { action: 'DELETED', connectionId: 'c-2' })).message).toBe('Connection removed.');
    expect(await kv.get(CONNECTION_KEY)).toBeUndefined();
  });
  it('matches what the live ingestion API accepted: uppercase category and a timestamp inside associations', () => {
    const sig: any = { changeKey: 'SAF-41', signedAt: '2026-12-21T20:00:00.000Z', snapshotHash: 'h', independence: 'I1' };
    const d: any = decisionDocument(sig, { items: [], coverage: { seen: 1, hiddenFromYou: 0 }, asilMax: 'B' } as any, 'https://x.atlassian.net', 1);
    expect(d['atlassian:document'].type.category).toBe('DOCUMENT');
    expect(d.associations.lastUpdatedAt).toBe(sig.signedAt);
  });
});
