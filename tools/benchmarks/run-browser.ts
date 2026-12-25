/**
 * Benchmarks de navegador (B02, B03, B04, B06, B07), conforme docs/quality/benchmark-protocol.md.
 * Mede o build de produção (`apps/web/dist`) e grava amostras brutas em docs/quality/benchmarks/browser-<data>-<sha>-<gpu>.json.
 *
 * Uso: npm run build -w @m360/web && node tools/benchmarks/run-browser.ts --gpu discrete|integrated|software [--only B02,B04] [--allow-dirty] [--allow-busy]
 *
 * O limite de quadros do navegador fica desligado: mede-se o custo do quadro, não o monitor. O nome da GPU gravado é o que
 * o próprio WebGL informa; SwiftShader (CPU) nunca passa por GPU. Rode um por vez, com a máquina ociosa e na tomada.
 */
import { execSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import os from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const web = join(root, 'apps', 'web');
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const gpu = arg('--gpu') ?? 'discrete';
const only = arg('--only')?.split(',');
const ARGS: Record<string, string[]> = {
  discrete: ['--use-angle=d3d11', '--force_high_performance_gpu', '--ignore-gpu-blocklist'],
  integrated: ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
  software: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
};
if (!ARGS[gpu]) throw new Error(`--gpu inválido: ${gpu}`);
if (!existsSync(join(web, 'dist', 'index.html'))) throw new Error('falta o build: npm run build -w @m360/web');
const sh = (c: string) => execSync(c, { cwd: root, encoding: 'utf8' }).trim();
const dirty = sh('git status --porcelain -- . ":(exclude)docs" ":(exclude)*.md"') !== ''; // documentação não muda o que é medido
if (dirty && !process.argv.includes('--allow-dirty')) throw new Error('árvore com alterações: faça commit antes de medir (ou use --allow-dirty para um ensaio, que não é gravado)');

/** Uso total da CPU (%) durante `ms`, sem contar este script, que só espera. */
const cpuLoad = async (ms = 3000) => {
  const read = () => os.cpus().reduce((s, c) => { const t = Object.values(c.times).reduce((a, b) => a + b, 0); return { idle: s.idle + c.times.idle, total: s.total + t }; }, { idle: 0, total: 0 });
  const a = read();
  await new Promise((r) => setTimeout(r, ms));
  const b = read();
  return Math.round(100 * (1 - (b.idle - a.idle) / (b.total - a.total)));
};
// a GPU integrada divide memória e energia com a CPU: outro programa pesado distorce a medida
const loadBefore = await cpuLoad();
if (loadBefore > 25 && !process.argv.includes('--allow-busy')) throw new Error(`CPU em ${loadBefore}% por outros programas: feche-os antes de medir (ou use --allow-busy; a carga fica registrada)`);

const { chromium } = createRequire(join(web, 'package.json'))('@playwright/test') as typeof import('@playwright/test');
const PORT = 4195; // 4190 é bloqueada pelos navegadores (lista "bad ports")
const server = spawn(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: web, stdio: ['pipe', 'ignore', 'inherit'] }); // o Vite sai se a entrada fechar
process.on('exit', () => server.kill());
const hardStop = setTimeout(() => { console.error('tempo máximo atingido'); server.kill(); process.exit(1); }, 240_000);

const stats = (xs: readonly number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const q = (p: number) => +s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]!.toFixed(2);
  return { n: s.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +s.at(-1)!.toFixed(2) };
};
interface Result { benchmarkId: string; scenario: string; status: 'PASS' | 'FAIL' | 'INCONCLUSIVE'; unit: string; threshold: string | null; summary: ReturnType<typeof stats>; samples: number[]; notes: string }
const results: Result[] = [];
const add = (r: Omit<Result, 'summary'>) => {
  const samples = r.samples.map((x) => +x.toFixed(2));
  results.push({ ...r, summary: stats(samples), samples });
  const s = results.at(-1)!.summary;
  console.log(`${r.benchmarkId} ${r.scenario}: p50 ${s.p50} p95 ${s.p95} p99 ${s.p99} ${r.unit} (n=${s.n}) ${r.status} ${r.notes}`);
};
const run = (id: string) => !only || only.includes(id);

interface Renderer {
  invalidate(): void;
  setQuality(q: string): void;
  setEnvironment(when: string): void;
  setScenario(o: Record<string, unknown>): void;
  renderer: { info: { render: { calls: number; triangles: number } }; getContext(): WebGL2RenderingContext };
  controls: { orbitGoal: { theta: number; radius: number }; setOrbitPreset(...a: number[]): void };
}
declare global { interface Window { __m360: { renderer: Renderer } } }

for (let i = 0; ; i++) {
  if (await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false)) break;
  if (i > 60) throw new Error('o servidor de preview não subiu');
  await new Promise((r) => setTimeout(r, 250));
}
const viewport = { width: 1920, height: 1080 };
let device = '', version = '';

