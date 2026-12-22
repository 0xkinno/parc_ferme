import {
  asilMaxOf, buildTrace, draftItems, mergeCoverage, reachHash, requiredIndependence, eligibleSigners, snapshotHash,
  type Analysis, type NodeKind, type Policy, type TraceEdge, type TraceNode,
} from '@parc-ferme/engine';
import type { IndependenceContext, MembershipSource } from '@parc-ferme/engine';
import type { KV, Principal, TwgPort, ReachNode, ReachResult } from './ports.js';
import { Ledger } from './ledger.js';
import { getPageTitle, reachFrom, type RemoteCache } from './reach.js';
import { pool, nowIso } from './util.js';

export class TraceError extends Error {
  constructor(public code: 'NOT_FOUND' | 'FORBIDDEN', message: string) { super(message); }
}

export interface TraceDeps { principal: Principal; kv: KV; twg: TwgPort | null; now?: () => string }
export interface TraceOutput {
  analysis: Analysis; reachHash: string; truncated: boolean; notes: string[];
  independence: IndependenceContext; candidates: Array<{ accountId: string; displayName: string }>;
}

const toNode = (r: ReachNode, visibility: TraceNode['visibility'], via: TraceNode['via']): TraceNode =>
  ({ id: r.id, kind: r.kind, key: r.key, title: r.title, asil: r.asil, owner: r.owner, via, visibility, hop: r.hop });

async function canOpen(p: Principal, id: string): Promise<boolean> {
  if (id.startsWith('issue/')) return (await p.user.jira(`/rest/api/3/issue/${id.slice(6)}?fields=summary`)).status === 200;
  if (id.startsWith('page/')) return (await getPageTitle(p.user, id.slice(5))) !== null;
  return true;   // code links and components live outside Atlassian permissions
}

async function candidatesFor(p: Principal, changeKey: string) {
  const r = await p.app.jira(`/rest/api/3/user/assignable/search?issueKey=${encodeURIComponent(changeKey)}&maxResults=50`);
  if (r.status !== 200 || !Array.isArray(r.body)) return [];
  return r.body.filter((u: any) => u.accountType === 'atlassian' && u.active !== false && !/(^|[-\s])bot\d*$|bitbucket/i.test(u.displayName ?? '')).map((u: any) => ({ accountId: u.accountId as string, displayName: (u.displayName as string) ?? u.accountId }));
}

// Product access groups (everyone is in jira-users, confluence-users, and so on) say nothing about which team a person works in.
const PRODUCT_GROUP = /^(atlassian-addons|administrators$|site-admins$|system-administrators$)|^(jira|confluence|projects|goals|analytics|bitbucket|loom|talent|focus|guard-detect|studio|statuspage|assets|rovo-dev-agents)-.*(users|user-access-admins|admins|guests|customers|contributors|viewers|stakeholders|agents)(-|$)/i;

async function membership(p: Principal, twg: TwgPort | null, accounts: string[]): Promise<{ map: Record<string, string[]>; source: MembershipSource }> {
  if (twg) {
    try { const t = await twg.teams(accounts); if (t && Object.values(t).some(v => v.length)) return { map: t, source: 'teams' }; } catch { /* fall through to groups */ }
  }
  const map: Record<string, string[]> = {};
  await pool(accounts, 6, async a => {
    const r = await p.app.jira(`/rest/api/3/user/groups?accountId=${encodeURIComponent(a)}`);
    if (r.status === 200 && Array.isArray(r.body)) map[a] = r.body.map((g: any) => g.name as string).filter(n => !PRODUCT_GROUP.test(n));
  });
  return Object.keys(map).length ? { map, source: 'groups' } : { map, source: 'none' };
}

