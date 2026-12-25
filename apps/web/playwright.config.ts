import { defineConfig, devices } from '@playwright/test';

/**
 * Renderização: SwiftShader (CPU) por padrão, igual em qualquer máquina e no CI. Com GPU real a suíte roda várias vezes
 * mais rápido: M360_GPU=integrated | discrete. M360_WORKERS sobe o paralelismo (só com GPU: o SwiftShader já usa
 * todos os núcleos, e dois navegadores por software estouram os timeouts).
 */
const GPU: Record<string, string[]> = {
  integrated: ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
  discrete: ['--use-angle=d3d11', '--force_high_performance_gpu', '--ignore-gpu-blocklist'],
};
const gpuArgs = GPU[process.env.M360_GPU ?? ''];
const workers = gpuArgs ? Number(process.env.M360_WORKERS ?? 2) : 1;
const port = Number(process.env.M360_PORT ?? 4173);

export default defineConfig({
  testDir: './e2e',
  timeout: gpuArgs ? 90_000 : 240_000, // por software cada quadro pode levar mais de um segundo
  expect: { timeout: gpuArgs ? 20_000 : 45_000 },
  fullyParallel: workers > 1,
  workers,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}/`,
    locale: 'pt-BR', // a interface segue o idioma do navegador
    trace: 'retain-on-failure',
    launchOptions: { args: gpuArgs ?? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: `npx vite preview --port ${port} --strictPort`, url: `http://localhost:${port}/`, reuseExistingServer: true, timeout: 60_000 },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
