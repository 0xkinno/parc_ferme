import type { Asil, NodeKind } from '@parc-ferme/engine';

export interface IssueLite {
  id: string; key: string; summary: string; issueType: string; labels: string[]; components: string[];
  assignee?: string; reporter?: string; links: Array<{ type: string; otherId: string; otherKey: string }>;
}

const ASIL_RE = /^asil[-_:]?(qm|a|b|c|d)$/i;

export function asilOf(labels: string[]): Asil | undefined {
  for (const l of labels) { const m = ASIL_RE.exec(l); if (m) return m[1]!.toUpperCase() as Asil; }
  return undefined;
}

export function kindOf(i: Pick<IssueLite, 'issueType' | 'labels'>): NodeKind {
  const t = i.issueType.toLowerCase();
  const labels = i.labels.map(l => l.toLowerCase());
  if (labels.includes('pf-kind-change') || t === 'change request') return 'change';
  if (labels.includes('pf-kind-requirement') || t === 'safety requirement') return 'requirement';
  if (labels.includes('pf-kind-verification') || t === 'verification') return 'verification';
  if (asilOf(i.labels)) return 'requirement';
  if (/test|verif/.test(t)) return 'verification';
  return 'change';
}

export function componentsOf(i: Pick<IssueLite, 'components' | 'labels'>): string[] {
  const fromLabels = i.labels.filter(l => /^comp-/i.test(l)).map(l => l.replace(/^comp-/i, '').toLowerCase());
  return [...new Set([...i.components.map(c => c.toLowerCase()), ...fromLabels])].sort();
}

export function parseIssue(raw: any): IssueLite {
  const f = raw?.fields ?? {};
  const links: IssueLite['links'] = [];
  for (const l of f.issuelinks ?? []) {
    const other = l.outwardIssue ?? l.inwardIssue;
    if (other?.id && other?.key) links.push({ type: l.type?.name ?? 'Relates', otherId: String(other.id), otherKey: other.key });
  }
  return {
    id: String(raw.id), key: raw.key, summary: f.summary ?? '', issueType: f.issuetype?.name ?? '', labels: f.labels ?? [],
    components: (f.components ?? []).map((c: any) => c.name), assignee: f.assignee?.accountId, reporter: f.reporter?.accountId, links,
  };
}

export type RemoteKind = { kind: 'code'; ref: string } | { kind: 'page'; pageId: string } | null;
export function classifyRemoteLink(url: string): RemoteKind {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.hostname === 'github.com' || u.hostname.endsWith('.github.com') || u.hostname.endsWith('bitbucket.org') || u.hostname.endsWith('gitlab.com')) {
    return /\/(commit|commits|pull|pulls|merge_requests|pull-requests)\//.test(u.pathname) ? { kind: 'code', ref: `${u.hostname}${u.pathname}` } : null;
  }
  const m = /\/wiki\/spaces\/[^/]+\/pages\/(\d+)/.exec(u.pathname) ?? /\/wiki\/x\/.*?pageId=(\d+)/.exec(u.href);
  return m ? { kind: 'page', pageId: m[1]! } : null;
}
