import { describe, it, expect } from 'vitest';
import { asilOf, kindOf, componentsOf, parseIssue, classifyRemoteLink } from '../src/service/kinds';

describe('kinds', () => {
  it('reads ASIL from labels in several spellings', () => {
    expect(asilOf(['ASIL-D'])).toBe('D'); expect(asilOf(['asil_b'])).toBe('B'); expect(asilOf(['asil:qm'])).toBe('QM'); expect(asilOf(['x'])).toBeUndefined();
  });
  it('classifies by issue type or label', () => {
    expect(kindOf({ issueType: 'Change request', labels: [] })).toBe('change');
    expect(kindOf({ issueType: 'Task', labels: ['pf-kind-requirement'] })).toBe('requirement');
    expect(kindOf({ issueType: 'Task', labels: ['pf-kind-verification'] })).toBe('verification');
    expect(kindOf({ issueType: 'Story', labels: ['ASIL-C'] })).toBe('requirement');
    expect(kindOf({ issueType: 'Test case', labels: [] })).toBe('verification');
    expect(kindOf({ issueType: 'Bug', labels: [] })).toBe('change');
  });
  it('merges components and comp- labels', () => expect(componentsOf({ components: ['Steering'], labels: ['comp-Toyota', 'x'] })).toEqual(['steering', 'toyota']));
  it('parses a Jira issue payload including both link directions', () => {
    const i = parseIssue({ id: 7, key: 'A-1', fields: { summary: 's', issuetype: { name: 'Task' }, labels: ['l'], components: [{ name: 'C' }], assignee: { accountId: 'u' }, issuelinks: [
      { type: { name: 'Blocks' }, outwardIssue: { id: 8, key: 'A-2' } }, { type: { name: 'Blocks' }, inwardIssue: { id: 9, key: 'A-3' } }, { type: {} }] } });
    expect(i.links).toEqual([{ type: 'Blocks', otherId: '8', otherKey: 'A-2' }, { type: 'Blocks', otherId: '9', otherKey: 'A-3' }]);
    expect(i.assignee).toBe('u');
    expect(parseIssue({ id: 1, key: 'A-1' }).summary).toBe('');
  });
  it('classifies remote links', () => {
    expect(classifyRemoteLink('https://github.com/commaai/opendbc/commit/abc')).toEqual({ kind: 'code', ref: 'github.com/commaai/opendbc/commit/abc' });
    expect(classifyRemoteLink('https://github.com/commaai/opendbc')).toBeNull();
    expect(classifyRemoteLink('https://x.atlassian.net/wiki/spaces/S/pages/123/Title')).toEqual({ kind: 'page', pageId: '123' });
    expect(classifyRemoteLink('https://example.com/a')).toBeNull();
    expect(classifyRemoteLink('not a url')).toBeNull();
  });
});
