import { releaseEffect, verifyBundle, type Analysis, type Signature, type ReleaseChange } from '@parc-ferme/engine';
import type { KV, Principal } from '../ports';
import { Ledger } from './ledger';
import { componentsOf } from './kinds';

export interface ReleaseRow { key: string; summary: string; state: 'SIGNED' | 'UNSIGNED' | 'STALE'; components: string[]; version: string; signedBy?: string; signedAt?: string }
export interface ReleaseView { versions: Array<{ name: string; changes: ReleaseRow[]; effect: ReturnType<typeof releaseEffect>; unsigned: number }>; total: number }

export async function listChanges(p: Principal): Promise<Array<{ key: string; summary: string; components: string[]; versions: string[] }>> {
  const jql = encodeURIComponent('labels = pf-kind-change ORDER BY key ASC');
  const out: Array<{ key: string; summary: string; components: string[]; versions: string[] }> = [];
  let next: string | undefined;
  for (let page = 0; page < 10; page++) {
    const r = await p.app.jira(`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=summary,labels,components,fixVersions${next ? `&nextPageToken=${encodeURIComponent(next)}` : ''}`);
    if (r.status !== 200) break;
    for (const i of r.body.issues ?? []) out.push({ key: i.key, summary: i.fields?.summary ?? '', components: componentsOf({ components: (i.fields?.components ?? []).map((c: any) => c.name), labels: i.fields?.labels ?? [] }), versions: (i.fields?.fixVersions ?? []).map((v: any) => v.name) });
    next = r.body.nextPageToken; if (!next) break;
  }
  return out;
}

export async function releaseView(p: Principal, kv: KV): Promise<ReleaseView> {
  const ledger = new Ledger(kv); const policy = await ledger.getPolicy();
  const all = await listChanges(p);
  const byVersion = new Map<string, ReleaseRow[]>();
  for (const c of all) {
    const sig = await ledger.getSignature(c.key); const st = await ledger.getState(c.key);
    const state: ReleaseRow['state'] = !sig ? 'UNSIGNED' : st === 'STALE' ? 'STALE' : 'SIGNED';
    for (const v of c.versions.length ? c.versions : ['No version']) {
      const rows = byVersion.get(v) ?? []; rows.push({ key: c.key, summary: c.summary, state, components: c.components, version: v, signedBy: sig?.signedBy, signedAt: sig?.signedAt });
      byVersion.set(v, rows);
    }
  }
  const versions = [...byVersion.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, changes]) => {
    const rc: ReleaseChange[] = changes.map(c => ({ key: c.key, state: c.state, components: c.components }));
    return { name, changes: changes.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true })), effect: releaseEffect(rc, policy), unsigned: changes.filter(c => c.state !== 'SIGNED').length };
  });
  return { versions, total: all.length };
}

export interface BundleFile { generatedAt: string; version: string; bundles: Array<{ analysis: Analysis; signature: Signature }>; skipped: string[] }

/** Offline-verifiable evidence for one release version. Only changes with a stored signed analysis are included. */
export async function evidenceBundle(p: Principal, kv: KV, version: string, now = () => new Date().toISOString()): Promise<BundleFile> {
  const ledger = new Ledger(kv); const bundles: BundleFile['bundles'] = []; const skipped: string[] = [];
  for (const c of (await listChanges(p)).filter(x => x.versions.includes(version))) {
    const sig = await ledger.getSignature(c.key); const analysis = await ledger.getSignedAnalysis(c.key);
    if (!sig || !analysis) { skipped.push(c.key); continue; }
    if (!(await verifyBundle({ analysis, signature: sig })).ok) { skipped.push(c.key); continue; }
    bundles.push({ analysis, signature: sig });
  }
  return { generatedAt: now(), version, bundles, skipped };
}
