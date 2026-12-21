import { graph } from '@forge/teamwork-graph';
import type { Analysis, Signature } from '@parc-ferme/engine';
import type { KV } from '@parc-ferme/core';
import type { Publisher } from '../service/sign';

export const CONNECTION_KEY = 'graph:connection';

/** Builds the document written back into Teamwork Graph. Pure, so it is tested without the SDK. */
export function decisionDocument(sig: Signature, a: Analysis, siteUrl: string, now = Date.now()) {
  const reverify = a.items.filter(i => i.impact === 'REVERIFY').length;
  const text = [
    `Impact analysis ${sig.changeKey}, signed ${sig.signedAt.slice(0, 10)}.`,
    `Highest ASIL reached: ${a.asilMax}. Independence ${sig.independence}.`,
    `${a.items.length} items traced, ${reverify} to re-verify, ${a.coverage.seen} seen, ${a.coverage.hiddenFromYou} hidden from the signer.`,
    `Snapshot ${sig.snapshotHash}.`,
  ].join('\n');
  return {
    schemaVersion: '1.0', id: `pf-${sig.changeKey}`, updateSequenceNumber: now,
    displayName: `Impact analysis ${sig.changeKey}, signed`,
    url: `${siteUrl}/browse/${sig.changeKey}`, createdAt: sig.signedAt, lastUpdatedAt: sig.signedAt,
    permissions: [{ accessControls: [{ principals: [{ type: 'EVERYONE' }] }] }],
    associations: { set: [{ associationType: 'issueIdOrKeys', values: [sig.changeKey] }], lastUpdatedAt: sig.signedAt },
    'atlassian:document': { type: { category: 'DOCUMENT', mimeType: 'text/plain' }, content: { mimeType: 'text/plain', text } },
  };
}

export function createPublisher(kv: KV, siteUrl: string, setObjects: (req: any) => Promise<{ success: boolean; error?: string }> = req => graph.setObjects(req) as any): Publisher {
  return {
    async publish(sig, a) {
      const connectionId = await kv.get<string>(CONNECTION_KEY);
      if (!connectionId) return 'NO_CONNECTION';
      const res = await setObjects({ objects: [decisionDocument(sig, a, siteUrl)], connectionId });
      return res.success ? 'PUSHED' : 'FAILED';
    },
  };
}

export async function onConnectionChange(kv: KV, req: { action: 'CREATED' | 'UPDATED' | 'DELETED'; connectionId: string }) {
  if (req.action === 'DELETED') await kv.delete(CONNECTION_KEY); else await kv.set(CONNECTION_KEY, req.connectionId);
  return { success: true, message: req.action === 'DELETED' ? 'Connection removed.' : 'Connection saved.' };
}
