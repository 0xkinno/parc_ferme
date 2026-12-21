/**
 * Question 1 of docs/PROOF.md. Run: OPENDBC_DIR=<clone> npm run opendbc -w measure
 * Pre-registered at the commit recorded in PREREGISTERED_AT. Definitions are not changed after the run.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTrace } from '../engine/src/trace';
import type { TraceEdge, TraceNode } from '../engine/src/model';
import { OPENDBC, PINNED_END, SINCE, type ComponentMap } from './map';

const here = dirname(fileURLToPath(import.meta.url));
const PREREGISTERED_AT = process.env.PREREGISTERED_AT ?? '28ec755ac197b88adc4cb0e9e35e23d9f236ec52';
const map: ComponentMap = JSON.parse(readFileSync(join(here, 'component-map.json'), 'utf8'));
const TESTS_DIR = 'opendbc/safety/tests/';
const SAFETY_DIR = 'opendbc/safety/';

const isVerification = (p: string) => p.startsWith(TESTS_DIR) && /^(test_.*\.py|common\.py|.*_common\.py)$/.test(p.slice(TESTS_DIR.length));
const allVerification = [...new Set([...map.families.flatMap(f => f.tests), ...map.coreTests])].sort();

function commits(): Array<{ sha: string; date: string; paths: string[]; subject: string }> {
  const out = execFileSync('git', ['-C', OPENDBC, 'log', `--since=${SINCE}`, '--name-only', '--no-renames', '--format=%x00%H%x01%cs%x01%s', PINNED_END],
    { encoding: 'utf8', maxBuffer: 1 << 28 });
  return out.split('\0').filter(Boolean).map(chunk => {
    const [head, ...rest] = chunk.split('\n');
    const [sha, date, subject] = head!.split('\x01');
    return { sha: sha!, date: date!, subject: subject ?? '', paths: rest.filter(Boolean) };
  });
}

/** Post-hoc only: maps pre 17 May 2025 paths onto the end-of-range layout. Not used by the primary or secondary analysis. */
function legacyPath(p: string): string {
  const m = /^opendbc\/safety\/safety\/safety_(.+)\.h$/.exec(p);
  if (m) return `opendbc/safety/modes/${m[1]}.h`;
  if (p === 'opendbc/safety/safety_declarations.h') return 'opendbc/safety/declarations.h';
  if (p === 'opendbc/safety/board/can.h') return 'opendbc/safety/can.h';
  return p;
}

function familiesFor(p0: string, withDbc: boolean, legacy = false): string[] {
  const p = legacy ? legacyPath(p0) : p0;
  if (map.coreSafety.includes(p)) return map.families.map(f => f.name);
  const hit = map.families.filter(f => f.modes.includes(p) || (f.carDir && p.startsWith(f.carDir + '/'))).map(f => f.name);
  if (withDbc && p.startsWith('opendbc/dbc/') && p.endsWith('.dbc')) {
    const prefix = p.slice('opendbc/dbc/'.length).split('_')[0]!.replace(/\.dbc$/, '');
    const fam = map.dbcAlias[prefix] ?? (map.families.some(f => f.name === prefix) ? prefix : undefined);
    if (fam) hit.push(fam);
  }
  return [...new Set(hit)];
}

function traceFlagged(paths: string[], withDbc: boolean, legacy = false): string[] {
  const nodes: TraceNode[] = [{ id: 'change', kind: 'change', via: 'jira', visibility: 'SEEN', hop: 0 }];
  const edges: TraceEdge[] = [];
  const seen = new Set<string>();
  const add = (n: TraceNode) => { if (!seen.has(n.id)) { seen.add(n.id); nodes.push(n); } };
  for (const p of paths) {
    const fams = familiesFor(p, withDbc, legacy);
    if (!fams.length) continue;
    add({ id: `code:${p}`, kind: 'code', key: p, via: 'twg', visibility: 'SEEN', hop: 0 });
    edges.push({ from: 'change', to: `code:${p}`, rel: 'touches', via: 'twg' });
    for (const f of fams) {
      add({ id: `component:${f}`, kind: 'component', key: f, via: 'twg', visibility: 'SEEN', hop: 0 });
      edges.push({ from: `code:${p}`, to: `component:${f}`, rel: 'part_of', via: 'twg' });
      const fam = map.families.find(x => x.name === f)!;
      for (const t of [...fam.tests, ...map.coreTests]) {
        add({ id: `verification:${t}`, kind: 'verification', key: t, via: 'twg', visibility: 'SEEN', hop: 0 });
        edges.push({ from: `component:${f}`, to: `verification:${t}`, rel: 'verified_by', via: 'twg' });
      }
    }
  }
  const t = buildTrace('change', { nodes, edges });
  return t.nodes.filter(n => n.kind === 'verification').map(n => n.key!).sort();
}

