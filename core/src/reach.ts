import type { TraceEdge, Policy } from '@parc-ferme/engine';
import { DEFAULT_POLICY } from '@parc-ferme/engine';
import type { Apis, ReachNode, ReachResult } from './ports.js';
import { pool } from './util.js';
import { asilOf, classifyRemoteLink, componentsOf, kindOf, parseIssue, type IssueLite } from './kinds.js';

const FIELDS = 'summary,issuetype,labels,components,assignee,reporter,issuelinks';

export async function getIssue(apis: Apis, idOrKey: string): Promise<IssueLite | null> {
  const r = await apis.jira(`/rest/api/3/issue/${encodeURIComponent(idOrKey)}?fields=${FIELDS}`);
  if (r.status === 404 || r.status === 403 || r.status === 401) return null;
  if (r.status !== 200) throw new Error(`jira ${r.status}`);
  return parseIssue(r.body);
}

export async function getPageTitle(apis: Apis, pageId: string): Promise<string | null> {
  const r = await apis.confluence(`/wiki/api/v2/pages/${encodeURIComponent(pageId)}`);
  if (r.status === 404 || r.status === 403 || r.status === 401) return null;
  if (r.status !== 200) throw new Error(`confluence ${r.status}`);
  return r.body?.title ?? '';
}

/** Many work items in one request. A person's own permissions decide which ones come back. */
export async function getIssues(apis: Apis, ids: string[]): Promise<Map<string, IssueLite | null>> {
  const out = new Map<string, IssueLite | null>();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const r = await apis.jira(`/rest/api/3/search/jql?jql=${encodeURIComponent(`id in (${chunk.join(',')})`)}&fields=${FIELDS}&maxResults=100`);
    if (r.status === 200 && Array.isArray(r.body?.issues)) {
      for (const raw of r.body.issues) { const it = parseIssue(raw); out.set(it.id, it); }
      for (const id of chunk) if (!out.has(id)) out.set(id, null);
    } else {
      await pool(chunk, 8, async id => { out.set(id, await getIssue(apis, id)); });
    }
  }
  return out;
}

async function remoteLinks(apis: Apis, issueId: string): Promise<Array<{ title: string; url: string }>> {
  const r = await apis.jira(`/rest/api/3/issue/${encodeURIComponent(issueId)}/remotelink`);
  if (r.status !== 200 || !Array.isArray(r.body)) return [];
  return r.body.map((x: any) => ({ title: x.object?.title ?? '', url: x.object?.url ?? '' })).filter(x => x.url);
}

/**
 * Walks issue links, remote links and Confluence page links from the change as one caller.
 * Run with app apis it is the app's reach. Run with user apis it is the REST view of that person.
 */
export type RemoteCache = Map<string, Promise<Array<{ title: string; url: string }>>>;

