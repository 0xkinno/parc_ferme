import type { Policy, TraceNode } from './model.js';

export function tagsFor(node: Pick<TraceNode, 'key' | 'title'>, policy: Policy): string[] {
  const out = new Set<string>();
  for (const [component, tags] of Object.entries(policy.componentTags)) {
    if (node.key === component || node.title === component) tags.forEach(t => out.add(t));
  }
  return [...out].sort();
}

export interface ReleaseChange { key: string; state: 'SIGNED' | 'UNSIGNED' | 'STALE'; components: string[] }
export interface RxswinRow { tag: string; changes: string[]; unsigned: string[] }

/** Which regulation tags a release touches, and which of those changes are still unsigned. It drafts; people decide. */
export function releaseEffect(changes: ReleaseChange[], policy: Policy): RxswinRow[] {
  const rows = new Map<string, RxswinRow>();
  for (const c of changes) {
    for (const comp of c.components) {
      for (const tag of policy.componentTags[comp] ?? []) {
        const r = rows.get(tag) ?? { tag, changes: [], unsigned: [] };
        if (!r.changes.includes(c.key)) r.changes.push(c.key);
        if (c.state !== 'SIGNED' && !r.unsigned.includes(c.key)) r.unsigned.push(c.key);
        rows.set(tag, r);
      }
    }
  }
  return [...rows.values()].map(r => ({ ...r, changes: r.changes.sort(), unsigned: r.unsigned.sort() })).sort((a, b) => a.tag.localeCompare(b.tag));
}
