import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, url = './') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await expect(page.getByText('Morumbi360').first()).toBeVisible();
  return errors;
}
const isMobile = (p: Page) => (p.viewportSize()?.width ?? 1000) < 880;
async function tab(page: Page, name: string) {
  const handle = page.getByRole('button', { name: 'Expandir painel' });
  if (await handle.isVisible().catch(() => false)) await handle.click();
  await page.getByRole('tab', { name }).click();
}

test('carrega sem erros, com aviso de projeto não oficial e canvas 3D', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('canvas.gl')).toBeVisible();
  if (!isMobile(page)) await expect(page.getByText('Projeto independente, não oficial')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});

test('alternar para a planta 2D e voltar ao 3D sem erro (descarte da cena com telões de vários materiais)', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('canvas.gl')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Planta 2D' }).click();
  await expect(page.getByRole('button', { name: 'Voltar ao 3D' })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar ao 3D' }).click();
  await expect(page.locator('canvas.gl')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});

test('lista e planta 2D compartilham a seleção (mesmo ID)', async ({ page }) => {
  test.skip(isMobile(page), 'minimapa oculto no celular; coberto pelo teste sem WebGL');
  await open(page);
  await page.locator('ul.list').getByRole('button', { name: /^Arquibancada Sul/ }).click();
  const planSector = page.locator('.minimap path[role="button"][aria-label^="Arquibancada Sul"]');
  await expect(planSector).toHaveAttribute('aria-pressed', 'true');
  // o centro do bbox de um arco fica fora do arco; aciona pelo teclado (mesmo handler) em vez de clicar no centro
  await page.locator('.minimap path[role="button"][aria-label^="Arquibancada Norte"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('ul.list').getByRole('button', { name: /^Arquibancada Norte/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(planSector).toHaveAttribute('aria-pressed', 'false');
});

test('ver de um setor: modo assento, métricas e saída com Esc', async ({ page }) => {
  await open(page);
  await tab(page, 'Explorar');
  await page.locator('ul.list').getByRole('button', { name: /^Arquibancada Leste/ }).click();
  await page.getByRole('button', { name: 'Ver deste setor' }).click();
  const bar = page.getByRole('region', { name: 'Controles da visão da posição' });
  await expect(bar).toContainText('Arquibancada Leste');
  await expect(bar).toContainText('posição virtual');
  await tab(page, 'Lugar');
  await expect(page.getByText('Campo fisicamente visível')).toBeVisible();
  await expect(page.locator('.metric .v').first()).toHaveText(/%$/, { timeout: 30000 });
  // RF11.2: sol e sombra ao longo do jogo, com texto para leitor de tela
  const tl = page.getByRole('figure', { name: 'Sol e sombra ao longo do jogo' });
  await expect(tl).toBeVisible();
  await expect(tl.locator('.tl-cell')).toHaveCount(11 + 3);
  await expect(tl.locator('.sr-only')).toHaveText(/\d\d:\d\d.*: (sol|sombra|noite)/);
  await page.getByText('Como calculamos e qual a margem').click();
  await expect(page.getByText(/Incerteza: o perfil/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(bar).toBeHidden();
});

test('link compartilhável abre a mesma posição; link inválido informa erro', async ({ page }) => {
  await open(page, './#v=1&venue=morumbi&pack=0.2.0&layout=futebol-2024&pos=v.superior.f10.t25000&post=standing&fov=50&t=2026-12-20T16:00');
  await tab(page, 'Lugar');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(/Arquibancada (Leste|Oeste)/);
  await expect(page.getByRole('button', { name: /Em pé/ }).first()).toHaveAttribute('aria-pressed', 'true');
  await page.goto('./#v=1&venue=maracana&pack=1.0.0&layout=x');
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'outro estádio' })).toBeVisible();
});

test('link de comparação: os dois lugares têm imagem e números', async ({ page }) => {
  const errors = await open(page, './#v=1&venue=morumbi&pack=0.8.0&layout=futebol-2024&pos=v.terreo.f6.t52000&cmp=v.superior.f17.t25000');
  await tab(page, 'Comparar');
  await expect(page.locator('.thumbs img')).toHaveCount(2, { timeout: 30000 });
  const row = page.getByRole('row', { name: /^Campo visível/ });
  await expect(row.locator('td.num').nth(0)).toHaveText(/%$/, { timeout: 30000 });
  await expect(row.locator('td.num').nth(1)).toHaveText(/%$/, { timeout: 30000 });
  expect(errors).toEqual([]);
});

test('idioma: segue o navegador, troca em Ajustes e continua após recarregar', async ({ page }) => {
  await open(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await tab(page, 'Ajustes');
  await page.getByLabel('Idioma').selectOption('en');
  await expect(page.getByRole('tab', { name: 'Explore' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Explore' })).toBeVisible();
});

test('em 320 px nada transborda e todas as abas cabem na tela', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'só faz sentido no celular');
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  for (const name of ['Explorar', 'Lugar', 'Comparar', 'Recomendar', 'Planejar', 'Fontes', 'Ajustes']) {
    const b = (await page.getByRole('tab', { name }).boundingBox())!;
    expect(b.x, name).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, name).toBeLessThanOrEqual(320);
    await tab(page, name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(320);
    expect(await page.locator('.panel').first().evaluate((e) => e.scrollWidth - e.clientWidth), `painel ${name}`).toBeLessThanOrEqual(0);
  }
});

test('atalho de teclado para o painel leva o foco e não vira link compartilhado', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Pular para o painel' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('complementary', { name: 'Painel' })).toBeFocused();
  await expect(page.getByText(/Link sem versão/)).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe('');
});

test('máquina lenta: a animação decorativa para e a câmera continua respondendo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page);
  await page.waitForFunction(() => ((window as any).__m360?.renderer.renderer.info.render.triangles ?? 0) > 100_000, undefined, { timeout: 60_000 });
  const frame = () => page.evaluate(() => (window as any).__m360.renderer.renderer.info.render.frame as number);
  await page.evaluate(() => {
    const r = (window as any).__m360.renderer;
    r.setQuality('baixa'); // recomeça a contagem de quadros lentos
    const draw = r.renderer.render.bind(r.renderer);
    r.renderer.render = (...a: unknown[]) => { const t = performance.now(); draw(...a); while (performance.now() - t < 130); };
  });
  // cada quadro passa a custar 130 ms; sem a pausa, o contador nunca para de subir
  await expect.poll(async () => { const a = await frame(); await page.waitForTimeout(700); return (await frame()) - a; }, { timeout: 30_000 }).toBe(0);
  // mexer na câmera continua desenhando
  const before = await frame();
  await page.evaluate(() => { (window as any).__m360.renderer.controls.orbitGoal.theta += 0.3; });
  await expect.poll(frame).toBeGreaterThan(before);
});

test('favorito persiste após recarregar e some de vez ao remover (armazenamento local)', async ({ page }) => {
  await open(page, './#v=1&venue=morumbi&pack=0.2.0&layout=futebol-2024&pos=v.intermediario.f5.t75000');
  await tab(page, 'Lugar');
  await page.getByRole('button', { name: /Favoritar/ }).click();
  await page.reload();
  await tab(page, 'Planejar');
  const remove = page.getByRole('button', { name: /^Remover .*fileira 5/ });
  await expect(remove).toHaveCount(1);
  const saved = () => page.evaluate(() => Object.values(localStorage).join(' ').includes('v.intermediario.f5.t75000'));
  expect(await saved()).toBe(true);
  await remove.click();
  await expect(page.getByText(/Nenhum ainda/)).toBeVisible();
  expect(await saved()).toBe(false);
  await page.reload();
  await tab(page, 'Planejar');
  await expect(page.getByText(/Nenhum ainda/)).toBeVisible();
});

test('histórico opcional: desligado por padrão, guarda ao ligar, persiste e some ao desligar', async ({ page }) => {
  await open(page, './#v=1&venue=morumbi&pack=0.2.0&layout=futebol-2024&pos=v.intermediario.f5.t75000');
  await tab(page, 'Planejar');
  await expect(page.getByRole('list', { name: 'Posições vistas recentemente' })).toHaveCount(0);
  await tab(page, 'Ajustes');
  const toggle = page.getByRole('button', { name: 'Guardar histórico de posições vistas' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Lugar'); // abrir o painel da posição registra a visita
  await expect(page.getByText('Campo fisicamente visível')).toBeVisible();
  await page.reload();
  await tab(page, 'Planejar');
  const list = page.getByRole('list', { name: 'Posições vistas recentemente' });
  await expect(list.locator('li')).toHaveCount(1);
  await expect(list).toContainText('fileira 5');
  await tab(page, 'Ajustes');
  await page.getByRole('button', { name: 'Guardar histórico de posições vistas' }).click();
  await tab(page, 'Planejar');
  await expect(page.getByRole('list', { name: 'Posições vistas recentemente' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('m360:v1:history'))).toBe('[]');
});

type Orbit = { theta: number; phi: number; radius: number };
const orbitGoal = (page: Page) => page.evaluate(() => {
  const g = (window as unknown as { __m360: { renderer: { controls: { orbitGoal: Orbit } } } }).__m360.renderer.controls.orbitGoal;
  return { theta: g.theta, phi: g.phi, radius: g.radius };
});

test('órbita pelo teclado: setas giram e inclinam, + e − aproximam e afastam', async ({ page }) => {
  await open(page);
  await page.waitForFunction(() => !!(window as unknown as { __m360?: unknown }).__m360);
  const canvas = page.locator('canvas.gl');
  await canvas.focus();
  const a = await orbitGoal(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const b = await orbitGoal(page);
  expect(b.theta - a.theta).toBeCloseTo(0.16, 5);
  await page.keyboard.press('ArrowUp');
  const c = await orbitGoal(page);
  expect(c.phi).toBeLessThan(b.phi);
  await page.keyboard.press('+');
  const d = await orbitGoal(page);
  expect(d.radius).toBeLessThan(c.radius);
  await page.keyboard.press('-');
  expect((await orbitGoal(page)).radius).toBeGreaterThan(d.radius);
});

test('gestos de toque: um dedo gira e inclina, pinça aproxima e afasta (RF02)', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'toque real só no projeto de celular (Pixel 7, hasTouch)');
  const errors = await open(page);
  await page.waitForFunction(() => !!(window as unknown as { __m360?: unknown }).__m360);
  // ponto do canvas que não esteja coberto pelo painel, pela barra ou por botões
  const pt = await page.evaluate(() => {
    const c = document.querySelector('canvas.gl')!.getBoundingClientRect();
    for (let fy = 0.3; fy < 0.7; fy += 0.05) for (let fx = 0.3; fx <= 0.7; fx += 0.1) {
      const x = c.left + c.width * fx, y = c.top + c.height * fy;
      const ok = [[0, 0], [-130, 0], [130, 0], [0, 60]].every(([dx, dy]) => document.elementFromPoint(x + dx!, y + dy!)?.matches('canvas.gl'));
      if (ok) return { x: Math.round(x), y: Math.round(y) };
    }
    return null;
  });
  expect(pt, 'área livre do canvas para tocar').not.toBeNull();
  const { x, y } = pt!;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: [number, number][]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([px, py], id) => ({ x: px, y: py, id })) });
  const steps = async (from: [number, number][], to: [number, number][], n = 8) => {
    for (let i = 1; i <= n; i++) await touch('touchMove', from.map(([fx, fy], k) => [fx + ((to[k]![0] - fx) * i) / n, fy + ((to[k]![1] - fy) * i) / n] as [number, number]));
  };

  // um dedo para a direita: gira (theta aumenta 0,005 rad por pixel)
  const a = await orbitGoal(page);
  await touch('touchStart', [[x, y]]);
  await steps([[x, y]], [[x + 100, y]]);
  await touch('touchEnd', []);
  const b = await orbitGoal(page);
  expect(b.theta - a.theta).toBeGreaterThan(0.3);
  expect(b.radius).toBeCloseTo(a.radius, 5);

  // um dedo para baixo: inclina (phi diminui)
  await touch('touchStart', [[x, y]]);
  await steps([[x, y]], [[x, y + 60]]);
  await touch('touchEnd', []);
  const c = await orbitGoal(page);
  expect(c.phi).toBeLessThan(b.phi);

  // pinça abrindo: aproxima; fechando: afasta. A órbita não deve girar durante a pinça.
  await touch('touchStart', [[x - 30, y], [x + 30, y]]);
  await steps([[x - 30, y], [x + 30, y]], [[x - 120, y], [x + 120, y]]);
  await touch('touchEnd', []);
  const d = await orbitGoal(page);
  expect(d.radius).toBeLessThan(c.radius * 0.8);
  expect(Math.abs(d.theta - c.theta)).toBeLessThan(0.05);
  await touch('touchStart', [[x - 120, y], [x + 120, y]]);
  await steps([[x - 120, y], [x + 120, y]], [[x - 30, y], [x + 30, y]]);
  await touch('touchEnd', []);
  expect((await orbitGoal(page)).radius).toBeGreaterThan(d.radius * 1.5);
  expect(errors).toEqual([]);
});