export async function traceChange(deps: TraceDeps, changeKey: string, policyOverride?: Policy): Promise<TraceOutput> {
  const { principal: p, kv, twg } = deps;
  const ledger = new Ledger(kv);
  const policy = policyOverride ?? (await ledger.getPolicy());
  const notes: string[] = [];

  // The signer's own Jira read starts at the same time as the app's, so the two never run back to back inside the 25 s limit.
  // Remote links of an item are the same for both readers once the reader can open the item, so they are fetched once.
  const shared = { cache: new Map() as RemoteCache, apis: p.app };
  const userReachP = reachFrom(p.user, changeKey, policy, shared).catch(() => null);
  const appReach = await reachFrom(p.app, changeKey, policy, shared);
  if (!appReach) throw new TraceError('NOT_FOUND', `No work item ${changeKey}.`);

  // Signer view: Teamwork Graph as the signer when it answers, else Jira and Confluence as the signer.
  let view: Analysis['view'] = 'REST';
  let signerRaw: { nodes: TraceNode[]; edges: TraceEdge[] } | undefined;
  if (twg) {
    try {
      const t = await twg.trace(appReach.changeId.replace('issue/', ''));
      const change = appReach.nodes.find(n => n.id === appReach.changeId)!;
      signerRaw = { nodes: [toNode(change, 'SEEN', 'jira'), ...t.nodes.filter(n => n.id !== appReach.changeId)], edges: t.edges };
      view = 'TWG';
      // The graph answers one hop. Items two or more hops out are read from the person's own Jira and Confluence view, which is exactly what they can open.
      // No usable linked work items from the graph: either no rows, or only tasks Parc Fermé filed itself.
      const noRows = !!t.counts && ((t.counts.linksOut ?? 0) + (t.counts.linksIn ?? 0) === 0 || t.counts.graphIssueNodes === 0);
      const own = await userReachP;
      const oneHop = signerRaw.nodes.every(n => (n.hop ?? 1) <= 1);
      if (own && (noRows || oneHop)) {
        const known = new Set(signerRaw.nodes.map(n => n.id));
        const deeper = own.nodes.filter(n => !known.has(n.id) && n.kind !== 'component' && (noRows || n.hop >= 2));
        if (deeper.length) {
          signerRaw = {
            nodes: [...signerRaw.nodes, ...deeper.map(n => toNode(n, 'SEEN', n.kind === 'page' ? 'confluence' : 'jira'))],
            edges: [...signerRaw.edges, ...own.edges],
          };
          notes.push(noRows ? 'Teamwork Graph returned no linked work items, so linked items were read from Jira as you.' : `Teamwork Graph answers one hop and returned ${signerRaw.nodes.length - deeper.length - 1} linked items. ${deeper.length} more that you can open were read from Jira as you.`);
        }
      }
      // The label names the real source: when no linked item came from the graph, the view is Jira's, not the graph's.
      if (!signerRaw.nodes.some(n => n.id !== appReach.changeId && n.via === 'twg')) view = 'Jira (graph returned no rows)';
      if (t.detail?.length) notes.push(`Graph rows not used: ${t.detail.join(', ')}.`);
      if (t.counts) notes.push(`Teamwork Graph rows: ${Object.entries(t.counts).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
    } catch (e) { notes.push(`Teamwork Graph unavailable: ${(e as Error).message}`); }
  }
  if (!signerRaw) {
    const u: ReachResult | null = await userReachP;
    if (!u) throw new TraceError('FORBIDDEN', `You cannot open ${changeKey}.`);
    signerRaw = { nodes: u.nodes.map(n => toNode(n, 'SEEN', n.kind === 'page' ? 'confluence' : 'jira')), edges: u.edges };
  }
  // Components are labels and Jira components, not permission-gated content. They join the signer's side as they are.
  const comps = appReach.nodes.filter(n => n.kind === 'component');
  const compIds = new Set(comps.map(c => c.id));
  const haveRaw = new Set(signerRaw.nodes.map(n => n.id));
  signerRaw = {
    nodes: [...signerRaw.nodes, ...comps.filter(c => !haveRaw.has(c.id)).map(c => toNode(c, 'SEEN', 'jira'))],
    edges: [...signerRaw.edges, ...appReach.edges.filter(e => compIds.has(e.to) && haveRaw.has(e.from))],
  };
  const signer = buildTrace(appReach.changeId, signerRaw, policy);

  // Decide, for every item the app reaches and the signer's view lacks, whether the signer can open it.
  const have = new Set(signer.nodes.map(n => n.id));
  const missing = appReach.nodes.filter(n => !have.has(n.id) && n.kind !== 'component');
  const open = new Map<string, boolean>();
  await pool(missing, 6, async n => { open.set(n.id, await canOpen(p, n.id)); });

  // A kind the graph returned nothing of is a scope gap only when the signer can open such an item.
  const zero = new Set<NodeKind>();
  if (view !== 'REST') {
    for (const k of ['requirement', 'verification', 'page', 'code'] as NodeKind[]) {
      const graphCount = signer.nodes.filter(n => n.kind === k && n.id !== appReach.changeId).length;
      const reachable = missing.filter(n => n.kind === k);
      if (graphCount === 0 && reachable.some(n => open.get(n.id))) zero.add(k);
    }
  }
  const merged = mergeCoverage({
    signerNodes: signer.nodes, signerEdges: signer.edges,
    appReach: appReach.nodes.filter(n => n.kind !== 'component').map(n => ({ id: n.id, kind: n.kind, key: n.key, title: n.title, asil: n.asil, owner: n.owner, hop: n.hop })),
    appEdges: appReach.edges, signerCanOpen: id => open.get(id) ?? false, kindsWithZeroFromGraph: zero,
  });
  let nodes = merged.nodes; let edges = merged.edges;
  // Components are labels and Jira components, not permission-gated content: they are never counted hidden.
  { const have = new Set(nodes.map(n => n.id));
    for (const k of comps) if (!have.has(k.id)) nodes = [...nodes, toNode(k, 'SEEN', 'jira')];
    const ids = new Set(nodes.map(n => n.id));
    for (const e of appReach.edges) if (compIds.has(e.to) && ids.has(e.from) && !edges.some(x => x.from === e.from && x.to === e.to && x.rel === e.rel)) edges = [...edges, e]; }

  // Earlier signed decisions on the same components: what was already decided.
  const earlier = await ledger.decisionsFor(appReach.components, changeKey);
  for (const d of earlier) {
    const id = `decision/${d.changeKey}`;
    nodes = [...nodes, { id, kind: 'decision', key: d.changeKey, title: `Decided on ${d.changeKey} by ${d.signedBy}, ${d.signedAt.slice(0, 10)}`, asil: d.asil, via: 'connector', visibility: 'SEEN', hop: 1 }];
    edges = [...edges, { from: appReach.changeId, to: id, rel: 'decided_before', via: 'connector' }];
  }
  const traced = buildTrace(appReach.changeId, { nodes, edges }, { ...policy, hopLimit: Math.max(policy.hopLimit, 3) });
  nodes = traced.nodes; edges = traced.edges;
  const coverage = { ...merged.coverage };
  const itemDecisions = await ledger.getItemDecisions(changeKey);
  const items = draftItems(nodes, edges, policy, itemDecisions);

  const asilMax = asilMaxOf(nodes);
  const required = requiredIndependence(asilMax, policy);
  const candidates = await candidatesFor(p, changeKey);
  const author = appReach.author ?? '';
  const accounts = [...new Set([...candidates.map(c => c.accountId), author].filter(Boolean))];
  const m = await membership(p, twg, accounts);
  if (m.source === 'groups') notes.push('Independence is checked with Jira groups because no Teamwork Graph teams were found.');
  const independence: IndependenceContext = { required, author, codeAuthors: appReach.codeAuthors, membership: m.map, membershipSource: m.source, teamToDepartment: policy.teamToDepartment };
  const eligible = eligibleSigners(candidates.map(c => c.accountId), independence);

  const base = { changeKey, nodes, edges, items, coverage };
  const analysis: Analysis = {
    ...base, tracedAt: (deps.now ?? nowIso)(), tracedFor: p.accountId, asilMax, independenceRequired: required,
    eligibleSigners: eligible, snapshotHash: await snapshotHash(base), view,
  };
  const reach = await reachHash(changeKey, appReach.nodes.filter(n => n.kind !== 'decision'), appReach.edges);
  return { analysis, reachHash: reach, truncated: appReach.truncated || traced.truncated, notes, independence, candidates };
}

/** The app's own reach hash, recomputed from scratch. Used by the gate and the staleness trigger. */
export async function currentReachHash(p: Principal, kv: KV, changeKey: string): Promise<string | null> {
  const ledger = new Ledger(kv);
  const r = await reachFrom(p.app, changeKey, await ledger.getPolicy());
  return r ? reachHash(changeKey, r.nodes, r.edges) : null;
}
