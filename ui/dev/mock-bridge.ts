/**
 * Stand-in for @forge/bridge, used only to screenshot and test the panel and release room in a plain
 * browser. It runs the real engine on the recorded reach of PFD-111. Never shipped in the Forge app.
 */
import { buildTrace, mergeCoverage, draftItems, snapshotHash, asilMaxOf, requiredIndependence, coverageSentence, hiddenSentence, REFUSAL, DEFAULT_POLICY, type TraceNode, type TraceEdge } from '@parc-ferme/engine';
import recorded from '../../web/src/recorded.json';

const rec = recorded as unknown as { changeKey: string; nodes: TraceNode[]; edges: TraceEdge[] };
const HELD = 'page/3178501';
const S = { get: (k: string) => localStorage.getItem('pf.' + k), set: (k: string, v: string) => localStorage.setItem('pf.' + k, v) };
const now = () => new Date().toISOString();

async function trace() {
  const granted = !!S.get('approved');
  const visible = (id: string) => granted || id !== HELD;
  const changeId = rec.nodes.find(n => n.key === rec.changeKey)!.id;
  const raw = rec.nodes.filter(n => visible(n.id)).map(n => ({ ...n, via: 'jira', visibility: 'SEEN' })) as TraceNode[];
  const ids = new Set(raw.map(n => n.id));
  const signer = buildTrace(changeId, { nodes: raw, edges: rec.edges.filter(e => ids.has(e.from) && ids.has(e.to)).map(e => ({ ...e, via: 'jira' })) as TraceEdge[] }, DEFAULT_POLICY);
  const merged = mergeCoverage({ signerNodes: signer.nodes, signerEdges: signer.edges, appReach: rec.nodes.filter(n => n.kind !== 'component') as never, appEdges: rec.edges.map(e => ({ ...e, via: 'jira' })) as TraceEdge[], signerCanOpen: visible, kindsWithZeroFromGraph: new Set() });
  const t = buildTrace(changeId, { nodes: merged.nodes, edges: merged.edges }, DEFAULT_POLICY);
  const items = draftItems(t.nodes, t.edges, DEFAULT_POLICY);
  const c = merged.coverage;
  const asilMax = asilMaxOf(t.nodes);
  const analysis = { changeKey: rec.changeKey, nodes: t.nodes, edges: t.edges, items, asilMax, independenceRequired: requiredIndependence(asilMax), eligibleSigners: Array.from({ length: 11 }, (_, i) => `s${i}`), tracedAt: now(), coverage: c, snapshotHash: '' };
  analysis.snapshotHash = await snapshotHash(analysis);
  const req = S.get('request');
  const requests = req ? [{ key: 'PFD-157', status: S.get('approved') ? 'APPROVED' : 'OPEN', createdAt: req, pageIds: ['3178501'] }] : [];
  const grants = S.get('approved') ? [{ request: 'PFD-157', approver: 'lead', approverName: 'Kingsley Ojilere', at: S.get('approved')!, nodeIds: [HELD] }] : [];
  const signed = S.get('signed');
  return {
    analysis, state: signed ? 'SIGNED' : 'UNSIGNED',
    signature: signed ? { signedBy: 'Kingsley Ojilere', signedAt: signed, statement: 'I have assessed every item this change reaches.', snapshotHash: analysis.snapshotHash, accessGrants: grants } : null,
    notes: ['Teamwork Graph answers one hop and returned 4 linked items. 22 more that you can open were read from Jira as you.'],
    words: { coverage: coverageSentence(c), hidden: hiddenSentence(c) }, banner: null, refusal: REFUSAL as Record<string, string>, requests, grants,
  };
}

const handlers: Record<string, (p: Record<string, unknown>) => unknown> = {
  trace: () => trace(),
  'access.request': () => { if (!S.get('request')) S.set('request', now()); return { key: 'PFD-157' }; },
  'access.cosign.list': () => ({ people: [{ accountId: 'a1', displayName: 'Safety lead, vehicle maker' }], note: 'People the app checked can open every held item.' }),
  'access.cosign.ask': () => ({ ok: true, asked: ['a1'] }),
  sign: () => { S.set('signed', now()); return { ok: true }; },
  'requests.list': () => {
    const req = S.get('request');
    return { canApprove: true, requests: req ? [{ key: 'PFD-157', changeKey: 'PFD-111', requesterName: 'Kingsley Ojilere', pageIds: ['3178501'], status: S.get('approved') ? 'APPROVED' : 'OPEN', createdAt: req, approvedAt: S.get('approved') ?? undefined }] : [] };
  },
  'requests.approve': () => { S.set('approved', now()); return { ok: true }; },
  release: () => ({ total: 4, versions: [{ name: 'OTA 2027.1', unsigned: S.get('signed') ? 0 : 1, effect: null, changes: [
    { key: 'PFD-111', summary: 'safety: improve MISRA test coverage (#2274)', state: S.get('signed') ? 'SIGNED' : 'UNSIGNED', components: ['comp-hyundai'], signedBy: S.get('signed') ? 'Kingsley Ojilere' : undefined },
    { key: 'PFD-108', summary: 'toyota: tighten steering torque limit', state: 'SIGNED', components: ['comp-toyota'], signedBy: 'Kingsley Ojilere' },
    { key: 'PFD-104', summary: 'honda: lane keep test for new radar', state: 'SIGNED', components: ['comp-honda'], signedBy: 'Kingsley Ojilere' },
    { key: 'PFD-099', summary: 'safety: lateral accel. limit check', state: 'SIGNED', components: ['comp-safety'], signedBy: 'Kingsley Ojilere' } ] }] }),
  bundle: () => ({ version: 'OTA 2027.1', signatures: [] }),
  'setup.check': () => ({ checks: [
    { name: 'Demo project loaded', ok: true, detail: 'PFD, 27 items connected to PFD-111', why: 'A real change to trace in about a minute.' },
    { name: 'Teamwork Graph read as you', ok: true, detail: 'Linked items answered one hop', why: 'The signer view must come from the person, not the app.' },
    { name: 'Teams in Teamwork Graph', ok: true, detail: '2 teams', why: 'Independence is checked from real team membership.' },
    { name: 'Decision connector connected', ok: true, detail: 'Parc Fermé decisions', why: 'The next change finds what was decided.' },
    { name: 'Gate on the workflow', ok: false, manual: true, detail: 'Add the validator to the Done transition', why: 'A change cannot leave parc fermé unsigned.' } ] }),
  'policy.get': () => ({ asilToIndependence: { QM: 'I0', A: 'I0', B: 'I1', C: 'I2', D: 'I3' }, hopLimit: 4, nodeLimit: 200, reverifyAsil: ['C', 'D'], reverifyMaxHops: 2, componentTags: {}, teamToDepartment: {} }),
  'demo.progress': () => null,
};

export async function invoke(name: string, payload: Record<string, unknown> = {}) {
  await new Promise(r => setTimeout(r, 120));
  const h = handlers[name];
  if (!h) return { error: 'UNKNOWN', message: `No stand-in for ${name}` };
  return h(payload);
}
export const view = {
  theme: { enable: async () => { if (new URLSearchParams(location.search).get('theme') === 'dark') document.documentElement.setAttribute('data-color-mode', 'dark'); } },
  getContext: async () => ({ extension: { issue: { key: 'PFD-111' } } }),
};
export const router = { navigate: () => {}, open: () => {} };
export const events = { on: () => ({ unsubscribe() {} }) };