/** Quadros durante `ms`, com `gl.finish` no fim de cada um para contar o trabalho da GPU, não só o envio. */
const frames = (page: import('@playwright/test').Page, ms: number, spin: boolean) => page.evaluate(({ ms, spin }) => new Promise<{ dts: number[]; calls: number; tris: number }>((done) => {
  const r = window.__m360.renderer, gl = r.renderer.getContext();
  const px = new Uint8Array(4);
  const dts: number[] = [];
  const t0 = performance.now();
  let last = 0, calls = 0, tris = 0;
  const step = () => {
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // espera a GPU terminar o quadro anterior
    const now = performance.now();
    if (last && now - t0 > 1000) dts.push(now - last); // 1 s de aquecimento
    last = now;
    calls = Math.max(calls, r.renderer.info.render.calls);
    tris = Math.max(tris, r.renderer.info.render.triangles);
    if (now - t0 > ms + 1000) return done({ dts, calls, tris });
    if (spin) r.controls.orbitGoal.theta += 0.01;
    else r.invalidate();
    requestAnimationFrame(step); // girando, o próprio movimento pede o quadro, como no uso real
  };
  requestAnimationFrame(step);
}), { ms, spin });

const ready = async (page: import('@playwright/test').Page, hash = '') => {
  await page.goto(`http://localhost:${PORT}/${hash}`);
  await page.waitForFunction(() => (window.__m360?.renderer.renderer.info.render.triangles ?? 0) > 100_000, undefined, { timeout: 60_000, polling: 50 });
};

/** Com GPU, `close()` às vezes não volta: segue depois de 3 s. */
const closeSoon = (b: import('@playwright/test').Browser) => Promise.race([b.close(), new Promise<void>((r) => setTimeout(r, 3000))]);

