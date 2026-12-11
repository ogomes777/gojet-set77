import { test, expect, type Page } from '@playwright/test';

const scrollTo = (page: Page, id: string, f: number) => page.evaluate(([id, f]) => {
  const el = document.getElementById(id as string)!; const top = el.getBoundingClientRect().top + scrollY;
  window.scrollTo(0, top + Math.max(0, el.offsetHeight - innerHeight) * (f as number));
}, [id, f] as const);
const settle = (page: Page, ms = 400) => page.waitForTimeout(ms);

test.beforeEach(async ({ page }) => { await page.goto('/?lang=pt'); await settle(page, 800); });

test('hero: filme V8 em autoplay, mudo, loop, inline — e o scroll NUNCA busca o vídeo', async ({ page }) => {
  const v = page.locator('#top video');
  await expect(v).toHaveJSProperty('muted', true);
  await expect(v).toHaveJSProperty('loop', true);
  await expect(v).toHaveJSProperty('playsInline', true);
  const src = await v.evaluate((el: HTMLVideoElement) => el.currentSrc || el.src);
  expect(src).toMatch(/hero-(720|1080)\.mp4$/);
  await page.evaluate(() => { const el = document.querySelector('#top video')!; (window as unknown as { seeks: number }).seeks = 0; el.addEventListener('seeking', () => { (window as unknown as { seeks: number }).seeks++; }); });
  for (const f of [0.1, 0.2, 0.4, 0.15, 0.05, 0.3]) { await scrollTo(page, 'top', f); await settle(page, 150); }
  expect(await page.evaluate(() => (window as unknown as { seeks: number }).seeks)).toBe(0);
  await scrollTo(page, 'top', 0); await settle(page, 1200);
  expect(await v.evaluate((el: HTMLVideoElement) => el.paused)).toBe(false);
});

test('hero: marca e cópias são reversíveis (mesmo estado descendo e subindo)', async ({ page }) => {
  const read = () => page.evaluate(() => { const f = document.querySelector<HTMLElement>('.gj-film')!; return [f.style.getPropertyValue('--title-alpha'), f.style.getPropertyValue('--go-x'), (document.querySelector('.gj-copies p') as HTMLElement).style.opacity]; });
  await scrollTo(page, 'top', 0.11); await settle(page); const down = await read();
  await scrollTo(page, 'top', 0.6); await settle(page);
  await scrollTo(page, 'top', 0.11); await settle(page); const up = await read();
  expect(up).toEqual(down);
  expect(Number(down[0])).toBeGreaterThan(0.5);
});

test('menu: abre como diálogo, fecha com Escape e devolve o foco', async ({ page }) => {
  const burger = page.locator('.sfh__right .sfh__burger');
  await burger.click();
  await expect(page.locator('dialog.sfm')).toHaveJSProperty('open', true);
  await expect(page.locator('.sfm__nav a')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.sfm')).toHaveJSProperty('open', false);
  await expect(burger).toBeFocused();
});

test('menu: navegar para um capítulo fecha o menu e foca o título', async ({ page }) => {
  await page.locator('.sfh__right .sfh__burger').click();
  await page.locator('.sfm__nav a[href="#ajuda"]').click();
  await expect(page.locator('dialog.sfm')).toHaveJSProperty('open', false);
  await expect(page.locator('#ajuda-title')).toBeFocused();
});

test('tema claro/escuro persiste após recarregar', async ({ page }) => {
  await page.locator('.sfh__dot--dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/'); await settle(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('.sfh__dot--light').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('idioma: troca ao vivo para os 9 idiomas e persiste', async ({ page }) => {
  for (const [code, html] of [['ja', 'ja'], ['ko', 'ko'], ['zh', 'zh-Hans'], ['de', 'de'], ['fr', 'fr'], ['it', 'it'], ['es', 'es'], ['en', 'en']]) {
    await page.locator('.sfh__more').click();
    await page.locator(`#sfh-langs button[lang="${html}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('lang', html);
    const text = await page.locator('#produto-title').innerText();
    expect(text.length).toBeGreaterThan(3);
    expect(text).not.toContain('Feito para');
    void code;
  }
  await page.goto('/'); await settle(page, 1200);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#produto-title')).toContainText(/street/i);
});

test('globo: busca sem acento, centraliza a cidade e abre a página oficial', async ({ page }) => {
  await scrollTo(page, 'rotas-preview', 0.55); await settle(page, 900);
  await page.locator('.gj-explore__toggle').click();
  await page.locator('.gj-explore input[type=search]').fill('sao bern');
  await expect(page.locator('.gj-explore__list button')).toHaveCount(1);
  await page.locator('.gj-explore__list button').first().click();
  const link = page.locator('.gj-explore__card a');
  await expect(link).toHaveAttribute('href', 'https://jetshr.com.br/cidades/sao-bernardo/');
  await expect(link).toHaveAttribute('target', '_blank');
  await page.locator('.gj-explore select').selectOption('SC');
  await page.locator('.gj-explore input[type=search]').fill('');
  expect(await page.locator('.gj-explore__list button').count()).toBeGreaterThan(3);
});

test('vídeo instrucional: sem autoplay; som só após ação do usuário', async ({ page }) => {
  await page.locator('#como-usar').scrollIntoViewIfNeeded(); await settle(page, 800);
  const v = page.locator('.gj-video video');
  await expect(v).toHaveAttribute('preload', 'none');
  expect(await v.evaluate((el: HTMLVideoElement) => el.paused && !el.autoplay)).toBe(true);
  await page.locator('.gj-video__play').click();
  await page.waitForFunction(() => { const el = document.querySelector<HTMLVideoElement>('.gj-video video'); return !!el && !el.paused && el.currentTime > 0; }, null, { timeout: 15000 });
  expect(await v.evaluate((el: HTMLVideoElement) => el.muted)).toBe(false);
  await page.locator('.gj-video__tbtn').click();
  await expect(page.locator('#gj-ten li')).toHaveCount(10);
});

test('cupom: cópia mostra confirmação real (ou falha honesta)', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('#cupom').scrollIntoViewIfNeeded();
  await page.locator('#cupom button').click();
  await expect(page.locator('.gj-promo__status')).toHaveAttribute('data-state', 'ok');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('GOJET503S');
});

test('links externos abrem em nova aba com rel seguro; nenhum resíduo de aviação', async ({ page }) => {
  const bad = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLAnchorElement>('a[target=_blank]')).filter((a) => !/noopener/.test(a.rel)).map((a) => a.href));
  expect(bad).toEqual([]);
  const text = (await page.locator('body').innerText()).toLowerCase();
  for (const w of ['aeronave', 'simfly', 'turbina', 'voo ', 'jatinho']) expect(text).not.toContain(w);
});

test('sem rolagem horizontal em nenhum ponto', async ({ page }) => {
  for (const id of ['top', 'portal', 'rotas-preview', 'produto', 'como-usar', 'regras', 'preco', 'ajuda', 'cidades', 'contato']) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded().catch(() => {});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});