test('venue pack importado: carrega só no navegador, recusa arquivo inválido, bloqueia link e volta ao Morumbi (M12)', async ({ page }) => {
  const errors = await open(page);
  await page.waitForFunction(() => !!(window as unknown as { __m360?: unknown }).__m360);
  await tab(page, 'Ajustes');
  const file = page.getByLabel('Abrir venue pack de um arquivo JSON');

  // arquivo recusado: JSON quebrado
  await file.setInputFiles({ name: 'quebrado.json', mimeType: 'application/json', buffer: Buffer.from('{"schemaVersion":') });
  await expect(page.getByRole('alert', { name: 'Pack recusado' })).toContainText('não é um JSON válido');

  // pack válido de outro estádio (o oval sintético do repositório)
  const synth = readFileSync(new URL('../../../venues/synthetic-oval/venue.json', import.meta.url));
  await file.setInputFiles({ name: 'oval.venue.json', mimeType: 'application/json', buffer: synth });
  await expect(page.getByText('Pack importado, não verificado')).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole('alert', { name: 'Pack recusado' })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __m360: { venue: { pack: { id: string } } } }).__m360.venue.pack.id)).toBe('synthetic-oval');

  // link compartilhável bloqueado para pack importado
  await tab(page, 'Planejar');
  await page.getByRole('button', { name: /compartilhar|copiar/i }).first().click();
  await expect(page.getByRole('status').filter({ hasText: 'não funcionam com um pack importado' })).toBeVisible();

  // volta aos dados do projeto
  await tab(page, 'Ajustes');
  await page.getByRole('button', { name: 'Voltar aos dados do projeto' }).click();
  await expect(page.getByText('Projeto independente, não oficial').first()).toBeAttached({ timeout: 30000 });
  await expect.poll(() => page.evaluate(() => (window as unknown as { __m360: { venue: { pack: { id: string } } } }).__m360.venue.pack.id)).toBe('morumbi');
  expect(errors).toEqual([]);
});

