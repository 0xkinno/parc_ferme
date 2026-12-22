// Builds the panel and release room against the stand-in bridge into a folder given on the command line.
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2];
for (const name of ['panel', 'room']) {
  await build({
    root: path.join(root, '..', 'src', name), base: './', plugins: [react()], logLevel: 'warn',
    resolve: { alias: { '@forge/bridge': path.join(root, 'mock-bridge.ts'), '@parc-ferme/engine': path.join(root, '..', '..', 'engine', 'src', 'index.ts') } },
    build: { outDir: path.join(out, name), emptyOutDir: true, sourcemap: false },
  });
}
console.log('preview built');
