# Devpost submission text

**Tagline:** A car software change leaves parc fermé only after its signer has seen everything it touches.

**Category:** Apps for Specialized Industries (automotive). **Bonus prizes, in order:** Teamwork Graph, Agents (Forge remote agent and Rovo), MCP.

**App ID:** `917c9727-4e5e-4668-81e5-e76a0d993952`

## Inspiration

In June 2025 a software update meant to fix a Volvo's rearview camera left some cars with a brake defect. NHTSA told owners of 11,469 vehicles to install a second update right away ([NHTSA 25V-392](https://www.nhtsa.gov/press-releases/volvo-recall-urgent-brake-failure-warning-select-vehicles), [The Brake Report](https://thebrakereport.com/urgent-brake-failure-warning-for-volvo-evs-and-hybrids/)). In October 2025 an over-the-air infotainment update could cause a loss of drive power on more than 24,000 Jeep Wrangler 4xe ([NHTSA 25V-710, via WardsAuto](https://www.wardsauto.com/news/fca-recalls-24k-jeep-wrangler-4xe-failed-software-update-nhtsa/805016)). We counted the 2025 NHTSA recall file with a script: 38 of 891 vehicle recalls were fixed over the air, and 75 name software in the defect.

The shape is the same each time: a change to one system reached a safety function in another. Under ISO 26262 a functional safety engineer signs a change impact analysis before a change like that ships. At a supplier, part of what the change touches belongs to the vehicle maker, and the engineer cannot open it. Their tools list what they are allowed to see and never say how many items they left out. We built the tool that says so, and gives them a way to fix it before they sign.

## What it does

When a software change to a car reaches a safety function, one engineer must sign that they checked everything it touches. Parc Fermé is the Jira app that shows them what they cannot see, and holds the change until they have. (*Parc fermé* is the sealed area where a race car waits, untouched, until the stewards release it.)

The two-minute loop, on one account (in the demo one account plays both the signer and the approving safety lead; on a real site they are two people):

1. Install, open **Apps, Parc Fermé** and press **Load the safety case**: a real change history from a public driver-assistance codebase, loaded into a project `PFD` (created if the site has none) in about a minute. The room then names the change to open.
2. Open `PFD-111`. The panel says **You can see 26 of 27 connected items**. A hazard analysis page is held by the vehicle maker. **Sign** is refused.
3. Press **Ask for access**. A Jira work item is filed for one Confluence page, never its title.
4. In the release room, **Requests**, approve as the maker's safety lead. The panel re-traces by itself: **27 of 27**, the page marked *access granted*.
5. Decide each item and sign. Re-verification tasks are filed. The workflow gate lets the change through.

Around that loop:

- **Scrutineer** is assignable in Jira like a colleague. It traces the change, drafts the analysis, comments with what it found and routes it to someone allowed to sign. It never signs.
- **Steward**, a Rovo agent, answers "what does this change reach", "who may sign", "what is open for me" in chat, and the same tools are exposed over MCP for coding agents.
- **The gate**, a workflow validator, holds the transition until a current signature exists, and holds it again if the change reaches anything new after signing.
- **The release room** shows each version, what is still held, the regulation effect, and downloads an **evidence bundle** that anyone can verify offline with `npx parcferme-verify`.
- **Decided before**: a signed decision is kept in the ledger and written to Teamwork Graph through a connector, so the next change that reaches the same requirement shows who decided what and when.

## How we built it

Design principle: the graph is read as the person who signs; the app's own reach is read separately; the gap between them is the product.

| Job | Atlassian part | Read as | Why |
|---|---|---|---|
| Trace what a change reaches | Teamwork Graph persisted Cypher queries | The signer | A signature is only as good as what the signer could see |
| Know everything that exists | Jira and Confluence REST | The app | Without it, an empty answer cannot tell "nothing" from "not for you" |
| Assign and draft | Forge remote agent (`rovo:agentConnector`), A2A 1.0 on Vercel | The app | Scrutineer works like a colleague and never signs |
| Sign and keep the record | Forge storage, entity properties, a custom field | The app | The signature binds a SHA-256 of the canonical trace |
| Hold the change | `jira:workflowValidator` | The app | Unsigned or changed means refused |
| Remember decisions | Teamwork Graph connector | The app | The next change finds "Decided before" |
| Chat and coding agents | Rovo agent, 9 actions, a skill, MCP | The asker | Same engine, same answers |

The engine (`engine/`) is pure TypeScript: the trace, the coverage verdicts, the independence rule and the hashes. It runs unchanged in Forge, on Vercel and in the browser, and gives the same hash in all three, which is why the landing page's replay is the real code.

What we left out on purpose: no model decides anything a signature depends on. Agents decide what to do; deterministic code decides what is true. Forge LLMs are not used for verdicts.

## Challenges we ran into

