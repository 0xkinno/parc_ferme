import { type Apis, type KV, type Principal, Ledger, pool } from '@parc-ferme/core';
import demo from '../demo/opendbc.json';

export interface Progress { step: string; done: number; total: number; startedAt: string; finishedAt?: string; ms?: number; notes: string[]; ok?: boolean; heroKey?: string }
type Created = Array<{ type: 'issue' | 'version' | 'page' | 'linkType'; id: string; key?: string }>;

const FAMILY_TSR: Record<string, string> = { toyota: 'TSR-07', hyundai: 'TSR-08', ford: 'TSR-09', gm: 'TSR-10', honda: 'TSR-11', subaru: 'TSR-12' };
const asilLabel = (a: string) => `ASIL-${a}`;
const SHARED = ['TSR-01', 'TSR-02', 'TSR-03', 'TSR-04', 'TSR-05', 'TSR-06'];
const CORE_PATHS_LIST = ['opendbc/safety/safety.h', 'opendbc/safety/declarations.h', 'opendbc/safety/helpers.h', 'opendbc/safety/can.h', 'opendbc/safety/ignition.h', 'opendbc/safety/lateral.h', 'opendbc/safety/longitudinal.h'];
const CORE_PATHS = new Set(CORE_PATHS_LIST);
/** The change that reaches the restricted hazard page: the one the walkthrough opens. */
const HERO = demo.changes.findIndex(c => c.changedPaths.some(p => CORE_PATHS.has(p)) || c.kind === 'direct');

export class DemoLoader {
  private created: Created = [];
  private notes: string[] = [];
  constructor(private p: Principal, private kv: KV, private now: () => number = Date.now) {}

  private async progress(step: string, done: number, total: number, started: number, extra: Partial<Progress> = {}) {
    await this.kv.set('demo:progress', { step, done, total, startedAt: new Date(started).toISOString(), notes: this.notes, ...extra } satisfies Progress);
  }

