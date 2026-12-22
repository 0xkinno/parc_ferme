import { canSign, makeSignature, grantSeal, type Analysis, type Signature, type RefusalReason } from '@parc-ferme/engine';
import { type KV, type Principal, type TwgPort, Ledger, traceChange, type TraceOutput, nowIso, pool } from '@parc-ferme/core';
import { STATEMENT, REVERIFY_SUMMARY } from '../copy';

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
  // Items that became visible through an approved request are cited in the signature, sealed to this snapshot.
  const seen = new Set(t.analysis.nodes.filter(n => n.visibility === 'SEEN').map(n => n.id));
  const grants = (await ledger.grants(changeKey)).filter(g => g.requester === p.accountId && g.nodeIds.every(id => seen.has(id)));
  if (grants.length) sig.accessGrants = await Promise.all(grants.map(async g => {
    const base = { request: g.request, requester: g.requester, approver: g.approver, at: g.at, nodeIds: g.nodeIds };
    return { ...base, seal: await grantSeal(base, changeKey, sig.snapshotHash) };
  }));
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
  // One open re-verification task per item: signing again does not file duplicates.
  const cur = await p.app.jira(`/rest/api/3/issue/${encodeURIComponent(changeKey)}?fields=issuelinks`);
  const have = new Set<string>(((cur.body?.fields?.issuelinks ?? []) as any[]).map(l => (l.inwardIssue ?? l.outwardIssue)?.fields?.summary).filter(Boolean));
  const want = a.items.filter(i => i.impact === 'REVERIFY' && !have.has(REVERIFY_SUMMARY(a.nodes.find(n => n.id === i.nodeId)?.key ?? '', changeKey)));
  const out: Array<{ key: string; for: string }> = [];
  await pool(want, 4, async i => {
    const node = a.nodes.find(n => n.id === i.nodeId);
    if (!node?.key || node.visibility !== 'SEEN') return;
    const r = await p.app.jira('/rest/api/3/issue', { method: 'POST', body: { fields: {
      project: { key: project }, issuetype: { name: 'Task' }, summary: REVERIFY_SUMMARY(node.key, changeKey), labels: ['pf-reverify'],
      ...(node.owner ? { assignee: { accountId: node.owner } } : {}),
    } } });
    if (r.status === 201 && r.body?.key) {
      out.push({ key: r.body.key, for: node.key });
      await p.app.jira('/rest/api/3/issueLink', { method: 'POST', body: { type: { name: 'Relates' }, inwardIssue: { key: r.body.key }, outwardIssue: { key: changeKey } } });
    }
  });
  return out;
}
