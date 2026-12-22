import type { Apis, Http, KV, Principal, TwgPort, TwgView } from '@parc-ferme/core';

export interface FakeIssue {
  id: string; key: string; summary: string; type: string; labels?: string[]; components?: string[];
  reporter?: string; assignee?: string; links?: Array<{ to: string; type?: string }>; remote?: Array<{ title: string; url: string }>;
  hiddenFrom?: string[]; versions?: string[];
}
export interface FakePage { id: string; title: string; hiddenFrom?: string[]; readers?: string[] }
export interface World {
  issues: FakeIssue[]; pages: FakePage[]; users: Array<{ accountId: string; displayName: string; groups: string[] }>;
  calls: Array<{ actor: string; method: string; path: string; body?: unknown }>; created: number; props: Record<string, unknown>;
  linkTypes: string[]; versions: Array<{ id: string; name: string }>; deleted: string[]; denyLinkTypes?: boolean; noConfluence?: boolean; admins?: string[]; comments?: Array<{ key: string; body: unknown }>;
}

export function world(): World {
  const mk = (id: string, key: string, summary: string, type: string, extra: Partial<FakeIssue> = {}): FakeIssue => ({ id, key, summary, type, ...extra });
  return {
    issues: [
      mk('1', 'SAF-1', 'Raise the steering torque ceiling', 'Change request', { reporter: 'alice', components: ['Steering'],
        links: [{ to: '2', type: 'implements' }, { to: '3', type: 'implements' }],
        remote: [{ title: 'Commit abc', url: 'https://github.com/commaai/opendbc/commit/abc123' }, { title: 'Safety case', url: 'https://x.atlassian.net/wiki/spaces/SC/pages/1001' }, { title: 'Hazard analysis', url: 'https://x.atlassian.net/wiki/spaces/SC/pages/1002' }] }),
      mk('2', 'SR-1', 'Torque ceiling holds', 'Safety requirement', { labels: ['ASIL-D'], links: [{ to: '4', type: 'verifies' }, { to: '5', type: 'verifies' }] }),
      mk('3', 'SR-2', 'Rate limit holds', 'Safety requirement', { labels: ['ASIL-B'], links: [{ to: '6', type: 'verifies' }] }),
      mk('4', 'TC-1', 'Torque test', 'Verification', { assignee: 'dave' }),
      mk('5', 'TC-2', 'Ceiling test', 'Verification'),
      mk('6', 'TC-3', 'Rate test', 'Verification'),
    ],
    pages: [{ id: '1001', title: 'Safety case, lateral' }, { id: '1002', title: 'Hazard analysis, lateral control', hiddenFrom: ['bob'] }],
    users: [
      { accountId: 'alice', displayName: 'Alice', groups: ['chassis'] }, { accountId: 'bob', displayName: 'Bob', groups: ['validation'] },
      { accountId: 'carol', displayName: 'Carol', groups: ['chassis'] }, { accountId: 'dave', displayName: 'Dave', groups: ['validation'] },
    ],
    calls: [], created: 100, props: {}, linkTypes: ['Relates'], versions: [], deleted: [],
  };
}

const json = (status: number, body: unknown = {}) => ({ status, body });

