import Resolver from '@forge/resolver';
import { Queue } from '@forge/events';
import { GATE, DEFAULT_POLICY, REFUSAL, INELIGIBLE, coverageSentence, hiddenSentence, type Policy } from '@parc-ferme/engine';
import { appPrincipal, kv, principal } from './adapters/forge';
import { createTwg, QUERIES as QUERIES_ALL } from '@parc-ferme/core';
import { runAsApp, runAsUser } from './adapters/twgRunner';
import queryKeys from './adapters/queryKeys.json';
import { createPublisher, onConnectionChange } from './connector/publisher';
import { Ledger, traceChange, TraceError, currentReachHash, reachFrom } from '@parc-ferme/core';
import { signChange } from './service/sign';
import { recheckAfterChange, validateGate } from './service/gate';
import { DemoLoader } from './service/demo';
import { restrictRead, clearRestriction, readers, grantRead } from './service/access';
import { evidenceBundle, releaseView } from './service/release';
import { actExplain, actFind, actRelease, actRequests, actSigners, actTrace } from './service/actions';
import { approveRequest, cosignCandidates, createRequest, hiddenPages, listRequests } from './service/requests';
import { BANNER_REST } from './copy';

type Ctx = { accountId?: string; cloudId?: string; siteUrl?: string };
const keys = queryKeys as Record<string, string>;
const hasKeys = () => Object.keys(keys).length > 0;
const deps = (ctx: Ctx) => {
  const p = principal(ctx);
  return { principal: p, kv, twg: hasKeys() ? createTwg(p, { keys, run: runAsUser }) : null };
};
const fail = (e: unknown) => {
  if (e instanceof TraceError) return { error: e.code, message: e.message };
  return { error: 'FAILED', message: e instanceof Error ? e.message : 'Something went wrong.' };
};

const resolver = new Resolver();

resolver.define('trace', async ({ payload, context }: any) => {
  try {
    const d = deps(context); const ledger = new Ledger(kv);
    const t = await traceChange(d, payload.key);
    if (t.analysis.view !== 'REST') await kv.set('diag:lastTrace', { key: payload.key, by: context.accountId, at: t.analysis.tracedAt, coverage: t.analysis.coverage, notes: t.notes, nodes: t.analysis.nodes.length, pages: t.analysis.nodes.filter(n => n.kind === 'page').map(n => `${n.id} ${n.via} ${n.visibility}`) });
    const sig = await ledger.getSignature(payload.key);
    const state = !sig ? 'UNSIGNED' : sig.reachHash !== t.reachHash ? 'STALE' : 'SIGNED';
    const mineReq = (await listRequests(kv, { requester: context.accountId })).filter(r => r.changeKey === payload.key);
    const grants = (await ledger.grants(payload.key)).filter(g => g.requester === context.accountId);
    return {
      requests: mineReq, grants,
      analysis: t.analysis, reachHash: t.reachHash, truncated: t.truncated, notes: t.notes, state, signature: sig ?? null,
      candidates: t.candidates, membershipSource: t.independence.membershipSource,
      words: { coverage: coverageSentence(t.analysis.coverage), hidden: hiddenSentence(t.analysis.coverage) },
      banner: t.analysis.view === 'REST' ? BANNER_REST : null, refusal: REFUSAL, ineligible: INELIGIBLE,
    };
  } catch (e) { return fail(e); }
});

resolver.define('state', async ({ payload, context }: any) => {
  try {
    const p = principal(context); const ledger = new Ledger(kv);
    const sig = await ledger.getSignature(payload.key);
    if (!sig) return { state: 'UNSIGNED', signature: null };
    const fresh = await currentReachHash(p, kv, payload.key);
    return { state: fresh === sig.reachHash ? 'SIGNED' : 'STALE', signature: sig };
  } catch (e) { return fail(e); }
});

resolver.define('sign', async ({ payload, context }: any) => {
  try {
    const d = deps(context);
    // The signer is the invocation context. Nothing in the payload can name another person.
    return await signChange({ ...d, publisher: createPublisher(kv, context.siteUrl ?? '') }, payload.key, payload.expectedHash, payload.decisions ?? {});
  } catch (e) { return fail(e); }
});