try {
  // B04 num navegador comum: sem limite de quadros, a página anterior disputaria a GPU com a carga da seguinte
  if (run('B04')) {
    const browser = await chromium.launch({ args: ARGS[gpu]! });
    const cold: number[] = [], warm: number[] = [];
    for (let i = 0; i < 5; i++) {
      const ctx = await browser.newContext({ viewport, locale: 'pt-BR' });
      const page = await ctx.newPage();
      for (const into of [cold, warm]) {
        await ready(page);
        into.push(await page.evaluate(() => performance.now()));
        // a visita seguinte de uma pessoa acontece depois que o service worker terminou de guardar os arquivos
        await page.evaluate(() => navigator.serviceWorker?.ready.then(() => undefined));
        await page.waitForTimeout(1500);
      }
      await ctx.close();
    }
    await closeSoon(browser);
    const note = 'da navegação até o 3D desenhado com o estádio; servidor local (sem rede); arredondado para cima em até 50 ms';
    for (const [scenario, samples] of [['início frio', cold], ['início com cache', warm]] as const) add({ benchmarkId: 'B04', scenario, unit: 'ms', threshold: 'mediana ≤ 3000 ms', samples, status: stats(samples).p50 <= 3000 ? 'PASS' : 'FAIL', notes: note });
  }

  const browser = await chromium.launch({ args: [...ARGS[gpu]!, '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
  version = browser.version();
  const ctx = await browser.newContext({ viewport, locale: 'pt-BR' });
  const page = await ctx.newPage();
  await ready(page);
  device = await page.evaluate(() => {
    const gl = window.__m360.renderer.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info');
    return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  });
  console.log('GPU:', device);
  const frameStatus = (xs: number[]) => (stats(xs).p95 <= 16.7 ? 'PASS' as const : 'FAIL' as const);

  if (run('B02')) for (const q of ['alta', 'media', 'baixa']) {
    await page.evaluate((q) => window.__m360.renderer.setQuality(q), q);
    const f = await frames(page, 6000, true);
    add({ benchmarkId: 'B02', scenario: `órbita, qualidade ${q}`, unit: 'ms/quadro', threshold: 'p95 ≤ 16,7 ms (60 fps)', samples: f.dts, status: frameStatus(f.dts), notes: `${f.calls} draw calls, ${f.tris} triângulos` });
  }

  // de perto entram mais cadeiras detalhadas, e a arquibancada enche a tela: a órbita padrão não mostra esse custo
  if (run('B02')) for (const q of ['alta', 'media']) {
    await page.evaluate((q) => window.__m360.renderer.setQuality(q), q);
    for (const m of [250, 170, 90]) {
      await page.evaluate((m) => { window.__m360.renderer.controls.orbitGoal.radius = m; }, m);
      const f = await frames(page, 4000, true);
      add({ benchmarkId: 'B02', scenario: `órbita a ${m} m, qualidade ${q}`, unit: 'ms/quadro', threshold: 'p95 ≤ 16,7 ms (60 fps)', samples: f.dts, status: frameStatus(f.dts), notes: `${f.calls} draw calls, ${f.tris} triângulos` });
    }
    await page.evaluate(() => { window.__m360.renderer.controls.orbitGoal.radius = 360; });
  }

  // na alta, só o estádio cheio: é o caso mais pesado
  if (run('B06')) for (const [q, densities] of [['media', [0, 0.5, 1]], ['alta', [1]]] as const) for (const when of ['2026-12-20T16:00', '2026-12-20T21:30']) for (const density of densities) {
    await page.evaluate(({ q, when, density }) => {
      const r = window.__m360.renderer;
      r.setQuality(q);
      r.setEnvironment(when);
      r.setScenario({ crowdDensity: density, standing: false, match: true, flags: true, hiddenLevels: new Set(), excludeNear: null });
    }, { q, when, density });
    const f = await frames(page, 3000, true);
    add({ benchmarkId: 'B06', scenario: `torcida ${density * 100}%, ${when.endsWith('21:30') ? 'noite' : 'dia'}${q === 'media' ? '' : `, qualidade ${q}`}`, unit: 'ms/quadro', threshold: 'p95 ≤ 16,7 ms (60 fps)', samples: f.dts, status: frameStatus(f.dts), notes: `qualidade ${q === 'media' ? 'média' : q}; ${f.calls} draw calls, ${f.tris} triângulos` });
  }

  if (run('B03')) {
    const xs = await page.evaluate(async () => {
      const buttons = [...document.querySelectorAll<HTMLButtonElement>('ul.list button')].filter((b) => /^(Arquibancada|Cadeira|Camarote)/.test(b.textContent ?? ''));
      const out: number[] = [];
      for (let i = 0; i < 100; i++) {
        const b = buttons[i % buttons.length]!;
        const t0 = performance.now();
        b.click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        out.push(performance.now() - t0);
      }
      return out;
    });
    add({ benchmarkId: 'B03', scenario: '100 seleções de setor na lista', unit: 'ms', threshold: 'p95 ≤ 100 ms', samples: xs, status: stats(xs).p95 <= 100 ? 'PASS' : 'FAIL', notes: 'do clique ao segundo quadro seguinte (lista, planta e 3D atualizados)' });
  }

  if (run('B07')) {
    const heat: number[] = [];
    const select = page.getByLabel('Colorir posições por');
    for (let i = 0; i < 4; i++) {
      await select.selectOption('none');
      const t0 = performance.now();
      await select.selectOption('visibility');
      await page.locator('.progress').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      await page.locator('.progress').waitFor({ state: 'detached', timeout: 60_000 });
      heat.push(performance.now() - t0);
    }
    add({ benchmarkId: 'B07', scenario: 'mapa de calor de visibilidade completo', unit: 'ms', threshold: null, samples: heat, status: 'INCONCLUSIVE', notes: 'sem meta acordada; calculado no worker, a tela segue respondendo. A primeira amostra é sem cache' });
    // sem outra página aberta: sem limite de quadros, ela disputaria a GPU com a medida
    await page.close();
    const cmp: number[] = [];
    for (let i = 0; i < 5; i++) {
      const p = await ctx.newPage();
      await p.goto(`http://localhost:${PORT}/#v=1&venue=morumbi&pack=0.8.0&layout=futebol-2024&pos=v.terreo.f${3 + i}.t52000&cmp=v.superior.f${10 + i}.t25000`);
      await p.waitForFunction(() => document.querySelectorAll('.thumbs img').length === 2 && /%[\s\S]*%/.test(document.querySelector('.panel tbody tr')?.textContent ?? ''), undefined, { timeout: 30_000, polling: 50 });
      cmp.push(await p.evaluate(() => performance.now()));
      await p.close();
    }
    add({ benchmarkId: 'B07', scenario: 'abrir link de comparação até ter as duas vistas e os números', unit: 'ms', threshold: null, samples: cmp, status: 'INCONCLUSIVE', notes: 'sem meta acordada; inclui a carga do app' });
  }

  await closeSoon(browser);
  const loadAfter = await cpuLoad();
  const sha = sh('git rev-parse --short HEAD'), day = new Date().toISOString().slice(0, 10);
  const out = {
    protocol: 'docs/quality/benchmark-protocol.md', commit: sha, dirty, date: new Date().toISOString(), venueVersion: JSON.parse(readFileSync(join(root, 'venues', 'morumbi', 'venue.json'), 'utf8')).packVersion,
    environment: { gpuRequested: gpu, gpuReported: device, software: /swiftshader|llvmpipe|basic render/i.test(device), cpu: os.cpus()[0]!.model, ramGB: Math.round(os.totalmem() / 2 ** 30), os: `${os.type()} ${os.release()}`, browser: `Chromium ${version} headless`, viewport, dpr: 1, cpuLoadByOthersPct: { before: loadBefore, after: loadAfter } },
    limitations: ['Chromium headless, sem o compositor do monitor', 'Janelas de 3 a 6 s por cenário, menores que os 30 s do protocolo', 'Sem medição de temperatura nem de consumo', 'Não vale para celulares'],
    notRun: { B01: 'instâncias sintéticas: o estádio real (B02) já exercita ~90 mil', B08: 'BLOCKED: precisa de celular físico', B09: 'coberto por E2E (perda de contexto WebGL)' },
    results,
  };
  const file = join(root, 'docs', 'quality', 'benchmarks', `browser-${day}-${sha}-${gpu}.json`);
  if (dirty) console.log('ensaio com árvore alterada: nada gravado');
  else { writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`); console.log('gravado em', file); }
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  clearTimeout(hardStop);
  server.kill();
  process.exit(process.exitCode ?? 0);
}