export function httpFor(w: World, actor: 'app' | string): Http {
  return async (path, init = {}) => {
    const method = init.method ?? 'GET';
    w.calls.push({ actor, method, path, body: init.body });
    const url = new URL(path, 'https://x');
    const p = url.pathname;
    let m: RegExpExecArray | null;
    const find = (ref: string) => w.issues.find(i => i.id === ref || i.key === ref);
    const visible = (i: FakeIssue) => !i.hiddenFrom?.includes(actor);
    const full = (i: FakeIssue) =>
({ id: i.id, key: i.key, fields: {
        summary: i.summary, issuetype: { name: i.type }, labels: i.labels ?? [], components: (i.components ?? []).map(name => ({ name })),
        assignee: i.assignee ? { accountId: i.assignee } : null, reporter: i.reporter ? { accountId: i.reporter } : null,
        issuelinks: (i.links ?? []).map(l => { const o = find(l.to)!; return { type: { name: l.type ?? 'Relates' }, outwardIssue: { id: o.id, key: o.key } }; })
          .concat(w.issues.filter(o => o.links?.some(l => l.to === i.id)).map(o => ({ type: { name: o.links!.find(l => l.to === i.id)!.type ?? 'Relates' }, inwardIssue: { id: o.id, key: o.key } } as any))),
    } });
    if (method === 'GET' && (m = /^\/rest\/api\/3\/issue\/([^/]+)\/remotelink$/.exec(p))) {
      const i = find(decodeURIComponent(m[1]!)); if (!i || !visible(i)) return json(404);
      return json(200, (i.remote ?? []).map(r => ({ object: r })));
    }
    if (method === 'GET' && (m = /^\/rest\/api\/3\/issue\/([^/]+)$/.exec(p))) {
      const i = find(decodeURIComponent(m[1]!)); if (!i || !visible(i)) return json(404);
      return json(200, full(i));
    }
    if (method === 'GET' && (m = /^\/wiki\/api\/v2\/pages\/(\d+)$/.exec(p))) {
      const pg = w.pages.find(x => x.id === m![1]); if (!pg || pg.hiddenFrom?.includes(actor) || (pg.hiddenFrom?.includes('*') && actor !== 'app')) return json(403);
      return json(200, { id: pg.id, title: pg.title });
    }
    if (method === 'GET' && p === '/rest/api/3/user/assignable/search') return json(200, w.users.map(u => ({ accountId: u.accountId, displayName: u.displayName, accountType: 'atlassian', active: true })));
    if (method === 'GET' && p === '/rest/api/3/user/groups') return json(200, (w.users.find(u => u.accountId === url.searchParams.get('accountId'))?.groups ?? []).map(name => ({ name })));
    if (method === 'PUT' && (m = /^\/rest\/api\/3\/issue\/([^/]+)\/properties\/(.+)$/.exec(p))) { w.props[`${m[1]}:${m[2]}`] = init.body; return json(204); }
    if (method === 'PUT' && /^\/rest\/api\/3\/issue\/[^/]+$/.test(p)) return json(204);
    if (method === 'POST' && p === '/rest/api/3/issue') { const id = String(++w.created); return json(201, { id, key: `SAF-${id}` }); }
    if (method === 'POST' && p === '/rest/api/3/issueLink') return json(201);
    if (method === 'GET' && (m = /^\/rest\/api\/3\/project\/([^/]+)$/.exec(p))) return m[1] === 'PF' || (w as any).madeProjects?.includes(m[1]) ? json(200, { id: '10000', key: m[1] }) : json(404);
    if (method === 'POST' && p === '/rest/api/3/project') { const b = init?.body as any; if (!b?.leadAccountId) return json(400); ((w as any).madeProjects ??= []).push(b.key); return json(201, { id: 10001, key: b.key }); }
    if (method === 'GET' && p === '/rest/api/3/search/jql') {
      const jql = decodeURIComponent(url.searchParams.get('jql') ?? '');
      const ids = /^id in \(([^)]*)\)/.exec(jql)?.[1];
      if (ids) return json(200, { issues: ids.split(',').map(x => find(x.trim())).filter((i): i is FakeIssue => !!i && visible(i)).map(full) });
      const wantsChanges = /pf-kind-change/.test(jql);
      const proj = /project = (\w+)/.exec(jql)?.[1];
      const rows = w.issues.filter(i => (wantsChanges ? (i.labels ?? []).includes('pf-kind-change') : true) && (!proj || i.key.startsWith(proj + '-')));
      return json(200, { issues: rows.map(i => ({ key: i.key, id: i.id, fields: { summary: i.summary, labels: i.labels ?? [], components: (i.components ?? []).map(name => ({ name })), fixVersions: (i.versions ?? []).map(name => ({ name })) } })) });
    }
    if (method === 'GET' && p === '/rest/api/3/issueLinkType') return json(200, { issueLinkTypes: w.linkTypes.map(name => ({ name })) });
    if (method === 'POST' && p === '/rest/api/3/issueLinkType') { if (w.denyLinkTypes) return json(403); w.linkTypes.push((init.body as any).name); return json(201, { id: String(++w.created) }); }
    if (method === 'POST' && p === '/rest/api/3/version') { const id = String(++w.created); w.versions.push({ id, name: (init.body as any).name }); return json(201, { id }); }
    if (method === 'POST' && p === '/rest/api/3/issue/bulk') {
      const out = ((init.body as any).issueUpdates as any[]).map(u => { const id = String(++w.created); const key = `PF-${id}`;
        w.issues.push({ id, key, summary: u.fields.summary, type: 'Task', labels: u.fields.labels, components: [], links: [], remote: [], versions: (u.fields.fixVersions ?? []).map((v: any) => w.versions.find(x => x.id === v.id)?.name) }); return { id, key }; });
      return json(201, { issues: out });
    }
    if (method === 'POST' && (m = /^\/rest\/api\/3\/issue\/([^/]+)\/remotelink$/.exec(p))) { const i = find(m[1]!); i!.remote = [...(i!.remote ?? []), (init.body as any).object]; return json(201); }
    if (method === 'DELETE' && (m = /^\/rest\/api\/3\/(issue|version|issueLinkType)\/([^/]+)$/.exec(p))) { w.deleted.push(`${m[1]}:${m[2]}`); w.issues = w.issues.filter(i => i.id !== m![2]); return json(204); }
    if (method === 'GET' && p === '/wiki/api/v2/spaces') return w.noConfluence ? json(404) : json(200, { results: [{ id: 's1', key: 'SC' }] });
    if (method === 'GET' && p === '/wiki/rest/api/user/current') return json(200, (w as any).noConfluenceAccount ? {} : { accountId: 'app-account' });
    if (method === 'POST' && p === '/wiki/api/v2/pages') { const id = String(2000 + w.pages.length); w.pages.push({ id, title: (init.body as any).title }); return json(200, { id }); }
    if (method === 'PUT' && (m = /^\/wiki\/rest\/api\/content\/(\d+)\/restriction$/.exec(p))) { const ok = ((init.body as any).results[0].restrictions.user as Array<{ accountId: string }>).map(u => u.accountId); const pg = w.pages.find(x => x.id === m![1])!; pg.readers = ok; pg.hiddenFrom = w.users.map(u => u.accountId).filter(a => !ok.includes(a)); return json(200); }
    if (method === 'GET' && (m = /^\/wiki\/rest\/api\/content\/(\d+)\/restriction\/byOperation\/read$/.exec(p))) { const pg = w.pages.find(x => x.id === m![1]); return json(200, { restrictions: { user: { results: (pg?.readers ?? []).map(accountId => ({ accountId })) } } }); }
    if (method === 'DELETE' && (m = /^\/wiki\/rest\/api\/content\/(\d+)\/restriction$/.exec(p))) { const pg = w.pages.find(x => x.id === m![1])!; pg.readers = undefined; pg.hiddenFrom = []; return json(200); }
    if (method === 'GET' && p === '/rest/api/3/myself') return json(200, { accountId: actor, displayName: actor });
    if (method === 'GET' && p === '/rest/api/3/mypermissions') return json(200, { permissions: { ADMINISTER: { havePermission: (w.admins ?? []).includes(actor) } } });
    if (method === 'POST' && (m = /^\/rest\/api\/3\/issue\/([^/]+)\/comment$/.exec(p))) { (w.comments ??= []).push({ key: m[1]!, body: init.body }); return json(201, { id: '1' }); }
    if (method === 'GET' && /^\/rest\/api\/3\/issue\/[^/]+\/transitions$/.test(p)) return json(200, { transitions: [] });
    if (method === 'DELETE' && (m = /^\/wiki\/api\/v2\/pages\/(\d+)$/.exec(p))) { w.deleted.push(`page:${m[1]}`); return json(204); }
    return json(500, { error: `unhandled ${method} ${p}` });
  };
}

