import { canSign, makeSignature, type Analysis, type Signature, type RefusalReason } from '@parc-ferme/engine';
import type { KV, Principal, TwgPort } from '../ports';
import { STATEMENT, REVERIFY_SUMMARY } from '../copy';
import { Ledger } from './ledger';
import { traceChange, type TraceOutput } from './tracer';
import { nowIso } from './util';

export interface Publisher { publish(sig: Signature, a: Analysis): Promise<'PUSHED' | 'NO_CONNECTION' | 'FAILED'> }
export interface SignDeps { principal: Principal; kv: KV; twg: TwgPort | null; publisher?: Publisher; now?: () => string }
export type SignResult =
  | { ok: true; signature: Signature; tasks: Array<{ key: string; for: string }>; graph: 'PUSHED' | 'NO_CONNECTION' | 'FAILED' | 'SKIPPED' }
  | { ok: false; reasons: RefusalReason[]; detail?: string };

/**
 * The signer is the Forge invocation context, never an argument. The analysis is traced again as that
 * person at the moment of signing, and must equal the hash they were looking at.
 */
export async function signChange(
  deps: SignDeps, changeKey: string, expectedHash: string,
  decisions: Record<string, { impact: 'REVERIFY' | 'REVIEW' | 'NOT_AFFECTED'; reason: string }>,
): Promise<SignResult> {
  const ledger = new Ledger(deps.kv);
  const p = deps.principal;
  for (const [nodeId, d] of Object.entries(decisions)) {
    if (!d.reason?.trim()) continue;
    await ledger.setItemDecision(changeKey, nodeId, { impact: d.impact, reason: d.reason.trim(), decidedBy: p.accountId });
  }
  const t: TraceOutput = await traceChange(deps, changeKey);
  if (t.analysis.snapshotHash !== expectedHash) return { ok: false, reasons: ['STALE'] };
  const verdict = canSign(t.analysis, p.accountId, t.independence);
  if (!verdict.ok) return { ok: false, reasons: verdict.reasons, detail: verdict.detail };

  const signedAt = (deps.now ?? nowIso)();
  const sig = await makeSignature(t.analysis, p.accountId, signedAt, t.reachHash, STATEMENT);
  await ledger.saveSignature(sig);
  await ledger.saveSignedAnalysis(t.analysis);
  const components = [...new Set(t.analysis.nodes.filter(n => n.kind === 'component' && n.key).map(n => n.key!))];
  await ledger.addDecision({
    changeKey, components, asil: t.analysis.asilMax, signedBy: p.accountId, signedAt, snapshotHash: sig.snapshotHash,
    summary: `Impact analysis ${changeKey}, signed`,
  });

  const tasks = await createReverification(p, changeKey, t.analysis);
  const graph = deps.publisher ? await deps.publisher.publish(sig, t.analysis).catch(() => 'FAILED' as const) : 'SKIPPED' as const;
  await mirror(p, ledger, changeKey, 'SIGNED', t.analysis);
  return { ok: true, signature: sig, tasks, graph };
}

export async function mirror(p: Principal, ledger: Ledger, key: string, state: 'SIGNED' | 'STALE' | 'UNSIGNED' | 'TRACED', a?: Pick<Analysis, 'asilMax' | 'coverage'>) {
  const value = { state, asilMax: a?.asilMax ?? 'QM', hidden: a?.coverage.hiddenFromYou ?? 0 };
  if (state === 'SIGNED' || state === 'STALE') await ledger.setState(key, state);
  await p.app.jira(`/rest/api/3/issue/${encodeURIComponent(key)}/properties/parc-ferme`, { method: 'PUT', body: value });
  const fieldId = await ledger.getFieldId();
  if (fieldId) await p.app.jira(`/rest/api/3/issue/${encodeURIComponent(key)}`, { method: 'PUT', body: { fields: { [fieldId]: `${value.state} ASIL ${value.asilMax}` } } });
}

async function createReverification(p: Principal, changeKey: string, a: Analysis) {
  const project = changeKey.split('-')[0]!;
  const want = a.items.filter(i => i.impact === 'REVERIFY');
  const out: Array<{ key: string; for: string }> = [];
  for (const i of want) {
    const node = a.nodes.find(n => n.id === i.nodeId);
    if (!node?.key || node.visibility !== 'SEEN') continue;
    const r = await p.app.jira('/rest/api/3/issue', { method: 'POST', body: { fields: {
      project: { key: project }, issuetype: { name: 'Task' }, summary: REVERIFY_SUMMARY(node.key, changeKey), labels: ['pf-reverify'],
      ...(node.owner ? { assignee: { accountId: node.owner } } : {}),
    } } });
    if (r.status === 201 && r.body?.key) {
      out.push({ key: r.body.key, for: node.key });
      await p.app.jira('/rest/api/3/issueLink', { method: 'POST', body: { type: { name: 'Relates' }, inwardIssue: { key: r.body.key }, outwardIssue: { key: changeKey } } });
    }
  }
  return out;
}
