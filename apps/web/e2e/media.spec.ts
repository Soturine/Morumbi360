import { test, type Page } from '@playwright/test';

/**
 * Gera as imagens do README (docs/media). Só roda com MEDIA_DIR definido; não é teste de regressão.
 *   MEDIA_DIR=<pasta> npx playwright test e2e/media.spec.ts --project=desktop
 * Os quadros do GIF saem em <pasta>/orbit/NNN.png; o GIF é montado com ffmpeg (ver docs/media/README.md).
 */
type Ctl = { renderer: { controls: { orbit: unknown; orbitGoal: unknown }; invalidate(): void } };

async function orbitTo(page: Page, theta: number, phi: number, radius: number, instant: boolean) {
  await page.evaluate(([th, ph, r, now]) => {
    const R = (window as unknown as { __m360: Ctl }).__m360.renderer;
    // altera os objetos existentes (o alvo é um THREE.Vector3); `instant` pula a suavização
    const goal = R.controls.orbitGoal as { radius: number; theta: number; phi: number; target: { set(x: number, y: number, z: number): void } };
    goal.radius = r as number; goal.theta = th as number; goal.phi = ph as number; goal.target.set(0, 0, 0);
    if (now) {
      const o = R.controls.orbit as typeof goal;
      o.radius = r as number; o.theta = th as number; o.phi = ph as number; o.target.set(0, 0, 0);
    }
    R.invalidate();
  }, [theta, phi, radius, instant] as const);
}

test('mídia do README', async ({ page }) => {
  const dir = process.env.MEDIA_DIR;
  test.skip(!dir, 'defina MEDIA_DIR para gerar as imagens');
  test.skip((page.viewportSize()?.width ?? 1000) < 880, 'só desktop');
  test.setTimeout(1_800_000); // com o entorno completo cada quadro leva ~15 s no Chromium sem GPU
  await page.goto('./');
  await page.waitForFunction(() => !!(window as unknown as { __m360?: unknown }).__m360);
  await page.waitForTimeout(4000);

  // 1. visão geral com o painel
  await orbitTo(page, Math.PI / 2 - 0.25, 0.95, 360, true);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${dir}/01-visao-geral.png` });

  // 2. visão de um lugar (Arquibancada Oeste, superior)
  await page.locator('ul.list').getByRole('button', { name: /^Arquibancada Oeste/ }).click();
  await page.getByRole('button', { name: 'Ver deste setor' }).click();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${dir}/02-visao-do-lugar.png` });
  await page.getByRole('button', { name: 'Sair da visão' }).click();
  await page.waitForTimeout(1500);

  // 3. mapa de calor de sol/sombra
  await page.getByRole('tab', { name: 'Explorar' }).click();
  const heat = page.getByLabel('Colorir posições por');
  const opts = await heat.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  await heat.selectOption(opts.find((v) => /sun|shade|sol|sombra/i.test(v)) ?? 'visibility');
  await page.waitForFunction(() => !document.body.innerText.includes('Calculando mapa de calor'), null, { timeout: 90000 });
  await orbitTo(page, Math.PI / 2 - 0.25, 0.7, 330, true);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${dir}/03-mapa-de-sombra.png` });
  await heat.selectOption(opts[0]!);

  // 4. recomendação
  await page.getByRole('tab', { name: 'Recomendar' }).click();
  await page.getByRole('list', { name: 'Setores recomendados' }).locator('li').first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${dir}/04-recomendacao.png` });

  // 5. planta 2D
  await page.getByRole('button', { name: 'Planta 2D' }).click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${dir}/05-planta-2d.png` });
  await page.getByRole('button', { name: 'Voltar ao 3D' }).click();
  await page.waitForTimeout(1500);

  // 6. jogo noturno: refletores, telões, anel de LED e placas acesos (conteúdo ilustrativo)
  await page.getByRole('tab', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Jogo noturno (21:30)' }).click();
  await orbitTo(page, Math.PI / 2 - 0.25, 1.12, 250, true);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${dir}/06-jogo-noturno.png` });
  await page.getByRole('button', { name: 'Jogo à tarde (16:00)' }).click();
  await page.waitForTimeout(1500);

  // 7. comparação de dois lugares, aberta por link
  const cmp = await page.context().newPage();
  await cmp.goto('./#v=1&venue=morumbi&pack=0.8.0&layout=futebol-2024&pos=v.terreo.f4.t25000&cmp=v.superior.f17.t25000');
  await cmp.locator('.thumbs img').nth(1).waitFor({ timeout: 60000 });
  await cmp.waitForTimeout(3000);
  await cmp.screenshot({ path: `${dir}/07-comparar.png` });
  await cmp.close();

  // 8. quadros da órbita para o GIF (só o canvas)
  const N = 36;
  for (let i = 0; i < N; i++) {
    await orbitTo(page, Math.PI / 2 - 0.25 + (2 * Math.PI * i) / N, 0.95, 360, true);
    await page.waitForTimeout(350);
    await page.locator('canvas.gl').screenshot({ path: `${dir}/orbit/${String(i).padStart(3, '0')}.png` });
  }
});

test('mídia do README: celular', async ({ page }) => {
  const dir = process.env.MEDIA_DIR;
  test.skip(!dir, 'defina MEDIA_DIR para gerar as imagens');
  test.skip((page.viewportSize()?.width ?? 1000) >= 880, 'só celular');
  await page.goto('./#v=1&venue=morumbi&pack=0.8.0&layout=futebol-2024&pos=v.superior.f12.t25000');
  await page.waitForFunction(() => !!(window as unknown as { __m360?: unknown }).__m360);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${dir}/08-celular-lugar.png` });
  await page.getByRole('button', { name: 'Ver desta posição' }).click();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${dir}/09-celular-visao.png` });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: 'Sair da visão' }).click();
  const handle = page.getByRole('button', { name: 'Expandir painel' });
  if (await handle.isVisible().catch(() => false)) await handle.click();
  await page.getByRole('tab', { name: 'Explorar' }).click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${dir}/10-celular-escuro.png` });
});
