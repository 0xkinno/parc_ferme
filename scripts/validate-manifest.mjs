#!/usr/bin/env node
// Offline manifest validation with the schema that ships inside the Forge CLI's own package.
// The bundled schema lags the service by a release: `app.rovo` (required from 5 Jan 2027) is rejected offline
// but accepted by `forge lint`, which is authoritative. That one known difference is filtered, nothing else.
// Where the CLI is not installed (plain CI), the check is skipped and says so.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
let validate;
try {
  const root = execSync('npm root -g').toString().trim();
  ({ validate } = createRequire(import.meta.url)(root + '/@forge/cli/node_modules/@forge/manifest'));
} catch { console.log('manifest: skipped (Forge CLI not installed here; run `forge lint` where it is)'); process.exit(0); }
process.chdir(new URL('../app/', import.meta.url).pathname);
const res = await validate(false);
const known = e => /additional property 'rovo'/.test(e.message ?? '');
const errors = (res.errors ?? []).filter(e => !known(e));
const show = (list, tag) => (list ?? []).forEach(e => console.log(`${tag} ${e.reference ?? ''} line ${e.line}: ${e.message}`));
show(errors, 'ERROR'); show(res.warnings, 'WARN');
console.log(errors.length ? 'manifest: invalid' : 'manifest: valid');
process.exit(errors.length ? 1 : 0);
