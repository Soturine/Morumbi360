import { test } from '@playwright/test';

// Capturas para revisão visual manual (não é teste de regressão por pixel).
test('capturas de revisão', async ({ page }, info) => {
  test.setTimeout(240000); // cena com entorno completo: capturas lentas no Chromium sem GPU, ainda mais com a suíte em paralelo
  const dir = process.env.SHOTS_DIR ?? 'test-results/shots';
  const errors: string[] = [];
  const p = info.project.name;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./');
  await page.waitForSelector('canvas.gl');
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${dir}/${p}-01-overview.png` });
  if (p === 'mobile') await page.getByRole('tab', { name: 'Explorar' }).click();
  await page.getByRole('button', { name: /^Cadeira Térrea Oeste/ }).first().click();
  await page.getByRole('button', { name: 'Ver deste setor' }).click();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${dir}/${p}-02-seat-terrea.png` });
  await page.getByRole('button', { name: 'Sair da visão' }).click();
  if (p === 'mobile') await page.getByRole('button', { name: /Expandir painel/ }).click();
  await page.getByRole('tab', { name: 'Explorar' }).click();
  await page.getByLabel('Colorir posições por').selectOption('visibility');
  await page.waitForFunction(() => !document.body.innerText.includes('Calculando mapa de calor'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${dir}/${p}-03-heat-visibility.png` });
  await page.getByRole('tab', { name: 'Fontes' }).click();
  await page.screenshot({ path: `${dir}/${p}-04-sources.png` });
  console.log('ERRORS', JSON.stringify(errors));
});
