import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.dirname(fileURLToPath(import.meta.url));
for (const name of ['panel', 'room', 'settings']) {
  await build({
    root: path.join(root, 'src', name), base: './', plugins: [react()], logLevel: 'warn',
    resolve: { alias: { '@parc-ferme/engine': path.join(root, '..', 'engine', 'src', 'index.ts') } },
    build: { outDir: path.join(root, '..', 'app', 'static', name), emptyOutDir: true, sourcemap: false },
  });
}
console.log('ui built');