const myName = async (p: ReturnType<typeof principal>) => { const r = await p.user.jira('/rest/api/3/myself'); return r.status === 200 ? (r.body?.displayName as string | undefined) : undefined; };

resolver.define('access.request', async ({ payload, context }: any) => {
  try {
    const d = deps(context);
    const { pageIds, hidden } = await hiddenPages(d, payload.key);
    if (!hidden.length) return { error: 'NOTHING_HIDDEN', message: 'Nothing is hidden from you on this change.' };
    if (!pageIds.length) return { error: 'NOT_PAGES', message: 'The hidden items are not Confluence pages, so access cannot be requested from here. Ask the people who own them.' };
    return await createRequest(d.principal, kv, { changeKey: payload.key, pageIds, requester: context.accountId, requesterName: await myName(d.principal) });
  } catch (e) { return fail(e); }
});
resolver.define('access.cosign.list', async ({ payload, context }: any) => { try { return await cosignCandidates(deps(context), payload.key); } catch (e) { return fail(e); } });
resolver.define('access.cosign.ask', async ({ payload, context }: any) => {
  try {
    const d = deps(context); const { people } = await cosignCandidates(d, payload.key);
    const chosen = people.filter(c => (payload.accountIds as string[] ?? []).includes(c.accountId));
    if (!chosen.length) return { error: 'NOBODY', message: 'Choose someone from the list.' };
    const mentions = chosen.flatMap(c => [{ type: 'mention', attrs: { id: c.accountId, text: `@${c.displayName}` } }, { type: 'text', text: ' ' }]);
    const r = await d.principal.app.jira(`/rest/api/3/issue/${payload.key}/comment`, { method: 'POST', body: { body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [...mentions, { type: 'text', text: 'can you open every item this change reaches, and co-sign its impact analysis? Parc Fermé found items the signer cannot open.' }] }] } } });
    return { ok: r.status === 201, asked: chosen.map(c => c.displayName) };
  } catch (e) { return fail(e); }
});
resolver.define('requests.list', async ({ context }: any) => {
  try {
    const p = principal(context);
    const me = await p.user.jira('/rest/api/3/mypermissions?permissions=ADMINISTER');
    return { requests: await listRequests(kv), canApprove: me.status === 200 && me.body?.permissions?.ADMINISTER?.havePermission === true };
  } catch (e) { return fail(e); }
});
resolver.define('requests.approve', async ({ payload, context }: any) => {
  try { const d = deps(context); const r = await approveRequest(d, payload.key, await myName(d.principal)); return r.ok ? r : { error: r.error, message: r.message }; }
  catch (e) { return fail(e); }
});

resolver.define('release', async ({ context }: any) => { try { return { ...(await releaseView(principal(context), kv)), hero: (await kv.get<string>('demo:hero')) ?? undefined }; } catch (e) { return fail(e); } });
resolver.define('bundle', async ({ payload, context }: any) => { try { return await evidenceBundle(principal(context), kv, payload.version); } catch (e) { return fail(e); } });

resolver.define('policy.get', async () => new Ledger(kv).getPolicy());
resolver.define('policy.set', async ({ payload }: any) => { await new Ledger(kv).setPolicy({ ...DEFAULT_POLICY, ...(payload.policy as Policy) }); return { ok: true }; });

// The load is long, so it runs on the event queue (up to 15 minutes) and the page polls demo.progress.
resolver.define('demo.load', async ({ payload, context }: any) => {
  try {
    const running = await kv.get<{ finishedAt?: string; startedAt: string }>('demo:progress');
    if (running && !running.finishedAt && Date.now() - Date.parse(running.startedAt) < 20 * 60_000) return { error: 'BUSY', message: 'A demo load is already running.' };
    await kv.set('demo:progress', { step: 'Queued', done: 0, total: 9, startedAt: new Date().toISOString(), notes: [] });
    // Pick the Confluence space as the person pressing Load, so every page but the held one is one they can open.
    let space: { id: string; key: string } | undefined;
    try { const r = await principal(context).user.confluence('/wiki/api/v2/spaces?type=global&status=current&limit=1'); const x = r.body?.results?.[0]; if (r.status === 200 && x) space = { id: String(x.id), key: String(x.key) }; } catch { /* fall back to the app's choice */ }
    await new Queue({ key: 'demo-queue' }).push({ body: { project: payload.project, accountId: context.accountId, cloudId: context.cloudId, siteUrl: context.siteUrl, space } });
    return { queued: true };
  } catch (e) { return fail(e); }
});
export const demoHandler = async (event: any) => {
  const payload = event?.body ?? event;
  const p = principal({ accountId: payload.accountId ?? 'app', cloudId: payload.cloudId, siteUrl: payload.siteUrl });
  // No user session exists on the queue, so the loader works as the app. It only ever used the app apis.
  const asApp = { ...p, user: p.app };
  try { await new DemoLoader(asApp, kv).load(payload.project, payload.accountId && payload.accountId !== 'app' ? payload.accountId : undefined, payload.space); }
  catch (e) { await kv.set('demo:progress', { step: 'Failed', done: 0, total: 9, startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), notes: [(e as Error).message], ok: false }); }
};
resolver.define('demo.progress', async () => (await kv.get('demo:progress')) ?? null);
resolver.define('demo.reset', async ({ context }: any) => { try { return await new DemoLoader(principal(context), kv).reset(); } catch (e) { return fail(e); } });

