import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'tools/**/*.test.ts', 'apps/web/src/**/*.test.ts'],
    environment: 'node',
    // Com o paralelismo padrão, workers falharam na inicialização ("reading 'config'") numa máquina com
    // ~2 GiB livres; com até 6 workers passou de forma estável. Limite conservador (BUILD_LEDGER, 2026-12-19).
    maxWorkers: 4,
  },
});
