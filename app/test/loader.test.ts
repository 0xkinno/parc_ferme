import { describe, it, expect } from 'vitest';
import { DemoLoader } from '../src/service/demo';
import { Ledger } from '@parc-ferme/core';
import { world, principal, memoryKv } from './fakes';
import demo from '../src/demo/opendbc.json';

const empty = () => { const w = world(); w.issues = []; w.pages = []; return w; };

describe('demo loader', () => {
  it('creates the whole safety case in an empty project and times it', async () => {
    const w = empty(); const kv = memoryKv(); let t = 1000;
    const r = await new DemoLoader(principal(w, 'bob'), kv, () => (t += 500)).load('PF');
    expect(r.ok).toBe(true); expect(r.ms).toBeGreaterThan(0);
    const issues = demo.tsrs.length + demo.verifications.length + demo.changes.length;
    expect(w.issues.length).toBe(issues);
    expect(w.versions.map(v => v.name)).toEqual(['OTA 2027.1', 'OTA 2027.2']);
    expect(w.linkTypes).toEqual(expect.arrayContaining(['Implements', 'Verifies']));
    expect(w.issues.filter(i => i.labels?.includes('pf-kind-change')).length).toBe(30);
    expect(w.pages.length).toBe(demo.pages.length);
    expect(w.pages.filter(p => (p.hiddenFrom ?? []).length > 0).length).toBe(1);
    const prog = await kv.get<any>('demo:progress'); expect(prog.step).toBe('Done');
  });
  it('the restricted hazard page is hidden from every human, the loader included, but reachable by the app', async () => {
    const w = empty(); await new DemoLoader(principal(w, 'bob'), memoryKv()).load('PF');
    const haz = w.pages.find(p => p.title.includes('held by the vehicle maker'))!;
    expect((await principal(w, 'carol').user.confluence(`/wiki/api/v2/pages/${haz.id}`)).status).toBe(403);
    // The person who loaded the demo cannot open it either: a judge alone sees 26 of 27.
    expect((await principal(w, 'bob').user.confluence(`/wiki/api/v2/pages/${haz.id}`)).status).toBe(403);
    expect((await principal(w, 'bob').app.confluence(`/wiki/api/v2/pages/${haz.id}`)).status).toBe(200);
  });
  it('links real GitHub sources to every created item', async () => {
    const w = empty(); await new DemoLoader(principal(w, 'bob'), memoryKv()).load('PF');
    const changes = w.issues.filter(i => i.labels?.includes('pf-kind-change'));
    expect(changes.every(c => c.remote!.some(r => r.url.startsWith('https://github.com/commaai/opendbc/commit/')))).toBe(true);
    expect(w.issues.filter(i => i.labels?.includes('pf-kind-requirement')).every(r => r.remote!.some(x => /github\.com\/commaai\/opendbc\/blob\/[0-9a-f]{40}\//.test(x.url)))).toBe(true);
  });
  it('refuses a non-empty project and an unknown project and a second load', async () => {
    const w = world(); w.issues[0]!.key = 'PF-1';
    await expect(new DemoLoader(principal(w, 'bob'), memoryKv()).load('PF')).rejects.toThrow(/not empty/);
    await expect(new DemoLoader(principal(w, 'bob'), memoryKv()).load('NOPE')).rejects.toThrow(/not found/);
    const w2 = empty(); const kv = memoryKv(); await new DemoLoader(principal(w2, 'bob'), kv).load('PF');
    w2.issues = []; await expect(new DemoLoader(principal(w2, 'bob'), kv).load('PF')).rejects.toThrow(/already loaded/);
  });
  it('creates the demo project on a fresh site, led by the person who pressed Load, and names the change to open', async () => {
    const w = empty(); const kv = memoryKv();
    const r = await new DemoLoader(principal(w, 'bob'), kv).load('PFD', 'bob');
    expect(r.ok).toBe(true); expect(r.notes.join(' ')).toMatch(/Created project PFD/);
    expect(r.heroKey).toMatch(/^[A-Z]+-\d+$/);
    const hero = w.issues.find(i => i.key === r.heroKey)!;
    expect(hero.remote!.some(x => /pages\//.test(x.url))).toBe(true);
    expect(await kv.get('demo:hero')).toBe(r.heroKey);
  });
  it('puts the pages in the space chosen as the person who pressed Load', async () => {
    const w = empty(); await new DemoLoader(principal(w, 'bob'), memoryKv()).load('PF', 'bob', { id: 's9', key: 'ENG' });
    const changes = w.issues.filter(i => i.labels?.includes('pf-kind-change'));
    const pageLinks = changes.flatMap(c => c.remote ?? []).filter(r => r.url.includes('/wiki/'));
    expect(pageLinks.length).toBeGreaterThan(0);
    expect(pageLinks.every(r => r.url.includes('/wiki/spaces/ENG/pages/'))).toBe(true);
  });
  it('still holds the hazard page when Confluence does not give the app its account id', async () => {
    const w = empty(); (w as any).noConfluenceAccount = true;
    const r = await new DemoLoader(principal(w, 'bob'), memoryKv()).load('PF');
    expect(w.pages.filter(p => (p.hiddenFrom ?? []).length > 0).length).toBe(1);
    expect(r.notes.join(' ')).not.toMatch(/could not restrict/);
  });
  it('falls back to Relates when link types cannot be created, and says so', async () => {
    const w = empty(); w.denyLinkTypes = true;
    const r = await new DemoLoader(principal(w, 'bob'), memoryKv()).load('PF');
    expect(r.notes.join(' ')).toMatch(/Using Relates/);
  });
  it('says so when Confluence is not installed', async () => {
    const w = empty(); w.noConfluence = true;
    const r = await new DemoLoader(principal(w, 'bob'), memoryKv()).load('PF');
    expect(r.notes.join(' ')).toMatch(/Confluence is not installed/);
    expect(w.pages.length).toBe(0);
  });
  it('writes two earlier decisions that the next trace can find', async () => {
    const w = empty(); const kv = memoryKv(); await new DemoLoader(principal(w, 'bob'), kv).load('PF');
    expect((await new Ledger(kv).decisions()).length).toBe(2);
  });
  it('reset deletes only what it created and leaves the judge\'s own items alone', async () => {
    const w = empty(); const kv = memoryKv(); const loader = new DemoLoader(principal(w, 'bob'), kv);
    await loader.load('PF');
    w.issues.push({ id: 'own-1', key: 'PF-OWN', summary: 'My own issue', type: 'Task' });
    const ledger = new Ledger(kv);
    await ledger.addDecision({ changeKey: 'MINE-1', components: ['x'], asil: 'A', signedBy: 'bob', signedAt: '2026-01-01T00:00:00Z', snapshotHash: 'h', summary: 's' });
    const { deleted } = await new DemoLoader(principal(w, 'bob'), kv).reset();
    expect(deleted).toBeGreaterThan(70);
    expect(w.issues.map(i => i.key)).toEqual(['PF-OWN']);
    expect((await ledger.decisions()).map(d => d.changeKey)).toEqual(['MINE-1']);
    expect(await ledger.getCreated()).toEqual([]);
  });
});
