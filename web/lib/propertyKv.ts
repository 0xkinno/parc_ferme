import type { Http, KV } from '@parc-ferme/core';

/**
 * Scrutineer has no storage of its own. It reads what the Forge side mirrors into Jira:
 * the policy, the signed decisions (found with the pfState search alias) and a change's item decisions.
 * It never writes ledger data. Writes are refused so a bug cannot create a second source of truth.
 */
export function propertyKv(app: Http): KV {
  return {
    async get<T>(key: string): Promise<T | undefined> {
      if (key === 'policy') return undefined;
      const items = /^items:(.+)$/.exec(key)?.[1];
      if (items) {
        const r = await app(`/rest/api/3/issue/${encodeURIComponent(items)}/properties/parc-ferme-items`);
        return r.status === 200 ? (r.body?.value as T) : undefined;
      }
      if (key === 'decisions') {
        const jql = encodeURIComponent('pfState = SIGNED');
        const r = await app(`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=summary,labels,components&properties=parc-ferme`);
        if (r.status !== 200) return undefined;
        const out = (r.body?.issues ?? []).map((i: any) => {
          const p = i.properties?.['parc-ferme'] ?? {};
          const comps = [...(i.fields?.components ?? []).map((c: any) => String(c.name).toLowerCase()),
            ...(i.fields?.labels ?? []).filter((l: string) => /^comp-/i.test(l)).map((l: string) => l.replace(/^comp-/i, '').toLowerCase())];
          return { changeKey: i.key, components: [...new Set(comps)].sort(), asil: p.asilMax ?? 'QM', signedBy: p.signedBy ?? 'unknown', signedAt: p.signedAt ?? '', snapshotHash: p.snapshotHash ?? '', summary: i.fields?.summary ?? '' };
        });
        return out as T;
      }
      return undefined;
    },
    async set() { throw new Error('Scrutineer does not write ledger data.'); },
    async delete() { throw new Error('Scrutineer does not write ledger data.'); },
  };
}
