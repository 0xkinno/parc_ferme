import { Ledger, traceChange, reachFrom, nowIso, type KV, type Principal, type TwgPort, type RequestRecord } from '@parc-ferme/core';
import { grantRead, readers } from './access';

export interface ReqDeps { principal: Principal; kv: KV; twg: TwgPort | null; now?: () => string }

/** What the signer cannot open, as page ids. Titles are never read here, so they cannot leak into a request. */
export async function hiddenPages(deps: ReqDeps, changeKey: string) {
  const t = await traceChange(deps, changeKey);
  const hidden = t.analysis.nodes.filter(n => n.visibility === 'HIDDEN_FROM_YOU');
  // A hidden node carries an opaque id on purpose. The page ids come from the app's own reach, minus what the signer sees.
  const reach = hidden.length ? await reachFrom(deps.principal.app, changeKey, await new Ledger(deps.kv).getPolicy()) : null;
  const seen = new Set(t.analysis.nodes.filter(n => n.visibility === 'SEEN').map(n => n.id));
  const pageIds = (reach?.nodes ?? []).filter(n => n.kind === 'page' && !seen.has(n.id)).map(n => n.id.replace(/^page\//, ''));
  return { hidden, pageIds, trace: t };
}

/** Files one Jira work item that asks for access. It says how many items and for which change, never what they are called. */
export async function createRequest(p: Principal, kv: KV, input: { changeKey: string; pageIds: string[]; requester: string; requesterName?: string; now?: string }) {
  const ledger = new Ledger(kv);
  const open = (await ledger.requests()).find(r => r.status === 'OPEN' && r.changeKey === input.changeKey && r.requester === input.requester);
  if (open) return { ...open, existing: true as const };
  const project = input.changeKey.split('-')[0]!;
  const n = input.pageIds.length;
  const r = await p.app.jira('/rest/api/3/issue', { method: 'POST', body: { fields: {
    project: { key: project }, issuetype: { name: 'Task' }, labels: ['pf-access-request'],
    summary: `Access request: ${n} Confluence ${n === 1 ? 'page' : 'pages'} for ${input.changeKey}`,
    description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: `${input.requesterName ?? 'A signer'} cannot open ${n} ${n === 1 ? 'item' : 'items'} that ${input.changeKey} reaches, so cannot sign its impact analysis. Approve in Parc Fermé, Release room, Requests. Nothing about the hidden items is written here.` }] }] },
  } } });
  if (r.status !== 201 || !r.body?.key) throw new Error(`The request could not be filed (${r.status}).`);
  await p.app.jira('/rest/api/3/issueLink', { method: 'POST', body: { type: { name: 'Relates' }, inwardIssue: { key: r.body.key }, outwardIssue: { key: input.changeKey } } });
  const rec: RequestRecord = { key: r.body.key, changeKey: input.changeKey, requester: input.requester, requesterName: input.requesterName, pageIds: input.pageIds, status: 'OPEN', createdAt: input.now ?? nowIso() };
  await ledger.saveRequest(rec);
  return { ...rec, existing: false as const };
}

export async function listRequests(kv: KV, filter?: { requester?: string }) {
  const all = await new Ledger(kv).requests();
  return filter?.requester ? all.filter(r => r.requester === filter.requester) : all;
}

async function isAdmin(p: Principal) {
  const r = await p.user.jira('/rest/api/3/mypermissions?permissions=ADMINISTER');
  return r.status === 200 && r.body?.permissions?.ADMINISTER?.havePermission === true;
}

export type ApproveResult = { ok: true; request: RequestRecord; granted: string[] } | { ok: false; error: 'NOT_ALLOWED' | 'NOT_FOUND' | 'ALREADY' | 'FAILED'; message: string };

/**
 * Adds the requester to the read restriction of each page, as the app, and records who approved and when.
 * In the demo the person approving plays the vehicle maker's safety lead; only a site admin can.
 */
export async function approveRequest(deps: ReqDeps, requestKey: string, approverName?: string): Promise<ApproveResult> {
  const p = deps.principal; const ledger = new Ledger(deps.kv);
  const rec = (await ledger.requests()).find(r => r.key === requestKey);
  if (!rec) return { ok: false, error: 'NOT_FOUND', message: 'No such request.' };
  if (rec.status === 'APPROVED') return { ok: false, error: 'ALREADY', message: 'This request was already approved.' };
  if (p.accountId !== 'app' && !(await isAdmin(p))) return { ok: false, error: 'NOT_ALLOWED', message: 'Only a site admin can approve in this demo, acting as the vehicle maker\'s safety lead.' };
  const granted: string[] = [];
  for (const id of rec.pageIds) {
    const current = await readers(p.app, id);
    if (current.includes(rec.requester)) { granted.push(`page/${id}`); continue; }
    if (await grantRead(p.app, id, rec.requester)) granted.push(`page/${id}`);
  }
  if (granted.length !== rec.pageIds.length) return { ok: false, error: 'FAILED', message: 'Not every page could be opened to the requester. Nothing was recorded.' };
  const at = (deps.now ?? nowIso)();
  const done: RequestRecord = { ...rec, status: 'APPROVED', approvedBy: p.accountId, approvedAt: at };
  await ledger.saveRequest(done);
  await ledger.addGrant({ request: rec.key, changeKey: rec.changeKey, requester: rec.requester, approver: p.accountId, approverName, at, nodeIds: granted });
  await p.app.jira(`/rest/api/3/issue/${rec.key}/comment`, { method: 'POST', body: { body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: `Approved ${at.slice(0, 10)}. ${granted.length} ${granted.length === 1 ? 'page was' : 'pages were'} opened to the requester.` }] }] } } });
  const tr = await p.app.jira(`/rest/api/3/issue/${rec.key}/transitions`);
  const done_ = tr.status === 200 ? (tr.body?.transitions ?? []).find((t: any) => t.to?.statusCategory?.key === 'done') : undefined;
  if (done_) await p.app.jira(`/rest/api/3/issue/${rec.key}/transitions`, { method: 'POST', body: { transition: { id: done_.id } } });
  return { ok: true, request: done, granted };
}

/** People who can open every hidden item, checked as the app against each page's read restriction. */
export async function cosignCandidates(deps: ReqDeps, changeKey: string) {
  const { pageIds, hidden, trace } = await hiddenPages(deps, changeKey);
  if (hidden.length !== pageIds.length) return { people: [], note: 'Some hidden items are not pages, so who can open them cannot be checked.' };
  let allowed: Set<string> | undefined;
  for (const id of pageIds) {
    const r = await readers(deps.principal.app, id);
    if (!r.length) continue;
    const prev: Set<string> | undefined = allowed; allowed = prev ? new Set([...prev].filter((a: string) => r.includes(a))) : new Set(r);
  }
  const people = trace.candidates.filter(c => c.accountId !== deps.principal.accountId && (!allowed || allowed.has(c.accountId)));
  return { people, note: people.length ? '' : 'Nobody else on this site can open every hidden item.' };
}
