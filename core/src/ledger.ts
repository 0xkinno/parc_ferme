import type { AnalysisItem, Asil, Policy, Signature } from '@parc-ferme/engine';
import { DEFAULT_POLICY } from '@parc-ferme/engine';
import type { KV, StoredAnalysis } from './ports.js';

export interface DecisionRecord { changeKey: string; components: string[]; asil: Asil; signedBy: string; signedAt: string; snapshotHash: string; summary: string }
export interface ItemDecision { impact: AnalysisItem['impact']; reason: string; decidedBy?: string }

/** Everything is in Forge storage. An issue property is only a searchable mirror, never the authority. */
export class Ledger {
  constructor(private kv: KV) {}
  getSignature = (key: string) => this.kv.get<Signature>(`sig:${key}`);
  async saveSignature(s: Signature) {
    await this.kv.set(`sig:${s.changeKey}`, s);
    const idx = (await this.kv.get<string[]>('sig:index')) ?? [];
    if (!idx.includes(s.changeKey)) await this.kv.set('sig:index', [...idx, s.changeKey].sort());
  }
  async clearSignature(key: string) {
    await this.kv.delete(`sig:${key}`);
    const idx = (await this.kv.get<string[]>('sig:index')) ?? [];
    await this.kv.set('sig:index', idx.filter(k => k !== key));
  }
  signedKeys = async () => (await this.kv.get<string[]>('sig:index')) ?? [];

  getDraft = (key: string) => this.kv.get<StoredAnalysis>(`draft:${key}`);
  saveDraft = (a: StoredAnalysis) => this.kv.set(`draft:${a.changeKey}`, a);

  getSignedAnalysis = (key: string) => this.kv.get<StoredAnalysis>(`signed:${key}`);
  saveSignedAnalysis = (a: StoredAnalysis) => this.kv.set(`signed:${a.changeKey}`, a);

  getState = async (key: string) => (await this.kv.get<'SIGNED' | 'STALE'>(`state:${key}`)) ?? undefined;
  setState = (key: string, v: 'SIGNED' | 'STALE') => this.kv.set(`state:${key}`, v);

  getItemDecisions = async (key: string) => (await this.kv.get<Record<string, ItemDecision>>(`items:${key}`)) ?? {};
  async setItemDecision(key: string, nodeId: string, d: ItemDecision) {
    const all = await this.getItemDecisions(key); all[nodeId] = d; await this.kv.set(`items:${key}`, all);
  }

  getPolicy = async (): Promise<Policy> => ({ ...DEFAULT_POLICY, ...((await this.kv.get<Partial<Policy>>('policy')) ?? {}) });
  setPolicy = (p: Policy) => this.kv.set('policy', p);

  decisions = async () => (await this.kv.get<DecisionRecord[]>('decisions')) ?? [];
  async addDecision(d: DecisionRecord) {
    const all = (await this.decisions()).filter(x => x.changeKey !== d.changeKey); all.push(d);
    await this.kv.set('decisions', all.sort((a, b) => a.changeKey.localeCompare(b.changeKey)));
  }
  async removeDecisions(drop: (changeKey: string) => boolean) {
    await this.kv.set('decisions', (await this.decisions()).filter(d => !drop(d.changeKey)));
  }
  /** Earlier signed analyses that touch any of these components. Found by the next trace as "what was already decided". */
  async decisionsFor(components: string[], exceptKey: string) {
    const set = new Set(components);
    return (await this.decisions()).filter(d => d.changeKey !== exceptKey && d.components.some(c => set.has(c)));
  }

  getCreated = async () => (await this.kv.get<Array<{ type: string; id: string; key?: string }>>('demo:created')) ?? [];
  setCreated = (v: Array<{ type: string; id: string; key?: string }>) => this.kv.set('demo:created', v);
  getFieldId = () => this.kv.get<string>('field:safety-impact');
  setFieldId = (id: string) => this.kv.set('field:safety-impact', id);
}
