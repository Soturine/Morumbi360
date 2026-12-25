import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Auditoria automática (axe-core, WCAG 2.0/2.1 A e AA) em cada aba do painel.
// O canvas WebGL fica fora: axe não avalia conteúdo desenhado, e a alternativa acessível é a lista + planta 2D.
const TABS = ['Explorar', 'Lugar', 'Comparar', 'Recomendar', 'Planejar', 'Fontes', 'Ajustes'];

async function audit(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('canvas').analyze();
  const summary = r.violations.map((v) => `${label}: ${v.id} (${v.impact}) ×${v.nodes.length} — ${v.help} — ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  return summary;
}

for (const colorScheme of ['light', 'dark'] as const) test(`sem violações WCAG A/AA detectáveis em todas as abas (tema ${colorScheme === 'light' ? 'claro' : 'escuro'})`, async ({ page }) => {
  await page.emulateMedia({ colorScheme });
  // com um lugar escolhido e outro na comparação, os painéis Lugar e Comparar aparecem preenchidos
  await page.goto('./#v=1&venue=morumbi&pack=0.8.0&layout=futebol-2024&pos=v.intermediario.f5.t75000&cmp=v.superior.f17.t25000');
  await expect(page.getByText('Morumbi360').first()).toBeVisible();
  const found: string[] = [];
  for (const name of TABS) {
    const handle = page.getByRole('button', { name: 'Expandir painel' });
    if (await handle.isVisible().catch(() => false)) await handle.click();
    await page.getByRole('tab', { name }).click();
    await page.waitForTimeout(300);
    found.push(...(await audit(page, name)));
  }
  expect(found, found.join('\n')).toEqual([]);
});