resolver.define('setup.check', async ({ context }: any) => {
  const p = principal(context);
  const d = deps(context);
  type Check = { name: string; ok: boolean; detail: string; why: string; manual?: boolean };
  const out: Check[] = [];
  out.push({ name: 'Teamwork Graph queries registered', ok: hasKeys(), why: 'The trace reads the graph as the person who signs.', detail: hasKeys() ? `${Object.keys(keys).length} registered` : 'Not registered. The panel uses the Jira and Confluence view and says so.' });
  if (d.twg) {
    for (const [n, why, fn] of [['Teamwork Graph answers for you', 'Without it the signer sees only what Jira links show.', () => d.twg!.trace('0')], ['Teams known to Teamwork Graph', 'Independence is judged from teams, not groups.', () => d.twg!.teams([context.accountId])]] as const) {
      try { await fn(); out.push({ name: n, ok: true, why, detail: 'Answered.' }); } catch (e) { out.push({ name: n, ok: false, why, detail: `${(e as Error).message}. A missing scope returns an empty answer, so check the scopes in Atlassian Administration.` }); }
    }
  }
  const conn = await kv.get('graph:connection');
  out.push({ name: 'Decision connector connected', ok: !!conn, why: 'Signed decisions become organisational memory the next trace can find.', detail: conn ? 'Signed decisions are written to Teamwork Graph.' : 'Not connected. Signing still works. Atlassian Administration, the site, Connected apps, Parc Fermé, Connections, Connect.' });
  const me = await p.user.jira('/rest/api/3/myself');
  out.push({ name: 'Jira reachable as you', ok: me.status === 200, why: 'Every read is made as the signer.', detail: `status ${me.status}` });
  const cf = await p.app.confluence('/wiki/api/v2/spaces?limit=1');
  out.push({ name: 'Confluence installed', ok: cf.status === 200, why: 'The safety case pages and the held page need it.', detail: cf.status === 200 ? 'Safety case pages can be created.' : 'Not installed. The held page moment is shown in the recorded replay only.' });
  const demo = await kv.get<{ finishedAt?: string; ok?: boolean }>('demo:progress');
  out.push({ name: 'Safety case loaded', ok: !!demo?.finishedAt && demo.ok !== false, why: 'A real change to trace, about a minute.', detail: demo?.finishedAt ? 'Loaded.' : 'Not loaded. Use Load the safety case.' });
  out.push({ name: 'MCP tools exposed', ok: false, manual: true, why: 'Coding agents can call the same checks.', detail: 'The app cannot see this setting. Connected apps, Parc Fermé, turn on Expose tools to MCP-compatible apps.' });
  out.push({ name: 'Gate added to a workflow', ok: false, manual: true, why: 'This is what holds an unsigned change.', detail: 'The app cannot see this setting. Workflow editor, the transition to release, Validators, Parc Fermé gate.' });
  return { checks: out };
});

export const resolverHandler = resolver.getDefinitions();
export { resolverHandler as resolver };

// Workflow validator: the parc ferme gate. Runs as the app, from storage and a fresh reach.
export async function validate(event: any) {
  try { return await validateGate(appPrincipal({ accountId: event?.user?.accountId, cloudId: event?.context?.cloudId }), kv, event.issue.key); }
  catch { return { result: false, errorMessage: GATE.changed }; }
}

