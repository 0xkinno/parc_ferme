# Platform probe

Each item was run against a live Jira and Confluence site. Observations only.

| # | Question | Observed |
|---|---|---|
| 1 | Can the CLI register persisted Teamwork Graph queries? | No. `POST /gateway/api/twg/cypher-queries` returned 401 for an API token. It works from a signed-in browser session with `credentials: include` and `X-Atlassian-Token: no-check`. |
| 2 | Are undirected patterns accepted? | No: "Bidirectional relationships are not supported". Links are split into an outgoing and an incoming query. |
| 3 | How is a Confluence page matched? | By `ari`, not `id`. |
| 4 | Can the app read the graph as itself? | No. `api.asApp().requestTeamworkGraph` does not exist. |
| 5 | Does the graph return issue links on a fresh site? | Not in our run: 0 outgoing and 0 incoming rows for a change with linked items, while remote links, pages and commits returned. |
| 6 | Do graph teams answer? | They answer empty on this site. |
| 7 | Async work | A resolver times out at 25 seconds. A consumer may run to 900. Queue `push` needs the `function:` consumer form. |
| 8 | Remote key vs module key | They must not collide. |
| 9 | Scopes | Confluence v2 needs `read:space`, `write:page`, `delete:page`, `read:user`. Creating versions needs `manage:jira-project`. Scope changes trigger a major-version approval and `forge install --upgrade`. |
| 10 | Rate limits | Jira returns 429 on bulk link creation. Retry with backoff. |
| 11 | Admin page URL | The settings admin page URL returned 404, so the same Settings component is embedded in the release room. |
| 12 | Page restriction API | `POST` to the restriction endpoint did not restrict. `PUT` with a `results` array did. |
| 13 | Request concurrency | Requests from a resolver run concurrently. A sequential walk of 67 linked items took 22 seconds, the batched walk takes 2.5. |
