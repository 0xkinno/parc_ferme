---
name: parc-ferme
description: Use when a coding agent changes automotive safety software and needs to know what the change reaches in Jira and Confluence, who may sign the impact analysis, and whether it is signed. Calls the Parc Fermé tools over the Atlassian MCP server.
---

# Parc Fermé for coding agents

Parc Fermé is a Forge app for Jira and Confluence. It traces what a change reaches, shows a signer which connected items they cannot open, and holds the change until an independent engineer signs. These tools read. They never sign.

## Tools

| Tool | Use it to |
|---|---|
| `pf-trace` | Trace a work item. Returns the connected requirements, tests, code and pages, the highest ASIL, and the coverage verdict for each item. |
| `pf-find` | Find changes that reach a component or an ASIL level. |
| `pf-explain` | Explain why an item is listed, with the path from the change to it. |
| `pf-signers` | List who may sign under the independence level the change needs. |
| `pf-release` | Summarise a release version: how many changes are unsigned and which regulation tags it touches. |
| `pf-requests` | List the caller's own access requests for hidden items and whether each was approved. |

## How to use them

1. Before you open a pull request that touches a safety-relevant file, call `pf-trace` on the linked work item.
2. Quote the numbers it returns. Do not restate them from memory.
3. If the answer says items are hidden from the person who will sign, say so in the pull request. Do not describe the change as fully traced.
4. If `pf-trace` reports the item is signed and then changed, tell the author the signature no longer holds.

## What you must not do

- Do not sign, approve or mark an analysis complete. A person signs in Jira.
- Do not guess what a hidden item is. Hidden items are counted by kind and nothing else.
- Do not call the tools on items you were not given.

## Connect

The Atlassian admin turns the tools on under Apps, Sites, the site, Connected apps, Parc Fermé. The server address is `https://mcp.atlassian.com/forge/917c9727-4e5e-4668-81e5-e76a0d993952`. The client opens an OAuth consent screen once.