// Trigger: marks signed changes stale when links or issues change.
export async function onGraphChange(event: any) {
  const keys: string[] = [];
  if (event?.issue?.key) keys.push(event.issue.key);
  for (const k of [event?.issueLink?.sourceIssueKey, event?.issueLink?.destinationIssueKey]) if (k) keys.push(k);
  if (!keys.length && event?.issueLink) {
    // Link events carry ids. Resolve them to keys with the app.
    const p = appPrincipal({ cloudId: event.context?.cloudId });
    for (const id of [event.issueLink.sourceIssueId, event.issueLink.destinationIssueId]) {
      const r = await p.app.jira(`/rest/api/3/issue/${id}?fields=summary`); if (r.status === 200) keys.push(r.body.key);
    }
  }
  if (!keys.length) return;
  await recheckAfterChange(appPrincipal({ cloudId: event.context?.cloudId }), kv, [...new Set(keys)]);
}

export async function connection(req: any) { return onConnectionChange(kv, req); }
/** No outside service is called, so a connection is always valid. */
export async function validateConnection() { return { success: true }; }

// Rovo and MCP actions. Read only. The caller is the person asking.
const act = (fn: (d: ReturnType<typeof deps>, payload: any) => Promise<unknown>) => async (payload: any, ctx: any) => {
  try {
    const c = ctx?.principal?.accountId ? { accountId: ctx.principal.accountId, cloudId: ctx.cloudId, siteUrl: ctx.siteUrl } : { accountId: ctx?.accountId, cloudId: ctx?.cloudId, siteUrl: ctx?.siteUrl };
    return await fn(deps(c), payload ?? {});
  } catch (e) { return fail(e); }
};
export const actTraceFn = act((d, p) => actTrace(d, String(p.key)));
export const actFindFn = act((d, p) => actFind(d, String(p.query ?? '')));
export const actExplainFn = act((d, p) => actExplain(d, String(p.key)));
export const actSignersFn = act((d, p) => actSigners(d, String(p.key)));
export const actRequestsFn = act(d => actRequests(d));
export const actReleaseFn = act((d, p) => actRelease(d, p.version ? String(p.version) : undefined));

