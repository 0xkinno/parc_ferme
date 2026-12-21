import { GATE } from '@parc-ferme/engine';
import { type KV, type Principal, Ledger, reachFrom, currentReachHash } from '@parc-ferme/core';
import { mirror } from './sign';

/** Decided from Forge storage and a fresh REST reach as the app, never from the issue property. */
export async function validateGate(p: Principal, kv: KV, key: string): Promise<{ result: boolean; errorMessage?: string }> {
  const ledger = new Ledger(kv);
  const stored = await ledger.getSignature(key);
  if (!stored) return { result: false, errorMessage: GATE.unsigned };
  const fresh = await currentReachHash(p, kv, key);
  if (fresh === null || fresh !== stored.reachHash) return { result: false, errorMessage: GATE.changed };
  return { result: true };
}

/**
 * Staleness: re-check the signed changes that the event's issue can reach. Cheap by design,
 * it walks from the event's issue, not from every signed change.
 */
export async function recheckAfterChange(p: Principal, kv: KV, eventKeys: string[]): Promise<string[]> {
  const ledger = new Ledger(kv);
  const signed = await ledger.signedKeys();
  const targets = new Set<string>(eventKeys.filter(k => signed.includes(k)));
  const policy = await ledger.getPolicy();
  for (const k of eventKeys) {
    const r = await reachFrom(p.app, k, policy);
    for (const n of r?.nodes ?? []) if (n.key && signed.includes(n.key)) targets.add(n.key);
  }
  const stale: string[] = [];
  for (const key of targets) {
    const stored = await ledger.getSignature(key);
    const fresh = await currentReachHash(p, kv, key);
    if (stored && fresh !== null && fresh !== stored.reachHash) { stale.push(key); await mirror(p, ledger, key, 'STALE'); }
    // A change that was marked stale and is back to what was signed is current again.
    else if (stored && fresh === stored.reachHash && (await ledger.getState(key)) === 'STALE') await mirror(p, ledger, key, 'SIGNED');
  }
  return stale.sort();
}
