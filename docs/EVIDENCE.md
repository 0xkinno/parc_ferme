# Evidence

An evidence bundle is one JSON file per release: the signed analyses, what each signer could see, the two hashes, and a digest over all of it.

`node scripts/verify-bundle.mjs <bundle.json>` recomputes every hash and the digest without calling Jira, Forge or any model. A changed byte fails it.

Numbers in the README and proof come from `docs/FACTS.json` and `measure/out/opendbc.json`, never typed by hand.

## Rovo agent action observed live (21 Dec 2026)

Steward, opened from Rovo chat on the development site, was asked "Trace PFD-111". It called the `pf-trace` action as the signed-in owner and returned: ASIL max D, independence required I3, status Signed, coverage 27 of 27 (0 hidden, 0 not yet in graph), impact summary 5 REVERIFY, 23 REVIEW, 0 NOT_AFFECTED, and a table of the 28 connected items (requirements with ASIL, tests, code, pages, a component, an earlier decision). It is the same engine the panel and the gate use.

Not observed: the same tools from an outside MCP client. The client connected over OAuth and then failed listing tools with a protocol error before any call; the manifest follows the documented `rovo:mcp` shape.
