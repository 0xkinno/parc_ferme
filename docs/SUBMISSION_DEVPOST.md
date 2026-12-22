# Devpost submission text

Tagline: A car software change leaves parc fermé only after its signer has seen everything it touches.

Category: Apps for Specialized Industries (automotive). Bonus: Rovo, Forge-hosted agent connector (Runs on Atlassian is not claimed, see Status).

## Inspiration

In June 2025 a Volvo over-the-air update meant to fix a rearview camera introduced a brake defect, and 11,469 vehicles were recalled ([NHTSA 25V-392](https://www.nhtsa.gov/press-releases/volvo-recall-urgent-brake-failure-warning-select-vehicles), [report](https://thebrakereport.com/urgent-brake-failure-warning-for-volvo-evs-and-hybrids/)). In October 2025 a Jeep Wrangler 4xe over-the-air update could cause a loss of drive power, and more than 24,000 vehicles were recalled ([25V-710](https://www.wardsauto.com/news/fca-recalls-24k-jeep-wrangler-4xe-failed-software-update-nhtsa/805016)). Counting every 2025 US vehicle recall in the NHTSA file, 38 of 891 were fixed over the air and 75 name software in the defect (`measure/nhtsa.mjs`).

Before each release a person signs a change impact analysis. Their tool lists the requirements, tests, code and pages they are allowed to open. It does not say how many it left out. We built the tool that does.

## What it does

Assign a change to Scrutineer in Jira. It traces everything the change reaches and the panel shows the signer, item by item, what they can see and what is held by someone else. While anything is held, signing is refused. The signer can press **Ask for access**, which files a work item that never shows the title, or ask someone who can see it to co-sign. A safety lead approves in the release room, the panel re-traces by itself, the grant is recorded and cited inside the signature, and the Gate lets the transition through only for a valid, current signature. Steward answers the same questions in Rovo chat and over MCP.

## How we built it

| Job | Atlassian part | Read as | Why |
|---|---|---|---|
| Trace what a change reaches | Teamwork Graph persisted queries | The signer | The point is what the signer cannot see |
| Know what exists | Jira and Confluence REST | The app | The difference between the two is the product |
| Assign and draft | Rovo agent connector (A2A remote) | The app | Scrutineer drafts and routes, never signs |
| Answer in chat and for coding agents | Rovo agent, actions, skill, MCP | The asker | Same engine, same answers |
| Hold the transition | Jira workflow validator | The app | Unsigned or changed means refused |
| Remember decisions | Forge KVS and a Teamwork Graph connector | The app | Next change shows "Decided before" |

One engine (`engine/`) decides what is true: trace, coverage, independence, hashes. It runs in Forge, Node and the browser, so the public replay is the same code.

## Challenges

- Teamwork Graph persisted queries only run as a user. We read the signer's side through the graph and the app's side through REST, and report any difference.
- Hiding a page from the person who installed the app is what makes a single reviewer see 26 of 27. Making the app the only reader meant even a site admin gets a 404.
- A resolver stops at 25 seconds. A sequential walk of 67 linked items took 22 seconds, the batched walk 2.5.
- The connector rejected our first decision object until `associations` carried its own `lastUpdatedAt` and the category was upper case. Every attempt is in `docs/FRICTION.md`.
- A hidden item with no way forward is a dead end. Request, approval, a sealed grant and an automatic re-trace took the most care.

## Accomplishments

- 38 of 38 hidden items caught across 20 live fault runs, signing refused every time, 0 of 20 false alarms.
- A trace that names 10.03 test files per change against 21.85 for a path filter, on 1,592 real commits, pre-registered. The weaker direction is reported next to it.
- 206 tests, an offline bundle verifier, a recorded replay that runs the real engine in your browser.

## What we learned

A permission-aware graph is only trustworthy if you ask it as the person, then compare with what exists. The honest thing to show is the count of what you cannot see.

## What's next

Read grants back from Teamwork Graph, add team-based independence once teams exist on the site, a Marketplace listing, and a second site install path.

## Status

Observed live on the development site: panel, release room, request and grant loop, Gate, Scrutineer, Steward in Rovo chat, connector push. Not observed: an outside MCP client past the tool listing, and issue-link rows from Teamwork Graph on a fresh site. The app is not eligible for Runs on Atlassian because it uses a remote and egress.

## Built with

Forge, Rovo, Teamwork Graph, Jira, Confluence, TypeScript, React, Vite, Vercel, Vitest, Playwright.

## Try it out

- Install: https://developer.atlassian.com/console/install/917c9727-4e5e-4668-81e5-e76a0d993952?signature=AYABeCTPuVZR8JPmdMx08o0OzuUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBJzke4ebCMwiaqY2dnT3boAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJFzOQpJ9qS116Ks2QIBEIA738xx7KirbMtVflt0ujrTJVOFUINEL%2BXolatc8GupxH4S%2FNO15w%2BJrta8U3BkHat1JrGVNWEaNveMCu8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEWwuqi6vQRtCuQqAqqtOZzAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjOZ4rxJfPfV7U0owAgEQgDsrzl8WHLn3cGHAMtW0wPQqnIypOAbjtwDL1glWvQH4VrUXTQ%2BjI%2FaxCZtLM462%2BdEbMgwsdlG1pv4TNAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASqMCXEG7Pg%2FDfThEb0IM04AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwxl9xp23yMX5XzQ4cCARCAO4dQ3qREKF7TVTTZmmNVoBjON35Ds1J5KrLECNVJolV30TPt4pZI0Y7IEbCgV7QWvYfm%2BU%2FblFOsEslCAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIznCy6FzCARJXm6p1Wjran%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ%2BBJaUo6BeH8FMxlbADFABBwpKTrHyJKIDF6wpDanIvaDq7URyrffwdR8MKf81ggoN%2F8jlUNCbw2rK3sH7Mz9FPLg%3D&product=jira&product=confluence
- Film: __FILM_LINK__
- Browser: https://parc-ferme-wheat.vercel.app
- Code: https://github.com/0xkinno/parc_ferme
- App ID: `917c9727-4e5e-4668-81e5-e76a0d993952`

## Testing instructions

1. Install on a Jira and Confluence site. Open the release room from the Apps menu, press **Load the safety case**, wait about a minute.
2. Open `PFD-111`. The panel shows 26 of 27 and Sign refused.
3. Press **Ask for access**. Open the release room, **Requests**, press **Approve as safety lead** (a site admin button).
4. Return to `PFD-111`: 27 of 27. Decide each item and sign. Assign to Scrutineer to read its summary.