const pct = (a: number, b: number) => (b === 0 ? null : Math.round((a / b) * 10000) / 100);
const f1 = (p: number | null, r: number | null) => (p == null || r == null || p + r === 0 ? null : Math.round((2 * p * r) / (p + r) * 100) / 100);

function analyse(withDbc: boolean, legacy = false) {
  const all = commits();
  let truthCommits = 0, testOnly = 0;
  const cm = { filter: { tp: 0, fp: 0, fn: 0, tn: 0 }, trace: { tp: 0, fp: 0, fn: 0, tn: 0 } };
  const tl = { filter: { found: 0, truth: 0, flagged: 0, hitCommits: 0 }, trace: { found: 0, truth: 0, flagged: 0, hitCommits: 0 } };
  let traceable = 0;
  const missesFilter: string[] = [], missesTrace: string[] = [], extraTrace: string[] = [];
  const onlyTraceFinds: string[] = [];
  for (const c of all) {
    const truth = c.paths.filter(isVerification).sort();
    const nonTest = c.paths.filter(p => !p.startsWith(TESTS_DIR));
    const needed = truth.length > 0;
    const filterFires = nonTest.some(p => p.startsWith(SAFETY_DIR));
    const flagged = traceFlagged(nonTest, withDbc, legacy);
    const traceFires = flagged.length > 0;
    const bump = (m: { tp: number; fp: number; fn: number; tn: number }, fires: boolean) => { if (needed && fires) m.tp++; else if (!needed && fires) m.fp++; else if (needed) m.fn++; else m.tn++; };
    bump(cm.filter, filterFires); bump(cm.trace, traceFires);
    if (needed) truthCommits++;
    if (needed && nonTest.length === 0) testOnly++;
    if (needed && nonTest.length > 0) {
      traceable++;
      const fset = filterFires ? allVerification : [];
      const fFound = truth.filter(t => fset.includes(t)).length;
      const tFound = truth.filter(t => flagged.includes(t)).length;
      tl.filter.found += fFound; tl.filter.truth += truth.length; tl.filter.flagged += fset.length; if (fFound > 0) tl.filter.hitCommits++;
      tl.trace.found += tFound; tl.trace.truth += truth.length; tl.trace.flagged += flagged.length; if (tFound > 0) tl.trace.hitCommits++;
      if (!filterFires) missesFilter.push(c.sha);
      if (tFound === 0) missesTrace.push(c.sha);
      if (!filterFires && tFound > 0) onlyTraceFinds.push(c.sha);
    }
    if (!needed && traceFires) extraTrace.push(c.sha);
  }
  const m = (x: typeof cm.filter) => { const p = pct(x.tp, x.tp + x.fp), r = pct(x.tp, x.tp + x.fn); return { ...x, precisionPct: p, recallPct: r, f1: f1(p == null ? null : p / 100, r == null ? null : r / 100) }; };
  const t = (x: typeof tl.filter) => ({
    truthFiles: x.truth, filesFound: x.found, fileRecallPct: pct(x.found, x.truth), commitsWithAHit: x.hitCommits,
    commitRecallPct: pct(x.hitCommits, traceable), meanFilesFlaggedPerCommit: traceable ? Math.round((x.flagged / traceable) * 100) / 100 : null,
    filePrecisionPct: pct(x.found, x.flagged),
  });
  return {
    commitsInRange: all.length, commitsThatChangedASafetyTest: truthCommits, testOnlyCommitsNothingToTrace: testOnly, traceableCommitsThatNeededReverification: traceable,
    commitLevel: { pathFilter: m(cm.filter), trace: m(cm.trace) },
    testLevel: { pathFilter: t(tl.filter), trace: t(tl.trace) },
    onlyTraceFindsCount: onlyTraceFinds.length,
    misses: { pathFilter: missesFilter, trace: missesTrace },
    onlyTraceFinds,
    extraFlagsTraceNoTestChange: { count: extraTrace.length, commits: extraTrace },
  };
}

const result = {
  generatedBy: 'measure/opendbc.ts', repo: map.repo, preregisteredAt: PREREGISTERED_AT,
  range: { since: SINCE, pinnedEnd: PINNED_END }, verificationFilesInMap: allVerification.length, familiesInMap: map.families.length,
  primary: analyse(false), secondaryWithDbc: analyse(true), postHocLegacyLayout: analyse(false, true),
};
mkdirSync(join(here, 'out'), { recursive: true });
writeFileSync(join(here, 'out', 'opendbc.json'), JSON.stringify(result, null, 2) + '\n');
const p = result.primary;
console.log(JSON.stringify({ commits: p.commitsInRange, testChanging: p.commitsThatChangedASafetyTest, traceable: p.traceableCommitsThatNeededReverification, filter: p.commitLevel.pathFilter, trace: p.commitLevel.trace, testLevel: p.testLevel, onlyTrace: p.onlyTraceFindsCount }, null, 1));
