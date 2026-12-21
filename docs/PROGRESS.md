# Progress

One row per primitive. "Observed" means seen working on the development site. Nothing is marked observed that was not.

| Primitive | State |
|---|---|
| Engine (trace, coverage, independence, hashes) | Built, 110 tests, observed through the panel |
| Issue panel as owner and as a second member | Observed. Second member sees 26 of 27 with one page hidden, signing held |
| Hidden page from a Confluence restriction | Observed on `PFD-111` |
| Scrutineer assign, draft, comment, route | Observed on `PFD-111` (Vercel remote, A2A, system token) |
| Teamwork Graph reads as the signer | Partly observed: remote links, pages and commits return; issue links return no rows on this site, so the Jira view fills the gap and the panel says so |
| Teamwork Graph teams | Answers empty on this site; Jira groups are used and the panel says so |
| Sign flow | Observed: owner signed PFD-111, the record and the Signed box show, 10 re-verification tasks were filed |
| Gate | Observed through the operator trigger: refuses an unsigned change, passes the signed one, refuses again when a new item is linked, passes once it is unlinked |
| Staleness check | Observed: linking a new item marked PFD-111 stale, removing it restored SIGNED |
| Evidence bundle and offline verifier | Observed: the live bundle for OTA 2027.1 verifies offline; a bundle with the highest ASIL edited fails |
| Connector push of signed decisions | Built, connector not yet connected in admin |
| Rovo actions, Steward, MCP | Declared in the manifest, not yet observed |
| Production deploy | Deployed to the production environment. Second-site install from the sharing link: not done |
| Landing page | Live, axe 0 violations, no horizontal overflow at 390 and 1280 px |

## Design decisions from the probe

- Teamwork Graph reads are user-only (`asApp` has no graph call), so Scrutineer on Vercel reads Jira and Confluence as the app and the panel reads the graph as the signer.
- The demo load runs from a queue consumer because a resolver is limited to 25 seconds.
- Task state lives on the work item (property `parc-ferme-task`), so the remote keeps no database.

## Upgrade round, 21 Dec 2026

Built: access request and grant loop (engine seal, ledger, service, resolvers, `pf-requests`, panel, Requests tab), reach map, dark theme, setup checklist, fault campaign, NHTSA count, MCP check, README, Devpost text, film guide, thumbnails. Observed live: request, approval and re-trace through the operator trigger. Not observed: the panel and Requests tab clicked by a person after this deploy, an outside MCP client, a second-site install, issue-link rows in the graph.
