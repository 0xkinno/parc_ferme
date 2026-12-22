import type { Policy, TraceEdge, TraceNode, Analysis, Signature, NodeKind } from '@parc-ferme/engine';

export interface HttpResult { status: number; body: any }
export type Http = (path: string, init?: { method?: string; body?: unknown }) => Promise<HttpResult>;
/** One caller's view of Jira and Confluence. "User" apis run as the person, "app" apis run as the app. */
export interface Apis { jira: Http; confluence: Http }

export interface Principal {
  accountId: string;
  cloudId: string;
  siteUrl: string;
  user: Apis;
  app: Apis;
}

export interface KV {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface TwgView { nodes: TraceNode[]; edges: TraceEdge[]; counts?: Record<string, number>; detail?: string[] }
export interface TwgPort {
  /** Persisted-query trace read as the signer. Throws when the graph is not available for this caller. */
  trace(changeIssueId: string): Promise<TwgView>;
  /** accountId to team ids. null when no team data is available. */
  teams(accounts: string[]): Promise<Record<string, string[]> | null>;
}

export interface ReachNode { id: string; kind: NodeKind; key?: string; title?: string; asil?: TraceNode['asil']; owner?: string; hop: number; components?: string[]; authors?: string[] }
export interface ReachResult {
  changeId: string; changeKey: string; nodes: ReachNode[]; edges: TraceEdge[];
  author: string | undefined; codeAuthors: string[]; components: string[]; truncated: boolean;
}

export interface StoredAnalysis extends Analysis { policySnapshot?: Policy }
export interface StoredSignature extends Signature { analysisId?: string }
export type { Policy };
