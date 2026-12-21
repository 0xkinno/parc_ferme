import api from '@forge/api';
import type { TraceEdge, TraceNode } from '@parc-ferme/engine';
import type { Principal, TwgPort, TwgView } from '../ports';
import { asilOf, classifyRemoteLink, kindOf, parseIssue } from '../service/kinds';
import { QUERIES } from './queries';

const op = (name: string) => `query ${name}($queryKey: String!, $params: CypherRequestParams, $first: Int, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $params, first: $first, after: $after) {
    edges { node { columns { key value { __typename
      ... on CypherQueryResultNode { id data { __typename
        ... on JiraWorkItem { id key summary }
        ... on JiraWorkItemRemoteLink { title webUrl }
        ... on ConfluencePage { id title }
        ... on AtlassianUser { id }
        ... on AtlassianTeam { id } } } } } } }
    pageInfo { hasNextPage endCursor } } }`;

export interface Row { [column: string]: { __typename: string; [k: string]: any } | undefined }
export type Runner = (name: string, queryKey: string, params: object, maxPages?: number) => Promise<{ rows: Row[]; partial: boolean }>;

/** Runs a persisted query as the signed-in user. A missing scope gives an empty, successful answer. */
export const runAsUser: Runner = async (name, queryKey, params, maxPages = 6) => {
  const rows: Row[] = []; let after: string | undefined; let partial = false;
  for (let page = 0; page < maxPages; page++) {
    const res: any = await api.asUser().requestTeamworkGraph(op(name), { queryKey, params, first: 25, ...(after ? { after } : {}) }, name);
    const body = typeof res?.json === 'function' ? await res.json() : res;
    const cq = body?.data?.customQuery;
    if (!cq) throw Object.assign(new Error(body?.errors?.[0]?.message ?? 'graph error'), { code: body?.errors?.[0]?.extensions?.code });
    for (const e of cq.edges ?? []) {
      const row: Row = {};
      for (const c of e.node?.columns ?? []) row[c.key] = c.value?.data ? { __typename: c.value.data.__typename, ...c.value.data } : { __typename: c.value?.__typename };
      rows.push(row);
    }
    if (!cq.pageInfo?.hasNextPage) { after = undefined; break; }
    after = cq.pageInfo.endCursor; if (page === maxPages - 1) partial = true;
  }
  return { rows, partial };
};

export const issueAri = (cloudId: string, issueId: string) => `ari:cloud:jira:${cloudId}:issue/${issueId}`;

export interface TwgConfig { keys: Record<string, string>; run?: Runner }

/**
 * Teamwork Graph read as the signer. The graph decides which linked items exist for this person;
 * ordinary REST as the same person only classifies what the graph already returned.
 */
export function createTwg(p: Principal, cfg: TwgConfig): TwgPort {
  const run = cfg.run ?? runAsUser;
  const key = (k: string) => { const v = cfg.keys[k]; if (!v) throw new Error(`Teamwork Graph query "${k}" is not registered.`); return v; };

  return {
    async trace(changeIssueId): Promise<TwgView> {
      const item = issueAri(p.cloudId, changeIssueId);
      const [linked, remote] = await Promise.all([
        run(QUERIES.links!.name, key('links'), { item }), run(QUERIES.remoteLinks!.name, key('remoteLinks'), { item }),
      ]);
      const nodes: TraceNode[] = []; const edges: TraceEdge[] = [];
      const from = `issue/${changeIssueId}`;
      for (const r of linked.rows) {
        const o = r.other; if (!o?.id) continue;
        const id = String(o.id).split('/').pop()!;
        const res = await p.user.jira(`/rest/api/3/issue/${encodeURIComponent(id)}?fields=summary,issuetype,labels,components,assignee,reporter,issuelinks`);
        if (res.status !== 200) continue;          // the graph returned it but the signer cannot open it: not seen
        const i = parseIssue(res.body);
        nodes.push({ id: `issue/${i.id}`, kind: kindOf(i), key: i.key, title: i.summary, asil: asilOf(i.labels), owner: i.assignee, via: 'twg', visibility: 'SEEN', hop: 1 });
        edges.push({ from, to: `issue/${i.id}`, rel: 'links', via: 'twg' });
        for (const l of i.links) edges.push({ from: `issue/${i.id}`, to: `issue/${l.otherId}`, rel: l.type, via: 'twg' });
      }
      for (const r of remote.rows) {
        const l = r.link; const url: string | undefined = l?.webUrl; if (!url) continue;
        const c = classifyRemoteLink(url); if (!c) continue;
        if (c.kind === 'code') {
          const id = `code/${c.ref}`;
          nodes.push({ id, kind: 'code', key: l!.title || c.ref, title: l!.title || c.ref, via: 'twg', visibility: 'SEEN', hop: 1 });
          edges.push({ from, to: id, rel: 'remote_link', via: 'twg' });
        } else {
          // A remote link is visible with the work item. The page itself is only seen if the graph returns it to this person.
          const pg = await run(QUERIES.page!.name, key('page'), { id: c.pageId });
          const row = pg.rows[0]?.p; if (!row) continue;
          const id = `page/${c.pageId}`;
          nodes.push({ id, kind: 'page', key: c.pageId, title: row.title ?? '', via: 'twg', visibility: 'SEEN', hop: 1 });
          edges.push({ from, to: id, rel: 'documents', via: 'twg' });
        }
      }
      return { nodes, edges };
    },

    async teams(accounts) {
      if (!accounts.length) return null;
      const aris = accounts.map(a => `ari:cloud:identity::user/${a}`);
      const { rows } = await run(QUERIES.teams!.name, key('teams'), { users: aris });
      const map: Record<string, string[]> = {};
      for (const r of rows) {
        const u = r.u?.id as string | undefined; const t = r.t?.id as string | undefined; if (!u || !t) continue;
        (map[u.split('/').pop()!] ??= []).push(t);
      }
      return Object.keys(map).length ? map : null;
    },
  };
}
