# Absorb table

Each row of the plan's absorb table, what we have, the file or number behind it, and whether it is observed live. Verdicts are **match**, **exceed**, or **gap** where we fall short. Updated 21 Dec 2026.

| Strength in the field | Ours | Evidence | Verdict | Live |
|---|---|---|---|---|
| Real person, specific regulated moment | Functional safety manager, ISO 26262-8 change management, UN R156 before an OTA release. Output is a signed analysis plus generated re-verification tasks | `docs/JUDGE.md`; re-verification in `app/src/service/sign.ts` | exceed | yes, PFD-111 signed, tasks created |
| Problem with sourced numbers | 119 software recall campaigns, 8.19 M vehicles in 2025 (Recall Masters via Digital Dealer), sixth straight record year (S&P Global, citing Forbes) | landing "The moment" with links; `docs/PROOF.md` | match | n/a |
| Deterministic core, model never decides | Trace, coverage, independence, hash, gate are code | `engine/` (100% lines, 91.8% branches, 110 tests) | match | yes |
| Measured on public real data | commaai/opendbc, 1,592 commits, pre-registered, path filter as counterfactual. Recall 74.49% at 10.03 files per commit against 79.42% at 21.85. Commit precision 14.37% against 46.36% | `measure/out/opendbc.json`, `docs/FINDINGS.md` | match | n/a |
| Assignable remote agent | Scrutineer, `rovo:agentConnector` on Vercel, assignable in Jira, writes back a summary, never signs | `web/api/a2a.ts`, `web/lib/scrutineer.ts`; PFD-111 assigned, comment posted | exceed | yes |
| Teamwork Graph both directions | Reads persisted Cypher as the signer. Connector `pf-decisions` has a connection form and pushes signed decisions | `core/src/twg.ts`, `app/src/connector/publisher.ts`, manifest | exceed | yes, connected in admin, `pf-PFD-111` accepted by ingestion (`ops connector push`) |
| Permission-aware views | SEEN, HIDDEN_FROM_YOU, NOT_YET_IN_GRAPH, SCOPE_GAP on every node; signing refused while any is hidden | `engine/src/coverage.ts`; second member saw 26 of 27, Sign disabled | exceed | yes |
| Signed artefact, offline verify | SHA-256 over the canonical trace. `npx parcferme-verify bundle.json`. Tampering fails | `scripts/verify-bundle.mjs`, `package.json` bin, `engine/test/bundle-cli.test.ts` | match | yes, live bundle OTA 2027.1 verifies |
| Workflow gate | `jira:workflowValidator` refuses while unsigned or changed after signing | `app/src/service/gate.ts`; observed false, true, false, true cycle | match | yes |
| JQL-searchable field | Custom field "Safety impact" | manifest `jira:customField` | match | yes |
| Rovo agent, actions, skill, MCP | Steward agent, actions, skill `pf-skill`, `rovo:mcp` `pf-mcp`, same engine behind each | manifest; `skills/parc-ferme/SKILL.md` | match in code, **not yet observed from an outside client** | agent yes, MCP awaits admin tool toggle |
| Install link, demo loader, reset | "Load the safety case" into an empty project, reset leaves the judge's own items alone | `app/src/service/demo.ts`, `app/test/loader.test.ts`; distribution link in `docs/HUMAN_STEPS.md` | match | loader yes, second-site install awaits the link |
| Offline public replay | Landing runs the real engine in the browser on a recorded real trace (37 nodes, 84 edges) | `web/src/main.tsx`, `web/src/recorded.json`, `web/test/recorded.test.ts` | match | yes, parc-ferme-wheat.vercel.app |
| Live timings table | Median 2.0 s trace of 27 items, 2.2 s of 63 items, 1.3 s gate check, measured against the deployed app | `docs/TIMINGS.md`, `scripts/timings.mjs` | match (measured through the ops trigger, not Playwright) | yes |
| Claims table | claim, code, test | README "Claims and where they are tested" | match | n/a |
| Tests and coverage | 187 tests (110 engine, 69 app, 8 web), engine 100% lines | `docs/FACTS.json` | match against 166 to 169; **gap** against the 300 target and against larger counts in the field | yes |
| Accessibility by tool | axe-core WCAG 2.1 AA, 3 widths, both replay views, 0 violations; runs in CI | `scripts/a11y.mjs`, `.github/workflows/ci.yml` | match for the landing; the Jira panel is not covered by axe | yes |
| Short film under 3:00 | Not recorded | none | **gap** | no |
| Commit history with real steps | Small honest commits; will not be padded to a large count | `git log` | gap, by choice | n/a |

## Honest gaps

1. Connector push, outside MCP client transcript and second-site install are built and deployed but need a site admin click. Steps: `docs/HUMAN_STEPS.md`.
2. Tests: 187, not 300.
3. Film not yet recorded.
4. The Jira panel has no axe run, only the landing.
5. The app is not eligible for the Runs on Atlassian program, because it uses a remote and egress (`forge eligibility -e production`).
6. Commit-level precision of the trace (14.37%) is worse than the path filter (46.36%). It is a file-level tool, and the report says so.
