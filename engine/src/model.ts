export type NodeKind =
  | 'change' | 'requirement' | 'verification' | 'page' | 'code'
  | 'decision' | 'component' | 'person' | 'team';

export type Visibility = 'SEEN' | 'HIDDEN_FROM_YOU' | 'NOT_YET_IN_GRAPH' | 'SCOPE_GAP';
export type Asil = 'QM' | 'A' | 'B' | 'C' | 'D';
export type Independence = 'I0' | 'I1' | 'I2' | 'I3';
export type Via = 'twg' | 'jira' | 'confluence' | 'connector';
export type ImpactState = 'REVERIFY' | 'REVIEW' | 'NOT_AFFECTED';

/** Where the signer's linked items came from: the graph, Jira and Confluence because the graph answered with nothing, or Jira and Confluence because it did not answer. */
export type TraceView = 'TWG' | 'Jira (graph returned no rows)' | 'REST';

export interface TraceNode {
  id: string;
  kind: NodeKind;
  key?: string;
  title?: string;
  asil?: Asil;
  regulation?: string[];
  owner?: string;
  via: Via;
  visibility: Visibility;
  hop: number;
}
export interface TraceEdge { from: string; to: string; rel: string; via: Via }

export interface Coverage {
  seen: number;
  hiddenFromYou: number;
  notYetInGraph: number;
  scopeGaps: NodeKind[];
  complete: boolean;
  hiddenByKind: Partial<Record<NodeKind, number>>;
}

export interface AnalysisItem {
  nodeId: string;
  impact: ImpactState;
  reason: string;
  decidedBy?: string;
}

export interface Analysis {
  changeKey: string;
  tracedAt: string;
  tracedFor: string;
  nodes: TraceNode[];
  edges: TraceEdge[];
  coverage: Coverage;
  items: AnalysisItem[];
  asilMax: Asil;
  independenceRequired: Independence;
  eligibleSigners: string[];
  snapshotHash: string;
  view: TraceView;
}

export interface Signature {
  changeKey: string;
  signedBy: string;
  signedAt: string;
  snapshotHash: string;
  reachHash: string;
  independence: Independence;
  statement: string;
  view: TraceView;
  /** Items that became visible to the signer through an approved access request. Each carries a seal over its own fields and this signature's snapshot hash. */
  accessGrants?: AccessGrant[];
}

export interface AccessGrant {
  request: string; requester: string; approver: string; at: string; nodeIds: string[]; seal: string;
}

export interface Policy {
  asilToIndependence: Record<Asil, Independence>;
  hopLimit: number;
  nodeLimit: number;
  reverifyAsil: Asil[];
  reverifyMaxHops: number;
  componentTags: Record<string, string[]>;
  teamToDepartment: Record<string, string>;
}

export const DEFAULT_POLICY: Policy = {
  asilToIndependence: { QM: 'I0', A: 'I1', B: 'I1', C: 'I2', D: 'I3' },
  hopLimit: 3,
  nodeLimit: 200,
  reverifyAsil: ['C', 'D'],
  reverifyMaxHops: 2,
  componentTags: {},
  teamToDepartment: {},
};

export const ASIL_ORDER: Asil[] = ['QM', 'A', 'B', 'C', 'D'];
export const INDEPENDENCE_ORDER: Independence[] = ['I0', 'I1', 'I2', 'I3'];
