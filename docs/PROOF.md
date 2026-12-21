# Proof plan, pre-registered

This file is committed before any measurement is run. The commit that holds it is recorded in the
results (`measure/out/opendbc.json`, field `preregisteredAt`). Nothing below is edited after the run
except by appending a dated "Deviations" section.

## Question 1. Does tracing a change through the graph find the safety tests its authors re-verified?

**Corpus.** Every commit to `commaai/opendbc` (MIT) from 2025-01-01 to the pinned end commit
`8ce7a970bc461da138aa5e54239afcfd02d5b4ca` (16 Dec 2026). There are no merge commits in the range.
The diff of each commit is `git show --name-only --format= <sha>`.

**Component map.** `measure/component-map.json`, produced by `measure/map.ts` from file names at the
pinned commit. It reads layout only, never outcomes. Families are the first word of each safety mode
header. A family has its mode headers, its car port folder and its test files. Seven shared headers under
`opendbc/safety/` and two shared test files belong to every family.

**Graph shape built for one commit (the same shape the app builds in Jira).**
change -> code (each changed path that maps to a family) -> component (the family) -> verification
(the family's test files). A changed shared safety header maps to every family. Reach is limited to
3 hops, the engine default. A changed path that maps to nothing produces no edge.

**Primary map.** Family membership by (a) the family's safety mode headers, (b) its car port folder,
(c) the shared safety headers. Paths under `opendbc/safety/tests/` are never used as input to the trace.
**Secondary map.** The primary map plus `opendbc/dbc/<prefix>_*.dbc` files, with prefixes mapped by the
alias table in the component map. Reported separately. The primary result is the headline.

**Author ground truth (written by the authors in their own commits).** A commit "needed safety
re-verification" if the same commit changed at least one verification file: `test_*.py`, `common.py` or
`*_common.py` under `opendbc/safety/tests/`. The set of those files is the commit's truth set.

**Traceable commits.** Commits that changed at least one path that is not under `opendbc/safety/tests/`.
A commit that changed only tests has nothing to trace and is excluded from recall, with its count reported.

**Methods compared.**
1. *Path filter* (the counterfactual): flags a commit if it changes any file under `opendbc/safety/`
   outside `tests/`. As a test selector it can only say "run the safety tests", so its flagged set is all
   verification files when it fires and none otherwise.
2. *Parc Ferme trace*: the engine's `buildTrace` over the graph shape above. Its flagged set is the
   verification files reached.

**Metrics, all reported, in both directions.**
- Commit level: recall, precision and F1 of each method for "needed re-verification", over all commits.
- Test level, over traceable commits that needed re-verification: recall of the truth set for each method;
  mean number of files flagged per commit (a selector that flags everything is not useful).
- Misses: every commit where the authors changed tests and the method flagged nothing, listed by hash.
- Extra flags: commits the trace flagged where the authors changed no test. These are not counted as
  errors. They are listed so a reader can judge whether review would have been reasonable.
- The count of commits that changed tests but nothing outside `tests/` (nothing to trace).

**Reproduce.** `npm run opendbc -w measure` (needs `OPENDBC_DIR` pointing at a clone). Output:
`measure/out/opendbc.json`. CI re-runs it on the pinned range and fails if the numbers drift.

## Question 2. Live fault injection (dev site)
Hidden items: restrict N items from the signer, trace, expect N reported and signing refused; repeat 20
times; report detected over injected and false hidden alarms. Scope gap: remove one graph scope in a
development deploy, expect a scope gap for that kind. Graph lag: create a link, trace at once, measure the time
to SEEN. Stale signature: add a link after signing, expect the gate to refuse. Independence: author and
same-team signer attempts, expect refusal with the reason. A2A: duplicate assignment, cancel, forged,
expired and wrong-audience tokens, replayed task id. Results are written to `measure/out/live.json`.

## Question 3. Live timings and cost
Playwright against the dev site, at least 5 runs per step, min and max reported. Forge invocations per
trace and Vercel function milliseconds are counted for the cost line.

## Deviations
Appended 21 Dec 2026, after the first run. The pre-registered definitions above were not changed.

- The primary result is the pre-registered one. 35 traceable commits had no flagged test. 24 of them
  changed `opendbc/safety/safety/safety_<name>.h`, the layout before 17 May 2025 (commit 51203122 renamed
  it to `opendbc/safety/modes/`). The component map was built from the end-of-range layout, as registered,
  so it did not know the old names.
- Post hoc, labelled as such: a third analysis (`postHocLegacyLayout` in `measure/out/opendbc.json`) maps
  the old paths onto the new names and changes nothing else. It is a sensitivity check on the map, not the
  headline. It was written after seeing the misses, so it carries less weight than the primary result.

### Deviation: commit hashes changed once, before the first push

The local history was rewritten once, before anything was pushed, to set the author address to the project owner's GitHub noreply address. File contents, order and timestamps are unchanged. The pre-registration commit therefore has a new hash, `28ec755ac197b88adc4cb0e9e35e23d9f236ec52`, and the measurement code reads that one. Nothing in the measurement logic or the component map changed.

## Pre-registered: NHTSA 2025 software recalls (written 2026-12-21, before the script was run)

Source: NHTSA recall flat file `FLAT_RCL_POST_2010.txt`, vehicle recalls (type V) with campaign numbers starting `25V`. One campaign is counted once however many models it lists. Script: `measure/nhtsa.mjs`. Output: `measure/out/nhtsa.json`, with every matching campaign number so anyone can check them.

Three counts, fixed here before any of them was seen. Patterns are case-insensitive.

| Count | Field | Pattern |
|---|---|---|
| Recalls that name software in the defect | defect description | `software` or `firmware` |
| Recalls whose remedy is delivered over the air | corrective action | `over[- ]the[- ]air` or the word `OTA` |
| Recalls whose defect says an earlier software change caused it | defect description | `(previous\|prior\|earlier\|recent\|latest)\w*\s+(software\|firmware)\s+(update\|release\|version)`, or `(software\|firmware) (update\|release)` within 80 characters before `(caused\|resulted\|introduced\|led to)` |

The third count is the one Parc Fermé is about. If the pattern matches nothing useful, the number is reported as it is. The patterns are not changed after the run.