export async function reachFrom(apis: Apis, changeKey: string, policy: Policy = DEFAULT_POLICY, shared?: { cache: RemoteCache; apis: Apis }): Promise<ReachResult | null> {
  const start = await getIssue(apis, changeKey);
  if (!start) return null;
  const nodes = new Map<string, ReachNode>();
  const edges: TraceEdge[] = [];
  const seenEdge = new Set<string>();
  const addEdge = (from: string, to: string, rel: string, via: TraceEdge['via']) => {
    const k = `${from}|${to}|${rel}`; if (seenEdge.has(k)) return; seenEdge.add(k); edges.push({ from, to, rel, via });
  };
  const idOf = (i: IssueLite) => `issue/${i.id}`;
  const queue: Array<{ issue: IssueLite; hop: number }> = [{ issue: start, hop: 0 }];
  const visited = new Set<string>([start.id]);
  let truncated = false;
  const authors = new Set<string>();

  nodes.set(idOf(start), { id: idOf(start), kind: 'change', key: start.key, title: start.summary, hop: 0, owner: start.assignee });
  const compNodes = (i: IssueLite, hop: number) => {
    for (const c of componentsOf(i)) {
      const cid = `component/${c}`;
      if (!nodes.has(cid)) nodes.set(cid, { id: cid, kind: 'component', key: c, title: c, hop: hop + 1 });
      addEdge(idOf(i), cid, 'part_of', 'jira');
    }
  };
  compNodes(start, 0);
  if (start.reporter) authors.add(start.reporter);

  // Level by level, with each level fetched concurrently. Results are applied in a fixed order, so the output is deterministic.
  let level = queue.splice(0);
  while (level.length) {
    const live = level.filter(x => x.hop < policy.hopLimit);
    if (!live.length) break;
    const rlsAll = await pool(live, 8, x => {
      if (!shared) return remoteLinks(apis, x.issue.id);
      let pr = shared.cache.get(x.issue.id);
      if (!pr) { pr = remoteLinks(shared.apis, x.issue.id); shared.cache.set(x.issue.id, pr); }
      return pr;
    });
    const pageIds = new Set<string>();
    for (const rls of rlsAll) for (const rl of rls) { const c = classifyRemoteLink(rl.url); if (c && c.kind !== 'code' && !nodes.has(`page/${c.pageId}`)) pageIds.add(c.pageId); }
    const titles = new Map<string, string | null>();
    await pool([...pageIds], 8, async id => { titles.set(id, await getPageTitle(apis, id)); });
    const wanted: string[] = [];
    live.forEach(({ issue, hop }, i) => {
      for (const rl of rlsAll[i]!) {
        const c = classifyRemoteLink(rl.url);
        if (!c) continue;
        if (c.kind === 'code') {
          const cid = `code/${c.ref}`;
          if (!nodes.has(cid)) nodes.set(cid, { id: cid, kind: 'code', key: rl.title || c.ref, title: rl.title || c.ref, hop: hop + 1 });
          addEdge(idOf(issue), cid, 'remote_link', 'jira');
        } else {
          const pid = `page/${c.pageId}`;
          const title = titles.get(c.pageId);
          if (!nodes.has(pid) && title !== null && title !== undefined) nodes.set(pid, { id: pid, kind: 'page', key: c.pageId, title, hop: hop + 1 });
          if (nodes.has(pid)) addEdge(idOf(issue), pid, 'documents', 'confluence');
        }
      }
      for (const l of issue.links) if (!visited.has(l.otherId) && !wanted.includes(l.otherId)) wanted.push(l.otherId);
    });
    const room = Math.max(0, policy.nodeLimit - nodes.size);
    if (wanted.length > room) truncated = true;
    const fetched = await getIssues(apis, wanted.slice(0, room));
    const next: Array<{ issue: IssueLite; hop: number }> = [];
    for (const { issue, hop } of live) {
      for (const l of issue.links) {
        if (nodes.size >= policy.nodeLimit) { truncated = true; break; }
        const oid = `issue/${l.otherId}`;
        if (!visited.has(l.otherId)) {
          visited.add(l.otherId);
          const other = fetched.get(l.otherId);
          // Re-verification tasks the app files after a signature are consequences of it, not part of what was signed.
          if (other && !other.labels.includes('pf-reverify') && !other.labels.includes('pf-access-request')) {
            const kind = kindOf(other);
            nodes.set(oid, { id: oid, kind, key: other.key, title: other.summary, asil: asilOf(other.labels), owner: other.assignee, hop: hop + 1 });
            compNodes(other, hop + 1);
            next.push({ issue: other, hop: hop + 1 });
          }
        }
        if (nodes.has(oid)) addEdge(idOf(issue), oid, l.type, 'jira');
      }
    }
    level = next;
  }
  return {
    changeId: idOf(start), changeKey: start.key, nodes: [...nodes.values()], edges,
    author: start.reporter ?? start.assignee, codeAuthors: [], components: componentsOf(start), truncated,
  };
}
