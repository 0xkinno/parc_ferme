import type { TraceEdge, TraceNode } from '@parc-ferme/engine';
import type { Principal, TwgPort, TwgView } from './ports.js';
import { asilOf, classifyRemoteLink, kindOf, parseIssue } from './kinds.js';
import { QUERIES } from './queries.js';

export interface Row { [column: string]: { __typename: string; [k: string]: any } | undefined }
export type Runner = (name: string, queryKey: string, params: object, maxPages?: number) => Promise<{ rows: Row[]; partial: boolean }>;

export const issueAri = (cloudId: string, issueId: string) => `ari:cloud:jira:${cloudId}:issue/${issueId}`;

export interface TwgConfig { keys: Record<string, string>; run: Runner }

/**
 * Teamwork Graph read as the signer. The graph decides which linked items exist for this person;
 * ordinary REST as the same person only classifies what the graph already returned.
 */
export function createTwg(p: Principal, cfg: TwgConfig): TwgPort {
  const run = cfg.run;
  const key = (k: string) => { const v = cfg.keys[k]; if (!v) throw new Error(`Teamwork Graph query "${k}" is not registered.`); return v; };

  return {
    async trace(changeIssueId): Promise<TwgView> {
      const item = issueAri(p.cloudId, changeIssueId);
      const [out, inn, remote] = await Promise.all([
        run(QUERIES.links!.name, key('links'), { item }), run(QUERIES.linksIn!.name, key('linksIn'), { item }),
        run(QUERIES.remoteLinks!.name, key('remoteLinks'), { item }),
      ]);
      const linked = { rows: [...out.rows, ...inn.rows] };
      const nodes: TraceNode[] = []; const edges: TraceEdge[] = [];
      const from = `issue/${changeIssueId}`;
      const skipped: string[] = [];
      for (const r of linked.rows) {
        const o = r.other; if (!o?.id) { skipped.push('noid:' + JSON.stringify(Object.keys(r))); continue; }
        const id = String(o.id).split('/').pop()!;
        const res = await p.user.jira(`/rest/api/3/issue/${encodeURIComponent(id)}?fields=summary,issuetype,labels,components,assignee,reporter,issuelinks`);
        if (res.status !== 200) { skipped.push(`${id}:${res.status}`); continue; }          // the graph returned it but the signer cannot open it: not seen
        const i = parseIssue(res.body);
        // Tasks Parc Fermé files itself are not part of what a change reaches, as in the app's own reach.
        if (i.labels.includes('pf-reverify') || i.labels.includes('pf-access-request')) { skipped.push(`${i.key}:own-task`); continue; }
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
          const pg = await run(QUERIES.page!.name, key('page'), { id: `ari:cloud:confluence:${p.cloudId}:page/${c.pageId}` });
          const row = pg.rows[0]?.p; if (!row) continue;
          // The graph's answer is confirmed with the person's own read before the page counts as seen.
          const mine = await p.user.confluence(`/wiki/api/v2/pages/${c.pageId}`);
          if (mine.status !== 200) { skipped.push(`page ${c.pageId}:graph-returned,read-${mine.status}`); continue; }
          const id = `page/${c.pageId}`;
          nodes.push({ id, kind: 'page', key: c.pageId, title: row.title ?? '', via: 'twg', visibility: 'SEEN', hop: 1 });
          edges.push({ from, to: id, rel: 'documents', via: 'twg' });
        }
      }
      return { nodes, edges, counts: { linksOut: out.rows.length, linksIn: inn.rows.length, remoteLinks: remote.rows.length, partial: [out, inn, remote].filter(x => x.partial).length, skipped: skipped.length, graphIssueNodes: nodes.filter(n => n.id.startsWith('issue/')).length }, detail: skipped.slice(0, 6) } as TwgView;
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
