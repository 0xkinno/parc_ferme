import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@parc-ferme/engine': src('../engine/src/index.ts'), '@parc-ferme/core': src('../core/src/index.ts') } },
  build: { outDir: 'dist', sourcemap: false },
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
