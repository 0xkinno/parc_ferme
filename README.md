# Parc Fermé

![Node 22](https://img.shields.io/badge/node-22-339933) ![Tests](https://img.shields.io/badge/tests-206%20passing-1F9D63) ![Forge](https://img.shields.io/badge/built%20on-Forge-1868DB) ![Rovo](https://img.shields.io/badge/Rovo-agent%20%2B%20MCP-8B5CF6) ![Licence](https://img.shields.io/badge/licence-MIT-lightgrey) ![Authors](https://img.shields.io/badge/author-0xkinno-0B1830)

**Parc Fermé gives automotive safety engineers the context to ship with confidence: assign a change to Scrutineer in Jira, and Teamwork Graph shows the signer everything it reaches, including what is hidden from them, before the change can leave parc fermé.**

[![Parc Fermé: every change to a car's software, traced before anyone signs](docs/images/banner.png)](https://parc-ferme-wheat.vercel.app)

**[Install in Jira](https://developer.atlassian.com/console/install/917c9727-4e5e-4668-81e5-e76a0d993952?signature=AYABeCTPuVZR8JPmdMx08o0OzuUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIznCy6FzCARJXm6p1Wjran%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ%2BBJaUo6BeH8FMxlbADFABBwpKTrHyJKIDF6wpDanIvaDq7URyrffwdR8MKf81ggoN%2F8jlUNCbw2rK3sH7Mz9FPLg%3D&product=jira&product=confluence)** · **[Watch the film](__FILM_LINK__)** · **[Try it in the browser](https://parc-ferme-wheat.vercel.app/#try)** · **[Judge steps](docs/JUDGE.md)**

In June 2025 a Volvo over-the-air update meant to fix a rearview camera introduced a brake defect, and 11,469 cars were recalled ([NHTSA 25V-392](https://www.nhtsa.gov/press-releases/volvo-recall-urgent-brake-failure-warning-select-vehicles)). In October 2025 an over-the-air update to the Jeep Wrangler 4xe's Uconnect system could cause a loss of drive power, and more than 24,000 vehicles were recalled ([25V-710](https://www.wardsauto.com/news/fca-recalls-24k-jeep-wrangler-4xe-failed-software-update-nhtsa/805016)). Somewhere before each release, a person signed a change impact analysis. The tool that person used showed the requirements, tests, code and pages they were allowed to open. It did not say how many it left out. Parc Fermé says so, refuses the signature while anything is held, and gives the signer a way to get it unheld.

## What is true

| Claim | Number | Where it comes from |
|---|---|---|
| Hidden items the live fault campaign injected and caught | **38 of 38**, signing refused in 20 of 20 runs, false alarms 0 of 20 | `scripts/faults.mjs`, [measure/out/faults.json](measure/out/faults.json), run on the development site on 2026-12-21 |
| 2025 US vehicle recalls fixed over the air | **38 of 891** | `measure/nhtsa.mjs` on the NHTSA recall file, [measure/out/nhtsa.json](measure/out/nhtsa.json) |
| Test files named per change, against a path filter | **10.03 against 21.85**, 25 changes the path filter cannot see | 1,592 commits of a public driving stack, [docs/PROOF.md](docs/PROOF.md) |

## See it in two minutes

![Ask for access, approve, 27 of 27, sign](docs/images/loop.gif)

1. [Install it](https://developer.atlassian.com/console/install/917c9727-4e5e-4668-81e5-e76a0d993952?signature=AYABeCTPuVZR8JPmdMx08o0OzuUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIznCy6FzCARJXm6p1Wjran%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ%2BBJaUo6BeH8FMxlbADFABBwpKTrHyJKIDF6wpDanIvaDq7URyrffwdR8MKf81ggoN%2F8jlUNCbw2rK3sH7Mz9FPLg%3D&product=jira&product=confluence) on a Jira and Confluence site. Open the release room from the Apps menu and press **Load the safety case**. It takes about a minute and touches nothing outside the new project.
2. Open `PFD-111`. The panel says **26 of 27**: one safety-case page is held by the vehicle maker, and **Sign** is refused.
3. Press **Ask for access**. A work item is filed. It says one Confluence page and never its title.
4. In the release room, open **Requests** and approve as the maker's safety lead. The panel re-traces by itself: **27 of 27**, the page marked "access granted", and Sign opens.
5. Decide each item and sign. The gate now lets the transition through. Download the evidence bundle and check it offline with `npx parcferme-verify`.

The no-install version of steps 2 to 5 runs in your browser on the same engine: [parc-ferme-wheat.vercel.app](https://parc-ferme-wheat.vercel.app/#try).

| | |
|---|---|
| ![Owner sees 27 of 27](docs/images/panel-owner.png) | ![Second member sees 26 of 27](docs/images/panel-held.png) |
| ![Request filed, no title shown](docs/images/panel-asked.png) | ![Signed against a hash](docs/images/panel-signed.png) |

## Who it is for

Functional safety managers and release engineers at automotive suppliers and manufacturers who work under ISO 26262 and UN R156, and who keep their safety case in Jira and Confluence. The signer is a person. Everyone else on the change, human or agent, helps them see.

## What it does

- **Scrutineer** is a Rovo agent you assign a change to, like a colleague. It drafts the impact analysis and routes it to an eligible signer. It never signs.
- **The panel** traces every requirement, test, commit and page the change reaches and marks each one seen, hidden from you, not yet in the graph, or a scope gap.
- **The way forward**: a held item gets an *Ask for access* button and an *Ask someone who can see it to co-sign* button. The release room has a Requests tab where a safety lead approves. The grant is recorded and cited inside the signature.
- **The Gate** is a workflow validator that holds the transition until a valid, current signature exists, and refuses again if the change moves after signing.
- **Steward** answers in Rovo chat and over MCP, with the same tools: trace, find, explain, who may sign, release effect, my requests.
- **Decided before**: signed decisions are written to Teamwork Graph, so the next change that reaches the same requirement shows what was decided last time and by whom.

## Why Teamwork Graph, and why it has to be read as you

A graph that answers as an administrator is a graph that hides the problem. Parc Fermé reads the trace as the signer, with Teamwork Graph's own permission model, and then compares it with what the app can reach as itself. The difference is the product.

| Word | Meaning for the signer |
|---|---|
| SEEN | They can open it and it is in their view |
| HIDDEN FROM YOU | It is connected, they cannot open it. Counted by kind, never named |
| NOT YET IN GRAPH | They can open it, the graph has not indexed it |
| SCOPE GAP | A permission the app lacks, reported as a gap, never as "nothing there" |

Each persisted query is named in [docs/SDK_SURFACE.md](docs/SDK_SURFACE.md) with the date it was observed or not. What a graph query cannot do, such as run as the app, is in [docs/FRICTION.md](docs/FRICTION.md) and not hidden.

## How it works

```mermaid
flowchart LR
  A[Jira change] --> S[Scrutineer, A2A remote]
  A --> P[Signer panel]
  S --> R[(App reach: Jira and Confluence as the app)]
  P --> V[(Signer view: Teamwork Graph or Jira as the person)]
  R --> C{Coverage reconciliation}
  V --> C
  C -->|any held| X[Signing refused]
  X -->|ask for access, approve, re-trace| C
  C -->|all seen| G[Sign, hash, ledger]
  G --> W[Gate holds the transition until signed]
```

```
snapshotHash = SHA-256( what the signer could see )      reachHash = SHA-256( what the app can reach )
                          \_____ never merged _____/      a signature is valid only for the pair it was made against
```

Agents decide what to do. Deterministic code decides what is true: the trace, the coverage verdicts, the independence rule and the hashes run in one engine that works in Forge, in Node and in the browser. No model decides what a signer may sign.

## Built on Forge

| Module | What it does | File |
|---|---|---|
| `jira:issuePanel` | Impact analysis, reach map, access request, sign | `ui/src/panel/main.tsx` |
| `jira:globalPage` | Release room, Requests, setup checklist | `ui/src/room/main.tsx` |
| `jira:workflowValidator` | The Gate | `app/src/service/gate.ts` |
| `rovo:agentConnector` | Scrutineer, A2A remote on Vercel | `web/api/a2a.ts` |
| `rovo:agent`, actions, skill, MCP | Steward and its tools | `app/manifest.yml` |
| Teamwork Graph connector | Writes signed decisions back | `app/src/connector/publisher.ts` |
| Forge KVS and entity properties | The ledger | `core/src/ledger.ts` |

## Measured

| Question | Result | Source |
|---|---|---|
| Does it catch what is hidden? | 38 of 38 injected, signing refused 20 of 20, false alarms 0 of 20 | `scripts/faults.mjs` |
| As a test selector on real history | 10.03 tests named per change against 21.85, precision 14.81% against 7.25% | [docs/PROOF.md](docs/PROOF.md) |
| The weaker direction | File recall 74.49% against 79.42%. As an alarm over every commit it is worse, 14.37% against 46.36% precision: it is a tool for the signer's change, not a smoke alarm for every commit | [docs/FINDINGS.md](docs/FINDINGS.md) |
| Speed | A trace answers in about two seconds. Batching the reads took a walk from 22 seconds to 2.5 | [docs/TIMINGS.md](docs/TIMINGS.md) |

Every number here is generated into `docs/FACTS.json` by `node scripts/make-facts.mjs`.

## Claims and where they are tested

| Claim | Code | Test |
|---|---|---|
| Signing is refused while any connected item is hidden | `engine/src/coverage.ts`, `app/src/service/sign.ts` | `engine/test/coverage.test.ts`, `app/test/service.test.ts` |
| A request never leaks a hidden title, and approval adds exactly one reader | `app/src/service/requests.ts` | `app/test/requests.test.ts` |
| A forged access grant fails verification | `engine/src/signature.ts` | `engine/test/grants.test.ts` |
| The signature binds a SHA-256 of the canonical trace | `engine/src/signature.ts` | `engine/test/signature.test.ts` |
| A tampered evidence bundle fails offline | `scripts/verify-bundle.mjs` | `engine/test/bundle-cli.test.ts` |
| The gate holds an unsigned or changed change | `app/src/service/gate.ts` | `app/test/service.test.ts` |
| Scrutineer rejects forged, expired and wrong-audience tokens | `web/lib/forge.ts` | `web/test/scrutineer.test.ts` |

## What is live and what is designed

| | State |
|---|---|
| Panel, release room, gate, Scrutineer, request and grant loop, ledger | Observed live on the development site |
| Steward running `pf-trace` in Rovo chat | Observed live, [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| Teamwork Graph decision connector | Connected, a decision accepted. Reading it back by id did not resolve, so "Decided before" is served from the ledger |
| Teamwork Graph issue-link rows | Empty on a fresh site, filled from the signer's own Jira view and said so in the panel |
| Outside MCP client | Authorises, then fails at listing, [docs/MCP.md](docs/MCP.md) |
| Install on a second site | See [docs/EVIDENCE.md](docs/EVIDENCE.md) |

## Judging criteria

| Criterion | Where to look |
|---|---|
| Technological implementation | `app/manifest.yml`, [docs/PLATFORM_PROBE.md](docs/PLATFORM_PROBE.md), [docs/SDK_SURFACE.md](docs/SDK_SURFACE.md) |
| Design | [docs/DESIGN.md](docs/DESIGN.md), the panel and the landing |
| Potential impact | The recalls above, [docs/PROOF.md](docs/PROOF.md) |
| Quality of the idea | A signature that records what the signer could not see, and a way to fix it |
| Evidence | [docs/EVIDENCE.md](docs/EVIDENCE.md), [docs/TIMINGS.md](docs/TIMINGS.md), [docs/FAULTS.md](docs/FAULTS.md) |

It will not sign for anyone, never lets a hidden item through, and does not claim certification. It records a decision and what the decider could see.

## Run it

```bash
npm ci && npm run build && npm test
cd app && forge deploy -e development && forge install --upgrade -e development -s <site> -p Jira
node scripts/faults.mjs   # the live fault campaign
node scripts/mcp-check.mjs
npx parcferme-verify bundle.json
```

Admin steps (connector, tools, install) are in [docs/HUMAN_STEPS.md](docs/HUMAN_STEPS.md).

## Repository map

`engine/` decision code. `core/` Teamwork Graph and Jira readers, ledger. `app/` the Forge app. `ui/` panel and room. `web/` landing and the Scrutineer remote. `measure/` the pre-registered studies. `scripts/` checks and campaigns. `docs/` evidence.

## Credits and licence

Real change history from a public driving stack under the MIT licence, credited in [docs/CREDITS.md](docs/CREDITS.md). Recall facts from NHTSA. MIT licence. Built by 0xkinno, the only author.