test('editor de medidas: rascunho, desfazer, aplicar ao 3D como não verificado e voltar (M12)', async ({ page }) => {
  const errors = await open(page);
  await page.waitForFunction(() => !!(window as unknown as { __m360?: unknown }).__m360);
  const rows = () => page.evaluate(() => (window as unknown as { __m360: { venue: { model: { levelById(id: string): { profile: { rows: number } } } } } }).__m360.venue.model.levelById('superior').profile.rows);
  const before = await rows();
  await tab(page, 'Ajustes');
  await page.getByText('Experimentar outras medidas').click();
  const editor = page.locator('.pack-editor');
  await editor.getByRole('group', { name: 'Nível', exact: true }).getByRole('button', { name: 'Superior' }).click();
  const field = editor.getByLabel('Fileiras');
  await expect(field).toHaveValue(String(before));
  await field.fill('500');
  await field.press('Enter');
  await expect(editor.getByRole('alert')).toContainText('use um valor de 1 a 80');
  await field.fill('20');
  await field.press('Enter');
  await editor.getByRole('button', { name: 'Desfazer' }).click();
  await expect(field).toHaveValue(String(before));
  await editor.getByRole('button', { name: 'Refazer' }).click();
  await expect(field).toHaveValue('20');
  expect(await rows()).toBe(before); // o 3D só muda ao aplicar
  await editor.getByRole('button', { name: 'Aplicar ao 3D' }).click();
  await expect(page.getByText('Pack importado, não verificado')).toBeVisible({ timeout: 30000 });
  await expect.poll(rows).toBe(20);
  // continua no editor, e o histórico sobrevive
  await editor.getByRole('button', { name: 'Desfazer' }).click();
  await expect(field).toHaveValue(String(before));
  await page.getByRole('button', { name: 'Voltar aos dados do projeto' }).click();
  await expect.poll(rows).toBe(before);
  expect(errors).toEqual([]);
});