  async load(projectKey: string, leadAccountId?: string, space?: { id: string; key: string }): Promise<Progress> {
    const started = this.now(); const ledger = new Ledger(this.kv); const app = this.p.app;
    let proj = await app.jira(`/rest/api/3/project/${encodeURIComponent(projectKey)}`);
    if (proj.status === 404 && leadAccountId) {
      // A fresh site has no demo project: create it, led by the person who pressed Load.
      const made = await app.jira('/rest/api/3/project', { method: 'POST', body: { key: projectKey, name: 'Parc Fermé demo', projectTypeKey: 'software', projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic', leadAccountId, assigneeType: 'UNASSIGNED' } });
      if (made.status !== 201) throw new Error(`Project ${projectKey} was not found, and creating it returned ${made.status}. Create an empty company-managed project with key ${projectKey}, then load again.`);
      this.notes.push(`Created project ${projectKey}.`);
      proj = await app.jira(`/rest/api/3/project/${encodeURIComponent(projectKey)}`);
    }
    if (proj.status !== 200) throw new Error(`Project ${projectKey} was not found.`);
    const search = await app.jira(`/rest/api/3/search/jql?jql=${encodeURIComponent(`project = ${projectKey}`)}&maxResults=1&fields=summary`);
    if (search.status === 200 && (search.body?.issues?.length ?? 0) > 0) throw new Error(`Project ${projectKey} is not empty. Choose an empty project.`);
    if ((await ledger.getCreated()).length) throw new Error('A demo is already loaded. Reset it first.');
    const total = 9; let step = 0;
    const tick = (name: string) => this.progress(name, ++step, total, started);

    await tick('Checking the project');
    const projectId = String(proj.body.id);

    // Link types: use Implements and Verifies when we may create them, else say so and use Relates.
    const linkNames = await this.linkTypes(app);
    await tick(`Link types ready (${linkNames.implements}, ${linkNames.verifies})`);

    const versionIds = await this.versions(app, projectId);
    await tick('Versions OTA 2027.1 and OTA 2027.2 created');

    const issueType = 'Task';
    const mk = (summary: string, labels: string[], extra: Record<string, unknown> = {}) =>
      ({ fields: { project: { key: projectKey }, issuetype: { name: issueType }, summary, labels, ...extra } });

    const reqs = demo.tsrs.map(t => mk(`${t.id}: ${t.summary}`, ['pf-kind-requirement', asilLabel(t.asil), ...(t.families === 'ALL' ? [] : (t.families as string[]).map(f => `comp-${f}`))]));
    const vers = demo.verifications.map(v => mk(`${v.id}: ${v.title}`, ['pf-kind-verification', v.family === 'core' ? 'comp-core' : `comp-${v.family}`]));
    const chgs = demo.changes.map(c => mk(`${c.summary}`, ['pf-kind-change', ...c.components.map(x => `comp-${x}`), `pf-n-${c.n}`],
      { fixVersions: [{ id: versionIds[c.version] }] }));
    const [rKeys, vKeys, cKeys] = [await this.bulk(app, reqs), await this.bulk(app, vers), await this.bulk(app, chgs)];
    const heroKey = cKeys[HERO]?.key;
    for (const k of [...rKeys, ...vKeys, ...cKeys]) this.created.push({ type: 'issue', id: k.id, key: k.key });
    await tick(`Created ${rKeys.length} requirements, ${vKeys.length} tests and ${cKeys.length} change requests`);

    const keyOfTsr = new Map(demo.tsrs.map((t, i) => [t.id, rKeys[i]!.key]));
    const keyOfVer = new Map(demo.verifications.map((v, i) => [v.id, vKeys[i]!.key]));
    const links: Array<[string, string, string]> = [];
    // requirement verified by tests: shared requirements by core tests and every family test, brand ones by their family
    for (const t of demo.tsrs) {
      const fam = t.families === 'ALL' ? null : (t.families as string[])[0]!;
      for (const v of demo.verifications) {
        if (fam ? (v.family === fam || v.family === 'core') : true) links.push([keyOfVer.get(v.id)!, keyOfTsr.get(t.id)!, linkNames.verifies]);
      }
    }
    // changes implement the requirements their changed paths reach
    demo.changes.forEach((c, i) => {
      const cKey = cKeys[i]!.key;
      const shared = c.changedPaths.some(p => CORE_PATHS.has(p));
      if (shared) for (const s of SHARED) links.push([cKey, keyOfTsr.get(s)!, linkNames.implements]);
      for (const f of c.components) if (FAMILY_TSR[f]) links.push([cKey, keyOfTsr.get(FAMILY_TSR[f]!)!, linkNames.implements]);
    });
    let done = 0;
    await pool(links, 6, async ([a, b, type]) => {
      const r = await app.jira('/rest/api/3/issueLink', { method: 'POST', body: { type: { name: type }, inwardIssue: { key: a }, outwardIssue: { key: b } } });
      if (r.status !== 201) this.notes.push(`link ${a} to ${b} returned ${r.status}`);
      if (++done % 25 === 0) await this.progress(`Linking (${done} of ${links.length})`, step, total, started);
    });
    await tick(`Linked ${links.length} items`);

    let rl = 0;
    const remote: Array<[string, string, string]> = demo.changes.map((c, i) => [cKeys[i]!.key, c.url, `Commit ${c.sha.slice(0, 8)}`]);
    demo.tsrs.forEach((t, i) => remote.push([rKeys[i]!.key, t.url, `${t.file.split('/').pop()}:${t.line}`]));
    demo.verifications.forEach((v, i) => remote.push([vKeys[i]!.key, v.url, v.file.split('/').pop()!]));
    await pool(remote, 6, async ([key, url, title]) => {
      const r = await app.jira(`/rest/api/3/issue/${key}/remotelink`, { method: 'POST', body: { object: { url, title } } });
      if (r.status === 201) rl++; else this.notes.push(`remote link on ${key} returned ${r.status}`);
    });
    await tick(`Added ${rl} links to the real source on GitHub`);

    await this.pages(app, cKeys.map(k => k.key), keyOfTsr, space);
    await tick('Safety case pages and the restricted hazard analysis');

    for (const d of demo.priorDecisions) {
      await ledger.addDecision({ changeKey: `EARLIER-${d.id}`, components: d.components, asil: d.asil as any, signedBy: 'earlier-signer', signedAt: `${d.date}T09:00:00.000Z`, snapshotHash: d.sha, summary: d.summary });
    }
    await tick('Two earlier signed decisions written');
    await ledger.setCreated(this.created);
    const fin = this.now();
    const result: Progress = { step: 'Done', done: total, total, startedAt: new Date(started).toISOString(), finishedAt: new Date(fin).toISOString(), ms: fin - started, notes: this.notes, ok: true, heroKey };
    await this.kv.set('demo:progress', result);
    await this.kv.set('demo:project', projectKey);
    if (heroKey) await this.kv.set('demo:hero', heroKey);
    return result;
  }

  private async linkTypes(app: Apis): Promise<{ implements: string; verifies: string }> {
    const have = await app.jira('/rest/api/3/issueLinkType');
    const names: string[] = (have.body?.issueLinkTypes ?? []).map((t: any) => t.name);
    const ensure = async (name: string, outward: string, inward: string) => {
      if (names.includes(name)) return name;
      const r = await app.jira('/rest/api/3/issueLinkType', { method: 'POST', body: { name, outward, inward } });
      if (r.status === 201) { this.created.push({ type: 'linkType', id: String(r.body?.id) }); return name; }
      this.notes.push(`Could not create link type ${name} (${r.status}). Using Relates.`); return 'Relates';
    };
    return { implements: await ensure('Implements', 'implements', 'is implemented by'), verifies: await ensure('Verifies', 'verifies', 'is verified by') };
  }

  private async versions(app: Apis, projectId: string): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const name of demo.versions) {
      const r = await app.jira('/rest/api/3/version', { method: 'POST', body: { name, projectId: Number(projectId) } });
      if (r.status === 201) { out[name] = String(r.body.id); this.created.push({ type: 'version', id: out[name]! }); } else this.notes.push(`version ${name} returned ${r.status}`);
    }
    return out;
  }

  private async bulk(app: Apis, issues: unknown[]): Promise<Array<{ id: string; key: string }>> {
    const out: Array<{ id: string; key: string }> = [];
    for (let i = 0; i < issues.length; i += 50) {
      const r = await app.jira('/rest/api/3/issue/bulk', { method: 'POST', body: { issueUpdates: issues.slice(i, i + 50) } });
      if (r.status !== 201) throw new Error(`Creating issues failed (${r.status}).`);
      out.push(...(r.body.issues as Array<{ id: string; key: string }>));
    }
    return out;
  }

  private async pages(app: Apis, changeKeys: string[], keyOfTsr: Map<string, string>, chosen?: { id: string; key: string }) {
    // Prefer the space the person who pressed Load can open (chosen as them); else the first global space the app sees.
    const sp = chosen ? { status: 200, body: { results: [chosen] } } : await app.confluence('/wiki/api/v2/spaces?type=global&status=current&limit=1');
    const space = sp.status === 200 ? sp.body?.results?.[0]?.id : undefined;
    if (!space) { this.notes.push('Confluence is not installed on this site. The restricted page is shown in the recorded replay only.'); return; }
    // The app's own account: from Confluence, else from Jira (one site answered Confluence without an account id).
    const cur = await app.confluence('/wiki/rest/api/user/current');
    let appAccount: string | undefined = cur.status === 200 ? cur.body?.accountId : undefined;
    if (!appAccount) { const j = await app.jira('/rest/api/3/myself'); if (j.status === 200) appAccount = j.body?.accountId; }
    for (const pg of demo.pages) {
      const r = await app.confluence('/wiki/api/v2/pages', { method: 'POST', body: { spaceId: space, status: 'current', title: pg.title, body: { representation: 'storage', value: `<p>${pg.body.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>` } } });
      if (r.status !== 200 && r.status !== 201) { this.notes.push(`page ${pg.id} returned ${r.status}`); continue; }
      const id = String(r.body.id); this.created.push({ type: 'page', id });
      if (pg.restricted && !appAccount) this.notes.push(`could not restrict ${pg.id}: the app's account was not found`);
      if (pg.restricted && appAccount) {
        // Readable by the app only. A site admin cannot open it either (checked on the live site), which is the real
        // position of a supplier engineer: the vehicle maker holds the page, and access is asked for, not assumed.
        const rr = await app.confluence(`/wiki/rest/api/content/${id}/restriction`, { method: 'PUT', body: { results: [{ operation: 'read', restrictions: { user: [{ type: 'known', accountId: appAccount }] } }] } });
        if (rr.status >= 300) this.notes.push(`could not restrict ${pg.id} (${rr.status})`);
      }
      const url = `${this.p.siteUrl}/wiki/spaces/${sp.body.results[0].key ?? 'SPACE'}/pages/${id}`;
      const targets = pg.restricted ? [changeKeys[HERO]!] : changeKeys.filter((_, i) => demo.changes[i]!.kind === 'direct');
      for (const key of targets) await app.jira(`/rest/api/3/issue/${key}/remotelink`, { method: 'POST', body: { object: { url, title: pg.title } } });
    }
  }

  /** Deletes only what the loader created, in reverse order. The judge's own items are never touched. */
  async reset(): Promise<{ deleted: number }> {
    const ledger = new Ledger(this.kv); const created = await ledger.getCreated(); let deleted = 0;
    const route: Record<string, (id: string) => Promise<number>> = {
      issue: async id => (await this.p.app.jira(`/rest/api/3/issue/${id}?deleteSubtasks=true`, { method: 'DELETE' })).status,
      version: async id => (await this.p.app.jira(`/rest/api/3/version/${id}`, { method: 'DELETE' })).status,
      page: async id => (await this.p.app.confluence(`/wiki/api/v2/pages/${id}`, { method: 'DELETE' })).status,
      linkType: async id => (await this.p.app.jira(`/rest/api/3/issueLinkType/${id}`, { method: 'DELETE' })).status,
    };
    await pool([...created].reverse(), 6, async c => { const s = await route[c.type]!(c.id); if (s < 300) deleted++; });
    await ledger.setCreated([]);
    const mine = new Set(created.filter(c => c.type === 'issue' && c.key).map(c => c.key!));
    for (const k of await ledger.signedKeys()) if (mine.has(k)) await ledger.clearSignature(k);
    await ledger.removeDecisions(k => mine.has(k) || k.startsWith('EARLIER-'));
    await this.kv.delete('demo:progress'); await this.kv.delete('demo:project'); await this.kv.delete('demo:hero');
    return { deleted };
  }
}
