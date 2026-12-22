# Parc Fermé

**Parc Fermé gives automotive safety engineers the context to ship with confidence: assign a change to Scrutineer in Jira, and the signer sees everything it reaches, with a count of what is hidden from them, before the change can leave parc fermé.**

> **In plain words:** when a software change to a car reaches a safety function, one engineer signs that they checked everything it touches. Parc Fermé is the Jira app that shows them what they cannot see, and holds the change until they have. *Parc fermé* is the sealed area where a race car waits, untouched, until the stewards release it.

![Tests](https://img.shields.io/badge/tests-210%20passing-1E9E61) [![Hidden items caught in live fault runs](https://img.shields.io/badge/hidden%20items%20caught%2C%20live%20fault%20runs-38%20of%2038-0B1830)](docs/FAULTS.md) [![False alarms](https://img.shields.io/badge/false%20alarms-0%20of%2020-0B1830)](docs/FAULTS.md) ![Forge](https://img.shields.io/badge/built%20on-Forge-1868DB) ![Teamwork Graph](https://img.shields.io/badge/Teamwork%20Graph-read%20as%20the%20signer-38C6E8) ![Licence](https://img.shields.io/badge/licence-MIT-lightgrey)

[![Every change to a car's software, traced before anyone signs](docs/images/banner.png)](https://parc-ferme-wheat.vercel.app)

**[Install on your Jira][install]** · **[Watch the film (2:53)][film]** · **[Try it in your browser](https://parc-ferme-wheat.vercel.app/#try)** · **[Judge steps](docs/JUDGE.md)** · App ID `917c9727-4e5e-4668-81e5-e76a0d993952`

In June 2025 a software update meant to fix a Volvo's rearview camera left some cars with a brake defect, and NHTSA told owners to install a second update right away ([25V-392](https://www.nhtsa.gov/press-releases/volvo-recall-urgent-brake-failure-warning-select-vehicles)). A change to one system reached a safety function in another. Under ISO 26262, before a change like that ships, a functional safety engineer signs that it was checked against everything it touches. Their tools show them the requirements, tests, code and pages they are allowed to open, and never say how many they left out. Parc Fermé counts what was left out, gives the signer a way to see it, and keeps the change from shipping until they have.

| What happened | Source |
|---|---|
| A camera fix introduced a brake defect; 11,469 cars recalled, owners told to update at once | [NHTSA 25V-392](https://www.nhtsa.gov/press-releases/volvo-recall-urgent-brake-failure-warning-select-vehicles) |
| An over-the-air infotainment update could cause a loss of drive power on more than 24,000 Jeep Wrangler 4xe | [NHTSA 25V-710, via WardsAuto](https://www.wardsauto.com/news/fca-recalls-24k-jeep-wrangler-4xe-failed-software-update-nhtsa/805016) |
| 38 of the 891 US vehicle recalls filed in 2025 were fixed over the air; 75 name software in the defect | [`measure/nhtsa.mjs`](measure/nhtsa.mjs) on the NHTSA recall file, [result](measure/out/nhtsa.json) |

## See it in two minutes

![The panel on PFD-111: 26 of 27, Ask for access, approved as the safety lead, 27 of 27, signed](docs/images/loop.gif)

*The Jira panel on a real change: one page is held by the vehicle maker, the signer asks for access, the safety lead approves, the panel re-traces itself and the signature cites the grant.*

1. **Install** from the link above on a Jira and Confluence site. Open **Apps, Parc Fermé** and press **Load the safety case**. About a minute. It creates the project `PFD` if the site has none, and nothing outside it is touched. When it finishes, the room names the change to open: `PFD-111` on our site, a lower number on a fresh one.
2. **Open `PFD-111`.** The panel says *You can see 26 of 27 connected items*. One hazard analysis page is held by the vehicle maker. **Sign** is refused.
3. **Press Ask for access.** A Jira work item is filed for one Confluence page. It never shows the page's title.
4. **In the release room, open Requests** and approve as the maker's safety lead. In the demo one account plays both roles so a judge can run the loop alone; on a real site the approver is another person, and the signature records who approved. Back on the change, the panel re-traces by itself: **27 of 27**, the page marked *access granted*.
5. **Decide each item and sign.** Re-verification tasks are filed, the workflow gate lets the change through, and the evidence bundle verifies offline.

| | |
|---|---|
| ![26 of 27: one page held, Ask for access](docs/images/shot-held.png) | ![The request is filed and waiting](docs/images/shot-asked.png) |
| **Held.** The coverage meter, the reach map with one hollow amber ring, and the way forward. | **Asked.** A request filed as a work item. The panel looks again every few seconds. |
| ![The release room's Requests tab](docs/images/shot-requests.png) | ![27 of 27, signed, citing the grant](docs/images/shot-signed.png) |
| **Approved.** The safety lead opens the page to this signer only, and the approval is recorded. One account plays both roles in the demo. | **Signed.** Against a SHA-256 of what the signer saw, with the access grant sealed inside. |

## Who it is for

The functional safety manager and the change author at a carmaker or a supplier, working under ISO 26262 (the automotive functional safety standard, where ASIL D is the strictest level) and UN R156 (software updates), with the safety case in Jira and Confluence. The hidden part is real: ISO 26262-8 clause 5 splits development between the vehicle maker and its suppliers, and each side holds work the other cannot open. The person who signs is a person. Everyone else on the change, human or agent, helps them see.

Suspect-link tools mark work that was verified against text that later changed. Parc Fermé answers a different question: what the person signing could not see.

UN R156 has required a certified software update management system for every new vehicle registered in the EU since July 2024 ([Regulation (EU) 2019/2144](https://eur-lex.europa.eu/eli/reg/2019/2144/oj)). Safety and requirements apps for Jira already sell to these teams. Parc Fermé does three things those apps do not: it reads the trace **as the signer** and counts what they cannot see, it gives a held item **a way forward** instead of a dead end, and it **seals what the signer saw** into a signature that a workflow gate enforces.

## What it does

1. **Assign.** A change is assigned to an agent called **Scrutineer** (a Forge remote agent on Vercel), like a colleague. It traces, drafts the impact analysis and routes it to someone allowed to sign. It never signs.
2. **Trace, as you.** The **Jira issue panel** reads the change as the signer. It asks **Teamwork Graph** first and reads linked work items from Jira as the signer when the graph returns none. It reads the app's own reach separately, and marks every item.
3. **Ask.** A held item gets **Ask for access** and **Ask someone who can see it to co-sign**. The **release room**, a Jira page for each release, has a Requests tab where the safety lead approves.
4. **Sign.** The signature binds a hash of the trace, the decisions and any access grant, kept in **Forge storage and entity properties**. Re-verification tasks are filed as Jira work items.
5. **Hold.** A **workflow validator** keeps the change in parc fermé until a current signature exists, and holds it again if the change reaches anything new. A Rovo chat agent called **Steward** answers the same questions in chat and over **MCP**.

## Why Teamwork Graph, and why it has to be read as you

Teamwork Graph answers as the person who asks. For most apps that is a limit. For a safety signature it is the whole point: a signature is only as good as what the signer could see.

What the graph does live today: it answers which teams people belong to, which decides who is independent enough to sign, and it receives each signed decision through a connector. Linked work items are read from Jira as the signer when the graph returns none, and the trace names its source.

An empty answer cannot tell "nothing is there" from "not for you". So Parc Fermé asks twice: once as the signer, through the graph or Jira, and once as the app, which can reach everything. The engine reconciles the two and names the gap. Signing is refused while anything is hidden.

| Verdict | What it means | What you can do |
|---|---|---|
| SEEN | You can open it and it is in your view | Decide it |
| HIDDEN FROM YOU | It is connected and you cannot open it. Counted by kind, never named | Ask for access, or ask someone who can see it to co-sign |
| NOT YET IN GRAPH | You can open it and the graph has not indexed it yet | Nothing; it was read from Jira as you, and the panel says so |
| SCOPE GAP | A permission the app lacks | Shown as a gap, never as "nothing there" |

Each persisted query, what it reads and when it was observed is in [docs/SDK_SURFACE.md](docs/SDK_SURFACE.md).

## How it works

```mermaid
flowchart LR
  A[Change in Jira] --> S[Scrutineer, remote agent over A2A]
  A --> P[Signer's panel]
  P --> V[(Signer view: read as the person, graph then Jira)]
  S --> R[(App reach: Jira and Confluence, as the app)]
  V --> C{Reconcile}
  R --> C
  C -->|anything held| X[Signing refused]
  X -->|ask, approve, re-trace| C
  C -->|everything seen| G[Sign: hash, grant, ledger]
  G --> W[Workflow gate releases the change]
  G --> D[(Decision written to Teamwork Graph)]
```

```
snapshotHash = SHA-256( what the signer could see )      reachHash = SHA-256( what the app can reach )
               never merged: a signature is valid only for the pair it was made against
```

**Agents decide what to do. Deterministic code decides what is true.** The trace, the coverage verdicts, the independence rule and the hashes live in one pure TypeScript engine that runs unchanged in Forge, on Vercel and in your browser, and gives the same hash in all three. No model decides what a signer may sign.

## Built on Forge

| Module | Job | File |
|---|---|---|
| `jira:issuePanel` | Coverage meter, reach map, ask for access, sign | [`ui/src/panel/main.tsx`](ui/src/panel/main.tsx) |
| `jira:globalPage` | Release room: versions, Requests, setup checklist, evidence bundle | [`ui/src/room/main.tsx`](ui/src/room/main.tsx) |
| `jira:workflowValidator` | The gate | [`app/src/service/gate.ts`](app/src/service/gate.ts) |
| `rovo:agentConnector` | Scrutineer, assignable in Jira, A2A on Vercel | [`web/api/a2a.ts`](web/api/a2a.ts) |
| `rovo:agent`, 9 actions, skill, MCP | Steward and its tools | [`app/manifest.yml`](app/manifest.yml) |
| Teamwork Graph connector | Writes signed decisions back | [`app/src/connector/publisher.ts`](app/src/connector/publisher.ts) |
| Persisted Teamwork Graph queries | Teams and links, asked as the signer | [`core/src/queries.ts`](core/src/queries.ts) |
| Forge storage, entity properties | The ledger | [`core/src/ledger.ts`](core/src/ledger.ts) |

## Measured

| Question | Result | How |
|---|---|---|
| **Does it catch what is hidden?** | **38 of 38** hidden items caught, signing refused in **20 of 20** fault runs, **0 of 20** false alarms on clean runs | [`scripts/faults.mjs`](scripts/faults.mjs) on the live site, 2026-12-21: each run hid one to three connected items from the signer, traced, restored. [FAULTS](docs/FAULTS.md) |
| As a test selector, on real history | **10.03** tests named per change against **21.85** for a path filter, at **14.81%** precision against **7.25%**, and **25** changes the path filter cannot see | 1,592 commits of a public driving stack, pre-registered. [PROOF](docs/PROOF.md) |
| Where it is not the right tool | As an alarm over every commit it is less precise (**14.37%** against **46.36%**); it is built to trace a change a person assigns | [FINDINGS F1](docs/FINDINGS.md) |
| Speed | A trace answers in about two seconds. Batching the reads took one walk from **22 s** to **2.5 s** | [TIMINGS](docs/TIMINGS.md) |

Every number in this file is generated into [`docs/FACTS.json`](docs/FACTS.json) by `node scripts/make-facts.mjs`, and CI fails if the README holds one that is not there.

## What is live and what is designed

| | State, 2026-12-22 |
|---|---|
| Panel, release room, ask, approve, re-trace, sign, gate, ledger | Observed live on the development site, and deployed to production |
| Install from the public link on a second site | Observed: installed for Jira and Confluence on a separate developer site owned by a second account |
| Scrutineer assigned on a real change over A2A | Observed live, [EVIDENCE](docs/EVIDENCE.md) |
| Steward running `pf-trace` in Rovo chat | Observed live |
| Teamwork Graph linked work items, read as the signer | Asked first on every trace. When the graph returns none, they are read from Jira as the signer, and the trace says so |
| Teamwork Graph teams for independence | Observed live: two Atlassian teams, read through Teamwork Graph as the signer, decide who is independent enough to sign. With no teams, it falls back to Jira groups and the panel says so |
| Decision connector | Connected, decisions accepted; "Decided before" is served from the ledger |
| Outside MCP client | Observed live: an outside client on the official MCP SDK signed in with OAuth, listed the 6 tools and ran `pf-trace` on PFD-111 (27 of 27); Claude, a second outside client, called it again through the Atlassian MCP server on the development app and got the same answer and hash, [EVIDENCE](docs/EVIDENCE.md), [MCP](docs/MCP.md) |

It will not sign for anyone, never lets a hidden item through and does not claim certification. It records a decision and exactly what the person who made it could see.

## Run it

```bash
npm ci && npm run build && npm test
cd app && forge deploy -e development && forge install -e development -s <your-site> -p Jira
node scripts/faults.mjs          # the live fault campaign
npx parcferme-verify bundle.json # check an evidence bundle offline
```

Admin steps (connector, graph scopes, gate on a workflow) are a self-ticking checklist in the release room's Setup tab, and in [HUMAN_STEPS](docs/HUMAN_STEPS.md).

## Claims and where they are tested

| Claim | Code | Test |
|---|---|---|
| Signing is refused while any connected item is hidden | `engine/src/coverage.ts`, `app/src/service/sign.ts` | `engine/test/coverage.test.ts`, `app/test/service.test.ts` |
| A request never leaks a hidden title; approval adds exactly one reader | `app/src/service/requests.ts` | `app/test/requests.test.ts` |
| A forged access grant fails verification | `engine/src/signature.ts` | `engine/test/grants.test.ts` |
| A page the graph returns counts as seen only if the signer can open it | `core/src/twg.ts` | `app/test/twg.test.ts` |
| The signature binds a SHA-256 of the canonical trace | `engine/src/signature.ts` | `engine/test/signature.test.ts` |
| A tampered evidence bundle fails offline | `scripts/verify-bundle.mjs` | `engine/test/bundle-cli.test.ts` |
| The gate holds an unsigned or changed change | `app/src/service/gate.ts` | `app/test/service.test.ts` |
| Scrutineer rejects forged, expired and wrong-audience tokens | `web/lib/forge.ts` | `web/test/scrutineer.test.ts` |

## Judging criteria

| Criterion | Where to look |
|---|---|
| Technological Implementation | Eight Forge modules, a remote agent, persisted graph queries and a connector in [`app/manifest.yml`](app/manifest.yml); the live fault campaign; [PLATFORM_PROBE](docs/PLATFORM_PROBE.md) |
| Design | The panel and release room above, the [landing](https://parc-ferme-wheat.vercel.app), [DESIGN](docs/DESIGN.md) |
| Potential Impact | The recalls at the top, the NHTSA count, the signer's real split of maker and supplier |
| Innovation/Idea | A signature that records what the signer could not see, and a way to fix it before signing |
| Presentation | [The film][film], the two-minute path, [judge steps](docs/JUDGE.md) |

**Repository.** `engine/` decision code · `core/` graph and Jira readers, ledger · `app/` the Forge app · `ui/` panel and release room · `web/` landing and Scrutineer · `measure/` pre-registered studies · `scripts/` checks and campaigns · `docs/` evidence.

**Credits and licence.** Change history from a public driving stack under MIT, credited in [CREDITS](docs/CREDITS.md). Recall facts from NHTSA. MIT licence. Built by 0xkinno.

[install]: https://developer.atlassian.com/console/install/917c9727-4e5e-4668-81e5-e76a0d993952?signature=AYABeCTPuVZR8JPmdMx08o0OzuUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIznCy6FzCARJXm6p1Wjran%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ%2BBJaUo6BeH8FMxlbADFABBwpKTrHyJKIDF6wpDanIvaDq7URyrffwdR8MKf81ggoN%2F8jlUNCbw2rK3sH7Mz9FPLg%3D&product=jira&product=confluence
[film]: https://youtu.be/YlrNRFYjaU8