test('perda do contexto WebGL: aviso aparece e some quando o contexto volta, sem erro', async ({ page }) => {
  const errors = await open(page);
  await page.waitForFunction(() => !!(window as unknown as { __m360?: unknown }).__m360);
  await page.waitForTimeout(1500);
  const lose = (what: 'loseContext' | 'restoreContext') => page.evaluate((w) => {
    // com o contexto perdido, getExtension devolve null: guarda a extensão da primeira chamada
    const win = window as unknown as { __loseExt?: WEBGL_lose_context | null };
    if (!win.__loseExt) {
      const c = document.querySelector('canvas.gl') as HTMLCanvasElement;
      const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext;
      win.__loseExt = gl.getExtension('WEBGL_lose_context');
    }
    if (!win.__loseExt) return false;
    win.__loseExt[w]();
    return true;
  }, what);
  test.skip(!(await lose('loseContext')), 'navegador sem WEBGL_lose_context');
  await expect(page.getByText('O contexto gráfico (WebGL) foi perdido')).toBeVisible();
  await lose('restoreContext');
  await expect(page.getByText('O contexto gráfico (WebGL) foi perdido')).toBeHidden({ timeout: 15000 });
  await page.waitForTimeout(1500);
  expect(errors.filter((e) => !/WebGL|context/i.test(e))).toEqual([]);
});

