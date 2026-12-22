# Evidence

An evidence bundle is one JSON file per release: the signed analyses, what each signer could see, the two hashes, and a digest over all of it.

`node scripts/verify-bundle.mjs <bundle.json>` recomputes every hash and the digest without calling Jira, Forge or any model. A changed byte fails it.

Numbers in the README and proof come from `docs/FACTS.json` and `measure/out/opendbc.json`, never typed by hand.

## Rovo agent action observed live (21 Dec 2026)

Steward, opened from Rovo chat on the development site, was asked "Trace PFD-111". It called the `pf-trace` action as the signed-in owner and returned: ASIL max D, independence required I3, status Signed, coverage 27 of 27 (0 hidden, 0 not yet in graph), impact summary 5 REVERIFY, 23 REVIEW, 0 NOT_AFFECTED, and a table of the 28 connected items (requirements with ASIL, tests, code, pages, a component, an earlier decision). It is the same engine the panel and the gate use.

Observed 22 Dec 2026 17:29 UTC: pf-trace on PFD-111 called through the Atlassian MCP server from an outside MCP client (Claude, development app tools): 27 of 27 seen, ASIL D, I3, 5 REVERIFY, 22 REVIEW, snapshotHash 61d4ec3304278ab4904dde9d1c8f04a3c83c2d5ac58848e3c1d8344d29155890.

## Live fault campaign (21 Dec 2026)

`node scripts/faults.mjs` against the development site: 20 runs hiding 1 to 3 of the three pages `PFD-111` reaches, 20 clean runs. Hidden items caught 38 of 38, signing refused 20 of 20, false alarms 0 of 20. Output: `measure/out/faults.json`. The signer view is the owner's REST read through the real `reachFrom`, the app view is the app's own reach, and reconciliation is the shipped engine.

## Access request and grant (21 Dec 2026)

Live through the operator trigger: request `PFD-155` filed for `PFD-111` with one page and no title, approved, the owner then read the page (HTTP 200, was 404), the trace showed 27 of 27, and the restriction was restored. The panel and release-room UI for the same flow shipped in the same deploy and are covered by 11 service tests.

## NHTSA 2025 recalls

`measure/nhtsa.mjs`, patterns pre-registered in PROOF.md: 891 vehicle recalls, 75 name software, 38 fixed over the air. The pre-registered "an earlier software update caused it" pattern matched 0. A labelled post hoc pattern matched the Jeep recall only.
