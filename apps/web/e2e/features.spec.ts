import { test } from '@playwright/test';

// Capturas de revisão visual dos elementos do estádio e do entorno (não é teste de pixel).
test('capturas: elementos e entorno', async ({ page }) => {
  test.setTimeout(480000);
  test.skip((page.viewportSize()?.width ?? 1000) < 880, 'só desktop');
  const dir = process.env.SHOTS_DIR ?? 'test-results/shots';
  await page.goto('./');
  await page.waitForFunction(() => !!(window as unknown as { __m360?: unknown }).__m360);
  await page.waitForTimeout(4000);
  const shot = async (name: string, theta: number, phi: number, radius: number, target?: [number, number, number]) => {
    await page.evaluate(([th, ph, r, tg]) => {
      const c = (window as unknown as { __m360: { renderer: { controls: { setOrbitPreset(a: number, b: number, c: number): void; orbit: { target: { set(x: number, y: number, z: number): void } }; orbitGoal: { target: { set(x: number, y: number, z: number): void } } }; invalidate(): void } } }).__m360.renderer;
      c.controls.setOrbitPreset(th as number, ph as number, r as number);
      if (tg) { const t = tg as number[]; c.controls.orbitGoal.target.set(t[0]!, t[1]!, t[2]!); }
      c.invalidate();
    }, [theta, phi, radius, target ?? null] as const);
    await page.waitForTimeout(2500);
    await page.locator('canvas.gl').screenshot({ path: `${dir}/feat-${name}.png` });
  };
  await shot('aerea-leste', Math.PI / 2, 0.75, 420);
  await shot('relevo-sudoeste', -2.4, 1.25, 700);
  await shot('alto', 0.3, 0.15, 650);
  await shot('fachada-oeste', -Math.PI / 2, 1.42, 190);
  await shot('letreiro', 0.96, 1.4, 215);
  await shot('bancos-oeste', Math.PI / 2 + 0.2, 1.1, 60, [-37.5, 0, 0]);
  await shot('escudo', -Math.PI / 2, 0.85, 26, [54, 0, 0]);
  await shot('tuneis-norte', Math.PI, 0.95, 42, [-5, 0, 66]);
  await shot('fundo-sul', Math.PI, 0.9, 120, [0, 0, -50]);
  // comparação com a foto aérea de 2022 (tirada do leste) e elementos do ciclo 7
  await shot('como-foto-2022', Math.PI / 2 - 0.25, 0.95, 330);
  await shot('tribuna-oeste', Math.PI / 2, 1.2, 90, [-70, 12, 0]);
  await shot('imprensa-leste', -Math.PI / 2, 1.2, 90, [70, 12, 0]);
  await shot('raias-oeste', Math.PI / 2 + 0.3, 0.7, 70, [-48, 0, 0]);
  await shot('portoes-leste', Math.PI / 2 + 0.35, 0.7, 80, [122, 4, -100]);
  await shot('gramado', -Math.PI / 2, 1.15, 95, [0, 0, 0]);
  await shot('anel-led', -Math.PI / 2 + 0.35, 1.35, 55, [62, 5, 12]);
  // ciclo 10: placas de beira de campo, telão com placar genérico, nuvens e jogo noturno (ilustrativos)
  await shot('placas', -Math.PI / 2, 1.35, 30, [30, 0, 0]);
  await shot('telao-leste', -Math.PI / 2, 1.45, 70, [107, 30, 2.5]);
  await page.getByRole('tab', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Nuvens (ilustrativo)' }).click();
  await shot('nuvens', Math.PI / 2 - 0.25, 1.4, 330);
  await page.getByRole('button', { name: 'Jogo noturno (21:30)' }).click();
  await shot('noite', Math.PI / 2 - 0.25, 1.35, 200);
  await shot('noite-aerea', Math.PI / 2 - 0.25, 0.95, 330);
});
