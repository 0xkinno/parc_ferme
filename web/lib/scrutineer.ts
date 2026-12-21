import { traceChange, TraceError, type Apis, type KV, type Principal } from '@parc-ferme/core';
import type { Analysis } from '@parc-ferme/engine';
import { agentMessage, isTerminal, taskOf, type A2ATask, type ParsedMessage, type TaskState } from './a2a.js';
import { propertyKv } from './propertyKv.js';

export interface Ctx { cloudId: string; siteUrl: string; app: Apis; twg?: Parameters<typeof traceChange>[0]['twg']; now?: () => string }
export interface TaskRecord { id: string; contextId: string; state: TaskState; text: string; issueKey: string; messageId: string; updatedAt: string }

const PROP = 'parc-ferme-task';
const SIGN_PROP = 'parc-ferme-scrutineer';

export const taskIdFor = (issueKey: string, nonce = crypto.randomUUID().slice(0, 8)) => `pf-${issueKey}-${nonce}`;
export const issueOfTask = (id: string) => /^pf-([A-Z][A-Z0-9]{1,9}-\d{1,7})-[0-9a-f]{8}$/.exec(id)?.[1];

export async function readTask(app: Apis, id: string): Promise<TaskRecord | undefined> {
  const key = issueOfTask(id); if (!key) return undefined;
  const r = await app.jira(`/rest/api/3/issue/${key}/properties/${PROP}`);
  const v = r.status === 200 ? (r.body?.value as TaskRecord | undefined) : undefined;
  return v && v.id === id ? v : undefined;
}
export async function writeTask(app: Apis, t: TaskRecord) {
  await app.jira(`/rest/api/3/issue/${t.issueKey}/properties/${PROP}`, { method: 'PUT', body: t });
}
export const toTask = (t: TaskRecord): A2ATask => taskOf(t.id, t.contextId, t.state, t.text, t.updatedAt);

const adf = (lines: string[]) => ({ type: 'doc', version: 1, content: lines.map(l => ({ type: 'paragraph', content: [{ type: 'text', text: l }] })) });

export function summarise(a: Analysis, notes: string[]): string[] {
  const c = a.coverage;
  const lines = [
    `Impact analysis drafted for ${a.changeKey}: ${a.items.length} items to decide, highest ASIL ${a.asilMax}, independence ${a.independenceRequired} required.`,
    `Coverage as the app reaches it: ${c.seen} seen, ${c.hiddenFromYou} hidden from the app's own view, ${c.notYetInGraph} not yet in graph, ${c.scopeGaps.length} scope gap.`,
    a.eligibleSigners.length ? `Eligible independent signers: ${a.eligibleSigners.length}.` : 'No eligible independent signer was found. The gate will refuse this change until one exists.',
    'Scrutineer drafts and routes. It does not sign. A human signer opens the panel and signs against their own view.',
    ...notes,
  ];
  return lines;
}

/** One summary comment per change: updated in place on a repeat run. */
async function upsertComment(app: Apis, key: string, lines: string[], commentId?: string): Promise<string | undefined> {
  if (commentId) {
    const r = await app.jira(`/rest/api/3/issue/${key}/comment/${commentId}`, { method: 'PUT', body: { body: adf(lines) } });
    if (r.status === 200) return commentId;
  }
  const r = await app.jira(`/rest/api/3/issue/${key}/comment`, { method: 'POST', body: { body: adf(lines) } });
  return r.status === 201 ? String(r.body?.id) : undefined;
}

export interface Run { task: TaskRecord; progress: string[] }

/** Runs the whole job. `emit` receives each progress line so the stream can show work as it happens. */
export async function runScrutineer(ctx: Ctx, msg: ParsedMessage, record: TaskRecord, emit: (t: TaskRecord) => Promise<void> | void): Promise<TaskRecord> {
  const now = ctx.now ?? (() => new Date().toISOString());
  const step = async (state: TaskState, text: string) => { record = { ...record, state, text, updatedAt: now() }; await writeTask(ctx.app, record); await emit(record); };
  if (!msg.issueKey) return finish(await step('TASK_STATE_INPUT_REQUIRED', 'Tell me which change to look at, for example "assess PF-12". Or assign me a work item.'));
  await step('TASK_STATE_WORKING', `Reading ${msg.issueKey} and what it reaches.`);
  const principal: Principal = { accountId: msg.agentAccountId ?? 'scrutineer', cloudId: ctx.cloudId, siteUrl: ctx.siteUrl, user: ctx.app, app: ctx.app };
  const kv: KV = propertyKv(ctx.app.jira);
  try {
    const out = await traceChange({ principal, kv, twg: ctx.twg ?? null, now }, msg.issueKey);
    const a = out.analysis;
    await step('TASK_STATE_WORKING', `Traced ${a.nodes.length} items. Writing the draft back.`);
    const lines = summarise(a, out.notes);
    const prev = await ctx.app.jira(`/rest/api/3/issue/${msg.issueKey}/properties/${SIGN_PROP}`);
    const commentId = await upsertComment(ctx.app, msg.issueKey, lines, prev.status === 200 ? prev.body?.value?.commentId : undefined);
    await ctx.app.jira(`/rest/api/3/issue/${msg.issueKey}/properties/${SIGN_PROP}`, { method: 'PUT', body: { commentId, tracedAt: a.tracedAt, snapshotHash: a.snapshotHash, asilMax: a.asilMax, eligibleSigners: a.eligibleSigners } });
    const signer = a.eligibleSigners[0];
    if (signer && (msg.invocation === 'ISSUE_ASSIGNMENT' || msg.invocation === 'ISSUE_WORKFLOW_ASSIGNMENT')) {
      await ctx.app.jira(`/rest/api/3/issue/${msg.issueKey}/assignee`, { method: 'PUT', body: { accountId: signer } });
      lines.push('Assigned to an eligible independent signer.');
    }
    return finish(await step('TASK_STATE_COMPLETED', lines.join(' ')));
  } catch (e) {
    if (e instanceof TraceError) return finish(await step('TASK_STATE_FAILED', e.message));
    return finish(await step('TASK_STATE_FAILED', 'Scrutineer could not finish. Nothing was changed on the work item beyond this status.'));
  }
  function finish(_r: unknown): TaskRecord { return record; }
}
export { agentMessage, isTerminal };
