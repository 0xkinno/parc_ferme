import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  resolve: { alias: { '@parc-ferme/engine': fileURLToPath(new URL('../engine/src/index.ts', import.meta.url)), '@parc-ferme/core': fileURLToPath(new URL('../core/src/index.ts', import.meta.url)) } },
  test: { include: ['test/**/*.test.ts'], coverage: { provider: 'v8', include: ['src/service/**/*.ts', 'src/connector/publisher.ts', 'src/adapters/twg.ts', 'src/adapters/queries.ts'], reporter: ['text-summary', 'json-summary'] } },
});
