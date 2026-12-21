/**
 * Builds the component map from the layout of commaai/opendbc at a pinned commit.
 * Rules only. It reads file names, never commit outcomes. Output is committed before any measurement runs.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const OPENDBC = process.env.OPENDBC_DIR ?? join(here, '..', 'reference', 'opendbc');
export const PINNED_END = process.env.OPENDBC_END ?? '8ce7a970bc461da138aa5e54239afcfd02d5b4ca';
export const SINCE = '2025-01-01';

const CORE_SAFETY = ['safety.h', 'declarations.h', 'helpers.h', 'can.h', 'ignition.h', 'lateral.h', 'longitudinal.h'];
const CORE_TESTS = ['common.py', 'test_globals.py'];
/** dbc file prefix -> family. Prefixes not listed here are unmapped. Secondary analysis only. */
export const DBC_ALIAS: Record<string, string> = { vw: 'volkswagen', fca: 'chrysler', cadillac: 'gm', opel: 'gm', FORD: 'ford' };

const ls = (rev: string, dir: string): string[] =>
  execFileSync('git', ['-C', OPENDBC, 'ls-tree', '--name-only', rev, `${dir}/`], { encoding: 'utf8' }).split('\n').filter(Boolean).map(p => p.slice(dir.length + 1));

export interface Family { name: string; modes: string[]; carDir: string | null; tests: string[] }
export interface ComponentMap {
  repo: 'commaai/opendbc'; pinnedEnd: string; since: string;
  families: Family[]; coreSafety: string[]; coreTests: string[]; dbcAlias: Record<string, string>;
}

export function buildMap(rev = PINNED_END): ComponentMap {
  const modes = ls(rev, 'opendbc/safety/modes').filter(f => f.endsWith('.h'));
  const tests = ls(rev, 'opendbc/safety/tests').filter(f => f.endsWith('.py'));
  const cars = new Set(execFileSync('git', ['-C', OPENDBC, 'ls-tree', '-d', '--name-only', rev, 'opendbc/car/'], { encoding: 'utf8' }).split('\n').filter(Boolean).map(p => p.split('/').pop()!));
  const stem = (f: string) => f.replace(/^test_/, '').replace(/\.(h|py)$/, '').split('_')[0]!;
  const names = [...new Set(modes.map(stem))].sort();
  const families: Family[] = names.map(name => ({
    name,
    modes: modes.filter(m => stem(m) === name).map(m => `opendbc/safety/modes/${m}`).sort(),
    carDir: cars.has(name) ? `opendbc/car/${name}` : null,
    tests: tests.filter(t => stem(t) === name && !CORE_TESTS.includes(t) && (t.startsWith('test_') || t.endsWith('_common.py')))
      .map(t => `opendbc/safety/tests/${t}`).sort(),
  }));
  return {
    repo: 'commaai/opendbc', pinnedEnd: rev, since: SINCE, families,
    coreSafety: CORE_SAFETY.map(f => `opendbc/safety/${f}`), coreTests: CORE_TESTS.map(f => `opendbc/safety/tests/${f}`),
    dbcAlias: DBC_ALIAS,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!existsSync(OPENDBC)) throw new Error(`opendbc checkout not found at ${OPENDBC}`);
  const m = buildMap();
  writeFileSync(join(here, 'component-map.json'), JSON.stringify(m, null, 2) + '\n');
  console.log(`families ${m.families.length}, tests ${m.families.reduce((a, f) => a + f.tests.length, 0) + m.coreTests.length}`);
}