test('sem WebGL: planta 2D funcional, seleção por teclado e métricas', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      if (/webgl/.test(type)) return null;
      return (orig as (...a: unknown[]) => unknown).call(this, type, ...args);
    } as typeof orig;
  });
  const errors = await open(page);
  await expect(page.getByText('WebGL indisponível')).toBeVisible();
  await expect(page.locator('canvas.gl')).toHaveCount(0);
  const sector = page.locator('.plan2d-full path[role="button"]').first();
  await sector.focus();
  await page.keyboard.press('Enter');
  await expect(sector).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Explorar');
  await page.getByRole('button', { name: 'Ver deste setor' }).click();
  await tab(page, 'Lugar');
  await expect(page.locator('.metric .v').first()).toHaveText(/%$/, { timeout: 30000 });
  expect(errors).toEqual([]);
});

test('recomendação: ranking, orçamento inválido e preço informado pelo usuário', async ({ page }) => {
  await open(page);
  await tab(page, 'Recomendar');
  await expect(page.getByRole('list', { name: 'Setores recomendados' }).locator('li').first()).toBeVisible({ timeout: 40000 });
  // RF08: robustez do 1º lugar diante de mudanças de peso
  await expect(page.getByRole('note', { name: 'Robustez do 1º lugar' })).toContainText(/Continua em 1º|Muda se você mexer/, { timeout: 40000 });
  await page.getByLabel('Orçamento por pessoa (R$)').fill('abc');
  await expect(page.getByText('Valor inválido')).toBeVisible();
  await page.getByLabel('Orçamento por pessoa (R$)').fill('100');
  await page.getByLabel('Preço visto para Arquibancada Norte').fill('80,00');
  await page.getByLabel('Preço visto para Arquibancada Norte').blur();
  await page.getByLabel('Excluir setores sem preço informado').check();
  const items = page.getByRole('list', { name: 'Setores recomendados' }).locator('li');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Arquibancada Norte');
});

