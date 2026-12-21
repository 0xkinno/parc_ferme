import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analysisFrom } from './fixtures';
import { makeSignature, grantSeal, verifyBundle, type AccessGrant } from '../src';

const script = join(__dirname, '..', '..', 'scripts', 'verify-bundle.mjs');
async function signed(over: Partial<AccessGrant> = {}) {
  const a = await analysisFrom();
  const sig = await makeSignature(a, a.tracedFor, '2026-12-21T11:00:00Z', 'r', 's');
  const nodeId = a.nodes.find(n => n.visibility === 'SEEN' && n.kind === 'page')?.id ?? a.nodes.find(n => n.visibility === 'SEEN')!.id;
  const base = { request: 'SAF-9', requester: a.tracedFor, approver: 'lead', at: '2026-12-21T10:00:00Z', nodeIds: [nodeId], ...over };
  const g: AccessGrant = { ...base, seal: await grantSeal(base, a.changeKey, sig.snapshotHash) };
  return { a, sig: { ...sig, accessGrants: [g] }, g };
}
const run = (analysis: unknown, signature: unknown) => {
  const f = join(mkdtempSync(join(tmpdir(), 'pf-')), 'b.json'); writeFileSync(f, JSON.stringify({ analysis, signature }));
  return spawnSync('node', [script, f], { encoding: 'utf8' });
};

describe('access grants in the signature', () => {
  it('a sealed grant verifies in the engine and in the offline script', async () => {
    const { a, sig } = await signed();
    expect((await verifyBundle({ analysis: a, signature: sig })).ok).toBe(true);
    expect(run(a, sig).status).toBe(0);
  });
  it('the seal is the same in WebCrypto and node:crypto', async () => {
    const { sig, g } = await signed();
    expect(g.seal).toMatch(/^[0-9a-f]{64}$/);
    expect(run((await signed()).a, sig).stdout).toMatch(/^OK/);
  });
  it('a forged approver fails in both verifiers', async () => {
    const { a, sig } = await signed();
    const forged = { ...sig, accessGrants: [{ ...sig.accessGrants![0]!, approver: 'someone-else' }] };
    const v = await verifyBundle({ analysis: a, signature: forged });
    expect(v.ok).toBe(false); expect(v.problems.join(' ')).toMatch(/altered/);
    expect(run(a, forged).status).toBe(1);
  });
  it('a grant copied onto another analysis fails', async () => {
    const { a, sig } = await signed();
    const other = { ...sig, snapshotHash: 'f'.repeat(64) };
    expect((await verifyBundle({ analysis: a, signature: other })).ok).toBe(false);
  });
  it('a grant made for someone other than the signer fails', async () => {
    const { a, sig } = await signed({ requester: 'mallory' });
    const v = await verifyBundle({ analysis: a, signature: sig });
    expect(v.problems.join(' ')).toMatch(/someone other than the signer/);
  });
  it('a grant naming an item the signer did not see fails', async () => {
    const { a, sig } = await signed({ nodeIds: ['page/does-not-exist'] });
    expect((await verifyBundle({ analysis: a, signature: sig })).problems.join(' ')).toMatch(/did not see/);
  });
  it('the order of node ids does not change the seal', async () => {
    const base = { request: 'R', requester: 'a', approver: 'b', at: 't' };
    expect(await grantSeal({ ...base, nodeIds: ['x', 'y'] }, 'C-1', 'h')).toBe(await grantSeal({ ...base, nodeIds: ['y', 'x'] }, 'C-1', 'h'));
  });
});
