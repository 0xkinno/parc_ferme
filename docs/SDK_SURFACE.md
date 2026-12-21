# SDK surface used

- `@forge/api`: `asApp().requestJira`, `asApp().requestConfluence`, `asUser()` for both, `requestTeamworkGraph` as a user.
- `@forge/bridge`: `invoke` from the panel and the release room.
- `@forge/kvs`: the ledger.
- `@forge/events`: `Queue.push` for the demo load.
- `@forge/resolver`: panel and room resolvers.
- Manifest: `jira:issuePanel`, `jira:globalPage`, `jira:adminPage`, `jira:workflowValidator`, `jira:customField`, `jira:entityProperty`, `trigger`, `webtrigger`, `consumer`, `rovo:agent`, `action`, `rovo:skill`, `rovo:mcp`, `rovo:agentConnector` with `endpoint` and `remotes`.