test('canal oficial abre em nova aba com rel seguro e sem checkout interno', async ({ page }) => {
  await open(page);
  await tab(page, 'Planejar');
  const link = page.getByRole('link', { name: /^Abrir .*↗$/ }).first();
  await expect(link).toHaveAttribute('href', 'https://www.spfcticket.net/');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
  await expect(page.getByText('Nenhuma fonte oficial de calendário')).toBeVisible();
});

test('venue sintético: rotulado e demonstração de grupos com inventário fictício', async ({ page }) => {
  await open(page, './?venue=synthetic-oval');
  await expect(page.getByText('Venue sintético de teste').first()).toBeVisible();
  await tab(page, 'Explorar');
  await page.locator('ul.list').getByRole('button', { name: /^Setor A/ }).click();
  await tab(page, 'Recomendar');
  await expect(page.getByText(/DEMONSTRAÇÃO com inventário fictício/)).toBeVisible();
});

test('Morumbi: grupos em setor sem inventário retornam só região', async ({ page }) => {
  await open(page);
  await tab(page, 'Explorar');
  await page.locator('ul.list').getByRole('button', { name: /^Arquibancada Oeste/ }).click();
  await tab(page, 'Recomendar');
  await expect(page.getByText(/^Arquibancada Oeste: .*só é possível sugerir a região/)).toBeVisible();
  // nada que pareça lugar marcado, preço ou disponibilidade
  await expect(page.getByText(/^(Juntos|Dividido):/)).toHaveCount(0);
  await expect(page.getByText(/total fictício|inventário fictício/)).toHaveCount(0);
});

test('clique no 3D escolhe uma posição na arquibancada (picking pela BVH do core)', async ({ page }) => {
  test.skip(isMobile(page), 'no celular o painel inferior cobre o ponto projetado; picking por toque é o mesmo código');
  await open(page);
  await page.waitForTimeout(2500);
  // projeta um ponto conhecido da arquibancada leste (frame do campo) para a tela
  const pt = await page.evaluate(() => {
    const w = window as unknown as { __m360: { renderer: { camera: { position: { clone(): { set(x: number, y: number, z: number): { project(c: unknown): { x: number; y: number } } } } }; canvas: HTMLCanvasElement }; venue: { model: { rowPoint(l: string, r: number, t: number): [number, number] } } } };
    const r = w.__m360.renderer;
    const p = w.__m360.venue.model.rowPoint('superior', 15, 0.75);
    const v = r.camera.position.clone().set(p[0], 17 + 14 * 0.45 + 0.4, p[1]).project(r.camera);
    const rect = r.canvas.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  });
  await page.mouse.click(pt.x, pt.y);
  await tab(page, 'Lugar');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(/Arquibancada/);
  await expect(page.getByText(/Nível superior/).first()).toBeVisible();
});
