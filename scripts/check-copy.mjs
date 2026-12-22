#!/usr/bin/env node
// House style gate (build plan 12.13). Fails on dashes, banned words, rival names, emoji in UI copy,
// and README digits that are not in docs/FACTS.json.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['node_modules', 'reference', '.git', 'dist', 'coverage', '.forge', '.vercel', 'out', 'data']);
const TEXT = new Set(['.md', '.ts', '.tsx', '.mjs', '.json', '.yml', '.yaml', '.css', '.html', '.txt', '.svg']);
const walk = (d, acc = []) => {
  for (const f of readdirSync(d)) {
    if (SKIP.has(f) || f.startsWith('.git')) continue;
    const p = join(d, f); const s = statSync(p);
    if (s.isDirectory()) walk(p, acc); else if (TEXT.has(extname(p)) && s.size < 2_000_000) acc.push(p);
  }
  return acc;
};

const problems = [];
const bad = (file, msg) => problems.push(`${relative(root, file)}: ${msg}`);

// Prose and copy files: no em dash or en dash.
const PROSE = (p) => /(^|\/)(README|JUDGE|DESIGN|SUBMISSION_DEVPOST|PROGRESS)\.md$/.test(p) || /\/docs\/.*\.md$/.test(p)
  || /engine\/src\/copy\.ts$/.test(p) || /\/(ui|web)\/src\/.*\.(tsx|ts|css)$/.test(p) || /app\/prompts\//.test(p) || /skills\/.*\.md$/.test(p);
const BANNED = /\b(fictional|fiction|imaginary|made[- ]up)\b/i;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u;
const rivalFile = join(root, 'reference', 'RIVAL_NAMES.txt');
const rivals = existsSync(rivalFile) ? readFileSync(rivalFile, 'utf8').split('\n').map(s => s.trim()).filter(Boolean) : [];

// Allowed lists for digits come from FACTS.json (flattened to every number it holds).
const factsFile = join(root, 'docs', 'FACTS.json');
const facts = existsSync(factsFile) ? readFileSync(factsFile, 'utf8') : '{}';
const factDigits = new Set((facts.match(/\d[\d,.]*/g) ?? []).map(s => s.replace(/[,.]+$/, '')));

for (const f of walk(root)) {
  const rel = relative(root, f);
  if (rel.startsWith('docs/FACTS.json') || rel.endsWith('package-lock.json') || rel.startsWith('measure/out') || rel.startsWith('app/src/demo')) continue;
  const text = readFileSync(f, 'utf8');
  if (PROSE(f) || rel === 'README.md') {
    if (/[\u2013\u2014]/.test(text)) bad(f, 'contains an em dash or en dash');
    if (BANNED.test(text)) bad(f, 'contains a banned word');
    if (/\.(tsx|ts)$/.test(f) && !/copy\.ts$/.test(f) && EMOJI.test(text)) bad(f, 'contains an emoji in UI copy');
    for (const r of rivals) if (text.toLowerCase().includes(r.toLowerCase())) bad(f, `names a rival entry: ${r}`);
  }
}

// README digits must exist in FACTS (ignore versions, dates, years, ids, urls, code fences).
const readme = join(root, 'README.md');
if (existsSync(readme) && existsSync(factsFile)) {
  const body = readFileSync(readme, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/https?:\/\/\S+/g, '').replace(/\]\([^)]*\)/g, ']').replace(/`[^`]*`/g, '');
  const allow = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '26262', '156', '11270', '15622', '79', '2026', '2027', '2025', '2024', '2019', '2018', '24', '22']);
  for (const m of body.matchAll(/(?<![\w./-])\d[\d,]*(?:\.\d+)?%?/g)) {
    const n = m[0].replace(/%$/, '').replace(/,+$/, '');
    if (!allow.has(n) && !factDigits.has(n) && !factDigits.has(n.replace(/,/g, ''))) bad(readme, `number ${m[0]} is not in docs/FACTS.json`);
  }
}

if (problems.length) { console.error(problems.join('\n')); console.error(`\ncheck-copy: ${problems.length} problem(s)`); process.exit(1); }
console.log('check-copy: clean');
