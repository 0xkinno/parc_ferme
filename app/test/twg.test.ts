import { describe, it, expect } from 'vitest';
import { createTwg, issueAri, type Runner, type Row } from '@parc-ferme/core';
import { QUERIES } from '@parc-ferme/core';
import { world, principal } from './fakes';

const keys = { links: 'k1', linksIn: 'k1b', remoteLinks: 'k2', commits: 'k3', teams: 'k4', page: 'k5' };
const runnerWith = (answers: Record<string, Row[]>, calls: string[] = []): Runner => async (name, _key, params: any) => {
  calls.push(`${name}:${JSON.stringify(params)}`);
  if (name === QUERIES.page!.name) return { rows: answers[`page:${String(params.id).split('/').pop()}`] ?? [], partial: false };
  return { rows: answers[name] ?? [], partial: false };
};

describe('teamwork graph adapter', () => {
  it('builds the issue ARI', () => expect(issueAri('c1', '10')).toBe('ari:cloud:issue'.replace('ari:cloud:issue', 'ari:cloud:jira:c1:issue/10')));
  it('registers one persisted query per hop with a named, parameterised Cypher', () => {
    for (const q of Object.values(QUERIES)) { expect(q.name).toMatch(/^parcferme_/); expect(q.cypher).toMatch(/\$\w+/); expect(q.cypher).not.toMatch(/DELETE|CREATE|MERGE|SET /); }
  });
  it('turns linked work items, commits and a visible page into SEEN nodes, classified by REST as the signer', async () => {
    const w = world(); const calls: string[] = [];
    const twg = createTwg(principal(w, 'carol'), { keys, run: runnerWith({
      [QUERIES.links!.name]: [{ other: { __typename: 'JiraWorkItem', id: 'ari:cloud:jira:c:issue/2' } }],
      [QUERIES.remoteLinks!.name]: [
        { link: { __typename: 'JiraWorkItemRemoteLink', title: 'Commit', webUrl: 'https://github.com/commaai/opendbc/commit/abc123' } },
        { link: { __typename: 'JiraWorkItemRemoteLink', title: 'Safety', webUrl: 'https://x.atlassian.net/wiki/spaces/SC/pages/1001' } }],
      'page:1001': [{ p: { __typename: 'ConfluencePage', title: 'Safety case, lateral' } }],
    }, calls) });
    const v = await twg.trace('1');
    expect(v.nodes.map(n => n.id).sort()).toEqual(['code/github.com/commaai/opendbc/commit/abc123', 'issue/2', 'page/1001']);
    expect(v.nodes.find(n => n.id === 'issue/2')).toMatchObject({ kind: 'requirement', asil: 'D', visibility: 'SEEN' });
    expect(calls[0]).toContain('ari:cloud:jira:cloud-1:issue/1');
  });
  it('a page the graph does not return to this person is simply absent (empty means not shown to you)', async () => {
    const twg = createTwg(principal(world(), 'bob'), { keys, run: runnerWith({
      [QUERIES.remoteLinks!.name]: [{ link: { __typename: 'JiraWorkItemRemoteLink', title: 'H', webUrl: 'https://x.atlassian.net/wiki/spaces/SC/pages/1002' } }] }) });
    expect((await twg.trace('1')).nodes).toEqual([]);
  });
  it('a page the graph returns counts as seen only when the signer can open it', async () => {
    const twg = createTwg(principal(world(), 'bob'), { keys, run: runnerWith({
      [QUERIES.remoteLinks!.name]: [{ link: { __typename: 'JiraWorkItemRemoteLink', title: 'H', webUrl: 'https://x.atlassian.net/wiki/spaces/SC/pages/1002' } }],
      'page:1002': [{ p: { __typename: 'ConfluencePage', title: 'Hazard analysis, lateral control' } }] }) });
    const v = await twg.trace('1');
    expect(v.nodes.find(n => n.id === 'page/1002')).toBeUndefined();
    expect(v.detail?.some(d => d.startsWith('page 1002:graph-returned'))).toBe(true);
  });
  it('drops a linked work item the signer cannot open through REST', async () => {
    const w = world(); w.issues[1]!.hiddenFrom = ['bob'];
    const twg = createTwg(principal(w, 'bob'), { keys, run: runnerWith({ [QUERIES.links!.name]: [{ other: { __typename: 'JiraWorkItem', id: '2' } }] }) });
    expect((await twg.trace('1')).nodes).toEqual([]);
  });
  it('ignores rows without ids or urls and non-code non-page links', async () => {
    const twg = createTwg(principal(world(), 'carol'), { keys, run: runnerWith({
      [QUERIES.links!.name]: [{ other: { __typename: 'JiraWorkItem' } }, {}],
      [QUERIES.remoteLinks!.name]: [{ link: { __typename: 'x' } }, { link: { __typename: 'x', webUrl: 'https://example.com' } }] }) });
    expect((await twg.trace('1')).nodes).toEqual([]);
  });
  it('fails clearly when queries are not registered', async () => {
    await expect(createTwg(principal(world(), 'carol'), { keys: {}, run: runnerWith({}) }).trace('1')).rejects.toThrow(/not registered/);
  });
  it('maps users to teams, or null when none', async () => {
    const run = runnerWith({ [QUERIES.teams!.name]: [{ u: { __typename: 'AtlassianUser', id: 'ari:cloud:identity::user/alice' }, t: { __typename: 'AtlassianTeam', id: 'ari:cloud:identity::team/t1' } }, { u: undefined, t: undefined }] });
    const twg = createTwg(principal(world(), 'carol'), { keys, run });
    expect(await twg.teams(['alice'])).toEqual({ alice: ['ari:cloud:identity::team/t1'] });
    expect(await twg.teams([])).toBeNull();
    expect(await createTwg(principal(world(), 'carol'), { keys, run: runnerWith({}) }).teams(['alice'])).toBeNull();
  });
});
