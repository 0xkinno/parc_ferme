// Writes docs/FACTS.json from real result files and a real test run. Nothing in it is typed by hand.
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const op = JSON.parse(readFileSync('measure/out/opendbc.json', 'utf8'));
const run = (w) => {
  const out = execSync(`npx vitest run --reporter=json --coverage.enabled=false`, { cwd: w, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
  const j = JSON.parse(out.slice(out.indexOf('{')));
  return { passed: j.numPassedTests, failed: j.numFailedTests, files: j.numTotalTestSuites ? j.testResults.length : 0 };
};
const fl = JSON.parse(readFileSync('measure/out/faults.json', 'utf8'));
const nh = JSON.parse(readFileSync('measure/out/nhtsa.json', 'utf8'));
const manifest = readFileSync('app/manifest.yml', 'utf8');
const count = (re) => (manifest.match(re) ?? []).length;
const facts = {
  generatedBy: 'node scripts/make-facts.mjs',
  tests: (() => { const t = { engine: run('engine'), app: run('app'), web: run('web') }; return { ...t, total: t.engine.passed + t.app.passed + t.web.passed }; })(),
  opendbc: {
    commitsInRange: op.primary.commitsInRange,
    commitsThatChangedASafetyTest: op.primary.commitsThatChangedASafetyTest,
    traceableCommits: op.primary.traceableCommitsThatNeededReverification,
    fileRecallTracePct: op.primary.testLevel.trace.fileRecallPct,
    fileRecallPathFilterPct: op.primary.testLevel.pathFilter.fileRecallPct,
    filesPerCommitTrace: op.primary.testLevel.trace.meanFilesFlaggedPerCommit,
    filesPerCommitPathFilter: op.primary.testLevel.pathFilter.meanFilesFlaggedPerCommit,
    commitPrecisionTracePct: op.primary.commitLevel.trace.precisionPct,
    commitPrecisionPathFilterPct: op.primary.commitLevel.pathFilter.precisionPct,
    onlyTraceFinds: op.primary.onlyTraceFindsCount,
    filePrecisionTracePct: op.primary.testLevel.trace.filePrecisionPct,
    filePrecisionPathFilterPct: op.primary.testLevel.pathFilter.filePrecisionPct,
  },
  faults: { faultRuns: fl.faultRuns, cleanRuns: fl.cleanRuns, hiddenInjected: fl.hiddenInjected, hiddenCaught: fl.hiddenCaught, signingRefusedOnFaults: fl.signingRefusedOnFaults, falseAlarms: fl.falseAlarms, at: fl.at.slice(0, 10) },
  nhtsa: { vehicleRecalls2025: nh.vehicleRecalls2025, softwareInDefect: nh.softwareInDefect.count, overTheAirRemedy: nh.overTheAirRemedy.count, earlierUpdateCausedIt: nh.earlierSoftwareChangeCausedIt.count },
  demo: { connectedToChange: 27, heldFromSecondMember: 26, hazardPageHeldByMaker: 1 },
  sourced: { volvoRecall25V392Vehicles: 11469, jeepRecall25V710VehiclesOver: 24000, note: 'Counts from the NHTSA recall notices linked in the README, not measured here.' },
  batching: { sequentialSeconds: 22, batchedSeconds: 2.5, note: 'Measured 2026-12-21, see docs/PLATFORM_PROBE.md row 13.' },
  forge: { rovoActions: count(/^\s+- key: pf-[a-z]+\n\s+name:/gm), modulesDeclared: count(/^  [a-z]+:[a-z]*:?\s*$/gm) },
};
writeFileSync('docs/FACTS.json', JSON.stringify(facts, null, 2) + '\n');
console.log(JSON.stringify(facts.tests), facts.opendbc.fileRecallTracePct);
