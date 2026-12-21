import type { TraceEdge, Policy } from '@parc-ferme/engine';
import { DEFAULT_POLICY } from '@parc-ferme/engine';
import type { Apis, ReachNode, ReachResult } from './ports.js';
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

async function remoteLinks(apis: Apis, issueId: string): Promise<Array<{ title: string; url: string }>> {
  const r = await apis.jira(`/rest/api/3/issue/${encodeURIComponent(issueId)}/remotelink`);
  if (r.status !== 200 || !Array.isArray(r.body)) return [];
  return r.body.map((x: any) => ({ title: x.object?.title ?? '', url: x.object?.url ?? '' })).filter(x => x.url);
}

/**
 * Walks issue links, remote links and Confluence page links from the change as one caller.
 * Run with app apis it is the app's reach. Run with user apis it is the REST view of that person.
 */
export async function reachFrom(apis: Apis, changeKey: string, policy: Policy = DEFAULT_POLICY): Promise<ReachResult | null> {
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

  while (queue.length) {
    const { issue, hop } = queue.shift()!;
    if (hop >= policy.hopLimit) continue;
    const rls = await remoteLinks(apis, issue.id);
    for (const rl of rls) {
      const c = classifyRemoteLink(rl.url);
      if (!c) continue;
      if (c.kind === 'code') {
        const cid = `code/${c.ref}`;
        if (!nodes.has(cid)) nodes.set(cid, { id: cid, kind: 'code', key: rl.title || c.ref, title: rl.title || c.ref, hop: hop + 1 });
        addEdge(idOf(issue), cid, 'remote_link', 'jira');
      } else {
        const pid = `page/${c.pageId}`;
        if (!nodes.has(pid)) {
          const title = await getPageTitle(apis, c.pageId);
          if (title !== null) nodes.set(pid, { id: pid, kind: 'page', key: c.pageId, title, hop: hop + 1 });
        }
        if (nodes.has(pid)) addEdge(idOf(issue), pid, 'documents', 'confluence');
      }
    }
    for (const l of issue.links) {
      if (nodes.size >= policy.nodeLimit) { truncated = true; break; }
      const other = visited.has(l.otherId) ? null : await getIssue(apis, l.otherId);
      if (!visited.has(l.otherId)) visited.add(l.otherId);
      const oid = `issue/${l.otherId}`;
      if (other) {
        const kind = kindOf(other);
        if (!nodes.has(oid)) nodes.set(oid, { id: oid, kind, key: other.key, title: other.summary, asil: asilOf(other.labels), owner: other.assignee, hop: hop + 1 });
        compNodes(other, hop + 1);
        queue.push({ issue: other, hop: hop + 1 });
      }
      if (nodes.has(oid)) addEdge(idOf(issue), oid, l.type, 'jira');
    }
  }
  return {
    changeId: idOf(start), changeKey: start.key, nodes: [...nodes.values()], edges,
    author: start.reporter ?? start.assignee, codeAuthors: [], components: componentsOf(start), truncated,
  };
}
