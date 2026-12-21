# MCP: what was observed, and how to repeat it

Parc Fermé declares five tools in the manifest (`pf-trace`, `pf-find`, `pf-explain`, `pf-signers`, `pf-release`) and a sixth, `pf-requests`. Atlassian serves them over its Forge MCP gateway at

`https://mcp.atlassian.com/forge/917c9727-4e5e-4668-81e5-e76a0d993952`

## Observed, 2026-12-21

| Step | Result | Where |
|---|---|---|
| Admin turns on "Expose tools to MCP-compatible apps" for Parc Fermé | Enabled | Atlassian Administration, Connected apps |
| Unauthenticated `initialize` with `MCP-Protocol-Version: 2025-03-26` | HTTP 401 with an OAuth `resource_metadata` pointer, as an OAuth-protected server should answer | `node scripts/mcp-check.mjs` |
| OAuth consent from a generic client (claude.ai custom connector) | Connected | screenshot kept by the author |
| Tool listing from that client | `ProtocolError` | see docs/FRICTION.md, MCP section |
| The same tool through Rovo | `pf-trace` ran on PFD-111 and answered with 27 of 27, 5 re-verify, 23 review | docs/EVIDENCE.md, Rovo agent action |

So the tools are real and callable inside Atlassian's own agent. An outside client has been seen to authorise and then fail at the listing step. That failure has not been traced to this app, and it is reported as it was seen.

## Repeat it

```bash
# 1. what any client sees without a token
node scripts/mcp-check.mjs

# 2. with a token from your own OAuth flow (the script sends MCP-Protocol-Version: 2025-03-26)
MCP_TOKEN=... node scripts/mcp-check.mjs PFD-111
```

In claude.ai, Settings, Connectors, Add custom connector, paste the address above, and use "Add extra header" for `MCP-Protocol-Version` with value `2025-03-26`. The outcome of that retry is recorded in EVIDENCE when it has been tried.

## What the tools may say

Every tool answers as the person asking. A held item is counted by kind and never named. `pf-requests` lists the caller's own access requests and nothing else. No tool signs.