- Teamwork Graph queries run only as a user, never as the app. So the agent and the panel read different things, and we built the reconciliation that compares them.
- On our site the graph answers linked work items one hop deep, and at first returned the app's own re-verification tasks as if they were part of the change. We now skip the app's own tasks, read deeper hops from Jira as the signer, and say so in the panel.
- The graph once listed a restricted page as visible to a person whose own read gets a 404. A page from the graph now counts as seen only after the person's own read opens it.
- Hiding a page from the person who installed the app is what lets one judge see 26 of 27. Making the app the only reader means even a site admin gets a 404.
- A resolver stops at 25 seconds. A sequential walk of 67 linked items took 22 seconds; batching made it 2.5.
- The MCP gateway expects a specific protocol version header. Every attempt is in `docs/FRICTION.md`.

## Accomplishments that we're proud of

- **38 of 38** hidden items caught in a live fault campaign on the site, signing refused in **20 of 20** fault runs, **0 of 20** false alarms on clean runs (2026-12-21).
- The whole held-item loop runs on one account: held, asked, approved, re-traced, signed with the grant sealed into the signature.
- A pre-registered study on 1,592 real commits: the trace names 10.03 tests per change against 21.85 for a path filter, at 14.81% precision against 7.25%. As an alarm over every commit it is weaker, and we report that next to it.
- 210 tests, an offline bundle verifier, and a browser replay that runs the same engine.

## What we learned

- An empty answer is not a no. A permission-aware graph is trustworthy only if you ask it as the person and compare with what exists.
- The graph's view being personal is not a limit to work around. For a safety signature it is the reason the product has to exist.
- A safety tool must show what it could not see, and then give the person something to do about it. A refusal alone is half a loop.

## What's next for Parc Fermé

A real supplier and vehicle maker pair on two sites; commit hops from Bitbucket and GitHub; review of the signature record by a functional safety assessor; a Marketplace listing.

## Status

Observed live on the development site and deployed to production: the panel, release room, ask, approve, automatic re-trace, sign, gate, Scrutineer assigned over A2A, Steward in Rovo chat, connector push. Teamwork Graph answers linked work items one hop on our site; deeper items are read from Jira as the signer. An outside MCP client signed in with OAuth, listed the tools and ran pf-trace on PFD-111. The public install link installed Jira and Confluence on a second developer site owned by another account. The app is not eligible for Runs on Atlassian because it uses a remote.

## Built with

Forge, Rovo, Teamwork Graph, Jira, Confluence, TypeScript, React, Vite, Framer Motion, Vercel, Vitest, Playwright.

## Try it out

- Install: https://developer.atlassian.com/console/install/917c9727-4e5e-4668-81e5-e76a0d993952?signature=AYABeCTPuVZR8JPmdMx08o0OzuUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIznCy6FzCARJXm6p1Wjran%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ%2BBJaUo6BeH8FMxlbADFABBwpKTrHyJKIDF6wpDanIvaDq7URyrffwdR8MKf81ggoN%2F8jlUNCbw2rK3sH7Mz9FPLg%3D&product=jira&product=confluence
- Film: __FILM_LINK__
- Try in the browser: https://parc-ferme-wheat.vercel.app
- Code: https://github.com/0xkinno/parc_ferme

## Bonus prize write-ups

**Teamwork Graph.** The trace is read through persisted Cypher queries as the signer (`core/src/queries.ts`, `core/src/twg.ts`), reconciled against the app's REST reach (`engine/src/coverage.ts`), and signed decisions are written back through a Teamwork Graph connector (`app/src/connector/publisher.ts`). The graph's per-person answer is the core of the product: it is how the signer learns what they could not see.

**Agents.** Scrutineer is a Forge remote agent (`rovo:agentConnector`, `web/api/a2a.ts`) assignable on a Jira work item. It verifies the Forge token, traces, drafts and routes, reporting progress as A2A task states. Steward (`rovo:agent` in `app/manifest.yml`) answers with 9 actions and a skill. Neither signs.

**MCP.** Steward's tools are exposed over MCP for coding agents (`skills/parc-ferme/SKILL.md`, `scripts/mcp-check.mjs`, `docs/MCP.md`), so a developer asks "what does my change reach, and who may sign" from their editor with the same engine.

## Testing instructions

1. Install from the link above on a Jira and Confluence site where you are a site admin.
2. Open **Apps, Parc Fermé** (the release room). Press **Load the safety case** and wait about a minute. The **Setup** tab is a checklist that ticks itself; two optional admin steps make the graph view richer: in admin.atlassian.com, Connected apps, Parc Fermé, connect the *Parc Fermé decisions* connector and turn on *Expose tools to MCP-compatible apps*.
3. Open the change the room names when the load finishes (`PFD-111` on our site). The Parc Fermé panel shows **26 of 27** and Sign refused.
4. Press **Ask for access**. In the release room open **Requests** and press **Approve as safety lead**.
5. Return to `PFD-111`: within a few seconds it shows **27 of 27**. Decide each item and sign.
6. Optional: assign `PFD-111` to **Scrutineer** and read its comment; ask Steward in Rovo chat "trace PFD-111".
