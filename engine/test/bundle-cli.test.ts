import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analysisFrom } from './fixtures';
import { makeSignature } from '../src/signature';

const script = join(__dirname, '..', '..', 'scripts', 'verify-bundle.mjs');

describe('offline verifier agrees with the engine (WebCrypto vs node:crypto)', () => {
  it('accepts a good bundle', async () => {
    const a = await analysisFrom();
    const sig = await makeSignature(a, 'bob', '2026-12-21T11:00:00Z', 'r', 'statement');
    const f = join(mkdtempSync(join(tmpdir(), 'pf-')), 'bundle.json');
    writeFileSync(f, JSON.stringify({ analysis: a, signature: sig }));
    expect(execFileSync('node', [script, f], { encoding: 'utf8' })).toMatch(/^OK\s+SAF-1/);
  });
  it('rejects a tampered bundle with a non-zero exit', async () => {
    const a = await analysisFrom();
    const sig = await makeSignature(a, 'bob', 't', 'r', 's');
    const bad = { ...a, items: a.items.map((i, k) => (k === 0 ? { ...i, impact: 'NOT_AFFECTED' } : i)) };
    const f = join(mkdtempSync(join(tmpdir(), 'pf-')), 'bundle.json');
    writeFileSync(f, JSON.stringify({ analysis: bad, signature: sig }));
    const r = spawnSync('node', [script, f], { encoding: 'utf8' });
    expect(r.status).toBe(1); expect(r.stdout).toMatch(/FAIL/);
  });
});