/** Operator entry point: a keyed web trigger so setup and checks need no browser. It only queues or reads the same jobs the UI does. */
export const opsHandler = async (req: { headers: Record<string, string[]>; body?: string }) => {
  const reply = (statusCode: number, body: unknown) => ({ statusCode, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body) });
  const want = process.env.PF_OPS_KEY;
  if (!want || req.headers['x-pf-key']?.[0] !== want) return reply(401, { error: 'UNAUTHORIZED' });
  let b: any = {}; try { b = req.body ? JSON.parse(req.body) : {}; } catch { return reply(400, { error: 'BAD_JSON' }); }
  if (b.action === 'demo.load') {
    await kv.set('demo:progress', { step: 'Queued', done: 0, total: 9, startedAt: new Date().toISOString(), notes: [] });
    await new Queue({ key: 'demo-queue' }).push({ body: { project: b.project ?? 'PFD', accountId: 'app', cloudId: b.cloudId, siteUrl: b.siteUrl } });
    return reply(200, { queued: true });
  }
  if (b.action === 'demo.reset') {
    const p = principal({ accountId: 'app', cloudId: b.cloudId, siteUrl: b.siteUrl });
    return reply(200, await new DemoLoader({ ...p, user: p.app }, kv).reset());
  }
  if (b.action === 'trace') {
    // App-only view for checking the live data. The signer's own view is only available inside the panel.
    const p = principal({ accountId: 'app', cloudId: b.cloudId, siteUrl: b.siteUrl });
    try {
      const stats: Record<string, { n: number; ms: number; max: number }> = {};
      const timed = (name: string, f: any) => async (...args: any[]) => { const t0 = Date.now(); try { return await f(...args); } finally { const d = Date.now() - t0; const x = (stats[name] ??= { n: 0, ms: 0, max: 0 }); x.n++; x.ms += d; x.max = Math.max(x.max, d); } };
      const w = { jira: timed('jira', p.app.jira), confluence: timed('confluence', p.app.confluence) } as typeof p.app;
      const t0 = Date.now();
      const t = await traceChange({ principal: { ...p, app: w, user: w }, kv, twg: null }, b.key);
      const wall = Date.now() - t0;
      const a = t.analysis;
      return reply(200, { key: b.key, nodes: a.nodes.length, byKind: a.nodes.reduce((m: Record<string, number>, n) => ({ ...m, [n.kind]: (m[n.kind] ?? 0) + 1 }), {}), items: a.items.length, asilMax: a.asilMax, independence: a.independenceRequired, eligible: a.eligibleSigners.length, coverage: a.coverage, view: a.view, notes: t.notes, truncated: t.truncated, ms: wall, calls: stats });
    } catch (e) { return reply(200, fail(e)); }
  }
  if (b.action === 'gate' || b.action === 'recheck' || b.action === 'release' || b.action === 'bundle') {
    const p = principal({ accountId: 'app', cloudId: b.cloudId, siteUrl: b.siteUrl });
    try {
      if (b.action === 'gate') return reply(200, await validateGate(p, kv, b.key));
      if (b.action === 'recheck') return reply(200, { stale: await recheckAfterChange({ ...p, user: p.app }, kv, [b.key]) });
      if (b.action === 'release') return reply(200, await releaseView({ ...p, user: p.app }, kv));
      return reply(200, await evidenceBundle({ ...p, user: p.app }, kv, b.version));
    } catch (e) { return reply(200, fail(e)); }
  }
  if (b.action === 'reach') {
    // The app's own reach as plain nodes and edges. Used to record the public replay from real data.
    const p = principal({ accountId: 'app', cloudId: b.cloudId, siteUrl: b.siteUrl });
    try {
      const r = await reachFrom(p.app, b.key, await new Ledger(kv).getPolicy());
      if (!r) return reply(404, { error: 'NOT_FOUND' });
      return reply(200, { changeKey: b.key, recordedAt: new Date().toISOString(), nodes: r.nodes, edges: r.edges, components: r.components });
    } catch (e) { return reply(200, fail(e)); }
  }
  if (b.action === 'connector') {
    // Reports the stored connection and, with push:true, republishes an existing signed decision to Teamwork Graph.
    const p = principal({ accountId: 'app', cloudId: b.cloudId, siteUrl: b.siteUrl });
    try {
      const connected = !!(await kv.get('graph:connection'));
      if (!b.push) return reply(200, { connected });
      const sig = await new Ledger(kv).getSignature(b.key);
      if (!sig) return reply(200, { connected, error: 'NOT_SIGNED' });
      const t = await traceChange({ principal: { ...p, user: p.app }, kv, twg: null }, b.key);
      let detail: unknown; const out = await createPublisher(kv, b.siteUrl ?? '', async r => { try { const x: any = await (await import('@forge/teamwork-graph')).graph.setObjects(r); detail = x; return x; } catch (e: any) { detail = String(e?.message ?? e); return { success: false }; } }).publish(sig, t.analysis);
      return reply(200, { connected, result: out, detail });
    } catch (e) { return reply(200, fail(e)); }
  }
  if (b.action === 'page.access') {
    // Operator control of a page's read restriction, used by the fault campaign and by setup checks.
    const p = principal({ accountId: 'app', cloudId: b.cloudId, siteUrl: b.siteUrl });
    try {
      const id = String(b.pageId);
      if (b.mode === 'readers') return reply(200, { readers: await readers(p.app, id) });
      if (b.mode === 'open') return reply(200, { ok: await clearRestriction(p.app, id) });
      if (b.mode === 'grant') return reply(200, { ok: await grantRead(p.app, id, String(b.accountId)) });
      return reply(200, await restrictRead(p.app, id, Array.isArray(b.accountIds) ? b.accountIds : []));
    } catch (e) { return reply(200, fail(e)); }
  }
  if (b.action === 'request.create' || b.action === 'request.approve' || b.action === 'request.list') {
    // Same service the panel uses, with the page ids and requester named by the operator.
    const p = principal({ accountId: 'app', cloudId: b.cloudId, siteUrl: b.siteUrl });
    try {
      if (b.action === 'request.list') return reply(200, await listRequests(kv));
      if (b.action === 'request.create') return reply(200, await createRequest(p, kv, { changeKey: b.key, pageIds: b.pageIds, requester: b.requester, requesterName: b.requesterName }));
      const r = await approveRequest({ principal: { ...p, user: p.app }, kv, twg: null }, b.request, 'operator');
      return reply(200, r);
    } catch (e) { return reply(200, fail(e)); }
  }
  if (b.action === 'trace.sim') {
    // Reproduces a signer's panel trace on the server: the signer is the app with chosen pages hidden, and the graph answers one hop from REST.
    const p = principal({ accountId: 'app', cloudId: b.cloudId, siteUrl: b.siteUrl });
    try {
      const hide: string[] = (b.hide ?? ['3178501']).map(String);
      const blocked = (path: string) => hide.some(h => new RegExp(`/(pages|content)/${h}(\\b|/|\\?|$)`).test(path));
      const user = { jira: p.app.jira, confluence: async (path: string, init?: any) => blocked(path) ? { status: 404, body: null } : p.app.confluence(path, init) };
      const run = async (_name: string, q: string, params: any) => {
        const id = String(params.item ?? params.id ?? '').split('/').pop();
        if (q === 'links') { const r = await user.jira(`/rest/api/3/issue/${id}?fields=issuelinks`); return { rows: ((r.body?.fields?.issuelinks ?? []) as any[]).filter(l => b.allLinks || l.type?.name === 'Relates').map(l => ({ other: { __typename: 'JiraIssue', id: `issue/${(l.inwardIssue ?? l.outwardIssue).id}` } })), partial: false }; }
        if (q === 'remoteLinks') { const r = await user.jira(`/rest/api/3/issue/${id}/remotelink`); return { rows: ((r.body ?? []) as any[]).map(x => ({ link: { __typename: 'RemoteLink', webUrl: x.object?.url, title: x.object?.title } })), partial: false }; }
        if (q === 'page') { const r = await user.confluence(`/wiki/api/v2/pages/${id}`); return { rows: r.status === 200 ? [{ p: { __typename: 'Page', title: r.body?.title } }] : [], partial: false }; }
        return { rows: [], partial: false };
      };
      const fakeKeys = Object.fromEntries(Object.keys(QUERIES_ALL).map(k => [k, k]));
      const sp = { ...p, user };
      const t = await traceChange({ principal: sp, kv, twg: createTwg(sp, { keys: fakeKeys, run }) }, b.key);
      const a = t.analysis; const c = a.coverage;
      return reply(200, { key: b.key, coverage: c, sentence: coverageSentence(c), view: a.view, notes: t.notes,
        nodes: a.nodes.filter(n => !['change', 'component', 'person', 'team'].includes(n.kind) || n.id !== `issue/${a.changeKey}`).map(n => `${n.visibility} ${n.kind} ${n.key ?? n.id} h${n.hop}`) });
    } catch (e) { return reply(200, fail(e)); }
  }
  if (b.action === 'unsign') {
    // Puts a demo change back to unsigned, with its grants and requests, so the held-item moment can be shown again.
    const l = new Ledger(kv); const k = String(b.key);
    await l.clearSignature(k); await l.removeDecisions(c => c === k); await kv.delete(`grants:${k}`); await kv.delete(`items:${k}`);
    await kv.set('req:all', (await l.requests()).filter(r => r.changeKey !== k));
    return reply(200, { ok: true, key: k });
  }
  if (b.action === 'diag') return reply(200, (await kv.get('diag:lastTrace')) ?? null);
  if (b.action === 'twg') {
    const { QUERIES } = await import('@parc-ferme/core');
    const q = QUERIES[b.query as string]; if (!q) return reply(400, { error: 'UNKNOWN_QUERY' });
    const param = q.paramsSchema[0]!.name;
    try { const out = await runAsApp(q.name, (keys as Record<string, string>)[b.query]!, { [param]: b.value }); return reply(200, { rows: out.rows.slice(0, 5), count: out.rows.length }); }
    catch (e) { return reply(200, { error: (e as Error).message, code: (e as any).code }); }
  }
  if (b.action === 'demo.progress') return reply(200, (await kv.get('demo:progress')) ?? null);
  if (b.action === 'signed') return reply(200, { signed: (await kv.get('decisions')) ?? null });
  return reply(400, { error: 'UNKNOWN_ACTION' });
};
