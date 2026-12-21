/**
 * Builds the demo safety case from real public material:
 *  - safety goals paraphrased from openpilot docs/SAFETY.md (MIT)
 *  - technical safety requirements anchored to real files and lines in commaai/opendbc (MIT)
 *  - verification items are the real per-brand safety test files
 *  - change requests are real merged commits, chosen by script
 * Run: npm run demo -w measure     Output: app/src/demo/opendbc.json
 * ASIL values are set here by the demo policy for the loader. comma.ai does not publish ASIL levels.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPENDBC, PINNED_END, type ComponentMap } from './map';

const here = dirname(fileURLToPath(import.meta.url));
const map: ComponentMap = JSON.parse(readFileSync(join(here, 'component-map.json'), 'utf8'));
const RAW = `https://github.com/commaai/opendbc/blob/${PINNED_END}`;
const COMMIT = 'https://github.com/commaai/opendbc/commit';
const SAFETY_MD = 'https://github.com/commaai/openpilot/blob/master/docs/SAFETY.md';

const read = (p: string) => readFileSync(join(OPENDBC, p), 'utf8');
function line(file: string, re: RegExp): number {
  const i = read(file).split('\n').findIndex(l => re.test(l));
  if (i < 0) throw new Error(`anchor not found in ${file}: ${re}`);
  return i + 1;
}
const url = (file: string, ln?: number) => `${RAW}/${file}${ln ? `#L${ln}` : ''}`;
type Asil = 'QM' | 'A' | 'B' | 'C' | 'D';

const goals = [
  { id: 'SG-1', summary: 'The driver can always retake control at once, by braking or cancelling.', asil: 'D' as Asil, source: SAFETY_MD },
  { id: 'SG-2', summary: 'The vehicle does not change trajectory too quickly for the driver to react. Actuators stay within limits.', asil: 'D' as Asil, source: SAFETY_MD },
];

interface Tsr { id: string; goal: string; summary: string; asil: Asil; file: string; line: number; url: string; families: string[] | 'ALL' }
const shared: Tsr[] = [
  { id: 'TSR-01', goal: 'SG-2', summary: 'Steering torque commands are checked against the brand limits before they are sent.', asil: 'D', file: 'opendbc/safety/lateral.h', line: line('opendbc/safety/lateral.h', /static bool steer_torque_cmd_checks/), families: 'ALL' },
  { id: 'TSR-02', goal: 'SG-2', summary: 'Steering torque may not change faster than the real time rate limit.', asil: 'D', file: 'opendbc/safety/lateral.h', line: line('opendbc/safety/lateral.h', /static bool rt_torque_rate_limit_check/), families: 'ALL' },
  { id: 'TSR-03', goal: 'SG-2', summary: 'Longitudinal acceleration commands stay within the brand min and max.', asil: 'C', file: 'opendbc/safety/longitudinal.h', line: line('opendbc/safety/longitudinal.h', /static bool longitudinal_accel_checks/), families: 'ALL' },
  { id: 'TSR-04', goal: 'SG-2', summary: 'Steering commands back off when the driver applies torque to the wheel.', asil: 'C', file: 'opendbc/safety/lateral.h', line: line('opendbc/safety/lateral.h', /driver_limit_check\(desired_torque/), families: 'ALL' },
  { id: 'TSR-05', goal: 'SG-1', summary: 'Pressing the brake disengages the system.', asil: 'D', file: 'opendbc/safety/safety.h', line: line('opendbc/safety/safety.h', /disengage_on_press\(safety\.brake_pressed/), families: 'ALL' },
  { id: 'TSR-06', goal: 'SG-1', summary: 'Pressing a steering disengage input disengages the system.', asil: 'D', file: 'opendbc/safety/safety.h', line: line('opendbc/safety/safety.h', /disengage_on_press\(safety\.steering_disengage/), families: 'ALL' },
];
const BRAND_ASIL: Record<string, Asil> = { toyota: 'D', hyundai: 'C', ford: 'C', gm: 'B', honda: 'B', subaru: 'A' };
const brandTsrs: Tsr[] = Object.entries(BRAND_ASIL).map(([fam, asil], i) => {
  const f = map.families.find(x => x.name === fam)!;
  const file = f.modes[0]!;
  return { id: `TSR-${String(7 + i).padStart(2, '0')}`, goal: 'SG-2', summary: `${fam[0]!.toUpperCase()}${fam.slice(1)} safety mode enforces the message and limit checks for its steering and acceleration commands.`,
    asil, file, line: line(file, /^static|^const|^#define/), families: [fam] };
}).map(t => ({ ...t, url: url(t.file, t.line) }));
const tsrs: Tsr[] = [...shared.map(t => ({ ...t, url: url(t.file, t.line) })), ...brandTsrs];

const git = (...a: string[]) => execFileSync('git', ['-C', OPENDBC, ...a], { encoding: 'utf8', maxBuffer: 1 << 27 });
const verifications = map.families.flatMap(f => f.tests.map(t => ({
  id: `VER-${t.split('/').pop()!.replace(/\.py$/, '')}`, family: f.name, file: t, url: url(t),
  title: `Safety test: ${t.split('/').pop()}`,
}))).concat(map.coreTests.map(t => ({ id: `VER-${t.split('/').pop()!.replace(/\.py$/, '')}`, family: 'core', file: t, url: url(t), title: `Safety test: ${t.split('/').pop()}` })));

// Change requests: real commits after the layout change (17 May 2025), chosen deterministically.
const log = git('log', '--since=2025-05-18', '--no-renames', '--name-only', '--format=%x00%H%x01%cs%x01%s', PINNED_END).split('\0').filter(Boolean).map(c => {
  const [h, ...r] = c.split('\n'); const [sha, date, subject] = h!.split('\x01'); return { sha: sha!, date: date!, subject: subject!, paths: r.filter(Boolean) };
});
const famOf = (paths: string[]) => [...new Set(map.families.filter(f => paths.some(p => f.modes.includes(p) || (f.carDir && p.startsWith(f.carDir + '/')))).map(f => f.name))].sort();
const isTest = (p: string) => p.startsWith('opendbc/safety/tests/');
const classify = (c: typeof log[number]) => {
  const non = c.paths.filter(p => !isTest(p));
  const fams = famOf(non);
  const direct = non.some(p => p.startsWith('opendbc/safety/'));
  const truthTests = c.paths.filter(p => isTest(p) && /(test_.*\.py|common\.py)$/.test(p));
  return { ...c, fams, kind: direct ? 'direct' : fams.length ? 'indirect' : 'other', truthTests };
};
const classified = log.map(classify).filter(c => c.paths.length <= 25 && c.subject.length >= 12);
const pick = (kind: string, n: number) => {
  const pool = classified.filter(c => c.kind === kind && (kind === 'other' || c.fams.length)).sort((a, b) => a.date.localeCompare(b.date) || a.sha.localeCompare(b.sha));
  const step = Math.max(1, Math.floor(pool.length / n)); const out = [];
  for (let i = 0; i < pool.length && out.length < n; i += step) out.push(pool[i]!);
  return out;
};
const chosen = [...pick('direct', 12), ...pick('indirect', 10), ...pick('other', 8)].sort((a, b) => a.date.localeCompare(b.date) || a.sha.localeCompare(b.sha));
const changes = chosen.map((c, i) => ({
  n: i + 1, summary: c.subject, sha: c.sha, date: c.date, url: `${COMMIT}/${c.sha}`, kind: c.kind, components: c.fams,
  changedPaths: c.paths.filter(p => !isTest(p)).slice(0, 8), authorsChangedTests: c.truthTests.map(t => t.split('/').pop()!),
  version: i < chosen.length / 2 ? 'OTA 2027.1' : 'OTA 2027.2',
}));

// Two earlier changes become the signed decisions found by the next trace.
const earlier = log.map(classify).filter(c => c.kind === 'direct' && !chosen.some(x => x.sha === c.sha)).sort((a, b) => a.date.localeCompare(b.date));
const priorDecisions = [earlier[0], earlier[Math.floor(earlier.length / 2)]].filter(Boolean).map((c, i) => ({
  id: `PRIOR-${i + 1}`, summary: c!.subject, sha: c!.sha, date: c!.date, url: `${COMMIT}/${c!.sha}`, components: c!.fams, asil: i === 0 ? 'D' : 'C' as Asil,
}));

const pages = [
  { id: 'PAGE-SG1', title: 'Safety case: the driver can retake control', restricted: false, goal: 'SG-1', body: `Paraphrased from the project's published safety statement (${SAFETY_MD}). Requirements TSR-05 and TSR-06 carry this goal.` },
  { id: 'PAGE-SG2', title: 'Safety case: actuators stay within limits', restricted: false, goal: 'SG-2', body: `Paraphrased from the project's published safety statement (${SAFETY_MD}). Requirements TSR-01 to TSR-04 and the brand requirements carry this goal.` },
  { id: 'PAGE-HAZ', title: 'Hazard analysis, lateral control (held by the vehicle maker)', restricted: true, goal: 'SG-2',
    body: 'Held by the vehicle maker. Restricted so that only the app can read it. It is linked to the changes that reach lateral control and is the item a supplier engineer cannot open.' },
];

const out = {
  generatedBy: 'measure/build-demo.ts', source: { repo: 'commaai/opendbc', pinnedEnd: PINNED_END, safetyStatement: SAFETY_MD, licence: 'MIT' },
  versions: ['OTA 2027.1', 'OTA 2027.2'],
  components: map.families.filter(f => f.modes.length && f.name !== 'defaults' && f.name !== 'elm327').map(f => ({ name: f.name, carDir: f.carDir, modes: f.modes, tags: f.name === 'toyota' || f.name === 'hyundai' ? ['UN R79'] : [] })),
  goals, tsrs, verifications, changes, priorDecisions, pages,
};
writeFileSync(join(here, '..', 'app', 'src', 'demo', 'opendbc.json'), JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify({ goals: goals.length, tsrs: tsrs.length, verifications: verifications.length, changes: changes.length, byKind: Object.fromEntries(['direct', 'indirect', 'other'].map(k => [k, changes.filter(c => c.kind === k).length])), prior: priorDecisions.length, pages: pages.length }));
