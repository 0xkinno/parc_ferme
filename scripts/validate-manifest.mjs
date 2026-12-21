#!/usr/bin/env node
// Offline manifest validation with the schema that ships inside the Forge CLI's own package.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const root = execSync('npm root -g').toString().trim();
const { validate } = createRequire(import.meta.url)(root + '/@forge/cli/node_modules/@forge/manifest');
process.chdir(new URL('../app/', import.meta.url).pathname);
const res = await validate(false);
const show = (list, tag) => (list ?? []).forEach(e => console.log(`${tag} ${e.reference ?? ''} line ${e.line}: ${e.message}`));
show(res.errors, 'ERROR'); show(res.warnings, 'WARN');
console.log(res.success ? 'manifest: valid' : 'manifest: invalid');
process.exit(res.success ? 0 : 1);
