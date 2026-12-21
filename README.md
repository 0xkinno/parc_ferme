# Parc Fermé

**Assign a car software change to Scrutineer in Jira. It traces everything the change touches, says which of those items the signer cannot see, and holds the change until an independent engineer signs.**

Parc Fermé is a Forge app for Jira and Confluence for automotive teams that work under ISO 26262 and UN R156. Its one guarantee: a safety impact analysis cannot be signed while any connected item is hidden from the person signing it.

| | |
|---|---|
| Try it without installing | https://parc-ferme-wheat.vercel.app |
| Judge path | [docs/JUDGE.md](docs/JUDGE.md) |
| Proof | [docs/PROOF.md](docs/PROOF.md) |
| Category | Codegeist 2026, Apps for Specialized Industries (automotive) |
| App ID | `917c9727-4e5e-4668-81e5-e76a0d993952` |

## The problem

A functional safety manager signs a change request that touches a steering controller. The tool shows the linked requirements, tests, code and safety-case pages that the manager is allowed to open. It does not say how many it hid. The signature therefore covers a picture that may be missing items, and nobody can tell.

## What it does

1. A change is filed in Jira and linked to requirements, tests, commits and Confluence pages.
2. It is assigned to the Scrutineer agent like a colleague. Scrutineer traces the change, drafts the impact analysis, and routes it to an eligible signer. It never signs.
3. The signer's panel shows every item the change reaches, marked SEEN, HIDDEN FROM YOU, NOT YET IN GRAPH or SCOPE GAP.
4. While anything is hidden or a graph scope is missing, signing is refused.
5. The Gate (a Jira workflow validator) holds the transition until a valid, current signature exists.

## How it works

```mermaid
flowchart LR
  A[Jira change] --> S[Scrutineer, A2A remote]
  A --> P[Signer panel, Custom UI]
  S --> R[(App reach: Jira and Confluence as the app)]
  P --> V[(Signer view: Teamwork Graph or Jira as the person)]
  R --> C{Coverage reconciliation}
  V --> C
  C -->|any hidden| X[Signing refused]
  C -->|all seen| G[Sign, hash, ledger]
  G --> W[Gate holds the transition until signed]
```

Where the intelligence is, and is not: agents decide what to do (assign, draft, route). Deterministic code decides what is true (the trace, the coverage verdicts, the independence rule, the hashes). No model decides what a signer may sign.

The coverage rule compares two hashes that are never merged: `snapshotHash` (what the signer sees) and `reachHash` (what the app reaches). A signature is valid only for the pair it was made against.

## Built on Forge

| Module | What it does | File |
|---|---|---|
| `jira:issuePanel` | Impact analysis, coverage, sign | `ui/src/panel/main.tsx` |
| `jira:globalPage` | Release room, evidence bundle, settings | `ui/src/room/main.tsx` |
| `jira:workflowValidator` | The Gate | `app/src/service/gate.ts` |
| `rovo:agentConnector` | Scrutineer, A2A remote on Vercel | `web/api/a2a.ts` |
| `rovo:agent`, actions, skill, MCP | Steward and its tools | `app/manifest.yml` |
| `webtrigger` `pf-ops` | Operator checks | `app/src/index.ts` |
| Forge KVS, entity properties | The ledger | `core/src/ledger.ts` |

## Measured

Pre-registered on real history, results read from `measure/out/opendbc.json` (`npm run opendbc -w measure`).

| Over 1,592 commits | Path filter | Parc Fermé trace |
|---|---|---|
| Test files re-verified by authors, found | 79.42% | 74.49% |
| Files named per commit | 21.85 | 10.03 |
| Commit-level precision | 46.36% | 14.37% |

The trace names half as many files for slightly lower recall, and finds 25 commits the path filter cannot see. As a commit-level alarm it is worse, and the report says so. See [docs/PROOF.md](docs/PROOF.md) and [docs/FINDINGS.md](docs/FINDINGS.md).

171 tests pass (110 engine, 56 app, 5 Scrutineer). Source: `docs/FACTS.json`, written by `node scripts/make-facts.mjs`.

## What it will not do

- It never signs for a person. Scrutineer drafts and routes only.
- It never lets a hidden item through. The refusal is in the engine, not the interface.
- It does not claim certification. It records a decision and what the decider could see.

## What is live and what is designed

See [docs/PROGRESS.md](docs/PROGRESS.md) for one row per primitive: observed on the development site, or built and not yet observed.

## Develop

```bash
npm ci
npm test
npm run build
node scripts/check-copy.mjs
```

Licence MIT. Author 0xkinno.