export function principal(w: World, accountId: string): Principal {
  const user: Apis = { jira: httpFor(w, accountId), confluence: httpFor(w, accountId) };
  const app: Apis = { jira: httpFor(w, 'app'), confluence: httpFor(w, 'app') };
  return { accountId, cloudId: 'cloud-1', siteUrl: 'https://x.atlassian.net', user, app };
}

export function memoryKv(): KV & { dump(): Record<string, unknown> } {
  const m = new Map<string, unknown>();
  return {
    async get<T>(k: string) { const v = m.get(k); return v === undefined ? undefined : (JSON.parse(JSON.stringify(v)) as T); },
    async set(k, v) { m.set(k, JSON.parse(JSON.stringify(v))); },
    async delete(k) { m.delete(k); },
    dump: () => Object.fromEntries(m),
  };
}

export const twgFrom = (w: World, accountId: string, opts: { omit?: (id: string) => boolean; teams?: Record<string, string[]> | null; fail?: boolean; noIssueLinks?: boolean } = {}): TwgPort => ({
  async trace(): Promise<TwgView> {
    if (opts.fail) throw new Error('graph unavailable');
    const user = httpFor(w, accountId);
    const nodes: TwgView['nodes'] = [];
    const edges: TwgView['edges'] = [];
    for (const i of w.issues) {
      if ((await user(`/rest/api/3/issue/${i.id}`)).status !== 200) continue;
      if (opts.omit?.(`issue/${i.id}`)) continue;
      const kind = i.type === 'Safety requirement' ? 'requirement' : i.type === 'Verification' ? 'verification' : 'change';
      const asil = (i.labels ?? []).find(l => /^ASIL/i.test(l))?.slice(-1) as any;
      nodes.push({ id: `issue/${i.id}`, kind, key: i.key, title: i.summary, asil, via: 'twg', visibility: 'SEEN', hop: 0 });
      for (const l of i.links ?? []) edges.push({ from: `issue/${i.id}`, to: `issue/${l.to}`, rel: l.type ?? 'Relates', via: 'twg' });
    }
    for (const pg of w.pages) {
      if (pg.hiddenFrom?.includes(accountId) || pg.hiddenFrom?.includes('*') || opts.omit?.(`page/${pg.id}`)) continue;
      nodes.push({ id: `page/${pg.id}`, kind: 'page', key: pg.id, title: pg.title, via: 'twg', visibility: 'SEEN', hop: 0 });
      edges.push({ from: 'issue/1', to: `page/${pg.id}`, rel: 'documents', via: 'twg' });
    }
    nodes.push({ id: 'code/github.com/commaai/opendbc/commit/abc123', kind: 'code', key: 'Commit abc', title: 'Commit abc', via: 'twg', visibility: 'SEEN', hop: 0 });
    edges.push({ from: 'issue/1', to: 'code/github.com/commaai/opendbc/commit/abc123', rel: 'remote_link', via: 'twg' });
    if (opts.noIssueLinks) {
      const keep = new Set(['issue/1']);
      return { nodes: nodes.filter(n => !n.id.startsWith('issue/') || keep.has(n.id)), edges: edges.filter(e => !e.to.startsWith('issue/')), counts: { linksOut: 0, linksIn: 0, remoteLinks: 3 } };
    }
    return { nodes: nodes.filter(n => !opts.omit?.(n.id)), edges };
  },
  async teams(accounts) { return opts.teams === undefined ? Object.fromEntries(accounts.map(a => [a, [`team-${a}`]])) : opts.teams; },
});
