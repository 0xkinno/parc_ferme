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

## Observed, 2026-12-22: an outside client end to end

After the site admin enabled external MCP access for Parc Fermé (Atlassian Administration, Apps, Sites, the site, Connected apps, Parc Fermé, Tools), an outside client built on the official MCP SDK (`scripts/mcp-client.mjs`) registered itself, signed in with OAuth 2.1 and PKCE as the site owner, and called the gateway:

```
tools/list                 170 ms    6 tools: pf-trace, pf-find, pf-explain, pf-signers, pf-requests, pf-release
tools/call pf-trace       5315 ms    {"key":"PFD-111"}
  coverage   You can see 27 of 27 connected items.   complete: true
  impact     REVERIFY 5, REVIEW 22, NOT_AFFECTED 0
  snapshot   61d4ec3304278ab4904dde9d1c8f04a3c83c2d5ac58848e3c1d8344d29155890
```

The claude.ai custom connector, connected to the same address, ran `pf-trace` on PFD-111 the same day and returned the same coverage and the same snapshot hash. Before the admin setting, the gateway answered `-32014: App ... is not allowed to expose its tools over the external MCP endpoint on this site`, which is the message to look for when tools do not list.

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
