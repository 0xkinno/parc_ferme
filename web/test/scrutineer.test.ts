import { describe, expect, it } from 'vitest';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { httpFor, world } from '../../app/test/fakes.js';
import type { Apis } from '@parc-ferme/core';
import { verifyFit, audienceFor } from '../lib/forge.js';
import { parseMessage } from '../lib/a2a.js';
import { issueOfTask, readTask, runScrutineer, taskIdFor, type TaskRecord } from '../lib/scrutineer.js';

const APP = 'abc-123';
async function keys() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  return { privateKey, jwks: createLocalJWKSet({ keys: [jwk] }) };
}
const sign = (priv: CryptoKey, o: { aud?: string; iss?: string; exp?: string } = {}) =>
  new SignJWT({ app: { id: audienceFor(APP), installationId: 'i' }, context: { cloudId: 'cloud-1' } })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(o.iss ?? 'forge/invocation-token')
    .setAudience(o.aud ?? audienceFor(APP)).setExpirationTime(o.exp ?? '2m').sign(priv);
const req = (tok?: string, method = 'POST') => new Request('https://x/api/a2a', { method, headers: tok ? { authorization: `Bearer ${tok}` } : {} });

describe('Forge invocation token', () => {
  it('accepts a good token and rejects every forgery', async () => {
    const { privateKey, jwks } = await keys();
    expect((await verifyFit(req(await sign(privateKey)), APP, jwks))?.context?.cloudId).toBe('cloud-1');
    expect(await verifyFit(req(), APP, jwks)).toBeNull();
    expect(await verifyFit(req(await sign(privateKey, { aud: audienceFor('other') })), APP, jwks)).toBeNull();
    expect(await verifyFit(req(await sign(privateKey, { iss: 'evil' })), APP, jwks)).toBeNull();
    expect(await verifyFit(req(await sign(privateKey, { exp: '-1m' })), APP, jwks)).toBeNull();
    expect(await verifyFit(req(await sign(privateKey), 'GET'), APP, jwks)).toBeNull();
    expect(await verifyFit(req('garbage'), APP, jwks)).toBeNull();
    const other = await keys();
    expect(await verifyFit(req(await sign(other.privateKey)), APP, jwks)).toBeNull();
    expect(await verifyFit(req(await sign(privateKey)), '', jwks)).toBeNull();
  });
});

describe('message parsing', () => {
  it('reads an assignment and a chat mention', () => {
    const a = parseMessage({ parts: [{ text: 'go' }, { data: { invocationType: 'ISSUE_ASSIGNMENT', userAccountId: 'u', agentAccountId: 'g', issue: { id: 1, fields: { key: 'SAF-1', summary: 's' } } } }] });
    expect(a).toMatchObject({ invocation: 'ISSUE_ASSIGNMENT', issueKey: 'SAF-1', agentAccountId: 'g' });
    expect(parseMessage({ parts: [{ text: 'assess SAF-1 please' }] })).toMatchObject({ invocation: 'CHAT', issueKey: 'SAF-1' });
    expect(parseMessage({ parts: [{ text: 'SAF-1 and SAF-2' }] }).issueKey).toBeUndefined();
    expect(parseMessage(undefined).text).toBe('');
  });
});

function jira(w = world()) {
  const base = httpFor(w, 'app'); const comments: unknown[] = []; const assigned: string[] = [];
  const j: Apis['jira'] = async (path, init) => {
    let m;
    if ((m = /^\/rest\/api\/3\/issue\/([^/]+)\/properties\/(.+)$/.exec(path)) && (init?.method ?? 'GET') === 'GET') {
      const v = w.props[`${m[1]}:${m[2]}`]; return v === undefined ? { status: 404, body: {} } : { status: 200, body: { value: v } };
    }
    if (/\/comment(\/\d+)?$/.test(path) && init?.method) { comments.push(init.body); return { status: init.method === 'POST' ? 201 : 200, body: { id: '9' } }; }
    if (/\/assignee$/.test(path)) { assigned.push((init!.body as any).accountId); return { status: 204, body: {} }; }
    return base(path, init);
  };
  return { w, comments, assigned, apis: { jira: j, confluence: httpFor(w, 'app') } as Apis };
}
const rec = (key: string): TaskRecord => ({ id: taskIdFor(key, 'deadbeef'), contextId: 'c', state: 'TASK_STATE_SUBMITTED', text: '', issueKey: key, messageId: 'm', updatedAt: 't' });

describe('Scrutineer run', () => {
  it('drafts, comments once, records the task and never signs', async () => {
    const h = jira(); const seen: string[] = [];
    const msg = parseMessage({ parts: [{ data: { invocationType: 'ISSUE_ASSIGNMENT', agentAccountId: 'agent', issue: { id: '1', fields: { key: 'SAF-1' } } } }] });
    const done = await runScrutineer({ cloudId: 'c', siteUrl: 's', app: h.apis }, msg, rec('SAF-1'), t => { seen.push(t.state); });
    expect(done.state).toBe('TASK_STATE_COMPLETED');
    expect(seen[0]).toBe('TASK_STATE_WORKING');
    expect(done.text).toContain('Scrutineer drafts and routes. It does not sign');
    expect(h.comments).toHaveLength(1);
    expect((await readTask(h.apis, done.id))?.state).toBe('TASK_STATE_COMPLETED');
    await runScrutineer({ cloudId: 'c', siteUrl: 's', app: h.apis }, msg, rec('SAF-1'), () => {});
    expect(h.comments).toHaveLength(2);
    expect(JSON.stringify(h.w.props)).not.toContain('signedBy');
  });
  it('asks for a change when none is named and fails cleanly on a missing one', async () => {
    const h = jira();
    const ask = await runScrutineer({ cloudId: 'c', siteUrl: 's', app: h.apis }, parseMessage({ parts: [{ text: 'hello' }] }), rec('NONE-0'), () => {});
    expect(ask.state).toBe('TASK_STATE_INPUT_REQUIRED');
    const miss = await runScrutineer({ cloudId: 'c', siteUrl: 's', app: h.apis }, parseMessage({ parts: [{ text: 'check ZZZ-9' }] }), rec('ZZZ-9'), () => {});
    expect(miss.state).toBe('TASK_STATE_FAILED');
  });
  it('task ids round trip and reject strangers', () => {
    expect(issueOfTask(taskIdFor('SAF-1', 'deadbeef'))).toBe('SAF-1');
    expect(issueOfTask('../../etc')).toBeUndefined();
  });
});
