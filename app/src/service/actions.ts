import { coverageSentence, hiddenSentence, checkSigner, INELIGIBLE, kindWord } from '@parc-ferme/engine';
import { type KV, type Principal, type TwgPort, Ledger, traceChange, currentReachHash } from '@parc-ferme/core';
import { listChanges, releaseView } from './release';
import { listRequests } from './requests';

export interface ActionDeps { principal: Principal; kv: KV; twg: TwgPort | null }

/** What a model or an outside coding agent may be told. Hidden items are counted by type, never named. */
export async function actTrace(d: ActionDeps, key: string) {
  const t = await traceChange(d, key);
  const a = t.analysis;
  const counts = { REVERIFY: 0, REVIEW: 0, NOT_AFFECTED: 0 };
  for (const i of a.items) counts[i.impact]++;
  const sig = await new Ledger(d.kv).getSignature(key);
  return {
    changeKey: key, asilMax: a.asilMax, independenceRequired: a.independenceRequired, view: a.view,
    coverage: { seen: a.coverage.seen, hiddenFromYou: a.coverage.hiddenFromYou, notYetInGraph: a.coverage.notYetInGraph, scopeGaps: a.coverage.scopeGaps, complete: a.coverage.complete,
      sentence: coverageSentence(a.coverage), hidden: hiddenSentence(a.coverage) },
    impact: counts,
    items: a.nodes.filter(n => n.visibility === 'SEEN' && !['change', 'person', 'team'].includes(n.kind))
      .map(n => ({ key: n.key, kind: kindWord(n.kind), asil: n.asil, impact: a.items.find(i => i.nodeId === n.id)?.impact })),
    canBeSigned: a.coverage.complete, signed: !!sig, truncated: t.truncated, notes: t.notes, snapshotHash: a.snapshotHash,
  };
}

export async function actFind(d: ActionDeps, query: string) {
  const q = query.trim().toLowerCase(); const ledger = new Ledger(d.kv);
  const rows = [];
  for (const c of await listChanges(d.principal)) {
    if (q && !`${c.key} ${c.summary} ${c.components.join(' ')}`.toLowerCase().includes(q)) continue;
    const sig = await ledger.getSignature(c.key); const st = await ledger.getState(c.key);
    rows.push({ key: c.key, summary: c.summary, components: c.components, state: !sig ? 'UNSIGNED' : st === 'STALE' ? 'STALE' : 'SIGNED' });
    if (rows.length >= 20) break;
  }
  return { count: rows.length, changes: rows };
}

export async function actExplain(d: ActionDeps, key: string) {
  const ledger = new Ledger(d.kv); const sig = await ledger.getSignature(key);
  if (!sig) return { changeKey: key, signed: false, message: 'This change has no signed impact analysis.' };
  const fresh = await currentReachHash(d.principal, d.kv, key);
  return { changeKey: key, signed: true, signedBy: sig.signedBy, signedAt: sig.signedAt, independence: sig.independence, view: sig.view,
    snapshotHash: sig.snapshotHash, changedSinceSigned: fresh === null ? null : fresh !== sig.reachHash };
}

export async function actSigners(d: ActionDeps, key: string) {
  const t = await traceChange(d, key);
  return { changeKey: key, independenceRequired: t.analysis.independenceRequired, membershipSource: t.independence.membershipSource,
    eligible: t.candidates.filter(c => t.analysis.eligibleSigners.includes(c.accountId)).map(c => c.displayName),
    notEligible: t.candidates.filter(c => !t.analysis.eligibleSigners.includes(c.accountId))
      .map(c => ({ name: c.displayName, reason: INELIGIBLE[checkSigner(c.accountId, t.independence).reason!] })) };
}

export async function actRelease(d: ActionDeps, version?: string) {
  const v = await releaseView(d.principal, d.kv);
  const pick = version ? v.versions.filter(x => x.name.toLowerCase() === version.toLowerCase()) : v.versions;
  return { versions: pick.map(x => ({ name: x.name, changes: x.changes.length, unsigned: x.unsigned, regulationEffect: x.effect })) };
}

/** Open access requests the asking person made. Counts and keys only: what is held is never named. */
export async function actRequests(d: ActionDeps) {
  const mine = await listRequests(d.kv, { requester: d.principal.accountId });
  return { count: mine.length, requests: mine.map(r => ({ request: r.key, change: r.changeKey, items: r.pageIds.length, status: r.status, askedAt: r.createdAt.slice(0, 10), approvedAt: r.approvedAt?.slice(0, 10) })) };
}
