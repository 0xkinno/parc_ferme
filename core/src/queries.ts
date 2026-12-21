/**
 * Persisted Cypher queries, registered once per app with scripts/register-graph-queries.mjs.
 * Relationship names are from the Teamwork Graph relationship reference (Sep 2026) and are
 * confirmed or corrected by the live probe. Raw Cypher is never sent at run time, only the key.
 */
export interface PersistedQuery { name: string; cypher: string; paramsSchema: Array<{ name: string; type: 'ARI' | 'STRING' | 'INTEGER' | 'JSON'; required: boolean }> }

export const QUERIES: Record<string, PersistedQuery> = {
  // The live registry refuses undirected patterns ("Bidirectional relationships are not supported"), so each direction is its own query.
  links: {
    name: 'parcferme_links_out',
    cypher: 'MATCH (item:JiraWorkItem {ari: $item})-[:jira_work_item_links_jira_work_item]->(other:JiraWorkItem) RETURN other',
    paramsSchema: [{ name: 'item', type: 'ARI', required: true }],
  },
  linksIn: {
    name: 'parcferme_links_in',
    cypher: 'MATCH (other:JiraWorkItem)-[:jira_work_item_links_jira_work_item]->(item:JiraWorkItem {ari: $item}) RETURN other',
    paramsSchema: [{ name: 'item', type: 'ARI', required: true }],
  },
  remoteLinks: {
    name: 'parcferme_remote_links',
    cypher: 'MATCH (item:JiraWorkItem {ari: $item})-[:jira_work_item_links_jira_work_item_remote_link]->(link:JiraWorkItemRemoteLink) RETURN link',
    paramsSchema: [{ name: 'item', type: 'ARI', required: true }],
  },
  commits: {
    name: 'parcferme_commits',
    cypher: 'MATCH (item:JiraWorkItem {ari: $item})-[:jira_work_item_links_external_commit]->(c:ExternalCommit) RETURN c',
    paramsSchema: [{ name: 'item', type: 'ARI', required: true }],
  },
  teams: {
    name: 'parcferme_teams',
    cypher: 'MATCH (u:AtlassianUser)-[:atlassian_user_is_in_atlassian_team]->(t:AtlassianTeam) WHERE u.ari IN $users RETURN u, t',
    paramsSchema: [{ name: 'users', type: 'JSON', required: true }],
  },
  page: {
    name: 'parcferme_page',
    cypher: 'MATCH (p:ConfluencePage {ari: $id}) RETURN p',
    paramsSchema: [{ name: 'id', type: 'ARI', required: true }],
  },
};
