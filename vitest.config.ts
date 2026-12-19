import { defineConfig } from 'vitest/config';

// GAP-06: no Windows, rodar o vitest com cwd numa letra minúscula (`c:\...`) faz todo arquivo falhar com
// "reading 'config'" (módulo carregado por dois caminhos). Mudar o cwd aqui é tarde demais: use `npm test`,
// que passa por tools/scripts/run-vitest.mjs e normaliza o cwd antes de iniciar o vitest.
export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'tools/**/*.test.ts', 'apps/web/src/**/*.test.ts'],
    environment: 'node',
    // Limite conservador de memória nesta máquina (~2 GiB livres); não era a causa da falha acima.
    maxWorkers: 4,
  },
});
